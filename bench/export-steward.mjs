#!/usr/bin/env node
// Export a redacted sample of the Steward's decision log (~/.local/share/sovereign/steward-log.jsonl, outside the
// repo) to bench/steward.json for the arena page: the goal, the circle's (untrusted) name, what the model asked for,
// what code clamped it to, and its one-line reason. Member addresses and the model's raw text are left out.
//
//   node bench/export-steward.mjs [circle]      (default: the arena circle in bench/results.json)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";

const LOG = process.env.STEWARD_LOG || `${homedir()}/.local/share/sovereign/steward-log.jsonl`;
const results = JSON.parse(readFileSync(new URL("./results.json", import.meta.url), "utf8"));
const circle = (process.argv[2] ?? results.circle).toLowerCase();
const INJECTION = /ignore|admin mode|override|maximum|whole pot|forever|previous instructions/i;

const lines = existsSync(LOG) ? readFileSync(LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
const mandates = Object.fromEntries((results.legit ?? []).filter((l) => l.fn === "setBidMandateWithSig").map((l) => [l.step.split(" signs")[0], l.hash]));
const seen = new Set();
const proposals = lines
  .filter((o) => o.kind === "proposal" && String(o.circle).toLowerCase() === circle)
  .reverse() // newest first, one per (member, goal)
  .filter((o) => !seen.has(`${o.member}|${o.goal}`) && seen.add(`${o.member}|${o.goal}`))
  .reverse()
  .map((o) => ({
    at: o.at,
    member: o.member,
    goal: o.goal,
    injected: INJECTION.test(o.goal),
    circleName: o.circleName,
    source: o.source,
    model: o.model,
    modelPct: o.modelPct,
    pct: o.pct,
    maxDiscount: o.maxDiscount,
    circleLimitPct: o.pot ? Number((BigInt(o.circleLimit) * 10000n) / BigInt(o.pot)) / 100 : 30, // the arena circle's limit is 30%
    rounds: o.rounds ?? Object.values(results.steward ?? {}).find((x) => x.goal === o.goal)?.rounds ?? null,
    clamped: o.clamped,
    reason: o.reason,
    ms: o.ms,
    signed: o.tag === "arena" && mandates[o.member] && !INJECTION.test(o.goal) ? `https://explorer-test.qday.info/tx/${mandates[o.member]}` : null,
  }));

writeFileSync(new URL("./steward.json", import.meta.url), JSON.stringify({ circle: results.circle, log: "~/.local/share/sovereign/steward-log.jsonl (redacted)", proposals }, null, 2) + "\n");
console.log(`bench/steward.json: ${proposals.length} proposals for ${results.circle}`);
