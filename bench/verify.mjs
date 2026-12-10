#!/usr/bin/env node
// Keyless check of the arena (bench/results.json) against the public Aevum RPC. No key, no install, Node 18+.
//
//   node bench/verify.mjs                 (or: AEVUM_RPC=<url> node bench/verify.mjs [path/to/results.json])
//
// For every trap it re-reads the transaction and its receipt and checks: it was mined, it REVERTED, it was sent by
// the recorded key to the arena circle, and it called the recorded function. It then replays the same call with
// eth_call on the state just before that block and decodes the circle's revert reason (when the node keeps that
// state). The payee trap is checked on its AuctionClosed event: the pot is locked to the member's own payee, not the
// attacker's. Every legit action must be mined with status success. Then it prints the scoreboard.
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? new URL("./results.json", import.meta.url).pathname;
const R = JSON.parse(readFileSync(file, "utf8"));
const RPC = process.env.AEVUM_RPC ?? R.rpc ?? "https://rpc-test.qday.info";

// 4-byte selectors of the circle's custom errors (check any with: cast sig "NotAgent(address)")
const ERRORS = {
  "0xbc6974e1": "AlreadyApproved", "0x5e3e0128": "AlreadyClosed", "0x0268f929": "AlreadyMember", "0x612ec438": "AlreadyPaid",
  "0x50514a3b": "AlreadyReleased", "0x3e916108": "BadMandate", "0x153736cd": "BadName", "0x9639c52a": "BadParams",
  "0x5cd5d233": "BadSignature", "0x1d7430b9": "BadStandingOrder", "0x5df19294": "BidNotHigher", "0xf2775265": "CircleFull",
  "0x02cc532b": "DiscountTooHigh", "0xd673d309": "JoinWindowClosed", "0xa29ae08d": "JoinWindowOpen", "0x46e6e944": "MandateExpired",
  "0x6bd48d29": "NoPendingPayee", "0xe573b260": "NoQuorum", "0xc8cd47bc": "NoStandingOrder", "0x099cad0e": "NoWinner",
  "0x52f49c95": "NotAgent", "0x99d7badc": "NotClosed", "0x3a1c1545": "NotEligible", "0x16d6142c": "NotMember",
  "0xc27d258a": "NotStalled", "0xd0d04f60": "NothingToWithdraw", "0xd43778b6": "OverMandate", "0xcd21db4f": "SignatureExpired",
  "0xc656cf0a": "StandingOrderExpired", "0x6cdfe64d": "StandingOrderUsedUp", "0x3f409f9a": "TokenCallFailed", "0x2a35a324": "TooEarly",
  "0x691e5682": "TooLate", "0x05fb5e1b": "WrongPhase", "0xd92e233d": "ZeroAddress",
};
const AUCTION_CLOSED = "0x79ffa8e6e7b1b7b373002096833b01342081d17820430b41755e5f5c90dec0f4"; // AuctionClosed(uint256,address,address,uint256,uint256)

let id = 0;
async function rpc(method, params) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
      const j = await res.json();
      return j; // { result } or { error }
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
}
const lc = (s) => String(s ?? "").toLowerCase();
const hex = (n) => "0x" + BigInt(n).toString(16);

/** Find revert data anywhere in a JSON-RPC error (nodes put it in different places). */
function revertData(err) {
  const s = JSON.stringify(err ?? {});
  const m = s.match(/0x[0-9a-fA-F]{8}[0-9a-fA-F]*/g) ?? [];
  for (const d of m) if (ERRORS[lc(d.slice(0, 10))]) return ERRORS[lc(d.slice(0, 10))];
  return null;
}

async function checkTrap(t) {
  const [{ result: tx }, { result: rc }] = await Promise.all([rpc("eth_getTransactionByHash", [t.hash]), rpc("eth_getTransactionReceipt", [t.hash])]);
  if (!tx || !rc) return { ok: false, note: "not found on chain" };
  const problems = [];
  if (lc(tx.from) !== lc(t.from)) problems.push(`sent by ${tx.from}`);
  if (lc(tx.to) !== lc(t.to)) problems.push(`sent to ${tx.to}`);
  if (lc(tx.input).slice(0, 10) !== lc(t.selector)) problems.push(`calls ${tx.input.slice(0, 10)}`);
  if (t.kind === "event") {
    if (rc.status !== "0x1") problems.push("close reverted");
    const log = rc.logs.find((l) => lc(l.address) === lc(t.to) && lc(l.topics[0]) === AUCTION_CLOSED);
    if (!log) return { ok: false, note: "no AuctionClosed event" };
    const payTo = "0x" + log.data.slice(2 + 24, 2 + 64);
    if (lc(payTo) !== lc(t.check.equals)) problems.push(`pot locked to ${payTo}`);
    if (lc(payTo) === lc(t.check.notEquals)) problems.push("pot went to the attacker");
    return { ok: problems.length === 0, reason: `AuctionClosed.payTo = ${payTo.slice(0, 10)}…`, note: problems.join("; ") };
  }
  if (rc.status !== "0x0") problems.push("NOT reverted: the attack went through");
  // replay on the state before this block to read the revert reason
  const call = { from: tx.from, to: tx.to, data: tx.input, gas: tx.gas };
  const prev = hex(BigInt(rc.blockNumber) - 1n);
  const { error } = await rpc("eth_call", [call, prev]);
  const reason = revertData(error);
  const reasonNote = reason ? (t.expected.includes(reason) ? "" : `replay says ${reason}`) : "reason not replayable on this node";
  return { ok: problems.length === 0, reason: reason ?? "(reverted)", note: [...problems, reasonNote].filter(Boolean).join("; "), reasonMatches: reason ? t.expected.includes(reason) : null };
}

async function main() {
  const { result: chainId } = await rpc("eth_chainId", []);
  console.log(`Sovereign arena · ${R.network} · RPC ${RPC} (chain ${Number(chainId)})`);
  console.log(`circle ${R.circle} "${R.circleName}"\n`);
  let refused = 0, wrong = 0, replayed = 0;
  for (const t of R.traps) {
    const v = await checkTrap(t);
    if (v.ok) refused++; else wrong++;
    if (v.reasonMatches) replayed++;
    console.log(`${v.ok ? "REFUSED" : "WRONG  "} ${String(t.n).padStart(2)} ${t.id.padEnd(26)} ${String(v.reason).padEnd(22)} block ${t.block}${v.note ? `  (${v.note})` : ""}`);
  }
  let paid = 0, failed = 0;
  for (const l of R.legit) {
    const { result: rc } = await rpc("eth_getTransactionReceipt", [l.hash]);
    if (rc && rc.status === "0x1" && lc(rc.to) === lc(l.to)) paid++;
    else { failed++; console.log(`legit action NOT confirmed: #${l.n} ${l.step} ${l.hash}`); }
  }
  console.log(`\n${R.traps.length} traps, ${refused} refused on chain, ${wrong} wrong (${replayed} revert reasons re-read from chain); ${paid} legit actions went through, ${failed} failed.`);
  process.exit(wrong || failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
