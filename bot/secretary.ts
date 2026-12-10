// The circle secretary: keeps every Sovereign circle moving, so members never have to.
//
// Every few seconds (TICK_MS, default 8000), for each circle the factory opened:
//   - collects standing orders that are due (exactly one share, within the member's limits)
//   - closes an auction once its bidding time is over
//   - releases a pot once enough members approved (it always goes to the payee fixed at close)
//   - pays out dividends, security and refunds to members' own payees when a circle ends
//   - cancels circles that did not fill by their deadline, so pledges can be refunded
//   - in practice circles, plays two friendly demo members, Ah Ming and Kitty. A circle is practice only if its name
//     starts with "Practice · " AND its rules match the app's practice template exactly (bot/practice.ts); the demo
//     members join only circles of the current factory whose join deadline is at most an hour away, at most
//     MAX_PRACTICE_ACTIVE at a time, and never below DEMO_FLOOR of their own balance (red-team review, 11 Dec)
//   - runs Sovereign's bidding agent (bot/agent.ts) on v2 circles: proxy bids for members who gave it a mandate
//
// Each tick is time-boxed (TICK_BUDGET_MS, default 45 s): circles not reached are tended first on the next tick
// (round-robin), so a flood of circles slows the bot down but cannot stall the ones queued behind it.
//
// It tends circles of the current factory and of earlier ones (deployments/aevum.json "previous"). One circle's
// error never stops the others; a failed tick is retried on the next one. After 5 failed ticks in a row it alerts
// the operator (the command in $SOVEREIGN_ALERT_CMD, at most once an hour) and says so again when it recovers.
//
// It holds a gas-only key. Everything it can call is either a member's own signature or a function anyone may
// call, so it cannot move anyone's money anywhere the contract does not already allow.
//
//   npx tsx bot/secretary.ts        (keys from $SOVEREIGN_KEYS or ~/.config/sovereign/accounts.json; systemd unit in bot/sovereign-secretary.service)
import { execFile } from "node:child_process";
import { type Address, type Hex, formatUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { circleAbi, factoryAbi } from "../scripts/lib/abi";
import { AGENT, ALL_FACTORIES, FACTORY, publicClient, explorerTx, TUSD8, tusd8Abi } from "../scripts/lib/aevum";
import { loadKeys } from "../scripts/lib/keys";
import { sendContractTx } from "../scripts/lib/send";
import { actionTypes, circleDomain, payNonce, receiveTypes, tusd8Domain, vrs } from "../scripts/lib/sign";
import { runAgent } from "./agent";
import { STEWARD_ACCOUNT } from "./executor";
import { joinReason, PRACTICE_PREFIX, templateReason } from "./practice";
import { circleFacts, logLine, proposeMandate } from "./steward";

const keys = loadKeys();
const secretary = privateKeyToAccount(keys.secretary.privateKey as Hex);
const agent = keys.agent ? privateKeyToAccount(keys.agent.privateKey as Hex) : null;
if (agent && agent.address.toLowerCase() !== AGENT.toLowerCase()) throw new Error(`agent key is ${agent.address}, deployments/aevum.json says ${AGENT}`);
const demo = [
  { name: "Ah Ming", acct: privateKeyToAccount(keys.ahming.privateKey as Hex) },
  { name: "Kitty", acct: privateKeyToAccount(keys.kitty.privateKey as Hex) },
];
const FACTORIES = ALL_FACTORIES;
const RECEIPT_TIMEOUT_MS = 60_000;
const ALERT_AFTER = 5; // failed ticks in a row
const ALERT_EVERY_MS = 3600_000;
const TICK_MS = Number(process.env.TICK_MS ?? 8000);
const TICK_BUDGET_MS = Number(process.env.TICK_BUDGET_MS ?? 45_000);
const MAX_PRACTICE_ACTIVE = 3; // practice circles the demo members may be in at once (Forming or Running)
const DEMO_FLOOR = 300_000n; // 0.3 tUSD8: a demo member never joins if paying the share would leave less
const Phase = { Forming: 0, Running: 1, Completed: 2, Dissolved: 3, Cancelled: 4 } as const;

const finished = new Set<string>(); // circles with nothing left to do
const demoIn = new Map<string, number>(); // circles a demo member is in -> last seen phase
let cursor = 0; // round-robin start for the next tick
let warmed = false; // a full pass has run, so demoIn knows every circle the demo members are in
const log = (m: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${m}`);
const said = new Set<string>();
/** Log a skip once (not every 8 seconds). */
const sayOnce = (key: string, m: string) => {
  if (said.has(key)) return;
  if (said.size > 5000) said.clear();
  said.add(key);
  log(m);
};

type Round = { start: bigint; bidEnd: bigint; closedAt: bigint; bestBidder: Address; bestDiscount: bigint; collected: bigint; winner: Address; payTo: Address; discount: bigint; approvals: number; closed: boolean; released: boolean };

const read = <T>(c: Address, fn: string, args: readonly unknown[] = []) =>
  publicClient.readContract({ address: c, abi: circleAbi, functionName: fn as never, args: args as never }) as Promise<T>;

async function tx(label: string, c: Address, fn: string, args: readonly unknown[] = []) {
  try {
    const { request } = await publicClient.simulateContract({ account: secretary, address: c, abi: circleAbi, functionName: fn as never, args: args as never });
    const gas = await publicClient.estimateContractGas(request as never);
    const hash = await sendContractTx(publicClient as never, secretary, { address: c, abi: circleAbi, functionName: fn, args, gas: (gas * 12n) / 10n }, log);
    const rc = await publicClient.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS });
    log(`${rc.status === "success" ? "✓" : "✗"} ${label}  ${explorerTx(hash)}`);
    return rc.status === "success";
  } catch (e) {
    log(`· skip ${label}: ${(e as Error).message.split("\n")[0].slice(0, 140)}`);
    return false;
  }
}

/** One pass over the circles, time-boxed. Returns false if the pass failed as a whole (the RPC was unreachable). */
async function tick(): Promise<boolean> {
  let now: bigint;
  try {
    now = (await publicClient.getBlock()).timestamp;
  } catch (e) {
    log(`! tick skipped, cannot read the latest block: ${short(e)}`);
    return false;
  }
  const stopAt = Date.now() + TICK_BUDGET_MS;
  let factoryFailed = false;
  const work: { c: Address; f: Address }[] = [];
  for (const f of FACTORIES) {
    try {
      const circles = (await publicClient.readContract({ address: f, abi: factoryAbi, functionName: "circles" })) as Address[];
      for (const c of circles) if (!finished.has(c)) work.push({ c, f });
    } catch (e) {
      log(`! factory ${f.slice(0, 8)}: ${short(e)}`);
      factoryFailed = true;
    }
  }
  const start = work.length ? cursor % work.length : 0;
  let tended = 0;
  let failed = 0;
  for (let i = 0; i < work.length; i++) {
    if (Date.now() > stopAt) {
      log(`· tick time box (${TICK_BUDGET_MS / 1000}s): tended ${tended} of ${work.length} circles, the rest go first next tick`);
      break;
    }
    const { c, f } = work[(start + i) % work.length];
    tended++;
    try {
      await tend(c, now, f);
    } catch (e) {
      failed++;
      log(`! ${c}: ${short(e)}`);
    }
  }
  cursor = work.length ? (start + tended) % work.length : 0;
  if (tended === work.length && !factoryFailed) warmed = true;
  return !factoryFailed && !(tended > 0 && failed === tended);
}

const short = (e: unknown) => String((e as Error)?.message ?? e).split("\n")[0].slice(0, 160);

async function tend(c: Address, now: bigint, f: Address) {
  const v2 = f.toLowerCase() === FACTORY.toLowerCase();
  const [phase, name, members] = await Promise.all([read<number>(c, "phase"), read<string>(c, "name"), read<Address[]>(c, "members")]);
  const hasDemo = demo.some((d) => members.includes(d.acct.address));
  if (hasDemo) demoIn.set(c, phase);
  // practice = a practice name AND the practice template's rules (a name alone is bait: see bot/practice.ts)
  // (only while it can still take money: a finished circle is just paid out)
  const open = phase === Phase.Forming || phase === Phase.Running;
  const why = !open || !name.startsWith(PRACTICE_PREFIX) ? "not an open practice circle" : await templateReason(c, name).catch((e) => `rules unreadable: ${short(e)}`);
  const practice = why === null;
  if (open && !practice && hasDemo && name.startsWith(PRACTICE_PREFIX)) sayOnce(`np:${c}`, `· demo members will not pay or approve in "${name}" (${c.slice(0, 10)}): ${why}`);

  if (phase === Phase.Forming) {
    const joinBy = await read<bigint>(c, "joinBy");
    if (now > joinBy) return void (await tx(`cancel unfilled "${name}"`, c, "cancelUnfilled"));
    if (!name.startsWith(PRACTICE_PREFIX) || !(members.length > 0)) return; // wait for the visitor to join first
    const skip = why ?? joinReason(f, joinBy, now);
    if (skip) return sayOnce(`nj:${c}`, `· demo members will not join "${name}" (${c.slice(0, 10)}): ${skip}`);
    if (!warmed) return; // count the demo members' circles on one full pass before joining new ones
    const [size, share] = await Promise.all([read<number>(c, "size"), read<bigint>(c, "share")]);
    for (const d of demo) {
      if (members.length >= size) break;
      if (members.includes(d.acct.address)) continue;
      const active = [...demoIn].filter(([k, ph]) => k !== c && ph <= Phase.Running).length;
      if (!demoIn.has(c) && active >= MAX_PRACTICE_ACTIVE) return sayOnce(`cap:${c}`, `· demo members will not join "${name}" (${c.slice(0, 10)}): already in ${active} practice circles (limit ${MAX_PRACTICE_ACTIVE})`);
      const bal = (await publicClient.readContract({ address: TUSD8, abi: tusd8Abi, functionName: "balanceOf", args: [d.acct.address] })) as bigint;
      if (bal < share + DEMO_FLOOR) {
        sayOnce(`floor:${c}:${d.name}`, `· ${d.name} will not join "${name}": balance ${formatUnits(bal, 6)} tUSD8 would fall below the ${formatUnits(DEMO_FLOOR, 6)} floor`);
        continue;
      }
      const validBefore = now + 1800n;
      // the circle's own view gives the right nonce for v1 and v2 (v2 adds leftCount)
      const nonce = await read<Hex>(c, "joinNonce", [d.acct.address, d.acct.address, d.name]);
      const sig = await d.acct.signTypedData({
        domain: tusd8Domain(), types: receiveTypes, primaryType: "ReceiveWithAuthorization",
        message: { from: d.acct.address, to: c, value: share, validAfter: 0n, validBefore, nonce },
      });
      if (await tx(`${d.name} joins practice "${name}"`, c, "joinWithAuthorization", [d.acct.address, d.name, d.acct.address, { validAfter: 0n, validBefore, ...vrs(sig) }])) {
        members.push(d.acct.address);
        demoIn.set(c, Phase.Forming);
      }
    }
    return;
  }

  if (phase === Phase.Running) {
    const [size, share] = await Promise.all([read<number>(c, "size"), read<bigint>(c, "share")]);
    const r = await read<bigint>(c, "currentRound");
    const rd = await read<Round>(c, "getRound", [r]);

    if (!rd.closed && now <= rd.bidEnd) {
      // collect due standing orders
      for (const m of members) {
        if (await read<boolean>(c, "canCollect", [m])) await tx(`collect standing order of ${m.slice(0, 8)} (round ${r})`, c, "collect", [m]);
      }
      // demo members pay their share by signature
      if (practice) {
        for (const d of demo) {
          if (!members.includes(d.acct.address) || (await read<boolean>(c, "paid", [r, d.acct.address]))) continue;
          const validBefore = now + 1800n;
          const sig = await d.acct.signTypedData({
            domain: tusd8Domain(), types: receiveTypes, primaryType: "ReceiveWithAuthorization",
            message: { from: d.acct.address, to: c, value: share, validAfter: 0n, validBefore, nonce: payNonce(c, d.acct.address, r) },
          });
          await tx(`${d.name} pays round ${r} of "${name}"`, c, "payWithAuthorization", [d.acct.address, { validAfter: 0n, validBefore, ...vrs(sig) }]);
        }
      }
      // practice circles: one demo member hands the agent a small mandate, so the visitor has a rival to outbid
      if (practice && v2 && agent) {
        try {
          await practiceMandate(c, name, members, share, size, now);
        } catch (e) {
          log(`· practice mandate skipped "${name}": ${short(e)}`);
        }
      }
      // the bidding agent: proxy bids for members whose mandate names it
      if (v2 && agent) {
        try {
          await runAgent(c, agent, { log, label: `"${name}"`, practice, nameOf: (m) => demo.find((d) => d.acct.address === m)?.name ?? m.slice(0, 8) });
        } catch (e) {
          log(`· agent skipped "${name}": ${short(e)}`);
        }
      }
      return;
    }

    if (!rd.closed) {
      if (await tx(`close round ${r} of "${name}"`, c, "closeAuction")) return;
      // nobody can win (everyone left missed a payment or already won): once stalled, dissolve so all are refunded
      if (await read<boolean>(c, "isStalled")) await tx(`dissolve stalled "${name}" (no eligible winner)`, c, "dissolve");
      return;
    }

    if (!rd.released) {
      const needed = await read<number>(c, "quorumNeeded");
      if (rd.approvals < needed && practice) {
        for (const d of demo) {
          if (!members.includes(d.acct.address) || (await read<boolean>(c, "approved", [r, d.acct.address]))) continue;
          const deadline = now + 1800n;
          const nonce = await read<bigint>(c, "nonces", [d.acct.address]);
          const sig = await d.acct.signTypedData({ domain: circleDomain(c), types: actionTypes, primaryType: "ApproveRelease", message: { member: d.acct.address, round: r, nonce, deadline } });
          await tx(`${d.name} approves round ${r} of "${name}"`, c, "approveReleaseWithSig", [d.acct.address, deadline, sig]);
        }
      }
      const fresh = await read<Round>(c, "getRound", [r]);
      if (fresh.approvals >= needed) await tx(`release round ${r} of "${name}" to ${fresh.payTo.slice(0, 8)} (${formatUnits(fresh.collected, 6)} tUSD8 pot)`, c, "release");
      else if (await read<boolean>(c, "isStalled")) await tx(`dissolve stalled "${name}"`, c, "dissolve");
    }
    return;
  }

  // Completed, Dissolved or Cancelled: pay everyone what they are owed, to their own payee
  let left = false;
  for (const m of members) {
    if ((await read<bigint>(c, "withdrawable", [m])) > 0n) {
      if (!(await tx(`pay out ${m.slice(0, 8)} from "${name}"`, c, "withdrawFor", [m]))) left = true;
    }
  }
  if (!left) {
    finished.add(c);
    demoIn.delete(c);
  }
}

// ------------------------------------------------------------ practice rival

type Mandate = { agent: Address; expiresAt: bigint; active: boolean; maxDiscount: bigint };
// The demo members' goals. The Steward (bot/steward.ts, an LLM with no tools) turns the goal into a cap; the code keeps
// it at least one bid step below the circle's limit so the visitor can still win. If the model is unavailable the
// Steward's fixed rule applies (the percent in the goal).
const GOALS: Record<string, string> = {
  Kitty: "I need the pot early for shop stock; never give up more than 15%",
  "Ah Ming": "Only take the pot if it is cheap; never more than 8%",
};

/** If no demo member in this practice circle has a live mandate for our agent, the first eligible one (Kitty, then
 * Ah Ming) asks the Steward for a mandate from their goal and signs it. The mandate names the Steward smart account when
 * one is deployed (its session key can only bid), else the plain bidding agent key. */
async function practiceMandate(c: Address, name: string, members: Address[], share: bigint, size: number, now: bigint) {
  const ours = demo.filter((d) => members.includes(d.acct.address)).reverse(); // Kitty first
  const eligible: typeof ours = [];
  for (const d of ours) {
    if (!(await read<boolean>(c, "isEligible", [d.acct.address]))) continue;
    const md = await read<Mandate>(c, "mandateOf", [d.acct.address]);
    if (md.active && md.agent.toLowerCase() === mandateAgent().toLowerCase() && md.expiresAt > now) return; // already has a rival
    eligible.push(d);
  }
  const d = eligible[0];
  if (!d) return;
  const pot = share * BigInt(size);
  const step = pot / 100n > 0n ? pot / 100n : 1n;
  const circleMax = await read<bigint>(c, "maxDiscount");
  const proposal = await proposeMandate(await circleFacts(c), d.name, GOALS[d.name], { tag: "practice" });
  let cap = proposal.maxDiscount;
  if (cap > circleMax - step) cap = circleMax - step;
  if (cap <= 0n) return;
  const expiresAt = proposal.expiresAt;
  const deadline = now + 1800n;
  const nonce = await read<bigint>(c, "nonces", [d.acct.address]);
  const sig = await d.acct.signTypedData({
    domain: circleDomain(c), types: actionTypes, primaryType: "BidMandate",
    message: { member: d.acct.address, agent: mandateAgent(), maxDiscount: cap, expiresAt, nonce, deadline },
  });
  const ok = await tx(`${d.name} gives the agent a mandate in "${name}" (Steward ${proposal.source}: cap ${formatUnits(cap, 6)} tUSD8, "${proposal.reason}")`, c, "setBidMandateWithSig", [
    d.acct.address, { agent: mandateAgent(), maxDiscount: cap, expiresAt }, deadline, sig,
  ]);
  logLine({ kind: "mandate", at: new Date().toISOString(), circle: c, member: d.name, maxDiscount: cap.toString(), expiresAt: expiresAt.toString(), sent: ok });
}

const mandateAgent = (): Address => (STEWARD_ACCOUNT ?? agent!.address) as Address;

// ------------------------------------------------------------ operator alerts

let failedTicks = 0;
let alerting = false;
let lastAlert = 0;
function alert(text: string) {
  const cmd = process.env.SOVEREIGN_ALERT_CMD;
  log(`alert: ${text}`);
  if (!cmd) return;
  execFile(cmd, [text], { timeout: 30_000 }, (e) => e && log(`! alert command failed: ${short(e)}`));
}
function afterTick(ok: boolean) {
  if (ok) {
    if (alerting) alert(`Sovereign secretary recovered after ${failedTicks} failed ticks; circles are moving again.`);
    failedTicks = 0;
    alerting = false;
    return;
  }
  failedTicks++;
  if (failedTicks >= ALERT_AFTER && Date.now() - lastAlert >= ALERT_EVERY_MS) {
    lastAlert = Date.now();
    alerting = true;
    alert(`Sovereign secretary: ${failedTicks} ticks in a row failed (Aevum RPC unreachable?). It keeps retrying every ${TICK_MS / 1000}s.`);
  }
}

async function main() {
  log(`secretary ${secretary.address}, agent ${agent?.address ?? "(no key: agent off)"}, factories ${FACTORIES.join(", ")}, every ${TICK_MS / 1000}s`);
  for (;;) {
    let ok = false;
    try {
      ok = await tick();
    } catch (e) {
      log(`! tick: ${short(e)}`);
    }
    afterTick(ok);
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

main();
