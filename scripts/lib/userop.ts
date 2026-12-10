// ERC-4337 (EntryPoint v0.7) UserOperations for the Steward account, through QDay's public bundler.
// No SDK: the op is built, hashed, signed and sent by hand with viem + fetch.
//
// Aevum facts this file relies on (checked 10 Dec 2026):
//  - bundler https://bundler.qday.info is Rundler (an Alchemy fork): EntryPoint v0.7 only, no paymaster, no
//    pimlico_/zd_ methods. It answers 403 to some User-Agents, so we send a normal one.
//  - fees: one flat price, maxFeePerGas == maxPriorityFeePerGas >= eth_gasPrice (1 gwei today).
//  - gas is set by hand (eth_estimateGas under-sizes handleOps); the account pays from its EntryPoint deposit.
//  - session-key ops name their clock hour in the nonce key (see StewardAccount.sol). The bundler refuses an op
//    whose time range ends within ~60 s, so we never send one in the last 90 s of an hour.
import {
  decodeErrorResult,
  decodeEventLog,
  encodeFunctionData,
  parseAbi,
  type Address,
  type Hex,
  type LocalAccount,
} from "viem";
import { getUserOperationHash } from "viem/account-abstraction";
import { circleAbi } from "./abi";
import { aevum, publicClient } from "./aevum";

export const ENTRY_POINT = "0x0000000071727De22E5E9d8BAf0edAc6f37da032" as Address;
export const BUNDLER_URL = process.env.AEVUM_BUNDLER || "https://bundler.qday.info";
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) sovereign-steward/1.0";

export const entryPointAbi = parseAbi([
  "function getNonce(address sender, uint192 key) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
  "function depositTo(address account) payable",
  "event UserOperationEvent(bytes32 indexed userOpHash, address indexed sender, address indexed paymaster, uint256 nonce, bool success, uint256 actualGasCost, uint256 actualGasUsed)",
  "event UserOperationRevertReason(bytes32 indexed userOpHash, address indexed sender, uint256 nonce, bytes revertReason)",
]);

export const stewardAbi = parseAbi([
  "function bid(address circle, address member, uint256 discount, string reason)",
  "function execute(address target, uint256 value, bytes data) returns (bytes)",
  "function setSessionKey(address key, uint48 validAfter, uint48 validUntil, uint16 maxOpsPerHour, uint128 maxCostPerOp)",
  "function revokeSessionKey()",
  "function transferOwnership(address newOwner)",
  "function setFactories(address[] factories)",
  "function addDeposit() payable",
  "function getDeposit() view returns (uint256)",
  "function withdrawDepositTo(address to, uint256 amount)",
  "function owner() view returns (address)",
  "function session() view returns (address key, uint48 validAfter, uint48 validUntil, uint16 maxOpsPerHour, uint128 maxCostPerOp)",
  "function opsInHour(uint256 hour) view returns (uint256)",
  "function revoked(address key) view returns (bool)",
  "function isSovereignCircle(address circle) view returns (bool)",
  "function factories() view returns (address[])",
  "event BidPlaced(address indexed circle, address indexed member, uint256 discount, string reason)",
  "event BidDenied(address indexed circle, address indexed member, uint256 discount, string reason, bytes revertData)",
  "event SessionKeySet(address indexed key, uint48 validAfter, uint48 validUntil, uint16 maxOpsPerHour, uint128 maxCostPerOp)",
  "event SessionKeyRevoked(address indexed key)",
  "event OwnerChanged(address indexed previousOwner, address indexed newOwner)",
  "error NotSovereignCircle(address circle)",
  "error NotAllowed(address caller)",
  "error KeyRevoked(address key)",
  "error SelectorNotAllowed(bytes4 selector)",
  "error BadCallData()",
  "error ReasonTooLong(uint256 length)",
  "error PaymasterNotAllowed()",
  "error InitCodeNotAllowed()",
  "error GasCostAboveCap(uint256 cost, uint256 cap)",
  "error BadHour(uint256 hour)",
  "error OpsCapReached(uint256 hour, uint256 cap)",
  "error SessionNotActive()",
]);

/** Gas limits for one op. Defaults fit `bid` (agentBid uses about 112k) and the owner's admin calls. */
export type OpGas = { verificationGasLimit: bigint; callGasLimit: bigint; preVerificationGas: bigint };
export const BID_GAS: OpGas = { verificationGasLimit: 120_000n, callGasLimit: 220_000n, preVerificationGas: 60_000n };
export const OWNER_GAS: OpGas = { verificationGasLimit: 120_000n, callGasLimit: 400_000n, preVerificationGas: 60_000n };

export type UserOp = {
  sender: Address;
  nonce: bigint;
  callData: Hex;
  callGasLimit: bigint;
  verificationGasLimit: bigint;
  preVerificationGas: bigint;
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
  signature: Hex;
};

const hex = (n: bigint) => `0x${n.toString(16)}` as Hex;

export class BundlerError extends Error {
  constructor(public method: string, public code: number, message: string, public data?: unknown) {
    super(`${method}: ${message}${data ? ` ${JSON.stringify(data)}` : ""}`);
  }
}

let rpcId = 0;
/** One JSON-RPC call to the bundler. A dropped connection is retried (3 tries): resending the same signed op is
 *  safe, the bundler keys it by its hash (see sendOp). */
export async function bundlerRpc<T>(method: string, params: unknown[]): Promise<T> {
  let res: Response | undefined;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch(BUNDLER_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": USER_AGENT },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status >= 500 && attempt < 3) throw new Error(`HTTP ${res.status}`);
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  if (!res) throw new Error(`${method}: no response`);
  if (!res.ok) throw new BundlerError(method, res.status, `HTTP ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { result?: T; error?: { code: number; message: string; data?: unknown } };
  if (body.error) throw new BundlerError(method, body.error.code, body.error.message, body.error.data);
  return body.result as T;
}

/** The op in the bundler's JSON form (v0.7: unpacked fields, hex quantities, no factory/paymaster). */
const toRpc = (op: UserOp) => ({
  sender: op.sender,
  nonce: hex(op.nonce),
  callData: op.callData,
  callGasLimit: hex(op.callGasLimit),
  verificationGasLimit: hex(op.verificationGasLimit),
  preVerificationGas: hex(op.preVerificationGas),
  maxFeePerGas: hex(op.maxFeePerGas),
  maxPriorityFeePerGas: hex(op.maxPriorityFeePerGas),
  signature: op.signature,
});

export function userOpHash(op: UserOp): Hex {
  return getUserOperationHash({
    chainId: aevum.id,
    entryPointAddress: ENTRY_POINT,
    entryPointVersion: "0.7",
    userOperation: { ...op },
  });
}

/** The clock hour (unix seconds / 3600) a session-key op names in its nonce key. */
export const hourOf = (ts: bigint) => ts / 3600n;

/** Chain time; if we are in the last `guard` seconds of an hour, wait for the next hour first. */
export async function sessionHour(guard = 90n, log: (m: string) => void = () => {}): Promise<bigint> {
  for (;;) {
    const ts = (await publicClient.getBlock()).timestamp;
    const left = 3600n - (ts % 3600n);
    if (left > guard) return hourOf(ts);
    log(`the hour ends in ${left}s; waiting for the next one (the bundler refuses ops that expire within ~60 s)`);
    await new Promise((r) => setTimeout(r, Number(left + 3n) * 1000));
  }
}

/** One flat price for every op: max(eth_gasPrice, bundler's priority floor). */
export async function opFees() {
  const [gasPrice, floor] = await Promise.all([
    publicClient.getGasPrice(),
    bundlerRpc<Hex>("rundler_maxPriorityFeePerGas", []).then(BigInt).catch(() => 0n),
  ]);
  const fee = gasPrice > floor ? gasPrice : floor;
  return { maxFeePerGas: fee, maxPriorityFeePerGas: fee };
}

/** Build and sign an op for `sender` with `signer`, using nonce key `key`. */
export async function buildOp(sender: Address, signer: LocalAccount, callData: Hex, key: bigint, gas: OpGas): Promise<UserOp> {
  const [nonce, fees] = await Promise.all([
    publicClient.readContract({ address: ENTRY_POINT, abi: entryPointAbi, functionName: "getNonce", args: [sender, key] }),
    opFees(),
  ]);
  const op: UserOp = { sender, nonce, callData, ...gas, ...fees, signature: "0x" };
  op.signature = await signer.signMessage!({ message: { raw: userOpHash(op) } });
  return op;
}

export type OpReceipt = {
  userOpHash: Hex;
  txHash: Hex;
  blockNumber: bigint;
  success: boolean;
  actualGasCost: bigint;
  actualGasUsed: bigint;
  logs: { address: Address; topics: Hex[]; data: Hex }[];
};

export async function sendOp(op: UserOp): Promise<Hex> {
  try {
    return await bundlerRpc<Hex>("eth_sendUserOperation", [toRpc(op), ENTRY_POINT]);
  } catch (e) {
    // a retry after a dropped connection may find the op already in the pool: that is our op, carry on
    if (e instanceof BundlerError && /already known|already in (the )?pool|known/i.test(e.message)) return userOpHash(op);
    throw e;
  }
}

/** Poll the bundler for the op's receipt (it lands in the next bundle, usually a few seconds). */
export async function waitOp(hash: Hex, timeoutMs = 120_000): Promise<OpReceipt> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const r = await bundlerRpc<null | {
      success: boolean;
      actualGasCost: Hex;
      actualGasUsed: Hex;
      receipt: { transactionHash: Hex; blockNumber: Hex };
      logs: { address: Address; topics: Hex[]; data: Hex }[];
    }>("eth_getUserOperationReceipt", [hash]).catch((e) => {
      if (e instanceof BundlerError && e.code >= 500) return null;
      throw e;
    });
    if (r) {
      return {
        userOpHash: hash,
        txHash: r.receipt.transactionHash,
        blockNumber: BigInt(r.receipt.blockNumber),
        success: r.success,
        actualGasCost: BigInt(r.actualGasCost),
        actualGasUsed: BigInt(r.actualGasUsed),
        logs: r.logs,
      };
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
  throw new Error(`UserOperation ${hash} not mined within ${timeoutMs / 1000}s`);
}

/** Owner op: any call on the account (setSessionKey, revokeSessionKey, execute, …). Nonce key 0. */
export async function ownerOp(account: Address, owner: LocalAccount, callData: Hex, gas: OpGas = OWNER_GAS) {
  const op = await buildOp(account, owner, callData, 0n, gas);
  const hash = await sendOp(op);
  return waitOp(hash);
}

export type BidOutcome = {
  status: "placed" | "denied";
  circle: Address;
  member: Address;
  discount: bigint;
  reason: string;
  /** For a denial: the circle's error name (OverMandate, NotAgent, NotEligible, …) and its args. */
  denial?: { error: string; args: unknown[]; revertData: Hex };
  userOpHash: Hex;
  txHash: Hex;
  blockNumber: bigint;
  gasCost: bigint;
};

/** Decode a BidDenied revertData: a circle error, or the account's own NotSovereignCircle. */
export function decodeDenial(revertData: Hex): { error: string; args: unknown[] } {
  for (const abi of [circleAbi, stewardAbi] as const) {
    try {
      const d = decodeErrorResult({ abi, data: revertData });
      return { error: d.errorName, args: [...(d.args ?? [])] };
    } catch {}
  }
  return { error: revertData === "0x" ? "(empty revert)" : "(unknown)", args: [] };
}

/** Read the account's BidPlaced / BidDenied event from an op receipt. */
export function bidOutcome(account: Address, rc: OpReceipt): BidOutcome {
  if (!rc.success) throw new Error(`bid op ${rc.userOpHash} reverted in tx ${rc.txHash}`);
  for (const l of rc.logs) {
    if (l.address.toLowerCase() !== account.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: stewardAbi, data: l.data, topics: l.topics as [Hex, ...Hex[]] });
      const base = { userOpHash: rc.userOpHash, txHash: rc.txHash, blockNumber: rc.blockNumber, gasCost: rc.actualGasCost };
      if (ev.eventName === "BidPlaced") {
        const a = ev.args;
        return { status: "placed", circle: a.circle, member: a.member, discount: a.discount, reason: a.reason, ...base };
      }
      if (ev.eventName === "BidDenied") {
        const a = ev.args;
        return {
          status: "denied", circle: a.circle, member: a.member, discount: a.discount, reason: a.reason,
          denial: { ...decodeDenial(a.revertData), revertData: a.revertData }, ...base,
        };
      }
    } catch {}
  }
  throw new Error(`no BidPlaced/BidDenied in op ${rc.userOpHash} (tx ${rc.txHash})`);
}

/** Session-key op: `bid(circle, member, discount, reason)` through the bundler; returns the on-chain outcome. */
export async function sendBidOp(
  account: Address,
  session: LocalAccount,
  bid: { circle: Address; member: Address; discount: bigint; reason: string },
  opts: { gas?: OpGas; log?: (m: string) => void } = {},
): Promise<BidOutcome> {
  const reason = clipReason(bid.reason);
  const callData = encodeFunctionData({ abi: stewardAbi, functionName: "bid", args: [bid.circle, bid.member, bid.discount, reason] });
  const hour = await sessionHour(90n, opts.log);
  const op = await buildOp(account, session, callData, hour, opts.gas ?? BID_GAS);
  const hash = await sendOp(op);
  return bidOutcome(account, await waitOp(hash));
}

/** The account refuses a reason over 140 bytes; clip on a UTF-8 character boundary. */
export function clipReason(reason: string, max = 140): string {
  const enc = new TextEncoder();
  if (enc.encode(reason).length <= max) return reason;
  let out = "";
  for (const ch of reason) {
    if (enc.encode(out + ch).length > max) break;
    out += ch;
  }
  return out;
}

/** The Steward's owner and session keys: `steward_owner` / `steward_session` in the keys file, or in
 *  $STEWARD_KEYS (default ~/.config/sovereign/steward.json, kept apart so accounts.json is never rewritten). */
export async function loadStewardKeys(): Promise<Record<"steward_owner" | "steward_session", { address: Address; privateKey: Hex }>> {
  const { readFileSync, existsSync } = await import("node:fs");
  const { homedir } = await import("node:os");
  const { loadKeys } = await import("./keys");
  const keys: Record<string, { address: Address; privateKey: Hex }> = { ...loadKeys() };
  const file = process.env.STEWARD_KEYS || `${homedir()}/.config/sovereign/steward.json`;
  if (existsSync(file)) Object.assign(keys, JSON.parse(readFileSync(file, "utf8")));
  if (!keys.steward_owner || !keys.steward_session) throw new Error(`no steward_owner / steward_session keys (looked in the keys file and ${file})`);
  return keys as never;
}
