<div align="center">

<img src="web/favicon.svg" width="72" alt="Sovereign logo: a gold crown on black" />

# Sovereign

**Bid for the pot. Nobody runs off with it.**

A savings circle on QDay Aevum, in tUSD8: everyone pays in each round, and whoever bids the biggest discount takes the pot.<br />
Members only sign, never pay gas. The pot can only go to a named, locked payee. There is no owner and no admin key.

**[Open the app](https://app.sovereign.exprmnts.fun)** · [Try a practice circle (no wallet)](https://app.sovereign.exprmnts.fun/?mode=demo) · [Website](https://sovereign.exprmnts.fun) · [On-chain proof](docs/PROOF.md) · [One-minute check for judges](AGENTS.md)

[![Aevum testnet](https://img.shields.io/badge/QDay_Aevum-testnet_44005-c08a5d)](https://explorer-test.qday.info/address/0xc81C215C64A5145067f56DD461Cb058f05A7c898)
[![Contracts verified](https://img.shields.io/badge/contracts-verified-2ea44f)](https://explorer-test.qday.info/address/0x5a2F6Aa2659F196E8AbfA42FF85E8d11F4c83922)
[![Tests: 49 + 1 fork](https://img.shields.io/badge/tests-49_%2B_1_fork-2ea44f)](test/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

![The Sovereign website: "Bid for the pot. Nobody runs off with it.", with a live phone showing the proof circle](docs/images/hero.jpg)

> **Demo video: link coming.**

<p align="center">
<a href="#sovereign-in-30-seconds">In 30 seconds</a> ·
<a href="#live-on-aevum-testnet-chain-44005">Live</a> ·
<a href="#how-it-works">How it works</a> ·
<a href="#try-it">Try it</a> ·
<a href="#aevum--qday-technology">Aevum technology</a> ·
<a href="#how-it-fits-the-judging-criteria">Judging criteria</a> ·
<a href="#security">Security</a> ·
<a href="#reproduce-it-step-by-step">Reproduce</a>
</p>

## Sovereign in 30 seconds

- **An old way to save, without the old risk.** In a savings circle (a hui in Hong Kong and Taiwan, a chit fund in India,
  a kye in Korea) everyone pays the same share each round and one member takes the whole pot. In the bidding kind, whoever
  needs it soonest bids the biggest discount, and the discount is shared by everyone as a dividend. The weak point has always
  been trust: the organiser holds the cash, a winner stops paying, or the pot goes to the wrong person.
- **Nobody holds the pot.** Each circle is its own contract with no owner, admin or upgrade key. The organiser earns a
  fee the contract caps at 5% of a pot, taken only out of the discount.
- **Members only sign.** Joining, paying, bidding, approving, standing orders and payee changes are EIP-3009 or EIP-712
  signatures. Our relayer pays the gas and cannot change a single detail. In the proof circle the three members still hold
  0 tQDAY and have never sent a transaction.
- **The pot goes only to a named, locked payee.** The payee is fixed when the auction closes. A change waits a delay
  everyone sees, and one signature cancels it, so a stolen key cannot quietly redirect a pot.
- **Crowdfunding that takes turns.** Joining is an all-or-nothing pledge: if the circle does not fill by its deadline,
  every pledge comes back. Each round the whole group funds one member's goal, and everyone is a backer and a recipient once.

Built during the QDay Aevum Builder Challenge #1, Crowdfunding track. See [Hackathon notes](#hackathon-notes).

## Live on Aevum testnet (chain 44005)

| What | Where |
|---|---|
| App, with Live and Demo modes and the gasless relayer | [app.sovereign.exprmnts.fun](https://app.sovereign.exprmnts.fun) ([health](https://app.sovereign.exprmnts.fun/api/health)) |
| Website: how it works, live feed of every circle, security, proof | [sovereign.exprmnts.fun](https://sovereign.exprmnts.fun) |
| SovereignFactory (verified) | [`0xc81C215C64A5145067f56DD461Cb058f05A7c898`](https://explorer-test.qday.info/address/0xc81C215C64A5145067f56DD461Cb058f05A7c898) · [deploy tx](https://explorer-test.qday.info/tx/0x046cd5161240b79c31665208f304e228fbb3eba617a6479771081a452c884187) |
| SovereignCircle implementation (verified) | [`0x5a2F6Aa2659F196E8AbfA42FF85E8d11F4c83922`](https://explorer-test.qday.info/address/0x5a2F6Aa2659F196E8AbfA42FF85E8d11F4c83922) · [deploy tx](https://explorer-test.qday.info/tx/0x6209a41d78c622304331520e06bb259c16d7db2379ef1a19cf9b60f77bbdaf44) |
| tUSD8, QDay's test dollar (6 decimals, EIP-3009 and EIP-2612) | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| A whole 3-member circle, 29 transactions, members paid no gas | [Family Circle `0xa6E0…6831`](https://explorer-test.qday.info/address/0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831) · [table](docs/PROOF.md#1-a-whole-circle-live-2026-11-22-2116-utc) |
| The safety paths, 34 transactions | [unfilled circle refunded, stalled circle dissolved, security pays a missed share, standing order revoked, relayer refusal](docs/PROOF.md#2-the-safety-paths-live-2026-11-22-2119-utc) |
| A practice circle played through the app in headless Chrome, 1 Dec 2026: 27 transactions, our player won round 1 with a signed bid | [Practice · Mei `0xa5Cd…E631`](https://explorer-test.qday.info/address/0xa5Cd6a3081bDF660B6E9D6208D8A4facbc97E631) · [opened](https://explorer-test.qday.info/tx/0x653a24595bca56cb990e5a9054fc2b6f45ea4fe92a2099b91cf251f601645303) · [bid](https://explorer-test.qday.info/tx/0x17f2d0a7d2b610ee4d2e30dd7b57191d7e0b72042b781410f25fc9a2f400576c) · [last release](https://explorer-test.qday.info/tx/0x9e3f2828bbdfc923b65f725eec4057e2c02cce67a6309b134d2e54cbea22b43d) |
| RPC · explorer | `https://rpc-test.qday.info` · [explorer-test.qday.info](https://explorer-test.qday.info) |

The same addresses, with deploy blocks, are in [`deployments/aevum.json`](deployments/aevum.json).

As of 1 December 2026, the factory has opened 5 circles (`circleCount()`), and they have paid out 9 pots to
locked payees. That is 90 transactions on the explorer: 29 + 34 in [`docs/PROOF.md`](docs/PROOF.md) (22 November) and 27 in the
practice circle (1 December, 13:23 to 13:32 UTC). In the proof circle and the practice circle, every member still has nonce 0 and 0 tQDAY.

## How it works

```mermaid
flowchart LR
  J["Join: sign a pledge<br/>(first share)"] -->|"circle fills"| P["Each round:<br/>everyone pays a share<br/>(signature or standing order)"]
  J -->|"not full by deadline"| X["Cancelled:<br/>every pledge refunded"]
  P --> B["Bid a discount<br/>(highest wins)"]
  B --> C["Close: payee<br/>locked for this pot"]
  C --> A["Members approve<br/>(quorum)"]
  A --> R["Release: pot minus discount<br/>to the locked payee"]
  R -->|"discount"| D["Dividend to all,<br/>capped organiser fee"]
  R -->|"next round"| P
  R -->|"last round"| W["Payout: dividends and<br/>held security"]
```

1. **Open.** The organiser signs the circle's rules (share, members, round length, grace period, payee delay, highest
   discount, fee, quorum, security) and the relayer submits `createCircleWithSig`. The factory makes the circle as an
   EIP-1167 clone. Nobody can change the rules afterwards.
2. **Join with a pledge.** Each member signs an EIP-3009 `ReceiveWithAuthorization` for one share and names a payee. The
   nonce binds the circle, the member and the payee, so the relayer can't redirect it. When the last seat fills, round 1
   starts, already paid.
3. **Pay each round.** By signature (EIP-3009, nonce bound to the round), or by a **standing order**: exactly one share a
   round, at most N rounds, until it expires, revocable with one signature. Anyone may trigger `collect`; it can only move
   one share from the member into the circle.
4. **Bid.** Members who paid and have not won sign an EIP-712 bid. A new bid must beat the best one, up to the circle's
   discount cap. With no bids, the earliest-joined member who has not won takes the pot at no discount.
5. **Close and lock.** After bidding ends anyone calls `closeAuction`. The winner's payee is fixed now; a change that
   matures later cannot touch this pot. A past winner who did not pay is covered from their held security.
6. **Approve and release.** A quorum signs the approval, seeing the payee's name and address. Then anyone calls `release`:
   the pot minus the discount goes to the locked payee; part of it is held as security against the winner's later shares;
   the discount pays the capped organiser fee and the rest is shared by every member.
7. **Finish.** After the last round, `withdrawFor` pays each member's dividends and leftover security to their own payee.
   If a round stalls past the grace period, anyone may `dissolve` and the rest goes back pro rata.

The secretary bot ([`bot/secretary.ts`](bot/secretary.ts)) does the "anyone may call" steps for every circle, so members
never have to. It is a convenience: everything it does, anyone may do, and it holds only gas.

![A practice circle in the app: start it with two bot members, bid for the pot, and see it paid to your payee](docs/images/app-round.jpg)

<details>
<summary>Architecture: who talks to whom</summary>

<br />

```mermaid
flowchart LR
  subgraph Member["Member's device"]
    W["Wallet<br/>(test wallet in the browser,<br/>or MetaMask / Rabby)"]
    A["Sovereign app<br/>app.sovereign.exprmnts.fun"]
  end
  subgraph Vercel["Serverless API (same origin)"]
    R["/api/relay<br/>allow-list · isCircle check<br/>simulate first · 1-hour windows<br/>rate limits · daily gas cap"]
    F["/api/faucet<br/>0.03 tUSD8 once per address"]
  end
  subgraph Aevum["QDay Aevum testnet (chain 44005)"]
    FA["SovereignFactory<br/>createCircleWithSig · isCircle"]
    C["SovereignCircle clones<br/>(EIP-1167)"]
    T["tUSD8<br/>EIP-3009 · EIP-2612"]
  end
  B["Secretary bot<br/>bot/secretary.ts"]
  S["Site sovereign.exprmnts.fun<br/>reads the chain directly"]

  A -- "asks to sign" --> W
  W -- "EIP-3009 / EIP-712 / EIP-2612 signature" --> A
  A -- "POST {target, fn, args}" --> R
  A -- "POST {address}" --> F
  A -- "reads (eth_call, logs)" --> C
  R -- "gas-only key sends the tx" --> FA
  R -- "gas-only key sends the tx" --> C
  FA -- "clones" --> C
  C -- "receiveWithAuthorization / permit / transfer" --> T
  F -- "transfer" --> T
  C -- "events" --> B
  B -- "collect · closeAuction · release<br/>withdrawFor · cancelUnfilled · dissolve" --> C
  C -- "events" --> S
```

</details>

<details>
<summary>One round, message by message</summary>

<br />

Three members, Ah Ming, Kitty and Wing. Joining fills the circle and starts round 1 (the pledges are round 1's payments).

```mermaid
sequenceDiagram
  autonumber
  actor M as Member (wallet)
  participant App as Sovereign app
  participant R as /api/relay
  participant C as SovereignCircle
  participant T as tUSD8
  participant B as Secretary bot (or anyone)

  M->>App: Join: name a payee
  App->>M: sign EIP-3009 ReceiveWithAuthorization (one share, nonce binds circle + member + payee)
  App->>R: joinWithAuthorization(member, payeeName, payout, sig)
  R->>C: simulate, then send (relayer pays gas)
  C->>T: receiveWithAuthorization: the pledge moves into the circle
  Note over C: last seat filled: round 1 starts, the pledges count as round 1

  M->>App: Pay the next round
  App->>R: payWithAuthorization(member, sig) (nonce binds the round)
  R->>C: send
  C->>T: one share into the circle
  B->>C: collect(member) for anyone with a standing order (exactly one share)

  M->>App: Bid a discount
  App->>R: bidWithSig(member, discount, deadline, EIP-712 sig)
  R->>C: send (must beat the best bid, within the circle's cap)

  B->>C: closeAuction() once bidding time is over
  Note over C: highest bid wins (no bids: earliest-joined non-winner).<br/>The winner's payee is locked now

  M->>App: Approve the release (sees the payee name and address)
  App->>R: approveReleaseWithSig(member, deadline, sig)
  R->>C: send (until the quorum is reached)

  B->>C: release()
  C->>T: pot minus discount minus security to the winner's locked payee
  Note over C: discount = organiser fee (capped) + dividend shared by all members.<br/>Security is held against the winner's later shares

  Note over C: after the last round the circle is Completed
  B->>C: withdrawFor(member)
  C->>T: dividends and leftover security to each member's own payee
```

</details>

The rules in plain words, with every limit: [`docs/RULES.md`](docs/RULES.md).

## Try it

### 1. A practice circle in the app (about 8 minutes, no wallet, no gas)

1. Open [app.sovereign.exprmnts.fun/?mode=demo](https://app.sovereign.exprmnts.fun/?mode=demo) and tap **Create my wallet**.
   **You see** a test wallet made in your browser, and the starter faucet sends it $0.03 of tUSD8.
2. Tap **Start a circle**, type your name and tap **Start the circle**. **You see** "Signing the circle's rules on this
   device, no gas" and "The relayer submits it and pays the gas", then "Waiting for friends". Ah Ming and Kitty, two bot
   members run by the secretary, sign their pledges and join within seconds.
3. Round 1 opens with everyone already paid (the pledges). Tap **Bid**, raise the discount, and tap **Sign the bid**. **You see**
   what you would take of the pot, the circle's cap, "Gas you pay: none", and then your bid as the best one.
4. When bidding ends, tap **Close the auction** or let the secretary do it (anyone may). If you won, the pot goes to your
   payee once the quorum approves (the two bots' approvals are enough). In later rounds you pay by signing.
5. After round 3, the secretary pays out your dividends and held security. **You see** "Circle complete" and every move
   in "Recent activity", each with its transaction. Your wallet never held tQDAY.

> [!NOTE]
> Each round's bidding lasts two minutes, so a practice circle takes about 8 minutes. Practice circles use the same
> factory and contracts as real ones, and every move is a real testnet transaction.

<p align="center"><img src="docs/images/app-demo.jpg" width="280" alt="Demo mode in the app: Save together. Bid for the pot." /></p>

### 2. A real circle with friends (Live mode)

1. Open [the app](https://app.sovereign.exprmnts.fun) and make a test wallet, or connect MetaMask or Rabby (the app adds
   the Aevum network for you).
2. Get test money: the app's starter faucet gives 0.03 tUSD8 per new wallet; QDay's own faucet in its
   [Discord](https://discord.gg/bYPhjmrSfK) (`/faucet <address>`) gives 1 tQDAY and 5 tUSD8.
3. Open a circle (name, share, members, round length) and send the invite link. Round 1 starts when the last member joins.

### 3. Check it without a wallet

- **The proof:** [`docs/PROOF.md`](docs/PROOF.md) links all 63 transactions, and the
  [proof page](https://sovereign.exprmnts.fun/proof) reads the same circles straight from the chain.
- **The members paid no gas:** the three members of the proof circle have nonce 0 and 0 tQDAY
  ([commands in AGENTS.md](AGENTS.md#3-the-chain-says-what-the-readme-says-needs-foundrys-cast)).
- **The relayer's refusals:** ask it to close an auction that is already closed, or to call a function that is not on its list:

  ```bash
  curl -s https://app.sovereign.exprmnts.fun/api/health
  # {"ok":true,"block":"…","factory":"0xc81C…c898","relayer":"0x…","relayerGas":"<tQDAY>","faucet":"0x…","faucetUsd8":"<tUSD8>"}

  curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
    -d '{"target":"0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831","fn":"closeAuction","args":[]}'
  # {"error":"That action is not possible at this stage of the circle.","code":"WOULD_REVERT"}   (refused in simulation, no gas spent)
  ```

  Request and response shapes, error codes and a curl example per endpoint: [`docs/API.md`](docs/API.md).

![The proof page: verified contracts, tests, relayer and rules, each linked, above the whole circle and the safety paths](docs/images/proof.jpg)

## Aevum / QDay technology

Where each piece is in the code, and where it runs on the testnet.

| What | Code | Notes |
|---|---|---|
| Gasless join and pay: EIP-3009 `receiveWithAuthorization` on tUSD8, nonce bound to the action | [`joinNonce`, `payNonce`](src/SovereignCircle.sol#L365-L372), [`_receive`](src/SovereignCircle.sol#L499-L501) | The nonce binds circle, member, payee (join) or round (pay), so a signature can't be replayed or redirected ([`test_RelayerCannotChangeSignedPayout`](test/Join.t.sol#L34), [`test_PaySignatureCannotBeReusedNextRound`](test/AuctionRelease.t.sol#L135)). [A signed join](https://explorer-test.qday.info/tx/0xceb871df1e5266dc4d415e2a7538617116147aa94ec6d8efb8981c16f6b2e12d) |
| Every other action as an EIP-712 signature, with EIP-1271 smart-account support | [`_checkSig`](src/SovereignCircle.sol#L946-L949) (OpenZeppelin `SignatureChecker`) | Per-member nonces and a deadline on every message; the circle's address is in the domain ([`test_SignatureForOneCircleFailsInAnother`](test/Join.t.sol#L44)) |
| Gasless open: the organiser signs, anyone submits | [`createCircleWithSig`](src/SovereignFactory.sol#L47) | [`test_GaslessOpenMakesSignerTheOrganiser`](test/Factory.t.sol#L63) |
| One factory, circles as EIP-1167 clones; `isCircle` for the relayer | [`_create`](src/SovereignFactory.sol#L81-L92), [`isCircle`](src/SovereignFactory.sol#L21) | Each circle has its own address and pot; the factory holds no money |
| Scoped standing order: one share a round, at most N rounds, expiry, revocation; EIP-2612 permit | [`collect`](src/SovereignCircle.sol#L506-L514), [`setStandingOrderWithSig`](src/SovereignCircle.sol#L546-L564), [`revokeStandingOrderWithSig`](src/SovereignCircle.sol#L577) | 11 tests in [`test/StandingOrder.t.sol`](test/StandingOrder.t.sol), incl. a front-run permit. [Revoked on chain](docs/PROOF.md#d-standing-order-revoked-it-can-no-longer-collect) |
| Payee lock: delayed, visible, cancellable change; payee fixed at close | [`_requestPayee` / `_cancelPayee` / `_settlePayee`](src/SovereignCircle.sol#L632-L665), [fixed at close](src/SovereignCircle.sol#L742-L747) | 7 tests in [`test/PayeeLock.t.sol`](test/PayeeLock.t.sol). On chain: [request](https://explorer-test.qday.info/tx/0x3710b1c1566e6f15a0263ee44ad0527aabedd714e9ea42d6218b98da1ab6d4bd), [cancelled with one signature](https://explorer-test.qday.info/tx/0x638a66194c0fdd686eaa4d2f933c15ba0945548feabfd3a7559b1b836ce30551) |
| Spend cap for the organiser: fee at most 5% of a pot, only from the discount | [`MAX_FEE_BPS`](src/SovereignCircle.sol#L34), [checked](src/SovereignCircle.sol#L269), [`quotePayout`](src/SovereignCircle.sol#L756-L773) | |
| Held security covers a winner who stops paying | [`closeAuction`](src/SovereignCircle.sol#L715-L726), [`quotePayout`](src/SovereignCircle.sol#L756-L773) | [On chain](docs/PROOF.md#c-a-past-winner-stops-paying-held-security-pays-the-share) |
| Refunds: unfilled circle, stalled circle | [`cancelUnfilled`](src/SovereignCircle.sol#L463), [`dissolve`](src/SovereignCircle.sol#L913-L926) | On chain: [refunded](docs/PROOF.md#a-circle-does-not-fill-pledges-refunded), [dissolved](docs/PROOF.md#b-round-stalls-circle-dissolved-refunds-pro-rata) |
| Relayer with least privilege | [allow-list](api/relay.ts#L19-L36), [`isCircle` check](api/relay.ts#L144-L150), [1-hour windows](api/relay.ts#L153-L159), [simulate first](api/relay.ts#L166-L183), [daily gas cap](api/relay.ts#L115-L128), [refuses public test keys](api/lib/shared.ts#L26-L27) | 13 checks in [`scripts/test-relay.ts`](scripts/test-relay.ts) |
| Shanghai EVM: no Cancun opcodes | [`foundry.toml`](foundry.toml), QDay's [`tools/check-shanghai.mjs`](tools/check-shanghai.mjs) | `make build` fails on any Cancun opcode |
| Chunked log reads (Aevum caps `eth_getLogs` at 1,000 blocks) | [`scripts/lib/aevum.ts`](scripts/lib/aevum.ts) | Same approach in the site and app |

## How it fits the judging criteria

| Criterion | Where to look |
|---|---|
| UX and pitch | A practice circle in [demo mode](https://app.sovereign.exprmnts.fun/?mode=demo) needs no wallet, no gas and no friends; every step says in plain words what you sign and what the relayer does. The [website](https://sovereign.exprmnts.fun) explains a round in five steps. |
| Reliable end-to-end demo with transactions | [63 testnet transactions](docs/PROOF.md), each linked to the explorer, plus the practice circle above; the [live feed](https://sovereign.exprmnts.fun/live) reads every circle from the chain. |
| Documentation | Flowcharts [above](#how-it-works), [environment variables](#environment-variables), [addresses](#live-on-aevum-testnet-chain-44005), [reproduction](#reproduce-it-step-by-step), [rules](docs/RULES.md), [API](docs/API.md), [one-minute check](AGENTS.md). |
| Innovation | A bidding savings circle with no organiser custody: the auction, dividend, held security and payee lock are all contract rules, and every member move is a signature. |
| Technical quality and platform integration | Gasless EIP-3009 + EIP-712 with a least-privilege relayer, scoped standing orders, payee lock, revocation, EIP-1167 clones, Shanghai-checked bytecode; [49 tests + 1 fork test](#reproduce-it-step-by-step) on the real tUSD8. |
| Real-world utility | Savings circles are how families and small shops across Asia, Africa and Latin America save and borrow. Sovereign fixes their trust problem, and the organiser fee (capped at 5%) is the business model. |
| Safety and controls | Least privilege (relayer and bot hold only gas), expiry (1-hour signatures, standing orders expire), spend caps (one share a round, at most N rounds; fee cap), revocation (orders, payee changes), audit trail (every move is an event; [proof](docs/PROOF.md)). See [Security](#security). |

**Why this is crowdfunding.** Every member crowdfunds every other member's pot, round by round: each round the whole group
funds one member's goal (a shop's stock, school fees, a deposit), and over the life of the circle everyone is a backer and
a recipient exactly once. Joining is a pledge under the all-or-nothing rule: in
[PROOF.md section A](docs/PROOF.md#a-circle-does-not-fill-pledges-refunded) a 3-member circle closed with 1 member, was
cancelled, and Ah Ming got his whole 0.05 tUSD8 back.

## Security

### What each risk meets

| Risk | What the contract does |
|---|---|
| The organiser runs off with the pot | There is no owner, admin, upgrade or withdraw function. The organiser only gets a fee, capped at 5% of the pot and taken from discounts only. |
| A winner stops paying | Part of each winner's pot (half by default, never more than they still owe) is held as security and pays their later shares while it lasts ([on chain](docs/PROOF.md#c-a-past-winner-stops-paying-held-security-pays-the-share)). |
| A stolen key redirects the pot | Every pot goes to a named, locked payee. A change waits a delay the circle sets (the app offers 5 minutes to 48 hours), every member sees it, and one signature cancels it ([on chain](docs/PROOF.md#1-a-whole-circle-live-2026-11-22-2116-utc), steps 14 and 15). |
| The circle never fills | Joining is a pledge. If the circle is not full by its deadline, every pledge is refunded ([on chain](docs/PROOF.md#a-circle-does-not-fill-pledges-refunded)). |
| A round stalls | Anyone can dissolve the circle; what is left goes back pro rata, and held security joins that pool ([on chain](docs/PROOF.md#b-round-stalls-circle-dissolved-refunds-pro-rata)). |
| Forgetting to pay | A standing order: exactly one share per round, at most N rounds, expires, revocable at any time ([revoked on chain](docs/PROOF.md#d-standing-order-revoked-it-can-no-longer-collect)). |
| Members have no gas token | Every action is a signature (EIP-3009, EIP-712, EIP-2612); the relayer submits it. |

### What a stolen relayer or bot key can do

Very little. The relayer and the secretary hold only tQDAY (gas), never stablecoins.
- The relayer only calls the 16 functions on its [allow-list](api/relay.ts#L19-L36), only on the factory or on circles
  `factory.isCircle()` confirms. Every amount, round, payee and discount is inside the member's signature, so it can't
  change what was signed ([`test_RelayerCannotChangeSignedPayout`](test/Join.t.sol#L34),
  [`test_RelayerCannotAlterSignedPayee`](test/PayeeLock.t.sol#L82), [`test_SignedOrderCannotBeReplayedOrAltered`](test/StandingOrder.t.sol#L100)).
- The functions anyone may call (`closeAuction`, `release`, `collect`, `withdrawFor`, `cancelUnfilled`, `dissolve`) only move
  money along paths the contract already fixed: into the circle, or to a member's own locked payee.
- So the worst a stolen key can do is stop relaying, or spend its own gas. Members can always call the contract directly.

### What the contracts guarantee
- **Money is conserved and the circle is always solvent.** Invariant tests over random action sequences check it
  ([`test/Invariant.t.sol`](test/Invariant.t.sol)): no money created or lost, every withdrawal covered, nobody wins twice.
- **Signatures are single-use and short-lived.** Per-member nonces, used EIP-3009 nonces, the circle's address in every
  message, and the relayer refuses windows over 1 hour.
- **The pot can only reach the payee fixed at close**, and a payee change only matures after the circle's delay.
- **A standing order can take exactly one share a round**, at most `maxRounds` times, until `expiresAt`; revoking it, or
  removing the allowance, stops it ([`test_ZeroAllowanceStopsCollectionToo`](test/StandingOrder.t.sol#L75)).
- **The rules of a circle can't change after it opens.** No upgrade path, and the factory forces its own token
  ([`test_FactoryForcesItsOwnToken`](test/Factory.t.sol#L18)).

### What you trust us for
- **The relayer staying up.** It cannot move anyone's money, but it could stop relaying (or be down). Members can call the
  contract directly and pay their own gas; the app does not offer that fallback yet.
- **The secretary bot.** If it stops, circles still work: anyone can call its functions.
- **Rate limits and the gas cap** live in memory, per serverless instance.
- **Who a payee is.** Payee names are self-declared, not KYC. The lock stops a quiet redirect; it does not prove identity.

## Environment variables

Nothing reads a `.env` file automatically; set these in the shell, or in Vercel's project settings for the API.
A commented template is in [`.env.example`](.env.example).

| Variable | Used by | What it is | Default |
|---|---|---|---|
| `RELAYER_PRIVATE_KEY` | `api/relay.ts`, `api/health.ts` | The relayer's key. Holds only tQDAY (gas). Anvil's public keys 0 to 2 are refused. | none (relay answers `503 NOT_CONFIGURED`) |
| `FAUCET_PRIVATE_KEY` | `api/faucet.ts`, `api/health.ts` | Key that holds the tUSD8 the starter faucet sends (0.03 per address). | none (faucet answers `503 NOT_CONFIGURED`) |
| `RELAY_DAILY_GAS_CAP_WEI` | `api/relay.ts` | Most gas the relayer spends per UTC day, in wei. Counted in memory, per instance. | `50000000000000000` (0.05 tQDAY) |
| `TRUSTED_IP_HEADER` | `api/lib/shared.ts` | Header with the caller's IP for rate limits; `x-forwarded-for` is the fallback. | `x-vercel-forwarded-for` |
| `AEVUM_RPC` | `scripts/lib/aevum.ts` (so the API, bot and scripts), `Makefile` | Aevum RPC URL. Point it at a local anvil fork to run everything locally. The shipped browser bundles always use the public RPC. | `https://rpc-test.qday.info` |
| `SOVEREIGN_FACTORY` | `scripts/lib/aevum.ts` | Use a factory you deployed yourself instead of the one in `deployments/aevum.json`. | the deployed factory |
| `SOVEREIGN_KEYS` | `bot/secretary.ts`, `scripts/*.ts` | JSON file of throwaway test keys: `ops`, `relayer`, `secretary`, `ahming`, `kitty`, `wing`, `siumei`, each `{address, privateKey}`. | `~/.config/sovereign/accounts.json` |
| `TICK_MS` | `bot/secretary.ts` | How often the bot checks every circle, in ms. | `8000` |
| `PROOF_DIR` | `scripts/demo-circle.ts`, `scripts/edge-proofs.ts` | Where the proof JSON is written. Use another folder on a fork. | `docs/proof` |
| `RELAY_URL` | `scripts/edge-proofs.ts` | The relayer step E asks (a refused, simulated call). | `https://app.sovereign.exprmnts.fun/api/relay` |
| `PORT` | `scripts/serve-app.ts` | Port of the local app server. | `3000` |
| `ACCOUNT` | `Makefile` (`make deploy-aevum`) | Foundry keystore name to deploy with. | none |
| `TOKEN`, `IMPLEMENTATION` | `script/Deploy.s.sol` | Token for the factory, and an existing implementation to reuse. | tUSD8, deploy a new one |

## Reproduce it, step by step

Needs [Foundry](https://book.getfoundry.sh) (forge and anvil; tested with 1.8) and Node 22+.

**1. Build and test** (no keys, no network except the fork test's reads):
```bash
git clone --recursive https://github.com/nikhil-pn/sovereign && cd sovereign
npm install
make build       # compile + QDay's Shanghai opcode check (Aevum has no Cancun opcodes)
make test        # 49 unit, fuzz and invariant tests
make test-fork   # 1 fork test: a whole gasless circle against the REAL tUSD8 on a local fork of Aevum
```

**2. Start a local fork of Aevum** (terminal 1). `--block-time 1` mines a block every second like Aevum does; without it,
time stands still between transactions and the bot and the scripts wait forever.
```bash
anvil --fork-url https://rpc-test.qday.info --hardfork shanghai --block-time 1
```

**3. Fresh keys with gas and tUSD8, on the fork only** (terminal 2; everything below runs in this terminal unless noted):
```bash
export AEVUM_RPC=http://127.0.0.1:8545 SOVEREIGN_KEYS=.fork/accounts.json PROOF_DIR=.fork/proof
npx tsx scripts/fork-setup.ts        # refuses any RPC that is not localhost
export RELAYER_PRIVATE_KEY=$(node -p 'require("./.fork/accounts.json").relayer.privateKey')
export FAUCET_PRIVATE_KEY=$(node -p 'require("./.fork/accounts.json").ops.privateKey')
```

**4. Deploy** (optional). The fork already contains the verified factory from `deployments/aevum.json`, and everything
uses it by default. To deploy your own copy and use it instead:
```bash
KEY=$(node -p 'require("./.fork/accounts.json").ops.privateKey')
IMPL=$(forge create src/SovereignCircle.sol:SovereignCircle --rpc-url $AEVUM_RPC --private-key $KEY --legacy --broadcast | awk '/Deployed to:/{print $3}')
forge create src/SovereignFactory.sol:SovereignFactory --rpc-url $AEVUM_RPC --private-key $KEY --legacy --broadcast \
  --constructor-args 0x456569838f1d43009A91ebA4263147Afd7233483 $IMPL     # prints "Deployed to: <factory>"
export SOVEREIGN_FACTORY=<factory>
```
(`make deploy-aevum` runs `script/Deploy.s.sol` against the real testnet; on a fork prefer `forge create` as above,
because `forge script` would record the fork run in `broadcast/`.)

**5. Check the relayer's rails** (13 checks, in-process, against the fork):
```bash
npx tsx scripts/test-relay.ts
```

**6. Run the app and its API locally** (terminal 3, same exports as step 3):
```bash
npx tsx scripts/serve-app.ts         # http://127.0.0.1:3000  (live mode: http://127.0.0.1:3000/?mode=live)
curl -s http://127.0.0.1:3000/api/health
```
Use "Make a test wallet" in the app (a browser wallet would add the public Aevum RPC, not your fork). The faucet sends the
new wallet 0.03 tUSD8; then open a circle and invite a second browser profile, or open a practice circle in demo mode
and run the bot (step 8) to play the two bot members.

**7. A whole circle and the safety paths, on chain** (each writes its proof JSON to `$PROOF_DIR`; about 6 and 10 minutes,
because the rounds really run):
```bash
npx tsx scripts/demo-circle.ts                                            # the 29-transaction circle in PROOF.md section 1
RELAY_URL=http://127.0.0.1:3000/api/relay npx tsx scripts/edge-proofs.ts  # the 34 safety-path transactions in section 2
```
Run these **without** the bot: they close rounds and pay out themselves, and the bot would race them.

**8. The secretary bot** (keeps every circle on the factory moving; plays Ah Ming and Kitty in practice circles):
```bash
npx tsx bot/secretary.ts
```
On the real testnet it runs as a systemd user unit: [`bot/sovereign-secretary.service`](bot/sovereign-secretary.service).

**Rebuilding the front ends:** `bash scripts/build-site.sh` copies the proof JSON into `web/data/` for the site;
`bash scripts/build-app.sh` bundles `web-src/` into `web-app/` and `api/` into `web-app/api/` for Vercel.

## Known constraints

Stated plainly, so nobody has to find them:
- **Testnet only.** tUSD8 and tQDAY have no value. Nothing here has been audited.
- **The relayer is a single service.** It cannot move anyone's money, but it could stop relaying (or be down). Members can
  always call the contract directly (`join`, `pay`, `bid`, `approveRelease`, `leave`, ...) and pay their own gas; the app
  does not offer that fallback yet.
- **Rate limits and the daily gas cap live in memory, per serverless instance.** Fine for one instance; several instances
  each keep their own counters.
- **The secretary bot runs on one machine.** If it stops, circles still work: anyone (any member, the app, a script) can
  call `closeAuction`, `release`, `collect`, `withdrawFor`, `cancelUnfilled` and `dissolve`.
- **Two callers can race.** If you tap **Close the auction** just as the secretary closes it, yours is refused in
  simulation (already closed, no gas spent) and the sheet shows a red mark; the round carries on. Seen in our own practice run.
- **Bids are open.** Everyone sees the best bid, and a last-second bid can win; there is no auction extension yet.
- **Held security is half of a winner's pot by default** (a circle can choose 0 to 100%), never more than they still owe.
  It may not cover every later share of a winner who stops paying early in a long circle; dissolve then shares the loss pro rata.
- **Payee names are self-declared**, not KYC. The lock stops a quiet redirect; it does not prove who someone is.
- **EIP-712 actions use one nonce per member per circle**, so two signatures prepared at the same time conflict and the second must be signed again.
- **No QDay paymaster or session keys.** The starter kit lists no supported bundler or paymaster for this challenge, so
  gasless is EIP-3009 plus our own relayer, and the caps live in the circle contract.
- **No audit.** The tests (49 + a fork test), invariants and the on-chain runs are the evidence so far.

## Roadmap to mainnet

- **QDay mainnet (planned Q1 2027) with USD8**: the same contracts, pointed at USD8 instead of tUSD8.
- **QDay's paymaster and session-key smart accounts**, once officially supported, in place of our own relayer; the contract
  already accepts EIP-1271 smart-account signatures.
- **ERC-8004 identity for the secretary agent** when the registry opens, so members can see which agent tends their circle.
- **A shared store for rate limits and the gas cap**, so they hold across serverless instances.
- **An own-gas fallback in the app**: if the relayer is down, members send the same action directly.
- **An auction extension** against last-second sniping (a late bid extends bidding by a short window).
- **Per-action nonces**, so a member can prepare several signatures at once.
- **An external audit** before real money.
- **Distribution and revenue:** savings circles already live in community groups (families, market traders, migrant
  workers' groups, chat groups), so the plan is to grow through those groups and their organisers. The organiser fee is
  the revenue line: set per circle, taken only from discounts, and capped by the contract at 5% of the pot.

## Repository

```text
src/SovereignCircle.sol   one circle: pledges, rounds, auction, payee lock, standing orders, release, dissolve
src/SovereignFactory.sol  opens circles as EIP-1167 clones of one implementation; isCircle() for the relayer
src/interfaces/           the tUSD8 interface (ERC-20, EIP-2612 permit, EIP-3009)
test/                     49 unit, fuzz and invariant tests; the fork test on real tUSD8 (test/fork)
script/Deploy.s.sol       deploys the implementation and the factory
api/                      the gasless relayer, the starter faucet and a health check (Vercel functions)
bot/                      the secretary bot and its systemd unit
scripts/                  demo-circle, edge-proofs, test-relay, fork-setup, serve-app, build-site, build-app; lib/ (chain, signing, ABI)
web/                      the site (sovereign.exprmnts.fun): plain HTML, CSS and JS that read the chain directly
web-src/                  the app's TypeScript, built into web-app/ (app.sovereign.exprmnts.fun) by scripts/build-app.sh
deployments/aevum.json    addresses, deploy blocks and transactions
tools/check-shanghai.mjs  opcode check from the Aevum Starter Kit
```

**Docs:**

- [Rules in plain words](docs/RULES.md): every parameter and limit of a circle.
- [API](docs/API.md): the relayer, the faucet and the health check, with error codes and curl examples.
- [Proof](docs/PROOF.md): 63 testnet transactions, with the raw records in [`docs/proof/`](docs/proof/).
- [One-minute check](AGENTS.md): read-only commands for judges and AI screeners.
- [How AI was used](AI_USAGE.md) and [third-party code](NOTICE.md).

## Hackathon notes

- **Built during the QDay Aevum Builder Challenge #1** (DoraHacks). The repository's first commit is from 21 November 2026,
  inside the build window (16 November to 11 December 2026), and there is no earlier history.
- **Track:** Crowdfunding.
- **Team:** Nikhil P N (builder) and Hina Hanan (ideas and product direction).
- **Written with AI assistance:** the code and docs were written by Claude Code (Anthropic), directed and reviewed by the
  team. What the agent did, what the humans did, how it was checked and where the agent was wrong: [`AI_USAGE.md`](AI_USAGE.md).
- **Libraries:**
  - Contracts: OpenZeppelin Contracts v5.1.0 (`EIP712`, `ECDSA`, `SignatureChecker`, `SafeERC20`, `Clones`), forge-std.
  - Relayer, bot, scripts and app: `viem`, TypeScript, `tsx`, `esbuild`.
  - QDay's [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT): the Shanghai opcode check, and the
    gasless-payment pattern and relayer rails it is modelled on. Details in [`NOTICE.md`](NOTICE.md).
  - Hosting: Vercel (site, app and API functions).
- **License:** MIT. See [LICENSE](LICENSE).
