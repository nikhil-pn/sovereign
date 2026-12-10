# Sovereign HTTP API (gasless relayer, starter faucet, the Steward)

All run as serverless functions next to the web app (`/api/*` on the same origin). Members never send
transactions: they sign in their wallet, the app posts the signature here, and the relayer pays the gas.

All numbers that are `uint256` on chain are sent as **decimal strings**. All responses are JSON.
Errors are `{ "error": "<plain-language message for the user>", "code": "<SHORT_CODE>" }` with HTTP 4xx/5xx.

## `POST /api/relay`

Submit one signed action. The relayer only ever calls the functions below, only on the current Sovereign factory
(v2, `0x578c…72B6`) or on a circle that `isCircle(circle)` confirms on that factory or an earlier one (v1,
`0xc81C…c898`, listed under `previous` in `deployments/aevum.json`), and simulates every call before sending it.
New circles open on the v2 factory only. A v1 circle has no mandate functions, so those simply fail its simulation.

```json
{ "target": "0x<circle or factory>", "fn": "<function name>", "args": [ ... ] }
```

Response `200`: `{ "hash": "0x…", "explorer": "https://explorer-test.qday.info/tx/0x…" }` (sent, not yet mined;
poll the chain for the receipt). The app should then wait for the receipt with viem `waitForTransactionReceipt`.

Example: a bid. The member signs EIP-712 `Bid { member, round, discount, nonce, deadline }` in the circle's domain, and the
app posts it. Numbers are decimal strings (here a 0.1 tUSD8 discount). The signature below is an obviously fake
placeholder: with a real circle and member filled in, the relayer refuses it in simulation (`400 WOULD_REVERT`, "The
signature does not match. Please sign again.") and nothing is sent.

```bash
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay \
  -H 'content-type: application/json' \
  -d '{
    "target": "0x<circle address>",
    "fn": "bidWithSig",
    "args": ["0x<member address>", "100000", "<deadline: unix seconds, at most 1 hour ahead>",
             "0x111111111111111111111111111111111111111111111111111111111111111122222222222222222222222222222222222222222222222222222222222222221b"]
  }'
```

An action anyone may call needs no signature. Asking to close an auction while bidding is still open is refused before
anything is sent:

```bash
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0x<circle address>","fn":"closeAuction","args":[]}'
# 400 {"error":"Bidding is still open for this round.","code":"WOULD_REVERT"}
```

Error codes from `/api/relay` (the `error` text is written for the member and shown as is by the app):

| HTTP | `code` | When |
|---|---|---|
| 400 | `NOT_ALLOWED` | `fn` is not on the allow-list, or `target` is not the factory or a circle it created |
| 400 | `BAD_JSON`, `BAD_REQUEST`, `BAD_ARGS`, `BAD_ADDRESS` | the body is not JSON (`BAD_JSON` for a raw string body, `BAD_REQUEST` for a malformed `application/json` body or JSON that is not an object), or an argument has the wrong count, type or format |
| 400 | `WINDOW_TOO_LONG` | a signature's `deadline` or `validBefore` is more than 1 hour ahead |
| 400 | `WOULD_REVERT` | the simulation reverted; `error` is the contract's reason in plain words |
| 405 | `METHOD` | not a POST |
| 429 | `RATE_LIMITED` | over 30 calls per IP in 10 minutes, or 60 per member per day |
| 503 | `LOW_GAS` | the relayer holds under 0.002 tQDAY |
| 503 | `DAILY_CAP` | the relayer reached `RELAY_DAILY_GAS_CAP_WEI` for the day (UTC) |
| 503 | `NOT_CONFIGURED` | `RELAYER_PRIVATE_KEY` is missing or is a public test key |
| 503 | `RPC_BUSY` | the Aevum RPC did not answer in time (8 s a try, 2 retries). Before sending: nothing was sent, try again. After a send that timed out even when retried: the action may still go through, so check the circle in a minute |
| 500 | `INTERNAL` | anything unexpected (logged on the server) |

**Retries.** The relayer signs each transaction itself, so it knows the hash before sending
(`scripts/lib/send.ts`). If the RPC times out, it sends the *same* signed transaction once more: it cannot land
twice, and if the first one did arrive the node says so and that hash is returned. If the nonce was taken
("nonce too low", "replacement transaction underpriced", e.g. two requests at once), it signs again with a fresh
pending nonce, once. The secretary bot and the bidding agent send through the same helper and wait at most 60 s for a
receipt.

| `fn` | `target` | `args` (in order) | Signed by the member |
|---|---|---|---|
| `createCircleWithSig` | factory | `[params, organiser, deadline, sig]` | EIP-712 `OpenCircle` (factory domain `"Sovereign Factory"`, `"1"`) |
| `joinWithAuthorization` | circle | `[member, payeeName, payout, {validAfter, validBefore, v, r, s}]` | EIP-3009 `ReceiveWithAuthorization` on tUSD8, value = share, nonce = `joinNonce(member, payout, payeeName)` |
| `payWithAuthorization` | circle | `[member, {validAfter, validBefore, v, r, s}]` | EIP-3009, value = share, nonce = `payNonce(member, currentRound)` |
| `setStandingOrderWithSig` | circle | `[member, maxRounds, expiresAt, deadline, orderSig, {deadline, v, r, s}]` | EIP-712 `StandingOrder` + EIP-2612 `Permit` (value = share × maxRounds, spender = circle) |
| `revokeStandingOrderWithSig` | circle | `[member, deadline, sig]` | EIP-712 `RevokeStandingOrder` |
| `bidWithSig` | circle | `[member, discount, deadline, sig]` | EIP-712 `Bid` (round = currentRound) |
| `approveReleaseWithSig` | circle | `[member, deadline, sig]` | EIP-712 `ApproveRelease` |
| `requestPayeeChangeWithSig` | circle | `[member, payout, payeeName, deadline, sig]` | EIP-712 `ChangePayee` |
| `cancelPayeeChangeWithSig` | circle | `[member, deadline, sig]` | EIP-712 `CancelPayeeChange` |
| `leaveWithSig` | circle | `[member, deadline, sig]` | EIP-712 `Leave` |
| `setBidMandateWithSig` | circle (v2) | `[member, {agent, maxDiscount, expiresAt}, deadline, sig]` | EIP-712 `BidMandate { member, agent, maxDiscount, expiresAt, nonce, deadline }` |
| `revokeBidMandateWithSig` | circle (v2) | `[member, deadline, sig]` | EIP-712 `RevokeBidMandate { member, nonce, deadline }` |
| `closeAuction`, `release`, `cancelUnfilled`, `dissolve` | circle | `[]` | nothing (anyone may call; the rules decide) |
| `collect`, `withdrawFor` | circle | `[member]` | nothing (money only moves along the member's own fixed path) |

`params` for `createCircleWithSig` is the `SovereignCircle.Params` struct as an object:
`{ token, share, size, joinWindow, roundLength, graceLength, payeeDelay, maxDiscountBps, feeBps, quorumBps, securityBps, name }`
(`token` is ignored and forced to tUSD8 by the factory; send the tUSD8 address). v2 requires `payeeDelay` ≥ 3600
(1 hour); the app and scripts use `securityBps` 10000 (a winner's whole remaining dues are held back as security).

**Join nonce (v2).** `joinNonce` now includes `leftCount(member)`, so a member who left can join again. Read it from
the circle (`joinNonce(member, payout, payeeName)`) or compute it with `joinNonce(circle, member, payout, name, left)`
in `scripts/lib/sign.ts` (`left` = `leftCount(member)`, `0n` for anyone who never left; `null` for a v1 circle).

### Bid mandates (v2): a member's bidding agent

A member can let an agent bid for them, like a proxy bid on eBay. They sign `BidMandate` (circle domain) naming the
agent, a cap `maxDiscount` (tUSD8 units, at most the circle's `maxDiscount()`), and `expiresAt` (unix seconds). The
`nonce` is `circle.nonces(member)`. The relayer submits it with `setBidMandateWithSig`; the short-window rule applies
to the signature's `deadline` only, since a mandate may last the whole circle. `mandateOf(member)` returns
`{ agent, expiresAt, active, maxDiscount }`.

The agent then calls `agentBid(member, discount)` itself. That call is **not** relayed (`400 NOT_ALLOWED`): the circle
only accepts it from the named agent, before expiry, with `discount` ≤ the cap, from a member who `isEligible` (paid
every round so far, has not won), and above the best bid. Sovereign's own agent is `0x3149…439f` (in
`deployments/aevum.json` as `agent`, run by the secretary bot, `bot/agent.ts`): for each live mandate naming it, it
bids 0 if nobody has bid, else the best bid plus one step (`max(1, pot / 100)`), never past the cap. When two mandates
meet it settles the war in two bids, as eBay does: the runner-up's proxy bids its own cap, then the leader's proxy bids one
step over it (or its cap, if lower), so the higher cap wins at about the lower cap plus one step. It places at most 6 bids per
circle per round and 60 an hour from its key (the Steward account: at most 10 ops per circle per hour), and does not bid
where the share is below 0.01 tUSD8 unless the circle is a practice circle. A member stops it at once with `revokeBidMandateWithSig`.
In practice circles (a "Practice · " name **and** the app's practice rules: 3 seats, 0.01 tUSD8, 100% security, 1% fee,
30% max discount, 60% quorum, 1-hour payee delay, 15-minute grace, rounds of 60 to 120 s; a name alone is not enough) the
bot gives one demo member a mandate (cap 15% of the pot, always below the circle's limit),
so a visitor has a rival to outbid.

Circle EIP-712 domain: `{ name: "Sovereign", version: "1", chainId: 44005, verifyingContract: <circle> }`.
tUSD8 domain: `{ name: "tUSD8", version: "2", chainId: 44005, verifyingContract: 0x4565…3483 }`.
Type definitions: `scripts/lib/sign.ts` (shared by the app, the relayer and the bot).

### Rails (why the relayer is safe to leave open)
- **Allow-list:** only the functions above (own keys of the list: `constructor`, `__proto__`, `toString` are refused), only on the factory or on `isCircle` circles. Anything else: `400 NOT_ALLOWED`.
- **Simulate first:** every call is simulated; a call that would revert is refused with the decoded reason (`400 WOULD_REVERT`) and never costs gas.
- **Short signatures:** EIP-3009 windows (`validBefore - now`) and EIP-712 `deadline`s must be at most 1 hour ahead (`400 WINDOW_TOO_LONG`), so a leaked signature dies fast.
- **Rate limits:** per IP 30 calls / 10 min and per member 60 calls / day; a global daily gas cap. `429 RATE_LIMITED`.
  ⚠️ Limits live in memory per server instance (fine for one instance; use a shared store before real traffic).
- **The relayer key holds only gas (tQDAY), never stablecoins**, and can only reach the paths above, which already
  cannot move a member's money anywhere but into their circle or to their own locked payee.

## `POST /api/faucet`

Starter money for people trying the app: `{ "address": "0x…" }` → `200 { "hash", "explorer", "amount": "30000" }`
(`amount` in tUSD8 units, 6 decimals). Sends **0.03 tUSD8** (enough for a practice circle at 0.01 a round). Once per
address, 3 per IP per day, and only if the address holds less than 0.03 tUSD8. Members never need tQDAY (everything is
relayed). The once-per-address list and the per-IP counter live in memory, per instance.

```bash
curl -s -X POST https://app.sovereign.exprmnts.fun/api/faucet -H 'content-type: application/json' \
  -d '{"address":"0x<your new test wallet>"}'
# 200 {"hash":"0x…","explorer":"https://explorer-test.qday.info/tx/0x…","amount":"30000"}
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `BAD_ADDRESS`, `BAD_JSON`, `BAD_REQUEST` | `address` missing or not an address; the body is not valid JSON or not a JSON object |
| 400 | `HAS_FUNDS` | the address already holds 0.03 tUSD8 or more |
| 429 | `ALREADY_SENT` | this address already got its starter tUSD8 |
| 429 | `RATE_LIMITED` | 3 requests from this IP today |
| 503 | `EMPTY` | the faucet holds under 0.03 tUSD8 (QDay's Discord `/faucet` gives 5 tUSD8) |
| 503 | `NOT_CONFIGURED` | `FAUCET_PRIVATE_KEY` is missing or is a public test key |

The app turns every faucet error into a plain sentence that points to QDay's Discord `/faucet` (5 tUSD8), and every relayer code into a sentence a member can act on (`web-src/app/ui.ts`).

## `POST /api/steward`

The Steward turns a member's goal in plain words into a bid mandate they can read, change and sign. **The model
proposes, the contract decides.** Nothing is signed or sent here: the answer only fills in the app's mandate form, and
only the member's own signature (then `setBidMandateWithSig` through `/api/relay`) turns the agent on.

```json
{ "circle": "0x<v2 circle>", "member": "0x<member address>", "goal": "I need the pot early for shop stock, never more than 15%" }
```

```bash
curl -s -X POST https://app.sovereign.exprmnts.fun/api/steward -H 'content-type: application/json' \
  -d '{"circle":"0x<circle address>","member":"0x<member address>","goal":"Only if it is cheap"}'
```

Response `200`:

```json
{ "maxDiscount": "4500", "pct": 15, "expiresAt": "1796933620", "rounds": 1,
  "reason": "The fixed rule: you wrote 15%, so the cap is 15% of the pot, cut to the circle's limit if higher.",
  "source": "rules", "clamped": false, "circleLimit": "9000", "pot": "30000", "eligible": true }
```

| Field | Meaning |
|---|---|
| `maxDiscount` | the proposed cap, tUSD8 units (6 decimals), decimal string; always ≤ `circleLimit` |
| `pct` | the cap as a percent of the pot |
| `expiresAt` | unix seconds, decimal string; always at or before the circle's expected end (this round's bidding end, or now, plus every round left at full length and grace) |
| `rounds` | how many rounds the proposal covers (at most the rounds left) |
| `reason` | one short sentence, at most 140 characters, shown to the member as is |
| `source` | `"model"` (a small Claude model wrote it) or `"rules"` (the fixed rule did) |
| `clamped` | `true` when what was asked went past the circle: a cap above its limit (or below zero), or more rounds than are left |
| `circleLimit`, `pot` | the circle's own discount limit and its pot, tUSD8 units |
| `eligible` | `circle.isEligible(member)` now (paid every round so far, has not won); a member who has not paid this round yet reads `false` until they pay |

**How it decides.** The function reads the circle from the chain (share, size, limit, round, the member's
eligibility). If `ANTHROPIC_API_KEY` is set, it asks a small Claude model (`STEWARD_API_MODEL`, default
`claude-haiku-5-5`) through the Anthropic Messages API: **no tools**, at most 200 tokens, a 12 s timeout, a system
prompt (shared with the bot, `scripts/lib/steward.ts`) that puts the goal and the circle name inside `<data>` as
untrusted data and asks for JSON only. The answer is parsed strictly. Without a key, after
`STEWARD_DAILY_MODEL_CAP` model calls in a day (default 500, per instance), or when the model is slow, fails or
answers anything but that JSON, the **fixed rule** answers instead: a percent written in the goal (`15%`), else 10%
of the pot. Either way the code then clamps the cap to the circle's limit and the expiry to the circle's expected end.

**The contract is still the guard.** Even a hijacked model can at worst propose numbers the member then reads, can
change, and signs (or not). The circle refuses a mandate above its limit (`BadMandate`), and checks every `agentBid`
against the signed cap and expiry (`NotAgent`, `MandateExpired`, `OverMandate`). The function never logs the goal,
only a 12-character hash of it.

| HTTP | `code` | When |
|---|---|---|
| 400 | `BAD_ADDRESS`, `BAD_JSON`, `BAD_REQUEST` | `circle` or `member` missing or not an address; the body is not valid JSON or not a JSON object |
| 400 | `BAD_GOAL` | `goal` missing, empty or longer than 280 characters |
| 400 | `NOT_ALLOWED` | `circle` is not a circle of the current (v2) factory (`isCircle`); v1 circles have no mandates |
| 400 | `NOT_MEMBER` | `member` is not a member of that circle |
| 400 | `CIRCLE_DONE` | the circle has finished |
| 405 | `METHOD` | not a POST |
| 429 | `RATE_LIMITED` | over 12 requests per IP in 10 minutes (in memory, per instance) |
| 503 | `RPC_BUSY` | the Aevum RPC did not answer in time |
| 500 | `INTERNAL` | anything unexpected (logged on the server) |

## `GET /api/health`

Is the service set up and funded? Returns no secrets, only addresses derived from the keys.

```bash
curl -s https://app.sovereign.exprmnts.fun/api/health
```

```json
{
  "ok": true,
  "version": "v2",
  "block": "5308175",
  "factory": "0x578caD8b205a9d7C005A5b881146D7205fd172B6",
  "previousFactories": ["0xc81C215C64A5145067f56DD461Cb058f05A7c898"],
  "agent": "0x31497cF442d889078D0e79212254eb648643439f",
  "agentGas": "0.05",
  "relayer": "0x…",
  "relayerGas": "0.4182",
  "faucet": "0x…",
  "faucetUsd8": "4.2"
}
```

| Field | Type | Meaning |
|---|---|---|
| `ok` | boolean | `true` when both `RELAYER_PRIVATE_KEY` and `FAUCET_PRIVATE_KEY` are set and valid |
| `version` | string | the contract version new circles get (`"v2"`) |
| `block` | decimal string | latest Aevum block number the function saw |
| `factory` | address | the factory new circles open on (`deployments/aevum.json`, or `SOVEREIGN_FACTORY`) |
| `previousFactories` | address[] | earlier factories whose circles the relayer still accepts |
| `agent` | address | Sovereign's bidding agent, the address members name in a `BidMandate` |
| `agentGas` | decimal string | the agent's balance **in tQDAY** |
| `relayer` | address or `null` | the relayer's address; `null` if its key is not set |
| `relayerGas` | decimal string or `null` | the relayer's balance **in tQDAY** (not wei), e.g. `"0.4182"` |
| `faucet` | address or `null` | the faucet's address; `null` if its key is not set |
| `faucetUsd8` | decimal string or `null` | the faucet's balance **in tUSD8** (not units), e.g. `"4.2"` |

The example numbers are illustrative. Errors: `503 RPC_BUSY` if the RPC does not answer in time.
