// Sovereign's bidding agent: bids for members who gave it a mandate, like an eBay proxy bid.
//
// A member signs a BidMandate naming this agent and a cap (the highest discount they accept). While the round is
// open, the agent looks at every member whose mandate is active, names this agent, has not expired, and who may win
// this round (isEligible: paid every round so far, has not won yet). The highest cap should win at about the next
// cap plus one step, where step = max(1, pot / 100), never past min(member's cap, the circle's limit).
//
// When two of our mandates meet, the agent does not walk them up one step at a time (that took ~40 transactions
// per round in a two-mandate war, all paid by our gas key). It settles the war the way eBay does: the runner-up's
// proxy bids its own cap once, then the leader's proxy bids one step over it (or its cap, if lower). Same winner and
// about the same price as the step war, in two bids. Against a human bidder it still answers one step over the best
// bid, as before.
//
// Budgets (red-team review, 11 Dec): at most MAX_BIDS_PER_ROUND bids per circle per round, at most
// EOA_MAX_BIDS_PER_HOUR bids an hour from the agent key, at most ACCOUNT_MAX_OPS_PER_CIRCLE_HOUR Steward ops per
// circle per hour (the Steward account allows 30 ops an hour in total, so one circle cannot use them all), and no
// bids in circles whose share is below DUST_SHARE unless the circle matches the practice template.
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
type Live = { m: Address; cap: bigint; agent: Address };
const ZERO = "0x0000000000000000000000000000000000000000";
const num = (k: string, d: number) => (Number.isFinite(Number(process.env[k])) && process.env[k] ? Number(process.env[k]) : d);
export const MAX_BIDS_PER_ROUND = num("AGENT_MAX_BIDS_PER_ROUND", 6);
export const EOA_MAX_BIDS_PER_HOUR = num("AGENT_MAX_BIDS_PER_HOUR", 60);
export const ACCOUNT_MAX_OPS_PER_CIRCLE_HOUR = num("AGENT_MAX_ACCOUNT_OPS_PER_CIRCLE_HOUR", 10);
/** 0.01 tUSD8, the practice share. Below it a circle costs an attacker nothing and our gas something. */
export const DUST_SHARE = 10_000n;
const HOUR_MS = 3600_000;

const roundBids = new Map<string, number>(); // `${circle}:${round}` -> bids sent
const eoaSent: number[] = []; // times of bids sent from the agent key
const accountSent = new Map<string, number[]>(); // circle -> times of Steward ops sent
const said = new Set<string>();
const sayOnce = (log: (m: string) => void, key: string, m: string) => {
  if (said.has(key)) return;
  if (said.size > 2000) said.clear();
  said.add(key);
  log(m);
};
const inLastHour = (times: number[]) => {
  const cut = Date.now() - HOUR_MS;
  while (times.length && times[0] < cut) times.shift();
  return times.length;
};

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

/** Members whose live mandate names one of our agents and who may win this round, with their effective cap. */
async function liveMandates(c: Address, members: Address[], agents: Address[], now: bigint, circleMax: bigint): Promise<Live[]> {
  const out: Live[] = [];
  for (const m of members) {
    const md = await read<Mandate>(c, "mandateOf", [m]);
    if (!md.active || !agents.some((a) => a.toLowerCase() === md.agent.toLowerCase()) || now > md.expiresAt) continue;
    if (!(await read<boolean>(c, "isEligible", [m]))) continue;
    out.push({ m, cap: md.maxDiscount < circleMax ? md.maxDiscount : circleMax, agent: md.agent });
  }
  return out;
}

/** The one bid the agent should place now, or null if the proxy war is settled. Exported for tests. */
export function nextProxyBid(live: Live[], rd: Pick<Round, "bestBidder" | "bestDiscount">, step: bigint): (Live & { next: bigint }) | null {
  if (live.length === 0) return null;
  const hasBest = rd.bestBidder.toLowerCase() !== ZERO;
  const isBest = (x: Live) => hasBest && x.m.toLowerCase() === rd.bestBidder.toLowerCase();
  // highest cap first; on a tie the member already holding the best bid keeps the lead (stable sort keeps member order)
  const sorted = [...live].sort((a, b) => (a.cap === b.cap ? Number(isBest(b)) - Number(isBest(a)) : b.cap > a.cap ? 1 : -1));
  const [top, second] = sorted;
  // 1. the runner-up's proxy shows its last bid (its cap), if that still beats the best bid
  if (second && !isBest(second) && (!hasBest || second.cap > rd.bestDiscount)) return { ...second, next: second.cap };
  // 2. the leader's proxy answers one step over the best bid, never past its cap
  if (isBest(top)) return null;
  const next = hasBest ? rd.bestDiscount + step : 0n;
  return next <= top.cap ? { ...top, next } : null;
}

/**
 * Run the agent on one circle until the proxy war is settled, the round closes, or a budget is used up. Returns the
 * bids it placed. Only for v2 circles (v1 circles have no mandates). `practice` marks a circle that matches the
 * practice template (exempt from the dust floor).
 */
export async function runAgent(
  c: Address,
  agent: LocalAccount,
  opts: { log?: (m: string) => void; nameOf?: (m: Address) => string; label?: string; practice?: boolean } = {},
): Promise<AgentBidRecord[]> {
  const log = opts.log ?? (() => {});
  const nameOf = opts.nameOf ?? ((m: Address) => m.slice(0, 8));
  const where = opts.label ?? c;
  const placed: AgentBidRecord[] = [];
  if ((await read<number>(c, "phase")) !== 1) return placed; // Running only
  const [members, share, size, circleMax, r] = await Promise.all([
    read<Address[]>(c, "members"), read<bigint>(c, "share"), read<number>(c, "size"), read<bigint>(c, "maxDiscount"), read<bigint>(c, "currentRound"),
  ]);
  if (share < DUST_SHARE && !opts.practice) {
    sayOnce(log, `dust:${c}`, `· agent: no bids in ${where}: share ${formatUnits(share, 6)} tUSD8 is below the ${formatUnits(DUST_SHARE, 6)} floor`);
    return placed;
  }
  const pot = share * BigInt(size);
  const step = pot / 100n > 0n ? pot / 100n : 1n;
  const agents = ourAgents(agent.address);
  const eoa = eoaExecutor(agent, log);
  const key = `${c.toLowerCase()}:${r}`;

  for (;;) {
    if ((roundBids.get(key) ?? 0) >= MAX_BIDS_PER_ROUND) {
      sayOnce(log, `round:${key}`, `· agent: ${MAX_BIDS_PER_ROUND} bids already in ${where} round ${r}; no more this round`);
      return placed;
    }
    const now = (await publicClient.getBlock()).timestamp;
    const rd = await read<Round>(c, "getRound", [r]);
    if (rd.closed || now > rd.bidEnd) return placed;
    const bid = nextProxyBid(await liveMandates(c, members, agents, now, circleMax), rd, step);
    if (!bid) return placed;
    const submit = await pickExecutor(bid.agent, eoa, agent.address);
    if (!submit) return placed; // the mandate names an agent we hold no key for
    const viaAccount = bid.agent.toLowerCase() !== agent.address.toLowerCase();
    const acctTimes = accountSent.get(c.toLowerCase()) ?? [];
    if (viaAccount && inLastHour(acctTimes) >= ACCOUNT_MAX_OPS_PER_CIRCLE_HOUR) {
      sayOnce(log, `acct:${key}`, `· agent: ${ACCOUNT_MAX_OPS_PER_CIRCLE_HOUR} Steward ops for ${where} in the last hour; waiting`);
      return placed;
    }
    if (!viaAccount && inLastHour(eoaSent) >= EOA_MAX_BIDS_PER_HOUR) {
      sayOnce(log, `eoa:${key}`, `· agent: ${EOA_MAX_BIDS_PER_HOUR} bids from the agent key in the last hour; waiting`);
      return placed;
    }
    const why = `proxy bid, cap ${formatUnits(bid.cap, 6)}`;
    const res = await submit(c, bid.m, bid.next, why);
    if (!res.hash) {
      log(`· agent: ${res.via} bid ${formatUnits(bid.next, 6)} for ${nameOf(bid.m)} in ${where} refused before sending (${res.revertReason})`);
      return placed;
    }
    roundBids.set(key, (roundBids.get(key) ?? 0) + 1);
    if (roundBids.size > 1000) roundBids.delete(roundBids.keys().next().value as string);
    if (viaAccount) accountSent.set(c.toLowerCase(), [...acctTimes, Date.now()]);
    else eoaSent.push(Date.now());
    const ok = res.status === "success";
    log(`${ok ? "✓" : "✗"} agent (${res.via}): bid ${formatUnits(bid.next, 6)} for ${nameOf(bid.m)} in ${where} round ${r} (cap ${formatUnits(bid.cap, 6)})  ${explorerTx(res.hash)}`);
    placed.push({
      circle: c, round: r.toString(), member: bid.m, memberName: nameOf(bid.m), discount: bid.next.toString(), cap: bid.cap.toString(),
      hash: res.hash, block: res.block ?? "", status: ok ? "success" : "reverted", via: res.via, agent: bid.agent,
    });
    if (!ok) return placed;
  }
}
