// Sovereign's bidding agent: bids for members who gave it a mandate, like an eBay proxy bid.
//
// A member signs a BidMandate naming this agent and a cap (the highest discount they accept). While the round is
// open, for every member whose mandate is active, names this agent, has not expired, and who may win this round
// (isEligible: paid every round so far, has not won yet), and who is not already the best bidder, the agent bids
// the smallest step that beats the best bid: 0 if nobody has bid, else best + step, where
// step = max(1, pot / 100). It never goes past min(member's cap, the circle's limit). Two mandates therefore outbid
// each other step by step until one cap is reached, and the higher cap wins at about the lower cap plus one step.
//
// The agent key holds gas only. The circle itself checks every agentBid (right agent, live mandate, cap), so a bug
// here can at worst place a bid the member already allowed.
//
// A mandate may name the agent key (an EOA) or the Steward smart account (ERC-4337, deployments/aevum.json `steward`);
// bot/executor.ts picks how the bid is sent for each member.
import { formatUnits, type Address, type Hex, type LocalAccount } from "viem";
import { circleAbi } from "../scripts/lib/abi";
import { explorerTx, publicClient } from "../scripts/lib/aevum";
import { eoaExecutor, ourAgents, pickExecutor } from "./executor";

type Round = { bidEnd: bigint; bestBidder: Address; bestDiscount: bigint; closed: boolean };
type Mandate = { agent: Address; expiresAt: bigint; active: boolean; maxDiscount: bigint };
const ZERO = "0x0000000000000000000000000000000000000000";
const MAX_BIDS_PER_CALL = 40; // a backstop; a 1% step means at most ~30 bids reach any circle's cap

export type AgentBidRecord = {
  circle: Address;
  round: string;
  member: Address;
  memberName: string;
  discount: string;
  cap: string;
  hash: Hex;
  block: string;
  status: "success" | "reverted";
  via?: "eoa" | "account";
  agent?: Address;
};

const read = <T>(c: Address, fn: string, args: readonly unknown[] = []) =>
  publicClient.readContract({ address: c, abi: circleAbi, functionName: fn as never, args: args as never }) as Promise<T>;

/** What the agent would bid for `m` right now, or null if it should not bid. */
async function nextBid(c: Address, m: Address, agents: Address[], rd: Round, now: bigint, step: bigint, circleMax: bigint) {
  if (rd.bestBidder.toLowerCase() === m.toLowerCase()) return null;
  const md = await read<Mandate>(c, "mandateOf", [m]);
  if (!md.active || !agents.some((a) => a.toLowerCase() === md.agent.toLowerCase()) || now > md.expiresAt) return null;
  if (!(await read<boolean>(c, "isEligible", [m]))) return null;
  const next = rd.bestBidder === ZERO ? 0n : rd.bestDiscount + step;
  const cap = md.maxDiscount < circleMax ? md.maxDiscount : circleMax;
  return next <= cap ? { next, cap, agent: md.agent } : null;
}

/**
 * Run the agent on one circle until no mandate can raise the best bid (the proxy war is settled) or the round
 * closes. Returns the bids it placed. Only for v2 circles (v1 circles have no mandates).
 */
export async function runAgent(
  c: Address,
  agent: LocalAccount,
  opts: { log?: (m: string) => void; nameOf?: (m: Address) => string; label?: string } = {},
): Promise<AgentBidRecord[]> {
  const log = opts.log ?? (() => {});
  const nameOf = opts.nameOf ?? ((m: Address) => m.slice(0, 8));
  const placed: AgentBidRecord[] = [];
  if ((await read<number>(c, "phase")) !== 1) return placed; // Running only
  const [members, share, size, circleMax, r] = await Promise.all([
    read<Address[]>(c, "members"), read<bigint>(c, "share"), read<number>(c, "size"), read<bigint>(c, "maxDiscount"), read<bigint>(c, "currentRound"),
  ]);
  const pot = share * BigInt(size);
  const step = pot / 100n > 0n ? pot / 100n : 1n;
  const agents = ourAgents(agent.address);
  const eoa = eoaExecutor(agent, log);

  for (let progress = true; progress && placed.length < MAX_BIDS_PER_CALL; ) {
    progress = false;
    for (const m of members) {
      const now = (await publicClient.getBlock()).timestamp;
      const rd = await read<Round>(c, "getRound", [r]);
      if (rd.closed || now > rd.bidEnd) return placed;
      const bid = await nextBid(c, m, agents, rd, now, step, circleMax);
      if (!bid) continue;
      const submit = await pickExecutor(bid.agent, eoa, agent.address);
      if (!submit) continue; // the mandate names an agent we hold no key for
      const why = `proxy bid: one step over the best bid, cap ${formatUnits(bid.cap, 6)}`;
      const res = await submit(c, m, bid.next, why);
      if (!res.hash) {
        log(`· agent: ${res.via} bid ${formatUnits(bid.next, 6)} for ${nameOf(m)} in ${opts.label ?? c} refused before sending (${res.revertReason})`);
        return placed;
      }
      const ok = res.status === "success";
      log(
        `${ok ? "✓" : "✗"} agent (${res.via}): bid ${formatUnits(bid.next, 6)} for ${nameOf(m)} in ${opts.label ?? c} round ${r} (cap ${formatUnits(bid.cap, 6)})  ${explorerTx(res.hash)}`,
      );
      placed.push({
        circle: c, round: r.toString(), member: m, memberName: nameOf(m), discount: bid.next.toString(), cap: bid.cap.toString(),
        hash: res.hash, block: res.block ?? "", status: ok ? "success" : "reverted", via: res.via, agent: bid.agent,
      });
      if (!ok) return placed;
      progress = true;
      if (placed.length >= MAX_BIDS_PER_CALL) break;
    }
  }
  return placed;
}
