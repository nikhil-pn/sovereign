// Register the Steward account in QDay's ERC-8004 identity registry (AgentIdentity, Aevum testnet).
// An owner-signed UserOperation calls account.execute(registry, 0, register(agentURI)); the registry safe-mints
// the agent NFT to the account (msg.sender), so the account itself is the agent. Prints the agentId.
//   STEWARD_ACCOUNT=0x… npx tsx scripts/steward-register.ts [agentURI]
import { decodeEventLog, encodeFunctionData, parseAbi, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import deployment from "../deployments/aevum.json" with { type: "json" };
import { explorerTx, publicClient } from "./lib/aevum";
import { loadStewardKeys, ownerOp, stewardAbi } from "./lib/userop";

export const IDENTITY = "0xF45E7f39Caba1d2055f613970575a7e7069636Be" as Address;
const identityAbi = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "function ownerOf(uint256 agentId) view returns (address)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
]);
const ACCOUNT = (process.env.STEWARD_ACCOUNT || (deployment as { steward?: { address: string } }).steward?.address) as Address;
const uri = process.argv[2] ?? "https://sovereign.exprmnts.fun/agents/steward.json";
const keys = await loadStewardKeys();
const owner = privateKeyToAccount(keys.steward_owner.privateKey);

const inner = encodeFunctionData({ abi: identityAbi, functionName: "register", args: [uri] });
const rc = await ownerOp(ACCOUNT, owner, encodeFunctionData({ abi: stewardAbi, functionName: "execute", args: [IDENTITY, 0n, inner] }));
if (!rc.success) throw new Error(`register op reverted: ${explorerTx(rc.txHash)}`);
let agentId: bigint | undefined;
for (const l of rc.logs) {
  if (l.address.toLowerCase() !== IDENTITY.toLowerCase()) continue;
  try {
    const ev = decodeEventLog({ abi: identityAbi, data: l.data, topics: l.topics as never });
    if (ev.eventName === "Transfer" && ev.args.to.toLowerCase() === ACCOUNT.toLowerCase()) agentId = ev.args.tokenId;
  } catch {}
}
if (agentId === undefined) throw new Error(`no Transfer to the account in ${rc.txHash}`);
const [own, tokenURI] = await Promise.all([
  publicClient.readContract({ address: IDENTITY, abi: identityAbi, functionName: "ownerOf", args: [agentId] }),
  publicClient.readContract({ address: IDENTITY, abi: identityAbi, functionName: "tokenURI", args: [agentId] }),
]);
console.log(JSON.stringify({ agentId: agentId.toString(), owner: own, tokenURI, userOpHash: rc.userOpHash, registerTx: rc.txHash, explorer: explorerTx(rc.txHash) }, null, 2));
