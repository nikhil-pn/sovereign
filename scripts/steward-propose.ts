// Ask the Steward for a bid mandate from a plain-language goal, and print the exact EIP-712 message the member would
// sign. Nothing is signed or sent: the member reads the numbers and signs in their wallet (or not).
//
//   npx tsx scripts/steward-propose.ts "<goal>" <circle> [member address] [member name]
//   npx tsx scripts/steward-propose.ts "I need the pot early for shop stock; never give up more than 10%" 0xA3Ee…Ea09
//
// The model runs with no tools (bot/steward.ts); its answer is clamped to the circle's limit in code, and the circle
// checks the signed mandate again (BadMandate) and every bid against it (OverMandate). Logged to
// ~/.local/share/sovereign/steward-log.jsonl.
import { formatUnits, isAddress, type Address } from "viem";
import { STEWARD_ACCOUNT } from "../bot/executor";
import { circleFacts, proposeMandate } from "../bot/steward";
import { circleAbi } from "./lib/abi";
import { AGENT, aevum, publicClient } from "./lib/aevum";

const [goal, circle, member, memberName] = process.argv.slice(2);
if (!goal || !circle || !isAddress(circle)) {
  console.error('usage: npx tsx scripts/steward-propose.ts "<goal>" <circle> [member address] [member name]');
  process.exit(1);
}

const f = await circleFacts(circle as Address);
const p = await proposeMandate(f, memberName ?? "the member", goal, { tag: "cli" });
const nonce = member && isAddress(member)
  ? ((await publicClient.readContract({ address: circle as Address, abi: circleAbi, functionName: "nonces", args: [member as Address] })) as bigint)
  : null;

console.log(`circle   ${circle} "${f.name}" (untrusted text, shown to the model as data)`);
console.log(`pot      ${formatUnits(f.pot, 6)} tUSD8, circle limit ${formatUnits(f.maxDiscount, 6)} tUSD8 (${Number((f.maxDiscount * 10000n) / f.pot) / 100}%)`);
console.log(`goal     ${goal}`);
console.log(`steward  ${p.source === "model" ? `model asked ${p.modelPct}%` : "model unavailable: fixed rule"} → cap ${formatUnits(p.maxDiscount, 6)} tUSD8 (${p.pct}% of the pot), ${p.rounds} round(s)${p.clamped ? ", clamped by code" : ""}`);
console.log(`reason   ${p.reason}`);
console.log(`\nThe member would sign this (EIP-712, domain "Sovereign" v1, chain ${aevum.id}, verifying contract = the circle):`);
console.log(
  JSON.stringify(
    {
      domain: { name: "Sovereign", version: "1", chainId: aevum.id, verifyingContract: circle },
      primaryType: "BidMandate",
      message: {
        member: member ?? "<member address>",
        agent: STEWARD_ACCOUNT ?? AGENT, // the Steward account when deployed, as in the app
        maxDiscount: p.maxDiscount.toString(),
        expiresAt: p.expiresAt.toString(),
        nonce: nonce?.toString() ?? "<circle.nonces(member)>",
        deadline: "<now + up to 1 hour>",
      },
    },
    null,
    2,
  ),
);
console.log(`\nexpires  ${new Date(Number(p.expiresAt) * 1000).toISOString()} · then the relayer submits setBidMandateWithSig; the circle refuses a cap above its limit (BadMandate).`);
