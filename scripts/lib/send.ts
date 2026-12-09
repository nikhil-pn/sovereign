// Sends one contract call from a local key, with one careful retry. Shared by the relayer (api/relay.ts),
// the secretary bot and the proof scripts.
//
// The transaction is signed here, so its hash is known before it is sent. That makes a retry safe:
//  - the RPC timed out: send the SAME signed transaction again (same hash). If the first one did get through,
//    the node answers "already known" or "nonce too low" and we return that hash; it can never be sent twice.
//  - "nonce too low" / "replacement transaction underpriced" (another sender from this key used the nonce):
//    sign again with a fresh pending nonce, once.
// Anything else is thrown to the caller unchanged.
import {
  BaseError,
  HttpRequestError,
  TimeoutError,
  encodeFunctionData,
  keccak256,
  type Abi,
  type Address,
  type Hex,
  type LocalAccount,
  type PublicClient,
} from "viem";

const msg = (e: unknown) => (e instanceof BaseError ? `${e.shortMessage} ${e.details ?? ""}` : String((e as Error)?.message ?? e)).toLowerCase();

/** The RPC did not answer in time (or the connection dropped), as opposed to the node refusing the call. */
export function isRpcTimeout(e: unknown): boolean {
  if (e instanceof BaseError && e.walk((x) => x instanceof TimeoutError)) return true;
  const m = msg(e);
  if (/timed? ?out|etimedout|econnreset|socket hang up|fetch failed|und_err/.test(m)) return true;
  // a 502/503/504 from the RPC's gateway is the same thing for the caller: busy, try again
  return e instanceof BaseError && Boolean(e.walk((x) => x instanceof HttpRequestError && [502, 503, 504].includes((x as HttpRequestError).status ?? 0)));
}

const nonceTaken = (e: unknown) => /nonce too low|replacement transaction underpriced|already known|known transaction/.test(msg(e));

export type ContractCall = { address: Address; abi: Abi | readonly unknown[]; functionName: string; args?: readonly unknown[]; gas: bigint };

/** Sign and send `call` from `account` as a legacy transaction. Returns the hash; does not wait for the receipt. */
export async function sendContractTx(client: PublicClient, account: LocalAccount, call: ContractCall, log: (m: string) => void = () => {}): Promise<Hex> {
  const data = encodeFunctionData({ abi: call.abi as Abi, functionName: call.functionName, args: call.args ?? [] } as never);
  const [chainId, gasPrice] = await Promise.all([client.getChainId(), client.getGasPrice()]);

  const sign = async () => {
    const nonce = await client.getTransactionCount({ address: account.address, blockTag: "pending" });
    const raw = await account.signTransaction({ type: "legacy", chainId, to: call.address, data, gas: call.gas, gasPrice, nonce, value: 0n });
    return { raw, hash: keccak256(raw), nonce };
  };

  let tx = await sign();
  try {
    return await client.sendRawTransaction({ serializedTransaction: tx.raw });
  } catch (e) {
    if (isRpcTimeout(e)) {
      log(`send ${call.functionName}: RPC timed out, sending the same transaction again (${tx.hash})`);
      try {
        return await client.sendRawTransaction({ serializedTransaction: tx.raw });
      } catch (e2) {
        if (nonceTaken(e2) && (await client.getTransaction({ hash: tx.hash }).catch(() => null))) return tx.hash; // the first one got through
        throw e2;
      }
    }
    if (nonceTaken(e)) {
      if (await client.getTransaction({ hash: tx.hash }).catch(() => null)) return tx.hash;
      const used = tx.nonce;
      tx = await sign();
      log(`send ${call.functionName}: nonce ${used} was taken, retrying with nonce ${tx.nonce}`);
      return await client.sendRawTransaction({ serializedTransaction: tx.raw });
    }
    throw e;
  }
}
