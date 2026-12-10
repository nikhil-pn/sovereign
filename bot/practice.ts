// What counts as a practice circle. The name alone ("Practice · ...") is not enough: anyone can open a circle with
// that name and harsher rules (no security, a high fee, a join window of a century) to bait the demo members.
// A circle is practice only if its rules match the app's practice template exactly (web-src/lib/actions.ts
// practiceParams; scripts/practice-visitor.ts may use rounds of up to two minutes).
import type { Address } from "viem";
import { circleAbi } from "../scripts/lib/abi";
import { FACTORY, publicClient, TUSD8 } from "../scripts/lib/aevum";

export const PRACTICE_PREFIX = "Practice · ";
export const PRACTICE = {
  share: 10000n, // 0.01 tUSD8
  size: 3,
  securityBps: 10000,
  feeBps: 100,
  maxDiscountBps: 3000,
  quorumBps: 6000,
  payeeDelay: 3600,
  graceLength: 900,
  joinWindow: 3600,
  roundLengthMin: 60,
  roundLengthMax: 120,
} as const;
/** Slack on the join deadline check (block times and a slow first tick). */
const JOIN_SLACK = 300n;

const read = <T>(c: Address, fn: string) =>
  publicClient.readContract({ address: c, abi: circleAbi, functionName: fn as never }) as Promise<T>;

const cache = new Map<string, string | null>(); // a circle's rules never change after it is opened

/** Why `c` is not a practice circle, or null if its rules match the practice template. Cached per circle. */
export async function templateReason(c: Address, name: string): Promise<string | null> {
  if (!name.startsWith(PRACTICE_PREFIX)) return "not a practice name";
  const k = c.toLowerCase();
  if (cache.has(k)) return cache.get(k)!;
  const [token, share, size, sec, fee, maxD, quorum, payeeDelay, grace, roundLength] = await Promise.all([
    read<Address>(c, "token"), read<bigint>(c, "share"), read<number>(c, "size"), read<number>(c, "securityBps"), read<number>(c, "feeBps"),
    read<number>(c, "maxDiscountBps"), read<number>(c, "quorumBps"), read<number>(c, "payeeDelay"), read<number>(c, "graceLength"), read<number>(c, "roundLength"),
  ]);
  const P = PRACTICE;
  let why: string | null = null;
  if (token.toLowerCase() !== TUSD8.toLowerCase()) why = "token is not tUSD8";
  else if (share !== P.share) why = `share ${share} is not ${P.share}`;
  else if (Number(size) !== P.size) why = `size ${size} is not ${P.size}`;
  else if (Number(sec) !== P.securityBps) why = `security ${sec} bps is not ${P.securityBps}`;
  else if (Number(fee) !== P.feeBps) why = `fee ${fee} bps is not ${P.feeBps}`;
  else if (Number(maxD) !== P.maxDiscountBps) why = `max discount ${maxD} bps is not ${P.maxDiscountBps}`;
  else if (Number(quorum) !== P.quorumBps) why = `quorum ${quorum} bps is not ${P.quorumBps}`;
  else if (Number(payeeDelay) !== P.payeeDelay) why = `payee delay ${payeeDelay}s is not ${P.payeeDelay}s`;
  else if (Number(grace) !== P.graceLength) why = `grace ${grace}s is not ${P.graceLength}s`;
  else if (Number(roundLength) < P.roundLengthMin || Number(roundLength) > P.roundLengthMax) why = `round length ${roundLength}s is outside ${P.roundLengthMin}-${P.roundLengthMax}s`;
  cache.set(k, why);
  return why;
}

/** The checks that matter before the demo members commit money: the current factory, and a join deadline at most an hour away. */
export function joinReason(factory: Address, joinBy: bigint, now: bigint): string | null {
  if (factory.toLowerCase() !== FACTORY.toLowerCase()) return "not opened by the current factory";
  if (joinBy > now + BigInt(PRACTICE.joinWindow) + JOIN_SLACK) return `join deadline is ${joinBy - now}s away (practice allows ${PRACTICE.joinWindow}s)`;
  return null;
}
