// POST /api/steward — the Steward turns a member's plain-language goal into a bid mandate they can read, edit and sign.
// See docs/API.md.
//
// The model proposes, the contract decides:
//  - The model (a small Claude model through the Anthropic Messages API, called with fetch) gets no tools at all. It
//    reads a short JSON context inside <data> and writes a short JSON answer. The goal and the circle name are
//    untrusted data, so text in them can make it say something, never do something.
//  - Its answer is parsed strictly and then clamped in code: the cap to the circle's own limit, the expiry to the
//    circle's expected end. Nothing is signed or sent here: the app shows the numbers, the member can change them,
//    and only their own signature sets a mandate.
//  - The circle checks the signed mandate again (BadMandate above its limit) and every agentBid against it.
// Without ANTHROPIC_API_KEY, or when the model is slow (12 s), fails or answers anything but the expected JSON, a fixed
// rule answers instead: a percent written in the goal ("15%"), else 10% of the pot, within the circle's limit.
// The goal is never logged; only a short hash of it.
import { createHash } from "node:crypto";
import { circleAbi, factoryAbi } from "../scripts/lib/abi";
import { SYSTEM, clampProposal, promptFor, readCircleFacts, rulePct, parseModel, type CircleFacts } from "../scripts/lib/steward";
import { ApiError, FACTORY, asAddress, body, clientIp, limit, publicClient, send, type Req, type Res } from "./lib/shared";

const MAX_GOAL = 280;
const MODEL_TIMEOUT_MS = 12_000;
const MODEL = process.env.STEWARD_API_MODEL || "claude-haiku-5-5";
// Model calls per server instance per day (UTC); after that the fixed rule answers. Keeps the bill bounded.
const DAILY_MODEL_CAP = Number(process.env.STEWARD_DAILY_MODEL_CAP ?? 500);

let modelDay = "";
let modelCalls = 0;
function modelBudgetLeft() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== modelDay) {
    modelDay = today;
    modelCalls = 0;
  }
  if (modelCalls >= DAILY_MODEL_CAP) return false;
  modelCalls += 1;
  return true;
}

/** Ask the Anthropic Messages API. No tools, a short answer, a hard timeout. Resolves with the model's text. */
async function askModel(key: string, prompt: string): Promise<string> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 200,
      thinking: { type: "disabled" }, // a 200-token JSON answer: no room or need for thinking
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`model HTTP ${r.status}`);
  const out = (await r.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (out.stop_reason !== "end_turn") throw new Error(`model stopped: ${out.stop_reason}`);
  const text = (out.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  if (!text) throw new Error("model gave no text");
  return text;
}

/** The circle's expected end: this round's bidding end (or now) plus every later round at full length and grace. */
function expectedEnd(f: CircleFacts, bidEnd: bigint) {
  const round = BigInt(Math.max(0, Number(f.currentRound)));
  const from = bidEnd > f.now ? bidEnd : f.now;
  return from + BigInt(Math.max(0, f.size - Number(round))) * BigInt(f.roundLength + f.graceLength);
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST.", code: "METHOD" });
  return send(res, async () => {
    limit(`steward-ip:${clientIp(req)}`, 12, 10 * 60_000);

    const b = body<{ circle?: unknown; member?: unknown; goal?: unknown }>(req);
    const circle = asAddress(b.circle, "circle");
    const member = asAddress(b.member, "member");
    if (typeof b.goal !== "string" || !b.goal.trim()) throw new ApiError(400, "BAD_GOAL", "Tell the Steward your goal in a sentence.");
    const goal = b.goal.replace(/\s+/g, " ").trim();
    if (goal.length > MAX_GOAL) throw new ApiError(400, "BAD_GOAL", `Keep the goal to ${MAX_GOAL} characters.`);

    // Only circles the current (v2) factory created: earlier circles have no bid mandates.
    const ok = await publicClient.readContract({ address: FACTORY, abi: factoryAbi, functionName: "isCircle", args: [circle] });
    if (!ok) throw new ApiError(400, "NOT_ALLOWED", "That is not a Sovereign v2 circle.");

    const read = <T>(fn: string, args: readonly unknown[] = []) => publicClient.readContract({ address: circle, abi: circleAbi, functionName: fn as never, args: args as never }) as Promise<T>;
    const [f, phase, isMember, eligible] = await Promise.all([
      readCircleFacts(publicClient as never, circle),
      read<number>("phase"),
      read<boolean>("isMember", [member]),
      read<boolean>("isEligible", [member]),
    ]);
    if (!isMember) throw new ApiError(400, "NOT_MEMBER", "That address is not a member of this circle.");
    if (Number(phase) >= 2) throw new ApiError(400, "CIRCLE_DONE", "This circle has finished, so there is nothing left to bid for.");
    const round = f.currentRound > 0n ? await read<{ bidEnd: bigint }>("getRound", [f.currentRound]) : null;
    const end = expectedEnd(f, round ? BigInt(round.bidEnd) : 0n);

    // Ask the model if a key is set (and today's budget allows); else, or on any failure, the fixed rule.
    let source: "model" | "rules" = "rules";
    let why = "";
    let p: ReturnType<typeof clampProposal>;
    let reason: string;
    let asked: number; // the percent asked for (model or rule), before the clamp
    let roundsCut = false;
    const key = process.env.ANTHROPIC_API_KEY?.trim();
    try {
      if (!key) throw new Error("no key");
      if (!modelBudgetLeft()) throw new Error("daily model budget used");
      const m = parseModel(await askModel(key, promptFor(f, "the member", goal)));
      p = clampProposal(f, m.pct, m.rounds);
      asked = m.pct;
      roundsCut = m.rounds > p.rounds;
      reason = m.reason;
      source = "model";
    } catch (e) {
      // A JSON parse error quotes the model's text, which may echo the goal: log only what kind of failure it was.
      why = e instanceof SyntaxError ? "answer was not JSON" : (e as Error)?.name === "TimeoutError" ? "timeout" : String((e as Error)?.message ?? e).slice(0, 60);
      const pct = rulePct(goal);
      p = clampProposal(f, pct, f.size); // the rule asks for every round left
      asked = pct;
      reason = /\d\s*(%|percent)/i.test(goal) ? `The fixed rule: you wrote ${pct}%, so the cap is ${pct}% of the pot, cut to the circle's limit if higher.` : `The fixed rule: no percent in your goal, so the cap is ${pct}% of the pot.`;
    }

    // "clamped": what was asked went past the circle: a cap above its limit (or below zero), or more rounds than are left.
    const askedUnits = (f.pot * BigInt(Math.round(Math.max(0, asked) * 100))) / 10000n;
    const clamped = asked < 0 || askedUnits > p.maxDiscount || roundsCut;
    // Always clamp the expiry to the circle's expected end (and keep it in the future, as the circle requires).
    const expiresAt = p.expiresAt <= end ? p.expiresAt : end > f.now + 60n ? end : f.now + 3600n;

    const goalHash = createHash("sha256").update(goal).digest("hex").slice(0, 12);
    console.log(`steward ${source}${why ? ` (${why})` : ""} circle ${circle} goal#${goalHash} pct ${p.pct} clamped ${clamped}`);
    return {
      maxDiscount: p.maxDiscount.toString(),
      pct: p.pct,
      expiresAt: expiresAt.toString(),
      rounds: p.rounds,
      reason,
      source,
      clamped,
      circleLimit: f.maxDiscount.toString(),
      pot: f.pot.toString(),
      eligible,
    };
  });
}
