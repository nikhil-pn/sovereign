// How a bid leaves the bot. Two executors with the same function:
//   - EOA executor (this file): sends agentBid from Sovereign's gas-only agent key.
//   - Account executor (bot/executor-account.ts): sends it as a UserOperation from the Steward smart account
//     (ERC-4337 through QDay's bundler, with a scoped session key).
// pickExecutor(mandateAgent) chooses: the account executor when deployments/aevum.json has a `steward` entry and the
// member's mandate names that account, else the EOA executor. Either way the circle checks the mandate on the bid.
//
// Every bid is simulated first. A bid the circle would refuse is not sent from the EOA (it would only burn gas); it
// comes back as { denied: true, revertReason } so the caller can log it.
import { BaseError, ContractFunctionRevertedError, type Address, type Hex, type LocalAccount } from "viem";
import deployment from "../deployments/aevum.json" with { type: "json" };
import { circleAbi } from "../scripts/lib/abi";
import { publicClient } from "../scripts/lib/aevum";
import { sendContractTx } from "../scripts/lib/send";

export type BidResult = {
  via: "eoa" | "account";
  hash?: Hex; // transaction hash (for the account executor: the bundle transaction)
  userOpHash?: Hex;
  status: "success" | "reverted" | "denied" | "error";
  denied?: boolean;
  revertReason?: string;
  block?: string;
};
export type SubmitBid = (circle: Address, member: Address, discount: bigint, reason: string) => Promise<BidResult>;

const RECEIPT_TIMEOUT_MS = 60_000;

/** The Steward smart account in deployments/aevum.json, if one is deployed. */
export const STEWARD_ACCOUNT = ((process.env.STEWARD_ACCOUNT || (deployment as { steward?: { address?: string } }).steward?.address) ?? null) as Address | null;

/** The revert name of a failed simulation (or a short message). */
export function revertName(e: unknown) {
  const rev = e instanceof BaseError ? (e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null) : null;
  return rev?.data?.errorName ?? String((e as Error)?.message ?? e).split("\n")[0].slice(0, 120);
}

/** The EOA executor for one agent key. `reason` is only for the caller's log; it never reaches the chain. */
export function eoaExecutor(agent: LocalAccount, log: (m: string) => void = () => {}): SubmitBid {
  return async (circle, member, discount) => {
    try {
      const { request } = await publicClient.simulateContract({ account: agent, address: circle, abi: circleAbi, functionName: "agentBid", args: [member, discount] });
      const gas = await publicClient.estimateContractGas(request as never);
      const hash = await sendContractTx(publicClient as never, agent, { address: circle, abi: circleAbi, functionName: "agentBid", args: [member, discount], gas: (gas * 12n) / 10n }, log);
      const rc = await publicClient.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS });
      return { via: "eoa", hash, status: rc.status, block: rc.blockNumber.toString() };
    } catch (e) {
      const name = revertName(e);
      const denied = e instanceof BaseError && Boolean(e.walk((x) => x instanceof ContractFunctionRevertedError));
      return { via: "eoa", status: denied ? "denied" : "error", denied, revertReason: name };
    }
  };
}

let accountExec: SubmitBid | null | undefined;
/** The account executor, loaded only when a Steward account is deployed and bot/executor-account.ts exists. */
async function loadAccountExecutor(): Promise<SubmitBid | null> {
  if (accountExec !== undefined) return accountExec;
  accountExec = null;
  if (!STEWARD_ACCOUNT) return null;
  try {
    const mod = (await import("./executor-account" as string)) as { submitBid?: SubmitBid };
    if (typeof mod.submitBid === "function") {
      const f = mod.submitBid;
      accountExec = async (c, m, d, r) => ({ ...(await f(c, m, d, r)), via: "account" });
    }
  } catch {
    accountExec = null;
  }
  return accountExec;
}

/** Pick the executor for a member whose mandate names `mandateAgent`. Returns null if we hold no key for that agent. */
export async function pickExecutor(mandateAgent: Address, eoa: SubmitBid | null, eoaAddress: Address | null): Promise<SubmitBid | null> {
  if (STEWARD_ACCOUNT && mandateAgent.toLowerCase() === STEWARD_ACCOUNT.toLowerCase()) return loadAccountExecutor();
  if (eoaAddress && mandateAgent.toLowerCase() === eoaAddress.toLowerCase()) return eoa;
  return null;
}

/** The agents this bot bids as: the EOA agent, plus the Steward account if one is deployed. */
export function ourAgents(eoaAddress: Address | null): Address[] {
  return [eoaAddress, STEWARD_ACCOUNT].filter((a): a is Address => Boolean(a));
}
