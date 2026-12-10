// The account executor: a bid leaves as an ERC-4337 UserOperation from the Steward smart account
// (src/agent/StewardAccount.sol) through QDay's bundler, signed by the Steward's session key. Same signature as the
// EOA executor in bot/executor.ts; pickExecutor() there chooses it when a member's mandate names the account.
//
// Unlike the EOA executor, a bid the circle refuses IS sent: the account turns the refusal into a successful
// transaction with a BidDenied event (the circle's error + the model's one-line reason), so every decision the agent
// takes, placed or refused, has an explorer hash. The account's own limits bound what that can cost: at most
// `maxOpsPerHour` ops per clock hour and `maxCostPerOp` gas each, paid from its EntryPoint deposit.
//
// Keys: the session key is STEWARD_SESSION_KEY, else `steward_session` from the keys file / ~/.config/sovereign/steward.json.
import type { Address, Hex, LocalAccount } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import deployment from "../deployments/aevum.json" with { type: "json" };
import { BundlerError, loadStewardKeys, sendBidOp } from "../scripts/lib/userop";

/** Same shape as BidResult in bot/executor.ts (kept here so this file does not import that one). */
export type BidResult = {
  via: "eoa" | "account";
  hash?: Hex;
  userOpHash?: Hex;
  status: "success" | "reverted" | "denied" | "error";
  denied?: boolean;
  revertReason?: string;
  block?: string;
};

const STEWARD_ACCOUNT = ((process.env.STEWARD_ACCOUNT || (deployment as { steward?: { address?: string } }).steward?.address) ?? null) as Address | null;

let session: LocalAccount | undefined;
async function sessionKey(): Promise<LocalAccount> {
  if (session) return session;
  const pk = (process.env.STEWARD_SESSION_KEY || (await loadStewardKeys()).steward_session.privateKey) as Hex;
  return (session = privateKeyToAccount(pk));
}

// One op at a time: ops in the same hour share a nonce key, so two built at once would carry the same nonce.
let queue: Promise<unknown> = Promise.resolve();

/** Bid `discount` for `member` in `circle` from the Steward account. `reason` (≤140 bytes, clipped) goes on chain. */
export async function submitBid(circle: Address, member: Address, discount: bigint, reason: string): Promise<BidResult> {
  const run = async (): Promise<BidResult> => {
    if (!STEWARD_ACCOUNT) return { via: "account", status: "error", revertReason: "no Steward account in deployments/aevum.json" };
    try {
      const out = await sendBidOp(STEWARD_ACCOUNT, await sessionKey(), { circle, member, discount, reason });
      const base = { via: "account" as const, hash: out.txHash, userOpHash: out.userOpHash, block: out.blockNumber.toString() };
      if (out.status === "placed") return { ...base, status: "success" };
      return { ...base, status: "denied", denied: true, revertReason: out.denial?.error ?? "(unknown)" };
    } catch (e) {
      // refused before reaching the chain: by the bundler or the account's validation (rate limit, expired or
      // revoked session key, gas cap) — nothing was spent
      const msg = e instanceof BundlerError ? e.message : String((e as Error)?.message ?? e);
      return { via: "account", status: "error", revertReason: msg.split("\n")[0].slice(0, 200) };
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
