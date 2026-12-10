// Owner setup of the Steward account, every step a UserOperation through bundler.qday.info signed by the owner
// key (which holds no gas: the account pays from its EntryPoint deposit).
//   npx tsx scripts/steward-setup.ts session [days=7] [opsPerHour=30]   grant / rotate the session key
//   npx tsx scripts/steward-setup.ts revoke                               revoke the session key at once
//   npx tsx scripts/steward-setup.ts status
import { encodeFunctionData, formatEther, parseEther, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import deployment from "../deployments/aevum.json" with { type: "json" };
import { explorerTx, publicClient } from "./lib/aevum";
import { ENTRY_POINT, entryPointAbi, loadStewardKeys, ownerOp, stewardAbi } from "./lib/userop";

const ACCOUNT = (process.env.STEWARD_ACCOUNT || (deployment as { steward?: { address: string } }).steward?.address) as Address;
if (!ACCOUNT) throw new Error("set STEWARD_ACCOUNT or deployments/aevum.json steward.address");
const keys = await loadStewardKeys();
const owner = privateKeyToAccount(keys.steward_owner.privateKey);
const session = privateKeyToAccount(keys.steward_session.privateKey);
const cmd = process.argv[2] ?? "status";

async function status() {
  const [s, dep, own] = await Promise.all([
    publicClient.readContract({ address: ACCOUNT, abi: stewardAbi, functionName: "session" }),
    publicClient.readContract({ address: ENTRY_POINT, abi: entryPointAbi, functionName: "balanceOf", args: [ACCOUNT] }),
    publicClient.readContract({ address: ACCOUNT, abi: stewardAbi, functionName: "owner" }),
  ]);
  console.log(`account ${ACCOUNT} owner ${own} deposit ${formatEther(dep)} tQDAY`);
  console.log(`session key ${s[0]} valid ${new Date(Number(s[1]) * 1000).toISOString()} → ${new Date(Number(s[2]) * 1000).toISOString()}, ${s[3]} ops/hour, cap ${formatEther(s[4])} tQDAY/op`);
}

if (cmd === "session") {
  const days = BigInt(process.argv[3] ?? 7);
  const ops = Number(process.argv[4] ?? 30);
  const now = (await publicClient.getBlock()).timestamp;
  const data = encodeFunctionData({
    abi: stewardAbi, functionName: "setSessionKey",
    args: [session.address, Number(now - 60n), Number(now + days * 86400n), ops, parseEther("0.0006")],
  });
  const rc = await ownerOp(ACCOUNT, owner, data);
  console.log(`setSessionKey ${rc.success ? "ok" : "FAILED"}: userOp ${rc.userOpHash} tx ${explorerTx(rc.txHash)} gas ${formatEther(rc.actualGasCost)} tQDAY`);
} else if (cmd === "revoke") {
  const rc = await ownerOp(ACCOUNT, owner, encodeFunctionData({ abi: stewardAbi, functionName: "revokeSessionKey" }));
  console.log(`revokeSessionKey ${rc.success ? "ok" : "FAILED"}: tx ${explorerTx(rc.txHash)}`);
}
await status();
