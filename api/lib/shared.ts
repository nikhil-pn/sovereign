// Shared pieces of the serverless functions: clients, rate limits, request parsing.
// Rails modelled on the Aevum Starter Kit's relayer (github.com/qday-io/aevum-starter-kit, MIT, PQA Labs).
import { createPublicClient, createWalletClient, http, isAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { AGENT, ALL_FACTORIES, aevum, FACTORY, TUSD8, VERSION } from "../../scripts/lib/aevum";
import { isRpcTimeout } from "../../scripts/lib/send";

export type Req = { method?: string; body?: unknown; headers: Record<string, string | string[] | undefined> };
export type Res = {
  status(code: number): Res;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
};

export { AGENT, ALL_FACTORIES, aevum, FACTORY, TUSD8, VERSION };
// 8 s per try and 2 retries: a dead RPC answers 503 RPC_BUSY in under ~30 s, inside a serverless time limit.
export const publicClient = createPublicClient({ chain: aevum, transport: http(undefined, { timeout: 8_000, retryCount: 2 }) });

// Anvil's well-known public test keys: refuse them on a real network.
const PUBLIC_TEST_KEYS = new Set([
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
]);

export function walletFromEnv(name: string) {
  const key = process.env[name]?.trim() as Hex | undefined;
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new ApiError(503, "NOT_CONFIGURED", "The service is not set up yet.");
  if (PUBLIC_TEST_KEYS.has(key.toLowerCase())) throw new ApiError(503, "NOT_CONFIGURED", "Refusing a public test key.");
  return createWalletClient({ account: privateKeyToAccount(key), chain: aevum, transport: http(undefined, { retryCount: 3 }) });
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** The request body as an object. A body that is not valid JSON, or JSON that is not an object, is a 400. */
export function body<T>(req: Req): T {
  let raw: unknown;
  try {
    raw = req.body; // Vercel parses JSON lazily: a malformed JSON body throws here
  } catch {
    throw new ApiError(400, "BAD_REQUEST", "That request body was not valid JSON.");
  }
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw || "{}");
    } catch {
      throw new ApiError(400, "BAD_JSON", "That request was not valid JSON.");
    }
  }
  raw ??= {};
  if (typeof raw !== "object" || Array.isArray(raw)) throw new ApiError(400, "BAD_REQUEST", "The request body must be a JSON object.");
  return raw as T;
}

export function clientIp(req: Req): string {
  const header = process.env.TRUSTED_IP_HEADER ?? "x-vercel-forwarded-for";
  const raw = req.headers[header] ?? req.headers["x-forwarded-for"] ?? "unknown";
  return String(Array.isArray(raw) ? raw[0] : raw).split(",")[0].trim();
}

export function asAddress(v: unknown, what: string): Address {
  if (typeof v !== "string" || !isAddress(v)) throw new ApiError(400, "BAD_ADDRESS", `${what} is not a valid address.`);
  return v as Address;
}

/** Fixed-window counters. They live in memory, per server instance: fine for one instance, and stated in docs/API.md. */
const windows = new Map<string, { count: number; resetAt: number }>();
export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now >= w.resetAt) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (w.count >= max) {
    const mins = Math.ceil((w.resetAt - now) / 60000);
    throw new ApiError(429, "RATE_LIMITED", `Too many requests. Please try again in about ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
  w.count += 1;
}

export const RPC_BUSY_MESSAGE = "The Aevum test network is slow to answer right now. Nothing was sent; please try again in a minute.";

export function send(res: Res, run: () => Promise<unknown>) {
  res.setHeader("cache-control", "no-store");
  return run().then(
    (out) => res.status(200).json(out),
    (e: unknown) => {
      if (e instanceof ApiError) return res.status(e.status).json({ error: e.message, code: e.code });
      if (isRpcTimeout(e)) {
        console.error(`rpc busy: ${(e as Error).message?.split("\n")[0]}`);
        return res.status(503).json({ error: RPC_BUSY_MESSAGE, code: "RPC_BUSY" });
      }
      console.error(e);
      return res.status(500).json({ error: "Something went wrong on our side. Please try again.", code: "INTERNAL" });
    },
  );
}

export const explorerTx = (h: Hex) => `${aevum.blockExplorers.default.url}/tx/${h}`;
