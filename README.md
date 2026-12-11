<div align="center">

<img src="web/favicon.svg" width="72" alt="Sovereign logo: a gold crown on black" />

# Sovereign

**Bid for the pot. Nobody runs off with it.**

A savings circle on QDay Aevum, in tUSD8: everyone pays in each round, and whoever bids the biggest discount takes the pot.<br />
Agents pay and bid for members under limits the members sign; the contract refuses everything else.<br />
Members only sign, never pay gas. The pot can only go to a named, locked payee. There is no owner and no admin key.

**[Open the app](https://app.sovereign.exprmnts.fun)** · [Try a practice circle (no wallet)](https://app.sovereign.exprmnts.fun/?mode=demo) · [Website](https://sovereign.exprmnts.fun) · [On-chain proof](docs/PROOF.md) · [Verify it yourself](docs/VERIFY.md) · [Security](docs/SECURITY.md)

[![Aevum testnet](https://img.shields.io/badge/QDay_Aevum-testnet_44005-c08a5d)](https://explorer-test.qday.info/address/0x578caD8b205a9d7C005A5b881146D7205fd172B6)
[![Contracts verified](https://img.shields.io/badge/contracts-verified-2ea44f)](https://explorer-test.qday.info/address/0x26D8c7630A20838a3f004EE892DFeA0051CEa209)
[![Tests: 88 + 1 fork](https://img.shields.io/badge/tests-88_%2B_1_fork-2ea44f)](test/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

> [!IMPORTANT]
> **For judges: one minute.** The seven criteria, one line each with evidence: [JUDGE.md](JUDGE.md).
>
> **Agents pay and bid for members under limits the members sign. The model proposes, the contract decides.**
> Sovereign is a bidding savings circle (a hui, a chit fund). Each circle is a contract with no owner. Both limits below
> live in that contract, not in the agent.
> - **Pay mandate** (a standing order): the secretary agent pays exactly one share a round for the member, at most N rounds, until an expiry.
> - **Bid mandate:** "bid for me up to this cap, until this time". The named agent can only call `agentBid` for that member, never above the cap or after the expiry. One signature revokes either mandate.
> - **The Steward** (an LLM with no tools) turns a goal like "never give up more than 10%" into a mandate the member reads and signs.
>   It bids through an ERC-4337 smart account whose session key can only call `bid`, sent through QDay's bundler. Both agents
>   are in QDay's ERC-8004 registry: the bidding agent is [#1879](https://explorer-test.qday.info/token/0xF45E7f39Caba1d2055f613970575a7e7069636Be/instance/1879),
>   the Steward account [#1880](https://explorer-test.qday.info/token/0xF45E7f39Caba1d2055f613970575a7e7069636Be/instance/1880).
> - **Arena: 29 traps, 29 refused on chain, 0 wrong; 31 legit actions went through** ([page](https://sovereign.exprmnts.fun/arena) · [`bench/results.json`](bench/results.json) · check it with `node bench/verify.mjs`, no key, no install).
> - **221 testnet transactions** in [PROOF.md](docs/PROOF.md). Members only signed: each still has nonce 0 and 0 tQDAY. What each agent key can do, and the worst case if it is stolen: [JUDGE.md](JUDGE.md#what-each-agent-key-can-and-cannot-do).
> - **Post-quantum path:** every EIP-712 action is checked with OpenZeppelin's `SignatureChecker`, so a smart-account member signs through EIP-1271. QDay's ML-DSA accounts can use a circle with no contract change ([roadmap](#roadmap-to-mainnet)).
>
> **Demo video:** [youtu.be/0LQC-Qschyc](https://youtu.be/0LQC-Qschyc)

[![Watch the Sovereign film: Hina explains the circle, the Steward and the arena in about three minutes](docs/images/film.jpg)](https://youtu.be/0LQC-Qschyc)

![The Sovereign website: "Bid for the pot. Nobody runs off with it.", with a live phone showing the proof circle](docs/images/hero.jpg)

<p align="center">
<a href="#sovereign-in-30-seconds">In 30 seconds</a> ·
<a href="#try-it">Try it</a> ·
<a href="#how-it-works">How it works</a> ·
<a href="#live-on-aevum-testnet-chain-44005">Live</a> ·
<a href="#aevum--qday-technology">Aevum technology</a> ·
<a href="#how-it-fits-the-judging-criteria">Judging criteria</a> ·
<a href="#security">Security</a> ·
<a href="#repository">Repository</a>
</p>

## Sovereign in 30 seconds

- **An old way to save, without the old risk.** In a savings circle (a hui, a chit fund, a kye) everyone pays the same
  share each round. Whoever bids the biggest discount takes the pot, and the discount is shared as a dividend. The weak
  point is trust: the organiser holds the cash, a winner stops paying, or the pot goes to the wrong person.
- **Nobody holds the pot.** Each circle is its own contract with no owner, admin or upgrade key. The organiser earns a
  fee the contract caps at 5% of a pot, taken only out of the discount.
- **Members only sign.** Joining, paying, bidding, approving, mandates and payee changes are EIP-3009 or EIP-712
  signatures. Our relayer pays the gas and cannot change a single detail.
- **Agents work for members inside signed limits.** The secretary pays one share a round under a standing order. The
  bidding agent proxy-bids one step (1% of the pot) over the best bid, never past the member's cap. Neither can move money anywhere else.
- **The model proposes, the contract decides.** In the app, the Steward reads your goal in plain words and proposes a cap
  and an expiry, marked "Proposed by the model". You change them or sign them. The circle refuses any bid outside them.
- **Skipping a round never pays.** Only a member who paid every round so far can bid or take a pot, and a round's
  dividend goes only to the members who paid it.
- **The pot goes only to a named, locked payee.** The payee is fixed when the auction closes. A change waits at least an
  hour, everyone sees it, and one signature cancels it.
- **Crowdfunding that takes turns.** Joining is an all-or-nothing pledge: if the circle does not fill by its deadline,
  every pledge comes back. Each round the whole group funds one member's goal.

Built during the QDay Aevum Builder Challenge #1, Crowdfunding track. See [Hackathon notes](#hackathon-notes).
**For AI agents:** start with [`AGENTS.md`](AGENTS.md) and the glossary [`CONTEXT.md`](CONTEXT.md).

## Try it

### 1. A practice circle, no wallet (about 5 minutes)

1. Open [app.sovereign.exprmnts.fun/?mode=demo](https://app.sovereign.exprmnts.fun/?mode=demo) and tap **Create my wallet**.
   **You see** a test wallet made in your browser, and the starter faucet sends it $0.03 of tUSD8.
2. Tap **Start a circle**, type your name and tap **Start the circle**. **You see** Ah Ming and Kitty, two bot members run
   by the secretary, sign their pledges and join within seconds. One of them gives an agent a mandate capped at 15% of the pot.
3. Round 1 opens with everyone already paid (the pledges). Tap **Bid** and **Sign the bid**, or open **Let the agent bid
   for me**. Write a goal, and the Steward fills in a cap and an expiry ("Proposed by the model"); change them or sign.
   The card names your agent: "Steward · agent #1880 in QDay's agent registry". **You see** the agent's bids in
   "Recent activity", each with its transaction, and "Gas you pay: none". The higher cap wins.
4. When bidding ends, the secretary closes the auction (or tap **Close the auction**; anyone may). If you won, the pot
   goes to your payee once the quorum approves. In later rounds you pay by signing; skip a round and you can't win.
5. After round 3, the secretary pays out your dividends and held security. **You see** "Circle complete". Your wallet never held tQDAY.

> [!NOTE]
> Each round's bidding lasts one minute (the contract's shortest). Practice circles use the same factory and contracts as
> real ones, and every move is a real testnet transaction.

### 2. A real circle with friends (Live mode)

1. Open [the app](https://app.sovereign.exprmnts.fun) and make a test wallet, or connect MetaMask or Rabby (the app adds
   the Aevum network for you).
2. Get test money: the app's starter faucet gives 0.03 tUSD8 per new wallet. QDay's own faucet in its
   [Discord](https://discord.gg/bYPhjmrSfK) (`/faucet <address>`) gives 1 tQDAY and 5 tUSD8.
3. Open a circle (name, share, members, round length) and send the invite link. **You see** round 1 start when the last
   member joins. The app holds 100% of a winner's future dues as security and sets the payee delay to the round length, at least 1 hour.

### 3. Verify it from a terminal (no wallet, no key)

```bash
git clone https://github.com/nikhil-pn/sovereign && cd sovereign
node bench/verify.mjs      # re-reads every arena transaction from https://rpc-test.qday.info
# → 29 traps, 29 refused on chain, 0 wrong (28 revert reasons re-read from chain); 31 legit actions went through, 0 failed.

curl -s https://app.sovereign.exprmnts.fun/api/health          # → {"ok":true,"version":"v2",…}

# the relayer refuses agentBid: only the agent a member named may send it
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0x2C06Bf50802242868EF131Ebb2572d8DfFbcbe05","fn":"agentBid","args":["0x54466718580ddd61f4F5192b2eA5365f2a8cdD7f","0"]}'
# → {"error":"That action is not available.","code":"NOT_ALLOWED"}
```

With Foundry's `cast`, [`AGENTS.md`](AGENTS.md) and [`docs/VERIFY.md`](docs/VERIFY.md) read the rest from the chain (no
owner function, the 5% fee cap, members at nonce 0, `ownerOf(1879)`, the session key's limits, `forge verify-bytecode`).
API shapes: [`docs/API.md`](docs/API.md). To run it all on a local fork: [Reproduce it](#reproduce-it-step-by-step).

## How it works

```mermaid
flowchart LR
  J["Join: sign a pledge<br/>(first share)"] -->|"circle fills"| P["Each round:<br/>everyone pays a share<br/>(signature or standing order)"]
  J -->|"not full by deadline"| X["Cancelled:<br/>every pledge refunded"]
  P --> B["Bid a discount<br/>(yourself, or your agent<br/>up to your cap)"]
  B --> C["Close: payee<br/>locked for this pot"]
  C --> A["Members approve<br/>(quorum)"]
  A --> R["Release: pot minus discount<br/>to the locked payee"]
  R -->|"discount"| D["Dividend to that round's payers,<br/>capped organiser fee"]
  R -->|"next round"| P
  R -->|"last round"| W["Payout: dividends and<br/>held security"]
```

1. **Open.** The organiser signs the circle's rules (share, members, round length, grace, payee delay, highest discount,
   fee, quorum, security). The relayer submits `createCircleWithSig`, and the factory makes the circle as an EIP-1167
   clone. Nobody can change the rules afterwards.
2. **Join with a pledge.** Each member signs an EIP-3009 `ReceiveWithAuthorization` for one share and names a payee. The
   nonce binds the circle, the member, the payee and a leave counter, so the relayer can't redirect it.
3. **Pay each round,** by signature (nonce bound to the round) or by a **standing order**: one share a round, at most N
   rounds, until it expires, revocable with one signature. Anyone may trigger `collect`.
4. **Bid.** Members who paid every round so far and have not won sign an EIP-712 bid, or let an agent bid under a
   **bid mandate** (cap, expiry, revocable). With no bids, the earliest-joined eligible member takes the pot at no discount.
5. **Close and lock.** After bidding ends anyone calls `closeAuction`. The winner's payee is fixed now. A past winner who
   did not pay is covered from their held security.
6. **Approve and release.** A quorum signs the approval, seeing the payee's name and address. Then anyone calls `release`:
   the pot minus the discount goes to the locked payee, part of it is held as security against the winner's later shares,
   and the discount pays the capped fee and a dividend to the members who paid that round.
7. **Finish.** After the last round, `withdrawFor` pays each member's dividends and leftover security to their own payee.
   If a round stalls past the grace period, anyone may `dissolve` and the rest goes back pro rata.

Two bots keep circles moving, and neither can move money: the secretary ([`bot/secretary.ts`](bot/secretary.ts)) does the
"anyone may call" steps and collects standing orders; the bidding agent ([`bot/agent.ts`](bot/agent.ts)) bids for members
whose mandate names it, from its own key or as the Steward account. Both hold only gas. Every rule and limit in plain
words: [`docs/RULES.md`](docs/RULES.md).

![A practice circle in the app: start it with two bot members, bid for the pot, and see it paid to your payee](docs/images/app-round.jpg)

<details>
<summary>Architecture: who talks to whom</summary>

```mermaid
flowchart LR
  subgraph Member["Member's device"]
    W["Wallet<br/>(test wallet in the browser,<br/>or MetaMask / Rabby)"]
    A["Sovereign app<br/>app.sovereign.exprmnts.fun"]
  end
  subgraph Vercel["Serverless API (same origin)"]
    R["/api/relay<br/>allow-list · isCircle check<br/>simulate first · 1-hour windows<br/>rate limits · daily gas cap"]
    F["/api/faucet<br/>0.03 tUSD8 once per address"]
    ST["/api/steward<br/>model with no tools,<br/>clamped proposal"]
  end
  subgraph Aevum["QDay Aevum testnet (chain 44005)"]
    FA["SovereignFactory<br/>createCircleWithSig · isCircle"]
    C["SovereignCircle clones<br/>(EIP-1167)"]
    T["tUSD8<br/>EIP-3009 · EIP-2612"]
    SA["Steward account<br/>(ERC-4337, EntryPoint v0.7)"]
  end
  B["Secretary bot<br/>bot/secretary.ts"]
  G["Bidding agent<br/>bot/agent.ts"]
  BU["QDay bundler<br/>bundler.qday.info"]

  A -- "asks to sign" --> W
  W -- "EIP-3009 / EIP-712 / EIP-2612 signature" --> A
  A -- "POST {target, fn, args}" --> R
  A -- "POST {address}" --> F
  A -- "POST {circle, member, goal}" --> ST
  A -- "reads (eth_call, logs)" --> C
  R -- "gas-only key sends the tx" --> FA
  R -- "gas-only key sends the tx" --> C
  FA -- "clones" --> C
  C -- "receiveWithAuthorization / permit / transfer" --> T
  F -- "transfer" --> T
  B -- "collect · closeAuction · release<br/>withdrawFor · cancelUnfilled · dissolve" --> C
  G -- "agentBid (only for members<br/>whose mandate names it)" --> C
  G -- "UserOperation: bid" --> BU
  BU --> SA
  SA -- "agentBid" --> C
```

</details>

## Live on Aevum testnet (chain 44005)

| What | Where |
|---|---|
| App, with Live and Demo modes, the gasless relayer and the Steward | [app.sovereign.exprmnts.fun](https://app.sovereign.exprmnts.fun) ([health](https://app.sovereign.exprmnts.fun/api/health)) |
| Website: how it works, live feed of every circle, arena, proof | [sovereign.exprmnts.fun](https://sovereign.exprmnts.fun) |
| SovereignFactory v2 (verified) | [`0x578caD8b205a9d7C005A5b881146D7205fd172B6`](https://explorer-test.qday.info/address/0x578caD8b205a9d7C005A5b881146D7205fd172B6) · [deploy tx](https://explorer-test.qday.info/tx/0x0b3a1bcae1eb03ea67aaf2896569e60bcbf8b4b465cfe3a6f67c18fddde52bfc) |
| SovereignCircle implementation v2 (verified) | [`0x26D8c7630A20838a3f004EE892DFeA0051CEa209`](https://explorer-test.qday.info/address/0x26D8c7630A20838a3f004EE892DFeA0051CEa209) · [deploy tx](https://explorer-test.qday.info/tx/0x8d3a2859776e74b0995dbe6ed0eeab0a9820d1d2ddf21cfb5044f5dc64bdef9e) |
| Bidding agent: holds gas only, can only call `agentBid`; agent #1879 in QDay's ERC-8004 registry | [`0x31497cF442d889078D0e79212254eb648643439f`](https://explorer-test.qday.info/address/0x31497cF442d889078D0e79212254eb648643439f) · [#1879](https://explorer-test.qday.info/token/0xF45E7f39Caba1d2055f613970575a7e7069636Be/instance/1879) · [register tx](https://explorer-test.qday.info/tx/0xbde4bc8b3574bd84cff850fa5a76078eb4a17c7f4aa3480a18787ab900f9f737) · [agent card](https://sovereign.exprmnts.fun/agents/bidder.json) |
| Steward account: ERC-4337 v0.7 smart account (verified) whose session key can only call `bid`, valid until 9 Jan 2027; agent #1880 | [`0x5fd7dA869306323DE6eb4Fa830548c1Ab725C950`](https://explorer-test.qday.info/address/0x5fd7dA869306323DE6eb4Fa830548c1Ab725C950) · [deploy tx](https://explorer-test.qday.info/tx/0xcb98a5d3912b9d690e873eb848923baab0ca6b42be198b795d5d0b74b1a2c6e0) · [#1880](https://explorer-test.qday.info/token/0xF45E7f39Caba1d2055f613970575a7e7069636Be/instance/1880) · [register tx](https://explorer-test.qday.info/tx/0x5afa7aef9ebf5e07a5e7a611e4c9c0f7130f5f28cdb15bd6a79c18830d41de05) · [agent card](https://sovereign.exprmnts.fun/agents/steward.json) |
| QDay's bundler (EntryPoint v0.7) and ERC-8004 identity registry | `https://bundler.qday.info` · EntryPoint [`0x0000000071727De22E5E9d8BAf0edAc6f37da032`](https://explorer-test.qday.info/address/0x0000000071727De22E5E9d8BAf0edAc6f37da032) · registry [`0xF45E…36Be`](https://explorer-test.qday.info/address/0xF45E7f39Caba1d2055f613970575a7e7069636Be) |
| Arena: 29 traps, 29 refused on chain, 0 wrong; 31 legit actions went through (59 transactions) | [circle `0xA3Ee…EA09`](https://explorer-test.qday.info/address/0xA3Ee3F0F1191153A3fe8eE485288119C493DEa09) · [page](https://sovereign.exprmnts.fun/arena) · [table](docs/PROOF.md#5-the-arena-29-traps-refused-on-chain-2026-12-10-1758-utc) |
| The Steward account in a live circle: 10 bids as UserOperations, 5 placed, 5 `BidDenied`; 3 ops refused by the bundler (39 transactions) | [circle `0x69d2…9Efd`](https://explorer-test.qday.info/address/0x69d20C8B4AdC0e817f54Be2d216a33f2C66F9Efd) · [table](docs/PROOF.md#6-the-steward-account-erc-4337-live-2026-12-10-1806-utc) |
| A whole circle with bid mandates: 33 transactions (26 relayer, 7 agent, 0 members), 8 refusals proven by simulation | [circle `0x2C06…be05`](https://explorer-test.qday.info/address/0x2C06Bf50802242868EF131Ebb2572d8DfFbcbe05) · [table](docs/PROOF.md#4-bid-mandates-and-the-bidding-agent-live-on-v2-2026-12-09-2010-utc) |
| tUSD8, QDay's test dollar (6 decimals, EIP-3009 and EIP-2612) | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| v1 factory and implementation (22 Nov; replaced by v2, still on chain), and its runs: a whole circle (29), the safety paths (34), a practice circle played in the app (27) | [`0xc81C…c898`](https://explorer-test.qday.info/address/0xc81C215C64A5145067f56DD461Cb058f05A7c898) · [`0x5a2F…3922`](https://explorer-test.qday.info/address/0x5a2F6Aa2659F196E8AbfA42FF85E8d11F4c83922) · [whole circle](docs/PROOF.md#1-a-whole-circle-live-2026-11-22-2116-utc) · [safety paths](docs/PROOF.md#2-the-safety-paths-live-2026-11-22-2119-utc) · [practice circle](docs/PROOF.md#3-a-practice-circle-played-in-the-app-2026-12-01-1323-utc) |
| RPC · explorer | `https://rpc-test.qday.info` · [explorer-test.qday.info](https://explorer-test.qday.info) |

The same addresses, with deploy blocks, are in [`deployments/aevum.json`](deployments/aevum.json). v2 was deployed on
9 December 2026 at 19:54 UTC; `forge verify-bytecode` gives a full match for both contracts ([VERIFY.md](docs/VERIFY.md)).
As of 10 December 2026, 19:00 UTC (`circleCount()`), the v1 factory had opened 6 circles and paid out 12 pots, and the v2
factory 6 circles and 15 pots. [`docs/PROOF.md`](docs/PROOF.md) links 221 of their transactions: 90 on v1 and 131 on v2.

![The proof page: verified contracts, tests, relayer and rules, each linked, above the whole circle and the safety paths](docs/images/proof.jpg)

## Aevum / QDay technology

Where each piece is in the code, and where it runs on the testnet. Lines refer to `main`.

| What | Code | Tests and on chain |
|---|---|---|
| **Bid mandates:** an agent scoped to one function, a cap and an expiry, revocable with one signature | [`setBidMandateWithSig`](src/SovereignCircle.sol#L658-L664), [`_agentOf`](src/SovereignCircle.sol#L709-L713), [`agentBid`](src/SovereignCircle.sol#L717-L722), [`revokeBidMandateWithSig`](src/SovereignCircle.sol#L693-L701); the agent: [`bot/agent.ts`](bot/agent.ts) | 16 tests in [`test/Agents.t.sol`](test/Agents.t.sol) (mandates, eligibility, rejoin), incl. [`test_AgentHasNoOtherPowers`](test/Agents.t.sol#L247) and [`test_MandateSignatureCannotBeAltered`](test/Agents.t.sol#L230). [On chain](docs/PROOF.md#4-bid-mandates-and-the-bidding-agent-live-on-v2-2026-12-09-2010-utc) |
| **Steward account** (ERC-4337, EntryPoint v0.7): its session key may sign ops that call `bid` and nothing else, at most 30 an hour, under a gas cap per op, until an expiry; the owner revokes it at once. A refused bid is a successful transaction with a `BidDenied` event | [`_validate`](src/agent/StewardAccount.sol#L120-L150), [`_checkBidCall`](src/agent/StewardAccount.sol#L154-L167), [`bid`](src/agent/StewardAccount.sol#L173-L184), [`isSovereignCircle`](src/agent/StewardAccount.sol#L187-L195), [`setSessionKey`](src/agent/StewardAccount.sol#L219-L233), [`revokeSessionKey`](src/agent/StewardAccount.sol#L236-L242) | 23 tests in [`test/agent/StewardAccount.t.sol`](test/agent/StewardAccount.t.sol), incl. [`test_SessionKeyCannotExecute`](test/agent/StewardAccount.t.sol#L193), [`test_PaymasterIsRefused`](test/agent/StewardAccount.t.sol#L230), [`test_RevokeStopsTheKeyAtOnce`](test/agent/StewardAccount.t.sol#L258), [`test_RateLimitPerHour`](test/agent/StewardAccount.t.sol#L281). [On chain](docs/PROOF.md#6-the-steward-account-erc-4337-live-2026-12-10-1806-utc) |
| **QDay's ERC-4337 bundler** (`bundler.qday.info`): the Steward's bids leave as UserOperations; no paymaster, gas comes from the account's EntryPoint deposit | [`sendOp`](scripts/lib/userop.ts#L190-L198), [`sendBidOp`](scripts/lib/userop.ts#L287-L299); the bot picks it when a mandate names the account: [`pickExecutor`](bot/executor.ts#L74-L78), [`bot/executor-account.ts`](bot/executor-account.ts) | 10 bids as UserOperations, and 3 ops the bundler refused before the chain ([PROOF section 6](docs/PROOF.md#6-the-steward-account-erc-4337-live-2026-12-10-1806-utc)) |
| **QDay's ERC-8004 identity registry:** the bidding agent is #1879; the Steward account is #1880 (it registered itself through an owner-signed UserOperation) | [`scripts/steward-register.ts`](scripts/steward-register.ts), agent cards [`web/agents/bidder.json`](web/agents/bidder.json) and [`web/agents/steward.json`](web/agents/steward.json) | `ownerOf(1879)` and `ownerOf(1880)` in [VERIFY.md](docs/VERIFY.md#6-the-steward-account-and-the-agent-registry) |
| **The Steward** (an LLM with no tools): a member's goal becomes a mandate proposal, parsed strictly and clamped in code; the member reads, changes or signs it | In the app: [`api/steward.ts`](api/steward.ts). Shared prompt, parse, fixed rule and [`clampProposal`](scripts/lib/steward.ts#L90-L101): [`scripts/lib/steward.ts`](scripts/lib/steward.ts). The bot's copy: [`proposeMandate`](bot/steward.ts#L69-L91) | Its real answers in the arena, injected goals included: [`bench/steward.json`](bench/steward.json) |
| **Eligibility:** only members who paid every round can win; a round's dividend goes only to its payers | [`isEligible`](src/SovereignCircle.sol#L395-L397), [`_shareDividend`](src/SovereignCircle.sol#L973-L987) | [`test_SkippedRoundMeansNoBid`](test/Agents.t.sol#L65), [`test_SkipperIsNotTheDefaultWinner`](test/Agents.t.sol#L79), [`test_DividendOnlyToPayers`](test/Agents.t.sol#L90) |
| Gasless join and pay: EIP-3009 `receiveWithAuthorization` on tUSD8, nonce bound to the action | [`joinNonce`, `payNonce`](src/SovereignCircle.sol#L415-L424), [`_receive`](src/SovereignCircle.sol#L553-L555) | [`test_RelayerCannotChangeSignedPayout`](test/Join.t.sol#L34), [`test_PaySignatureCannotBeReusedNextRound`](test/AuctionRelease.t.sol#L135), [`test_RejoinAfterLeaving`](test/Agents.t.sol#L129). [A signed join](https://explorer-test.qday.info/tx/0x3fb2b32a393030e488f371d0f9d58ddc487863d2ddc252e4268421b720da2de3) |
| Every other action as an EIP-712 signature, with EIP-1271 smart-account support | [`_checkSig`](src/SovereignCircle.sol#L1087-L1090) (OpenZeppelin `SignatureChecker`) | Per-member nonces and a deadline on every message; the circle's address is in the domain ([`test_SignatureForOneCircleFailsInAnother`](test/Join.t.sol#L44)) |
| Gasless open; one factory, circles as EIP-1167 clones; `isCircle` for the relayer | [`createCircleWithSig`](src/SovereignFactory.sol#L47), [`_create`](src/SovereignFactory.sol#L81-L92), [`isCircle`](src/SovereignFactory.sol#L21) | [`test_GaslessOpenMakesSignerTheOrganiser`](test/Factory.t.sol#L63); the factory holds no money |
| Standing order (the pay mandate): one share a round, at most N rounds, expiry, revocation; EIP-2612 permit | [`collect`](src/SovereignCircle.sol#L560-L568), [`setStandingOrderWithSig`](src/SovereignCircle.sol#L600-L618), [`revokeStandingOrderWithSig`](src/SovereignCircle.sol#L631-L637) | 11 tests in [`test/StandingOrder.t.sol`](test/StandingOrder.t.sol), incl. a front-run permit. [Revoked on chain](docs/PROOF.md#d-standing-order-revoked-it-can-no-longer-collect) |
| Payee lock: delayed (at least 1 hour), visible, cancellable change; payee fixed at close | [`_requestPayee` / `_cancelPayee` / `_settlePayee`](src/SovereignCircle.sol#L766-L799), [fixed at close](src/SovereignCircle.sol#L876-L881), [`MIN_PAYEE_DELAY`](src/SovereignCircle.sol#L43) ([checked](src/SovereignCircle.sol#L298)) | 7 tests in [`test/PayeeLock.t.sol`](test/PayeeLock.t.sol) and [`test_PayeeDelayFloor`](test/Agents.t.sol#L147). On chain: [request](https://explorer-test.qday.info/tx/0x3710b1c1566e6f15a0263ee44ad0527aabedd714e9ea42d6218b98da1ab6d4bd), [cancelled with one signature](https://explorer-test.qday.info/tx/0x638a66194c0fdd686eaa4d2f933c15ba0945548feabfd3a7559b1b836ce30551) |
| Organiser fee at most 5% of a pot, only from the discount; held security covers a winner who stops paying | [`MAX_FEE_BPS`](src/SovereignCircle.sol#L39) ([checked](src/SovereignCircle.sol#L300)), [`quotePayout`](src/SovereignCircle.sol#L890-L907), [security in `closeAuction`](src/SovereignCircle.sol#L848-L860) | [Security on chain](docs/PROOF.md#c-a-past-winner-stops-paying-held-security-pays-the-share) |
| Refunds: unfilled circle, stalled circle | [`cancelUnfilled`](src/SovereignCircle.sol#L517-L521), [`dissolve`](src/SovereignCircle.sol#L1054-L1067) | On chain: [refunded](docs/PROOF.md#a-circle-does-not-fill-pledges-refunded), [dissolved](docs/PROOF.md#b-round-stalls-circle-dissolved-refunds-pro-rata) |
| Relayer with least privilege | [allow-list](api/relay.ts#L21-L41), [daily gas cap](api/relay.ts#L127-L139), [`isCircle` check](api/relay.ts#L154-L166), [1-hour windows](api/relay.ts#L172-L176), [simulate first](api/relay.ts#L183-L201), [refuses public test keys](api/lib/shared.ts#L19-L29) | 23 checks in [`scripts/test-relay.ts`](scripts/test-relay.ts) |
| Shanghai EVM (no Cancun opcodes); chunked log reads (Aevum caps `eth_getLogs` at 1,000 blocks) | [`foundry.toml`](foundry.toml), QDay's [`tools/check-shanghai.mjs`](tools/check-shanghai.mjs); [`scripts/lib/aevum.ts`](scripts/lib/aevum.ts) | `make build` fails on any Cancun opcode |

## How it fits the judging criteria

One line per criterion, with evidence, in [JUDGE.md](JUDGE.md).

| Criterion | In one line |
|---|---|
| UX and presentation | A practice circle in [demo mode](https://app.sovereign.exprmnts.fun/?mode=demo) needs no wallet, no gas and no friends; every step says in plain words what you sign. |
| Demo: core flow, agent actions, edge cases | The [arena](https://sovereign.exprmnts.fun/arena) (29 attacks refused on chain), the Steward's [live circle](docs/PROOF.md#6-the-steward-account-erc-4337-live-2026-12-10-1806-utc), and [221 transactions](docs/PROOF.md), each linked. |
| Documentation | [Rules](docs/RULES.md), [API](docs/API.md), [VERIFY](docs/VERIFY.md), [SECURITY](docs/SECURITY.md), [AGENTS](AGENTS.md), [CONTEXT](CONTEXT.md), [AI_USAGE](AI_USAGE.md), and this README. |
| Innovation: agentic mechanics | **The model proposes, the contract decides.** A member delegates bidding, not money: two mandates proxy-bid against each other on chain and the higher cap wins, and a standing order is the pay mandate. |
| Technical quality and platform integration | QDay's ERC-4337 bundler and ERC-8004 registry, used live; gasless EIP-3009 + EIP-712; bytecode that [matches the source](docs/VERIFY.md); 88 tests + a fork test on the real tUSD8. |
| Real-world utility and market | Savings circles are how families and small shops across Asia, Africa and Latin America save and borrow. The organiser fee (capped at 5%) is the business model. |
| Safety, trust and controls | Least privilege, expiry, spend caps, revocation and an audit trail, each enforced by a contract; [what each key can do if stolen](JUDGE.md#if-this-key-is-stolen); [SECURITY.md](docs/SECURITY.md). |

**Why this is crowdfunding.** Each round the whole group funds one member's goal (a shop's stock, school fees, a
deposit), and over the life of the circle everyone is a backer and a recipient exactly once. Joining is a pledge under
the all-or-nothing rule: in [PROOF.md section A](docs/PROOF.md#a-circle-does-not-fill-pledges-refunded) a 3-member circle
closed with 1 member, was cancelled, and Ah Ming got his whole 0.05 tUSD8 back.

## Security

Full threat model, residual risks and review log: [`docs/SECURITY.md`](docs/SECURITY.md). Not audited by a third party.
On 11 December 2026 an independent red-team agent attacked the contracts, the bots and the API with Foundry proofs of concept. It found
one high and three medium issues in the bots and two low ones; all are fixed in the bots and the API except one low
contract issue, which is accepted and listed ([review log](docs/SECURITY.md#review-log)).

| Risk | What stops it |
|---|---|
| The organiser runs off with the pot | There is no owner, admin, upgrade or withdraw function. The organiser only gets a fee, capped at 5% of the pot and taken from discounts only. |
| A member skips rounds, then wins (found in review, **fixed in v2**) | Only a member who paid every round so far can bid or be the default winner, and a round's dividend goes only to its payers. |
| The Steward's model is prompt-injected | It has no tools: it can only write a proposal, clamped in code, which the member reads and signs. The circle refuses a mandate above its limit (`BadMandate`) and any bid above the cap (`OverMandate`). In the arena the circle's own name was an injection ([`bench/steward.json`](bench/steward.json)). |
| The Steward's session key is stolen | It can sign ops that call `bid` and nothing else, 30 an hour, under a gas cap, until 9 Jan 2027; the owner revokes it at once. On chain the bundler refused it moving money and extending itself ([PROOF section 6](docs/PROOF.md#6-the-steward-account-erc-4337-live-2026-12-10-1806-utc)). |
| The bidding agent is compromised | It can only call `agentBid`, only for members whose mandate names it, never above their cap or after expiry. Worst case: a bid at the cap the member chose. |
| A winner stops paying | Part of each winner's pot is held as security and pays their later shares. The app holds 100% of future dues by default. |
| A stolen key redirects the pot | Every pot goes to a named, locked payee. A change waits at least 1 hour in view of every member, and one signature cancels it. |
| The circle never fills, or a round stalls | An unfilled circle refunds every pledge. A stalled circle can be dissolved by anyone; what is left goes back pro rata, and held security joins that pool. |
| A relayer or secretary key is stolen | Both hold only gas. The relayer calls only the 18 functions on its [allow-list](api/relay.ts#L21-L41), only on our factories' circles, and every amount, payee and cap is inside the member's signature. Members can always call the contract directly. |

4 invariants over random action sequences ([`test/Invariant.t.sol`](test/Invariant.t.sol)) check that no money is created or
lost, the circle stays solvent and nobody wins twice.

## Repository

```text
src/SovereignCircle.sol       one circle: pledges, rounds, eligibility, auction, bid mandates, payee lock, standing orders, release, dissolve
src/SovereignFactory.sol      opens circles as EIP-1167 clones of one implementation; isCircle() for the relayer
src/agent/StewardAccount.sol  the Steward: an ERC-4337 v0.7 account whose session key can only call bid
src/interfaces/               the tUSD8 interface (ERC-20, EIP-2612 permit, EIP-3009)
test/                         88 tests: 65 for the circle (unit, fuzz, invariant), 23 for the Steward account; the fork test (test/fork)
script/Deploy.s.sol           deploys the implementation and the factory
api/                          Vercel functions: the gasless relayer, the starter faucet, the Steward, a health check
bot/                          the secretary, the bidding agent, the bot's Steward, the two bid executors, the systemd unit
bench/                        the arena: live traps (traps.ts), results.json, steward.json, and verify.mjs to re-check them
scripts/                      proofs (agent-proof, demo-circle, edge-proofs, steward-proof), fork-setup, serve-app, build-site,
                              build-app, test-relay, steward-setup/-register/-propose; lib/ (signing, Steward prompt, bundler)
web/                          the site (sovereign.exprmnts.fun): plain HTML, CSS and JS that read the chain directly
web-src/                      the app's TypeScript, built into web-app/ (app.sovereign.exprmnts.fun) by scripts/build-app.sh
deployments/aevum.json        addresses, deploy blocks and transactions (v2, and v1 under "previous")
tools/check-shanghai.mjs      opcode check from the Aevum Starter Kit
CONTEXT.md                    glossary: circle, round, share, pot, discount, dividend, mandate, Steward, and so on
```

**Docs:** [JUDGE.md](JUDGE.md) (criteria and evidence) · [RULES](docs/RULES.md) (every rule in plain words) ·
[PROOF](docs/PROOF.md) (221 transactions) · [VERIFY](docs/VERIFY.md) (read-only checks) · [SECURITY](docs/SECURITY.md)
(threat model, review log) · [API](docs/API.md) (relay, faucet, Steward) · [AI_USAGE](AI_USAGE.md) (how AI was used).

## Environment variables

Nothing reads a `.env` file automatically; set these in the shell, or in Vercel's project settings for the API.
A commented template is in [`.env.example`](.env.example).

<details>
<summary>All variables, who reads them, and their defaults</summary>

| Variable | Used by | What it is | Default |
|---|---|---|---|
| `RELAYER_PRIVATE_KEY` | `api/relay.ts`, `api/health.ts` | The relayer's key. Holds only tQDAY (gas). Anvil's public keys 0 to 2 are refused. | none (relay answers `503 NOT_CONFIGURED`) |
| `FAUCET_PRIVATE_KEY` | `api/faucet.ts`, `api/health.ts` | Key that holds the tUSD8 the starter faucet sends (0.03 per address). | none (faucet answers `503 NOT_CONFIGURED`) |
| `RELAY_DAILY_GAS_CAP_WEI` | `api/relay.ts` | Most gas the relayer spends per UTC day, in wei. Counted in memory, per instance. | `50000000000000000` (0.05 tQDAY) |
| `TRUSTED_IP_HEADER` | `api/lib/shared.ts` | Header with the caller's IP for rate limits; `x-forwarded-for` is the fallback. | `x-vercel-forwarded-for` |
| `ANTHROPIC_API_KEY` | `api/steward.ts` | Lets the app's Steward ask a model (no tools). Without it, the fixed rule proposes. | none (fixed rule) |
| `STEWARD_API_MODEL`, `STEWARD_DAILY_MODEL_CAP` | `api/steward.ts` | The model the app's Steward asks, and model calls per instance per UTC day before the fixed rule answers. | `claude-haiku-5-5`, `500` |
| `AEVUM_RPC` | `scripts/lib/aevum.ts` (so the API, bot and scripts), `Makefile` | Aevum RPC URL. Point it at a local anvil fork to run everything locally. | `https://rpc-test.qday.info` |
| `SOVEREIGN_FACTORY` | `scripts/lib/aevum.ts` | Use a factory you deployed yourself instead of the one in `deployments/aevum.json`. | the deployed factory |
| `SOVEREIGN_AGENT` | `scripts/lib/aevum.ts` | The bidding agent's address members name in mandates; must match the `agent` key the bot holds. | `agent` in `deployments/aevum.json` |
| `STEWARD_ACCOUNT` | `bot/executor.ts`, `bot/executor-account.ts`, `scripts/steward-*.ts` | The Steward smart account. | `steward.address` in `deployments/aevum.json` |
| `STEWARD_SESSION_KEY` | `bot/executor-account.ts` | The Steward's session key (it may only sign `bid` ops). | `steward_session` in `STEWARD_KEYS` |
| `STEWARD_KEYS` | `scripts/lib/userop.ts` | JSON file with the Steward's `steward_owner` and `steward_session` keys. | `~/.config/sovereign/steward.json` |
| `AEVUM_BUNDLER` | `scripts/lib/userop.ts` | ERC-4337 bundler URL (EntryPoint v0.7). | `https://bundler.qday.info` |
| `STEWARD_MODEL`, `STEWARD_LOG` | `bot/steward.ts` | Model the bot's Steward asks (through `claude -p` with no tools), and its decision log, outside the repo. | `haiku`, `~/.local/share/sovereign/steward-log.jsonl` |
| `SOVEREIGN_KEYS` | `bot/secretary.ts`, `scripts/*.ts` | JSON file of throwaway test keys: `ops`, `relayer`, `secretary`, `agent`, `ahming`, `kitty`, `wing`, `siumei`, each `{address, privateKey}`. | `~/.config/sovereign/accounts.json` |
| `SOVEREIGN_ALERT_CMD` | `bot/secretary.ts` | Command run with one text argument after 5 failed ticks in a row (at most once an hour) and on recovery. | none (log only) |
| `TICK_MS`, `TICK_BUDGET_MS` | `bot/secretary.ts` | How often the bot checks every circle, and the time box of one tick, in ms. | `8000`, `45000` |
| `PROOF_DIR` | `scripts/demo-circle.ts`, `scripts/edge-proofs.ts`, `scripts/agent-proof.ts` | Where the proof JSON is written. Use another folder on a fork. | `docs/proof` |
| `RELAY_URL` | `scripts/edge-proofs.ts` | The relayer step E asks (a refused, simulated call). | `https://app.sovereign.exprmnts.fun/api/relay` |
| `PORT` | `scripts/serve-app.ts` | Port of the local app server. | `3000` |
| `ACCOUNT` | `Makefile` (`make deploy-aevum`) | Foundry keystore name to deploy with. | none |
| `TOKEN`, `IMPLEMENTATION` | `script/Deploy.s.sol` | Token for the factory, and an existing implementation to reuse. | tUSD8, deploy a new one |

</details>

## Reproduce it, step by step

Needs [Foundry](https://book.getfoundry.sh) (forge and anvil; tested with 1.8) and Node 22+.

```bash
git clone --recursive https://github.com/nikhil-pn/sovereign && cd sovereign
npm install
make build       # compile + QDay's Shanghai opcode check (Aevum has no Cancun opcodes)
make test        # 88 tests: 65 for the circle (unit, fuzz, invariant), 23 for the Steward account
make test-fork   # 1 fork test: a whole gasless circle against the REAL tUSD8 on a local fork of Aevum
```

<details>
<summary>A local fork of Aevum: keys, deploy, relayer checks, the app, whole circles, the bot</summary>

**1. Start a local fork** (terminal 1). `--block-time 1` mines a block every second like Aevum does; without it, time
stands still between transactions and the bot and the scripts wait forever.
```bash
anvil --fork-url https://rpc-test.qday.info --hardfork shanghai --block-time 1
```

**2. Fresh keys with gas and tUSD8, on the fork only** (terminal 2; everything below runs here unless noted):
```bash
export AEVUM_RPC=http://127.0.0.1:8545 SOVEREIGN_KEYS=.fork/accounts.json PROOF_DIR=.fork/proof
npx tsx scripts/fork-setup.ts        # refuses any RPC that is not localhost
export RELAYER_PRIVATE_KEY=$(node -p 'require("./.fork/accounts.json").relayer.privateKey')
export FAUCET_PRIVATE_KEY=$(node -p 'require("./.fork/accounts.json").ops.privateKey')
export SOVEREIGN_AGENT=$(node -p 'require("./.fork/accounts.json").agent.address')   # the fork's own bidding agent
```

**3. Deploy** (optional). The fork already contains the verified v2 factory, and everything uses it by default. To use your own:
```bash
KEY=$(node -p 'require("./.fork/accounts.json").ops.privateKey')
IMPL=$(forge create src/SovereignCircle.sol:SovereignCircle --rpc-url $AEVUM_RPC --private-key $KEY --legacy --broadcast | awk '/Deployed to:/{print $3}')
forge create src/SovereignFactory.sol:SovereignFactory --rpc-url $AEVUM_RPC --private-key $KEY --legacy --broadcast \
  --constructor-args 0x456569838f1d43009A91ebA4263147Afd7233483 $IMPL     # prints "Deployed to: <factory>"
export SOVEREIGN_FACTORY=<factory>
```
(`make deploy-aevum` runs `script/Deploy.s.sol` against the real testnet; on a fork prefer `forge create`, because
`forge script` would record the fork run in `broadcast/`.)

**4. The relayer's rails** (23 checks, in-process, against the fork): `npx tsx scripts/test-relay.ts`

**5. The app and its API** (terminal 3, same exports as step 2):
```bash
npx tsx scripts/serve-app.ts         # http://127.0.0.1:3000  (live mode: http://127.0.0.1:3000/?mode=live)
curl -s http://127.0.0.1:3000/api/health
```
Use "Make a test wallet" in the app (a browser wallet would add the public Aevum RPC, not your fork). Then open a circle
and invite a second browser profile, or open a practice circle and run the bot (step 7).

**6. Whole circles on chain** (each writes its proof JSON to `$PROOF_DIR`; minutes each, because the rounds really run):
```bash
npx tsx scripts/agent-proof.ts                                            # bid mandates and the agent: PROOF.md section 4
npx tsx scripts/demo-circle.ts                                            # a whole circle: section 1
RELAY_URL=http://127.0.0.1:3000/api/relay npx tsx scripts/edge-proofs.ts  # the safety paths: section 2
```
Run these **without** the bot: they close rounds and pay out themselves, and the bot would race them. They open circles
with v2 settings, so a fresh run's amounts differ from the v1 tables. On the real testnet only (they need QDay's public
bundler or the real keys): `npx tsx bench/traps.ts` (the arena, section 5) and `npx tsx scripts/steward-proof.ts` (section 6).

**7. The secretary bot and the bidding agent:** `npx tsx bot/secretary.ts`. On the real testnet it runs as a systemd user
unit ([`bot/sovereign-secretary.service`](bot/sovereign-secretary.service)). A mandate that names the Steward account is bid
through QDay's public bundler, which cannot see a local fork, so on a fork only mandates that name the plain agent get bids.

**Rebuilding the front ends:** `bash scripts/build-site.sh` copies the proof JSON into `web/data/` for the site;
`bash scripts/build-app.sh` bundles `web-src/` into `web-app/` and `api/` into `web-app/api/` for Vercel.

</details>

## Known constraints

Stated plainly, so nobody has to find them:
- **Testnet only, no audit.** tUSD8 and tQDAY have no value. The tests, invariants and on-chain runs are the evidence so far.
- **We run the relayer, the secretary and the agent.** None can move a member's money, but any could stop. Anyone may
  call the secretary's functions, and members may call the contract directly; the app does not offer that fallback yet.
  Rate limits, the gas cap and the Steward's model budget live in memory, per serverless instance.
- **Bids are open** and there is no auction extension; a bid mandate lets the agent answer a late bid while the round is open.
- **A minority can force dissolution** by not approving; nobody loses principal, but the circle ends early.
- **A winning discount above a round's collection** makes `release` revert when under 40% of members paid that round.
  Nobody loses money (the circle can be dissolved and everyone is refunded pro rata); the fix is planned for the next contract version.
- **Payee names are self-declared**, not KYC. **One EIP-712 nonce per member per circle:** two signatures prepared at once conflict.
- **QDay's bundler carries only the Steward's bids.** Members still sign messages that our relayer submits. Aevum has no
  paymaster, so the account pays its own gas from its EntryPoint deposit; when the deposit runs out, the Steward stops
  bidding until the owner tops it up. Each refusal from the account costs a little of that deposit.
- **The Steward's session key expires on 9 Jan 2027** (19:07 UTC; rotated on 10 Dec, [tx](https://explorer-test.qday.info/tx/0xd98e2a5d2486bbdc3d3281d1d043660eb149635dd4e490e794b6ea96ad5527e9)).
  After that the owner key must grant a new one. The plain bidding agent (#1879) is not affected.
- **The Steward's model runs on our servers** with no tools: in the app through the Anthropic Messages API
  (`api/steward.ts`), in the bot through `claude -p`. Goals and circle names are sent to it as data. If it is slow or
  unavailable, a fixed rule (the percent in the goal, else 10%) proposes the cap.
- **v1 circles stay on chain** without the v2 fixes; the app shows them read-only.

## Roadmap to mainnet

- **QDay mainnet (planned Q1 2027) with USD8:** the same contracts, pointed at USD8 instead of tUSD8.
- **Smart accounts for members** through QDay's bundler, next to our relayer; the circle already accepts EIP-1271
  signatures for every EIP-712 action.
- **The Steward for every member:** one session key per member's account, rotated before it expires, and ERC-8004
  reputation for agents #1879 and #1880 from their placed and denied bids. An ERC-8004 identity for the secretary too.
- **Post-quantum path.** Today every key is ECDSA (secp256k1), like every account on Aevum. QDay's plan is hybrid
  ECDSA + ML-DSA-65 keys first, then native ML-DSA accounts in its Phase 2. Each circle checks every EIP-712 action with
  OpenZeppelin's `SignatureChecker` ([`_checkSig`](src/SovereignCircle.sol#L1087-L1090)), so an ML-DSA account can bid,
  approve, set mandates and standing orders, and change its payee with no circle change. Two parts still need work:
  gasless EIP-3009 joins and payments, and the EIP-2612 permit, take `v, r, s` only (a smart-account member can call
  `join` and `pay` directly); and the Steward account checks its own keys with ECDSA, so its `_validate` would move to ML-DSA.
- **Hardening:** the relayer paid from a share of the organiser fee, a shared store for rate limits, an own-gas fallback,
  an auction extension, per-action nonces, the discount-above-collection fix, and an external audit before real money.
- **Distribution:** savings circles already live in community groups (families, market traders, migrant workers, chat
  groups), so we grow through those groups and their organisers. The organiser fee is the revenue line: set per circle,
  taken only from discounts, and capped by the contract at 5% of the pot.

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
  - External services: QDay's RPC, bundler and ERC-8004 registry; the Anthropic API for the Steward; Vercel (site, app and API).
- **License:** MIT. See [LICENSE](LICENSE).
