// Agent proof: a whole live 3-member v2 circle where members never send a transaction and two of them hand
// Sovereign's bidding agent a mandate. Every transaction is sent either by the relayer, through the real relayer
// code (api/relay.ts, called in-process), or by the bidding agent (agentBid, bot/agent.ts). Refusals are proven by
// simulation (the revert reason is recorded), never by sending a failing transaction.
//
//   Ah Ming opens the circle; Ah Ming, Kitty and Wing join by signature.
//   Ah Ming gives the agent a mandate capped at 0.0015 tUSD8, Kitty one capped at 0.003.
//   Round 1: the agent proxy-bids for both, step by step, until Ah Ming's cap is reached: Kitty wins.
//   Round 2: Wing has not paid yet, so the circle refuses his bid (NotEligible), and Kitty (a past winner) too.
//            Kitty skips the round: her held security pays her share. The agent bids for Ah Ming; then Ah Ming
//            revokes his mandate with a signature and the agent is refused (NotAgent). Ah Ming wins.
//   Round 3: nobody bids; Wing, the only eligible member left, takes the pot. Everyone is paid out.
//
//   systemctl --user stop sovereign-secretary      # the bot would otherwise tend this circle with its own keys
//   npx tsx scripts/agent-proof.ts [roundSeconds=150]
//   systemctl --user start sovereign-secretary
//
// Writes docs/proof/agent-circle-<date>.json (or $PROOF_DIR). Testnet only; costs a little test gas.
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { BaseError, ContractFunctionRevertedError, decodeEventLog, formatEther, formatUnits, type Address, type Hex } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import relay from "../api/relay";
import { runAgent, type AgentBidRecord } from "../bot/agent";
import { circleAbi, factoryAbi } from "./lib/abi";
import { AGENT, FACTORY, TUSD8, aevum, explorerAddr, explorerTx, publicClient, tusd8Abi } from "./lib/aevum";
import { loadKeys, proofDir } from "./lib/keys";
import { actionTypes, circleDomain, payNonce, receiveTypes, tusd8Domain, vrs } from "./lib/sign";

const ROUND = Number(process.argv[2] ?? 150);
const SHARE = 10_000n; // 0.01 tUSD8
const CAPS = { ahming: 1_500n, kitty: 3_000n }; // 0.0015 and 0.003 tUSD8; the circle's limit is 30% of 0.03 = 0.009

const keys = loadKeys();
process.env.RELAYER_PRIVATE_KEY ||= keys.relayer.privateKey; // the in-process relayer uses the real relayer key
const relayerAddr = keys.relayer.address;
const agent = privateKeyToAccount(keys.agent.privateKey as Hex);
if (agent.address !== AGENT) throw new Error(`agent key ${agent.address} is not the deployed agent ${AGENT}`);
type P = { key: string; name: string; acct: PrivateKeyAccount };
const P = {
  ahming: { key: "ahming", name: "Ah Ming", acct: privateKeyToAccount(keys.ahming.privateKey as Hex) },
  kitty: { key: "kitty", name: "Kitty", acct: privateKeyToAccount(keys.kitty.privateKey as Hex) },
  wing: { key: "wing", name: "Wing", acct: privateKeyToAccount(keys.wing.privateKey as Hex) },
} satisfies Record<string, P>;
const people: P[] = [P.ahming, P.kitty, P.wing];
const nameOf = (a: Address) => people.find((p) => p.acct.address.toLowerCase() === a.toLowerCase())?.name ?? a;
const who = (a: Address) => (a.toLowerCase() === relayerAddr.toLowerCase() ? "relayer" : a.toLowerCase() === agent.address.toLowerCase() ? "agent" : nameOf(a));
const fmt = (u: bigint) => `${formatUnits(u, 6)} tUSD8`;
const now = async () => (await publicClient.getBlock()).timestamp;
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
const LOCAL = /127\.0\.0\.1|localhost/.test(aevum.rpcUrls.default.http[0]);

type TxRow = { n: number; round: number; step: string; fn: string; sender: string; from: Address; hash: Hex; block: string; status: string; gasUsed: string; explorer: string };
type Refusal = { round: number; what: string; fn: string; caller: string; args: unknown; revert: string; revertArgs: unknown };
const txs: TxRow[] = [];
const refusals: Refusal[] = [];
let round = 0;
let circle: Address = "0x0000000000000000000000000000000000000000";
const str = (x: unknown): unknown =>
  typeof x === "bigint" ? x.toString() : Array.isArray(x) ? x.map(str) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, str(v)])) : x;

const read = <T>(fn: string, args: readonly unknown[] = []) =>
  publicClient.readContract({ address: circle, abi: circleAbi, functionName: fn as never, args: args as never }) as Promise<T>;

async function record(step: string, fn: string, hash: Hex) {
  const rc = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
  const row: TxRow = {
    n: txs.length + 1, round, step, fn, sender: who(rc.from), from: rc.from, hash, block: rc.blockNumber.toString(),
    status: rc.status, gasUsed: rc.gasUsed.toString(), explorer: explorerTx(hash),
  };
  txs.push(row);
  console.log(`${String(row.n).padStart(2)} ${rc.status === "success" ? "✓" : "✗"} [${row.sender}] ${step}  ${explorerTx(hash)}`);
  if (rc.status !== "success") throw new Error(`${step} reverted on chain: ${hash}`);
  return rc;
}

/** Send through the real relayer handler, exactly as the app does. */
let ipn = 0;
async function relayed(step: string, fn: string, args: unknown[], target: Address = circle) {
  let status = 0;
  let out: { hash?: Hex; error?: string; code?: string } = {};
  await relay(
    { method: "POST", body: JSON.stringify(str({ target, fn, args })), headers: { "x-vercel-forwarded-for": `10.44.5.${++ipn}` } },
    { status(c) { status = c; return this; }, json(b) { out = b as typeof out; }, setHeader() {} },
  );
  if (status !== 200 || !out.hash) throw new Error(`relayer refused ${fn}: ${status} ${out.code} ${out.error}`);
  return record(step, fn, out.hash);
}

/** Prove a refusal: simulate the call and record the circle's revert reason. Nothing is sent. */
async function refused(what: string, caller: Address, fn: string, args: readonly unknown[], expect: string) {
  try {
    await publicClient.simulateContract({ account: caller, address: circle, abi: circleAbi, functionName: fn as never, args: args as never });
  } catch (e) {
    const rev = e instanceof BaseError ? (e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null) : null;
    const name = rev?.data?.errorName ?? "(unknown)";
    refusals.push({ round, what, fn, caller: who(caller), args: str(args), revert: name, revertArgs: str(rev?.data?.args ?? []) });
    console.log(`   ✗ refused (simulated): ${what} → ${name}`);
    if (name !== expect) throw new Error(`expected ${expect}, got ${name}`);
    return;
  }
  throw new Error(`expected a refusal (${expect}) but the call would succeed: ${what}`);
}

const sigDeadline = async () => (await now()) + 1800n;
const memberNonce = (p: P) => read<bigint>("nonces", [p.acct.address]);

async function join(p: P) {
  const validBefore = await sigDeadline();
  const nonce = await read<Hex>("joinNonce", [p.acct.address, p.acct.address, p.name]);
  const sig = await p.acct.signTypedData({
    domain: tusd8Domain(), types: receiveTypes, primaryType: "ReceiveWithAuthorization",
    message: { from: p.acct.address, to: circle, value: SHARE, validAfter: 0n, validBefore, nonce },
  });
  await relayed(`${p.name} joins by signature (pledge = round 1 share)`, "joinWithAuthorization", [p.acct.address, p.name, p.acct.address, { validAfter: 0n, validBefore, ...vrs(sig) }]);
}

async function signMandate(p: P, maxDiscount: bigint, expiresAt: bigint) {
  const deadline = await sigDeadline();
  const nonce = await memberNonce(p);
  const sig = await p.acct.signTypedData({
    domain: circleDomain(circle), types: actionTypes, primaryType: "BidMandate",
    message: { member: p.acct.address, agent: agent.address, maxDiscount, expiresAt, nonce, deadline },
  });
  return { terms: { agent: agent.address, maxDiscount, expiresAt }, deadline, sig };
}

async function pay(p: P) {
  const validBefore = await sigDeadline();
  const r = await read<bigint>("currentRound");
  const sig = await p.acct.signTypedData({
    domain: tusd8Domain(), types: receiveTypes, primaryType: "ReceiveWithAuthorization",
    message: { from: p.acct.address, to: circle, value: SHARE, validAfter: 0n, validBefore, nonce: payNonce(circle, p.acct.address, r) },
  });
  await relayed(`${p.name} pays round ${r} by signature`, "payWithAuthorization", [p.acct.address, { validAfter: 0n, validBefore, ...vrs(sig) }]);
}

async function signBid(p: P, discount: bigint) {
  const deadline = await sigDeadline();
  const sig = await p.acct.signTypedData({
    domain: circleDomain(circle), types: actionTypes, primaryType: "Bid",
    message: { member: p.acct.address, round: await read<bigint>("currentRound"), discount, nonce: await memberNonce(p), deadline },
  });
  return [p.acct.address, discount, deadline, sig] as const;
}

const agentBids: AgentBidRecord[] = [];
async function agentTurn() {
  const placed = await runAgent(circle, agent, { log: () => {}, nameOf, label: "the proof circle" });
  for (const b of placed) {
    agentBids.push(b);
    await record(`agent bids ${fmt(BigInt(b.discount))} for ${b.memberName} (cap ${fmt(BigInt(b.cap))})`, "agentBid", b.hash);
  }
  return placed;
}

async function finishRound(approvers: P[]) {
  const r = await read<bigint>("currentRound");
  const rd = await read<{ bidEnd: bigint }>("getRound", [r]);
  for (let t = await now(); t <= rd.bidEnd; t = await now()) {
    const wait = Number(rd.bidEnd - t) + 2;
    console.log(`   …bidding for round ${r} ends in ${wait}s`);
    if (LOCAL) {
      // a local fork only mines on demand: move its clock instead of waiting
      await publicClient.request({ method: "evm_increaseTime" as never, params: [wait] as never });
      await publicClient.request({ method: "evm_mine" as never, params: [] as never });
      continue;
    }
    await sleep(Math.min(wait, 30));
  }
  await relayed(`close round ${r} (anyone may; the rules pick the winner)`, "closeAuction", []);
  const closed = await read<{ winner: Address; discount: bigint; payTo: Address }>("getRound", [r]);
  console.log(`   round ${r}: winner ${nameOf(closed.winner)} at a discount of ${fmt(closed.discount)}, paid to locked payee ${closed.payTo}`);
  for (const p of approvers) {
    const deadline = await sigDeadline();
    const sig = await p.acct.signTypedData({
      domain: circleDomain(circle), types: actionTypes, primaryType: "ApproveRelease",
      message: { member: p.acct.address, round: r, nonce: await memberNonce(p), deadline },
    });
    await relayed(`${p.name} approves the round ${r} release by signature`, "approveReleaseWithSig", [p.acct.address, deadline, sig]);
  }
  await relayed(`release round ${r} to ${nameOf(closed.winner)}'s locked payee`, "release", []);
  return { round: Number(r), winner: nameOf(closed.winner), discount: closed.discount.toString(), payTo: closed.payTo };
}

async function state(addr: Address) {
  const [usd8, gas, nonce] = await Promise.all([
    publicClient.readContract({ address: TUSD8, abi: tusd8Abi, functionName: "balanceOf", args: [addr] }) as Promise<bigint>,
    publicClient.getBalance({ address: addr }),
    publicClient.getTransactionCount({ address: addr }),
  ]);
  return { usd8, gas, nonce };
}

async function main() {
  const botState = (() => { try { return execSync("systemctl --user is-active sovereign-secretary").toString().trim(); } catch { return "inactive"; } })();
  if (!LOCAL && botState === "active") {
    throw new Error("stop the secretary bot first (systemctl --user stop sovereign-secretary): it would tend this circle with its own keys");
  }
  const before: Record<string, { usd8: string; gas: string; nonce: number }> = {};
  for (const p of people) {
    const s = await state(p.acct.address);
    before[p.name] = { usd8: s.usd8.toString(), gas: s.gas.toString(), nonce: s.nonce };
    if (s.usd8 < 3n * SHARE) throw new Error(`${p.name} holds ${fmt(s.usd8)}; needs 0.03`);
  }
  const relayerGas0 = await publicClient.getBalance({ address: relayerAddr });
  const agentGas0 = await publicClient.getBalance({ address: agent.address });
  const startedAt = new Date().toISOString();
  console.log(`relayer ${relayerAddr} (${formatEther(relayerGas0)} tQDAY) · agent ${agent.address} (${formatEther(agentGas0)} tQDAY) · factory ${FACTORY}`);

  // 1. Ah Ming opens the circle by signature
  const name = `Agent proof ${startedAt.slice(0, 10)}`;
  const params = { token: TUSD8, share: SHARE, size: 3, joinWindow: 3600, roundLength: ROUND, graceLength: 900, payeeDelay: 3600, maxDiscountBps: 3000, feeBps: 100, quorumBps: 6000, securityBps: 10000, name };
  const openTypes = { OpenCircle: [
    { name: "organiser", type: "address" }, { name: "share", type: "uint256" }, { name: "size", type: "uint8" },
    { name: "joinWindow", type: "uint32" }, { name: "roundLength", type: "uint32" }, { name: "graceLength", type: "uint32" },
    { name: "payeeDelay", type: "uint32" }, { name: "maxDiscountBps", type: "uint16" }, { name: "feeBps", type: "uint16" },
    { name: "quorumBps", type: "uint16" }, { name: "securityBps", type: "uint16" }, { name: "name", type: "string" },
    { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" } ] } as const;
  const deadline = await sigDeadline();
  const fnonce = await publicClient.readContract({ address: FACTORY, abi: factoryAbi, functionName: "nonces", args: [P.ahming.acct.address] });
  const osig = await P.ahming.acct.signTypedData({
    domain: { name: "Sovereign Factory", version: "1", chainId: aevum.id, verifyingContract: FACTORY }, types: openTypes, primaryType: "OpenCircle",
    message: { organiser: P.ahming.acct.address, ...params, nonce: fnonce, deadline } as never,
  });
  const rc = await relayed(`Ah Ming opens "${name}" by signature (3 members, 0.01 tUSD8 a round, ${ROUND} s rounds)`, "createCircleWithSig", [params, P.ahming.acct.address, deadline, osig], FACTORY);
  const ev = rc.logs
    .map((l) => { try { return decodeEventLog({ abi: factoryAbi, data: l.data, topics: l.topics }); } catch { return null; } })
    .find((e) => e?.eventName === "CircleCreated");
  circle = (ev!.args as { circle: Address }).circle;
  console.log(`circle ${explorerAddr(circle)}`);

  // 2. two joins, two mandates (before the circle fills, so round 1 starts with both agents ready), third join
  await join(P.ahming);
  await join(P.kitty);
  const expiresAt = (await now()) + 3n * BigInt(ROUND + 900) + 3600n;
  const ma = await signMandate(P.ahming, CAPS.ahming, expiresAt);
  await refused("a relayer raises Ah Ming's signed cap from 0.0015 to 0.009 (tampered mandate)", relayerAddr, "setBidMandateWithSig",
    [P.ahming.acct.address, { ...ma.terms, maxDiscount: 9_000n }, ma.deadline, ma.sig], "BadSignature");
  await refused("Ah Ming's mandate submitted for Kitty (signature of another member)", relayerAddr, "setBidMandateWithSig",
    [P.kitty.acct.address, ma.terms, ma.deadline, ma.sig], "BadSignature");
  await relayed(`Ah Ming gives the agent a mandate by signature: bid for me up to ${fmt(CAPS.ahming)}`, "setBidMandateWithSig", [P.ahming.acct.address, ma.terms, ma.deadline, ma.sig]);
  const mk = await signMandate(P.kitty, CAPS.kitty, expiresAt);
  await relayed(`Kitty gives the agent a mandate by signature: bid for me up to ${fmt(CAPS.kitty)}`, "setBidMandateWithSig", [P.kitty.acct.address, mk.terms, mk.deadline, mk.sig]);
  await join(P.wing);
  round = 1;
  console.log(`round 1 started: ${(await read<number>("phase")) === 1 ? "Running" : "?"}`);

  // 3. round 1: proxy bidding war between the two mandates
  await refused("the relayer (not the named agent) tries to bid for Kitty", relayerAddr, "agentBid", [P.kitty.acct.address, 100n], "NotAgent");
  const war = await agentTurn();
  const r1 = await read<{ bestBidder: Address; bestDiscount: bigint }>("getRound", [1n]);
  console.log(`   proxy war: ${war.length} agent bids; best: ${nameOf(r1.bestBidder)} at ${fmt(r1.bestDiscount)}`);
  await refused(`the agent tries ${fmt(CAPS.ahming + 300n)} for Ah Ming, over his cap`, agent.address, "agentBid", [P.ahming.acct.address, CAPS.ahming + 300n], "OverMandate");
  const res1 = await finishRound([P.ahming, P.wing]);

  // 4. round 2: unpaid members are refused; Kitty skips (security pays); Ah Ming's agent bids, then he revokes it
  round = 2;
  await refused("Wing bids before paying round 2 (has not paid every round)", relayerAddr, "bidWithSig", await signBid(P.wing, 0n), "NotEligible");
  await refused("Kitty (won round 1) bids again", relayerAddr, "bidWithSig", await signBid(P.kitty, 0n), "NotEligible");
  await refused("the agent bids for Kitty (mandate still active, but she cannot win again)", agent.address, "agentBid", [P.kitty.acct.address, 0n], "NotEligible");
  await pay(P.ahming);
  await pay(P.wing);
  await agentTurn();
  {
    const deadline = await sigDeadline();
    const sig = await P.ahming.acct.signTypedData({
      domain: circleDomain(circle), types: actionTypes, primaryType: "RevokeBidMandate",
      message: { member: P.ahming.acct.address, nonce: await memberNonce(P.ahming), deadline },
    });
    await relayed("Ah Ming revokes his mandate by signature", "revokeBidMandateWithSig", [P.ahming.acct.address, deadline, sig]);
  }
  await refused("the agent bids for Ah Ming after he revoked", agent.address, "agentBid", [P.ahming.acct.address, 300n], "NotAgent");
  const res2 = await finishRound([P.ahming, P.wing]);

  // 5. round 3: Kitty skips again (security), nobody bids, Wing (only eligible member left) takes the pot
  round = 3;
  await pay(P.ahming);
  await pay(P.wing);
  if ((await agentTurn()).length) throw new Error("the agent should have nobody to bid for in round 3");
  const res3 = await finishRound([P.ahming, P.wing]);
  if ((await read<number>("phase")) !== 2) throw new Error("circle is not Completed");

  // 6. pay out dividends and any security left
  round = 4;
  for (const p of people) {
    const owed = await read<bigint>("withdrawable", [p.acct.address]);
    if (owed > 0n) await relayed(`pay out ${p.name}'s dividends and security (${fmt(owed)}) to their payee`, "withdrawFor", [p.acct.address]);
  }

  // 7. checks and the proof file
  const after: Record<string, { usd8: string; gas: string; nonce: number; net: string }> = {};
  for (const p of people) {
    const s = await state(p.acct.address);
    after[p.name] = { usd8: s.usd8.toString(), gas: s.gas.toString(), nonce: s.nonce, net: fmt(s.usd8 - BigInt(before[p.name].usd8)) };
    if (s.nonce !== 0 || s.gas !== 0n) throw new Error(`${p.name} sent a transaction or holds gas: nonce ${s.nonce}, ${formatEther(s.gas)} tQDAY`);
  }
  const senders = [...new Set(txs.map((t) => t.sender))];
  if (senders.some((s) => s !== "relayer" && s !== "agent")) throw new Error(`unexpected sender: ${senders}`);
  const relayerGas1 = await publicClient.getBalance({ address: relayerAddr });
  const agentGas1 = await publicClient.getBalance({ address: agent.address });
  const date = startedAt.slice(0, 10);
  const out = {
    title: "Sovereign v2: a live circle with bid mandates and the bidding agent",
    network: "QDay Aevum testnet (chain 44005)",
    startedAt,
    finishedAt: new Date().toISOString(),
    factory: FACTORY,
    circle,
    circleExplorer: explorerAddr(circle),
    params: str(params),
    relayer: relayerAddr,
    agent: agent.address,
    members: people.map((p) => ({ name: p.name, address: p.acct.address })),
    mandates: { [P.ahming.name]: CAPS.ahming.toString(), [P.kitty.name]: CAPS.kitty.toString() },
    rounds: [res1, res2, res3],
    summary: {
      transactions: txs.length,
      byRelayer: txs.filter((t) => t.sender === "relayer").length,
      byAgent: txs.filter((t) => t.sender === "agent").length,
      byMembers: 0,
      agentBids: agentBids.length,
      refusalsProvenBySimulation: refusals.length,
      relayerGasSpent: formatEther(relayerGas0 - relayerGas1),
      agentGasSpent: formatEther(agentGas0 - agentGas1),
      membersAfter: Object.fromEntries(Object.entries(after).map(([k, v]) => [k, { nonce: v.nonce, tQDAY: formatEther(BigInt(v.gas)), netTusd8: v.net }])),
    },
    how: "Every transaction below was sent by the relayer key through api/relay.ts (called in-process, same code as the app's /api/relay) or by the bidding agent key (agentBid, bot/agent.ts). Members only signed messages: each ends with nonce 0 and 0 tQDAY. Refusals were proven with eth_call simulation; none was sent.",
    transactions: txs,
    refusals,
    membersBefore: before,
    membersAfter: after,
  };
  const dir = proofDir();
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/agent-circle-${date}.json`;
  writeFileSync(file, JSON.stringify(out, null, 2) + "\n");

  console.log(`\n${"#".padStart(3)}  ${"round".padEnd(5)} ${"sender".padEnd(8)} ${"function".padEnd(24)} ${"block".padEnd(8)} tx`);
  for (const t of txs) console.log(`${String(t.n).padStart(3)}  ${String(t.round).padEnd(5)} ${t.sender.padEnd(8)} ${t.fn.padEnd(24)} ${t.block.padEnd(8)} ${t.hash}`);
  console.log(`\nrefused by simulation (${refusals.length}):`);
  for (const r of refusals) console.log(`  round ${r.round}: ${r.what} → ${r.revert}`);
  console.log(`\nrounds: ${[res1, res2, res3].map((r) => `${r.round}: ${r.winner} (${fmt(BigInt(r.discount))})`).join(" · ")}`);
  console.log(`members: ${Object.entries(after).map(([k, v]) => `${k} nonce ${v.nonce}, ${formatEther(BigInt(v.gas))} tQDAY, net ${v.net}`).join(" · ")}`);
  console.log(`${txs.length} transactions (${out.summary.byRelayer} relayer, ${out.summary.byAgent} agent, 0 members) → ${file}`);
}

main().catch((e) => {
  console.error(e);
  if (circle !== "0x0000000000000000000000000000000000000000") console.error(`circle so far: ${explorerAddr(circle)} (${txs.length} txs)`);
  process.exit(1);
});
