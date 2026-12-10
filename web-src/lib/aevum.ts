/**
 * QDay Aevum testnet plumbing for the browser app: the same chain config, contracts and clients the scripts,
 * relayer and bot use. Reads go straight to the Aevum RPC (it allows browsers); writes only through /api.
 */
import type { Address } from "viem";
import deployment from "../../deployments/aevum.json" with { type: "json" };
import { aevum, FACTORY, publicClient, TUSD8, tusd8Abi } from "../../scripts/lib/aevum";

const dep = deployment as {
  agent?: string;
  agentIdentity?: { registry?: string; agentId?: number };
  steward?: { address?: string; agentId?: number; agentRegistry?: string };
};
const plainAgent = dep.agent as Address;
const steward = (dep.steward?.address ?? null) as Address | null;

export const NET = {
  chainId: aevum.id,
  rpc: "https://rpc-test.qday.info",
  explorer: aevum.blockExplorers.default.url,
  /** The current factory (gasless open). New circles open here. */
  factory: FACTORY,
  /** The v1 factory (deployments/aevum.json `previous`). Its circles still open read-only from an invite link. */
  factoryV1: ((deployment as { previous?: { factory: string }[] }).previous?.[0]?.factory ?? deployment.factory) as Address,
  implementation: deployment.implementation as Address,
  /** Sovereign's plain bidding agent (an EOA with gas only). It can only call agentBid. Fallback if no Steward. */
  agent: plainAgent,
  /** The Steward: an ERC-4337 smart account whose session key can only bid (deployments/aevum.json `steward`). */
  steward,
  /** The agent new mandates name: the Steward account when it is deployed, else the plain bidding agent. */
  mandateAgent: (steward ?? plainAgent) as Address,
  /** QDay's ERC-8004 identity registry and our two agent ids in it. */
  agentRegistry: (dep.steward?.agentRegistry ?? dep.agentIdentity?.registry ?? null) as Address | null,
  agentIds: { [plainAgent?.toLowerCase() ?? ""]: dep.agentIdentity?.agentId, ...(steward ? { [steward.toLowerCase()]: dep.steward?.agentId } : {}) } as Record<string, number | undefined>,
  token: TUSD8,
  decimals: 6,
} as const;

export { aevum, publicClient as pub, tusd8Abi };
