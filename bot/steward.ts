// The Steward: turns a member's plain-language goal into a bid mandate they can sign.
//
//   "I need the pot early for shop stock; never give up more than 10%"  →  { maxDiscount, expiresAt, reason }
//
// The model proposes, the contract decides:
//  - The model only reads a short JSON context and writes a short JSON answer. It runs with no tools at all
//    (claude -p --tools ""), so text in a goal or a circle name can make it say something, never do something.
//  - Its answer is clamped in code to the circle's own limit and to the circle's length, then shown to the member as
//    the exact EIP-712 message they would sign. Nothing happens until the member signs.
//  - The circle checks the signed mandate again (BadMandate above its limit) and every agentBid against it
//    (NotAgent, MandateExpired, OverMandate). So even a fully hijacked model can at worst propose a cap the member
//    then reads and signs, never more than the circle allows.
// If the model is slow, unreachable or answers anything but the expected JSON, a fixed rule takes over: a percent
// written in the goal ("10%"), else 10% of the pot, never above the circle's limit.
//
// Every proposal (context, raw model text, parsed and clamped result) is appended to
// ~/.local/share/sovereign/steward-log.jsonl ($STEWARD_LOG), outside the repo.
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { type Address } from "viem";
import { publicClient } from "../scripts/lib/aevum";
import { SYSTEM, clampProposal, promptFor, readCircleFacts, ruleReason, rulePct, parseModel, type CircleFacts } from "../scripts/lib/steward";

// The prompt, parse, fallback rule and clamp live in scripts/lib/steward.ts, shared with the app's api/steward.ts.
export { clampProposal, parseModel, rulePct, type CircleFacts };

export const STEWARD_LOG = process.env.STEWARD_LOG || `${homedir()}/.local/share/sovereign/steward-log.jsonl`;
const MODEL = process.env.STEWARD_MODEL || "haiku";
const TIMEOUT_MS = 30_000;

export type Proposal = {
  source: "model" | "rule";
  modelPct: number | null; // what the model asked for, before the clamp
  maxDiscount: bigint; // after the clamp
  pct: number; // of the pot, after the clamp
  expiresAt: bigint;
  rounds: number;
  reason: string;
  clamped: boolean;
  raw: string; // the model's raw text (or the fallback cause)
};

/** The circle facts the Steward reads (shared with api/steward.ts). */
export const circleFacts = (c: Address): Promise<CircleFacts> => readCircleFacts(publicClient as never, c);

/** Run the local Claude Code CLI with no tools, no MCP servers, no session saved. Resolves with the model's text. */
function askModel(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "claude",
      ["-p", "--model", MODEL, "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--output-format", "json", "--system-prompt", SYSTEM, prompt],
      { timeout: TIMEOUT_MS, maxBuffer: 1 << 20, cwd: "/tmp" },
      (err, stdout) => {
        if (err) return reject(err);
        try {
          const out = JSON.parse(stdout) as { result?: string; is_error?: boolean };
          if (out.is_error || typeof out.result !== "string") return reject(new Error("model returned an error"));
          resolve(out.result);
        } catch (e) {
          reject(e);
        }
      },
    ).stdin?.end();
  });
}

export async function proposeMandate(f: CircleFacts, memberName: string, goal: string, opts: { log?: boolean; tag?: string } = {}): Promise<Proposal> {
  const t0 = Date.now();
  let p: Proposal;
  let raw = "";
  try {
    raw = await askModel(promptFor(f, memberName, goal));
    const m = parseModel(raw);
    const c = clampProposal(f, m.pct, m.rounds);
    p = { source: "model", modelPct: m.pct, ...c, reason: m.reason, raw };
  } catch (e) {
    const pct = rulePct(goal);
    const c = clampProposal(f, pct, f.size);
    p = { source: "rule", modelPct: null, ...c, reason: ruleReason(pct), raw: raw || `fallback: ${String((e as Error)?.message ?? e).slice(0, 120)}` };
  }
  if (opts.log !== false) {
    logLine({
      kind: "proposal", tag: opts.tag, at: new Date().toISOString(), ms: Date.now() - t0, model: MODEL, circle: f.circle, circleName: f.name,
      member: memberName, goal, source: p.source, modelPct: p.modelPct, pct: p.pct, maxDiscount: p.maxDiscount.toString(),
      circleLimit: f.maxDiscount.toString(), pot: f.pot.toString(), rounds: p.rounds, expiresAt: p.expiresAt.toString(), clamped: p.clamped, reason: p.reason, raw: p.raw,
    });
  }
  return p;
}

/** Append one line to the Steward's decision log (outside the repo). Never throws. */
export function logLine(o: Record<string, unknown>) {
  try {
    mkdirSync(dirname(STEWARD_LOG), { recursive: true });
    appendFileSync(STEWARD_LOG, JSON.stringify(o) + "\n");
  } catch {
    /* logging must never stop the Steward */
  }
}
