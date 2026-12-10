# Sovereign: threat model and security notes

Contracts: [`src/SovereignCircle.sol`](../src/SovereignCircle.sol) (one clone per circle) and
[`src/SovereignFactory.sol`](../src/SovereignFactory.sol), and the Steward account
[`src/agent/StewardAccount.sol`](../src/agent/StewardAccount.sol) (ERC-4337 v0.7). Off-chain: the relayer ([`api/`](../api)),
the secretary bot and bidding agent ([`bot/secretary.ts`](../bot/secretary.ts), [`bot/agent.ts`](../bot/agent.ts)), the
Steward's model ([`bot/steward.ts`](../bot/steward.ts)), QDay's bundler, and the app. Not audited by a third party.

## Who can do what

| Actor | Can | Cannot |
|---|---|---|
| Member | Join (pledge), pay, bid, approve a release, set or revoke a standing order or a bid mandate, request or cancel a payee change, leave before the circle fills | Take a pot twice, take a pot after missing a round, change a payee without the delay |
| Organiser | Open the circle (fixed rules), receive a fee capped at 5% of a pot and taken only out of the discount | Hold, move or redirect any pot; change any rule after opening |
| Relayer (gas only) | Submit signed actions on its allow-list, on circles the factory created | Change anything inside a signature (amount, round, discount, payee, cap); move money |
| Secretary bot (gas only): the collect (pay) agent | Pay a member's share each round under their standing order (`collect`: exactly one share a round, at most `maxRounds`, until `expiresAt`); call the other functions anyone may call: `closeAuction`, `release`, `withdrawFor`, `cancelUnfilled`, `dissolve` | Send money anywhere except into the circle or to a member's own locked payee |
| Bidding agent (gas only) | `agentBid(member, discount)` for members whose mandate names it, up to their cap, until expiry | Pay, approve, change a payee, leave, move money, bid for anyone else, bid above the cap |
| Steward account (agent #1880) | The same as the bidding agent: `agentBid` for members whose mandate names the account | The same as the bidding agent |
| Steward session key (holds nothing) | Sign UserOperations that call the account's `bid` and nothing else: at most 30 per clock hour, at most 0.0006 tQDAY of gas each, no paymaster, until 9 Jan 2027 19:07 UTC ([rotated 10 Dec 2026](https://explorer-test.qday.info/tx/0xd98e2a5d2486bbdc3d3281d1d043660eb149635dd4e490e794b6ea96ad5527e9)) | Call `execute`, rotate or extend itself, withdraw the deposit; a bid in a contract no Sovereign factory made is recorded as denied (`NotSovereignCircle`) |
| Steward owner key (holds nothing; signs UserOperations) | Rotate or revoke the session key, change limits and factories, withdraw the gas deposit, call anything through `execute` | Anything a member did not sign: the circle still checks every bid against the mandate |
| Steward model (an LLM, no tools) | Write a proposal (a percent, a number of rounds, a one-line reason) that code clamps and the member reads before signing | Sign, send, or call anything |
| Anyone | The same functions as the secretary | Anything else |

There is no owner, admin, pause or upgrade function in the circle or the factory. The Steward account has an owner, who
controls only the account and its gas deposit, never a circle or a member's money.

## Threats and what stops them

| Threat | Defence | Where |
|---|---|---|
| The organiser runs off with the pot | No owner or withdraw path; the pot only leaves to the winner's locked payee | `release()` |
| A stolen member key redirects a pot | The payee is fixed when the auction closes; a change waits `payeeDelay` (at least 1 hour, `MIN_PAYEE_DELAY`), is visible to every member, and one signature cancels it; releases need a quorum of member approvals, and members see the payee's name when they approve | `requestPayeeChange`, `closeAuction`, `PayeeLock.t.sol` |
| A member skips rounds and still wins (found in review, **fixed in v2**) | Only a member who paid every round so far (`isEligible`) may bid or be the default winner; a round's dividend goes only to that round's payers | `isEligible`, `_shareDividend`, `Agents.t.sol` |
| A winner stops paying | Security held back from the winner's pot pays their later shares (the app now holds 100% of future dues by default) | `closeAuction`, `quotePayout` |
| A relayer alters what a member signed | Every amount, round, discount, payee and mandate cap is inside the signature; EIP-3009 nonces bind joins and payments to this circle, member, round (and payee details) | `joinNonce`, `payNonce`, `test_MandateSignatureCannotBeAltered` |
| Signature replay across circles, chains or rounds | EIP-712 domain carries chain id and the circle address; per-member nonces; EIP-3009 nonces are single-use in the token | `_checkSig`, `Nonces` |
| A front-runner submits an EIP-3009 authorization as a plain transfer | The circle uses `receiveWithAuthorization`, which only the payee (the circle) can redeem | `_receive` |
| A compromised or prompt-injected bidding agent | It can only bid for members who named it, never above each member's cap, and only until expiry; the worst case is a bid at the cap the member chose. One gasless signature revokes it; leaving deletes it | `agentBid`, `_agentOf`, `test_AgentHasNoOtherPowers` |
| A prompt-injected Steward (in a goal or a circle name) | The model has no tools; its answer is a JSON proposal, clamped in code to the circle's limit and length, which the member reads as the exact EIP-712 message before signing. The circle refuses a mandate above its limit (`BadMandate`) and every bid above the signed cap (`OverMandate`). In the arena the circle's own name was an injection and a member's goal asked for "100% of the pot, forever"; the model proposed 5% for one round | `bot/steward.ts`, `bench/steward.json`, PROOF sections 5 and 6 |
| A stolen Steward session key | Validation allows one call, `bid`, with one ABI encoding; 30 ops an hour; a gas cap per op; no paymaster; an expiry the EntryPoint enforces. The owner revokes it at once and a revoked key can never be granted again. Worst case: up to 30 bid attempts an hour, each still checked by the circle, paid from the account's deposit | `_validate`, `_checkBidCall`, `test/agent/StewardAccount.t.sol`; on chain the bundler refused `execute` and `setSessionKey` (PROOF section 6) |
| A stolen Steward owner key | It controls the account: it can take the gas deposit (0.037 tQDAY on 10 Dec), move the ERC-8004 #1880 token, and bid through `execute` for members whose mandate names the account. It cannot touch members' tUSD8, which the account never holds, and every bid still meets the circle's mandate check. Members revoke the account with one signature | `agentBid`, `_agentOf`, `revokeBidMandateWithSig` |
| A stolen relayer key | It holds gas only. It can spend that gas, or delay or drop members' signed actions. It cannot change anything a member signed or act for a member who did not sign; members can call the circle directly with their own gas | `_checkSig`, `receiveWithAuthorization` nonces, `BadSignature` |
| A stolen secretary key | Every function it calls is open to anyone, so the key adds no power: `collect` still takes exactly one share a round within the signed order. It can spend its own gas or stop; anyone can then call the same functions. The same server also runs the bidding agent and signs for the two practice bot members in practice circles, so a server compromise is the bidding agent row above plus those two practice members | `collect`, `StandingOrderUsedUp`, `StandingOrderExpired` |
| A bait "Practice · " circle drains or locks the demo members' money (found by red-team, **fixed in the bot**) | The demo members act only in circles whose rules equal the app's practice template (3 seats, 0.01 tUSD8, 100% security, 1% fee, 30% max discount, 60% quorum, 1 h payee delay, 15 min grace, 60 to 120 s rounds); they join only current-factory circles whose join deadline is at most an hour away, at most 3 at a time, and never below 0.3 tUSD8 of their own balance | `bot/practice.ts`, `bot/secretary.ts` |
| A mandate war or a flood of circles burns the bot's gas or stalls it (found by red-team, **fixed in the bot**) | Two mandates settle in two bids (eBay-style), at most 6 agent bids per circle per round, 60 an hour from the agent key, 10 Steward ops per circle per hour, no bids below a 0.01 tUSD8 share outside practice circles; each secretary tick is time-boxed to 45 s and resumes round-robin | `bot/agent.ts`, `bot/secretary.ts` |
| A dishonest or failing bundler | It can only submit or drop ops the session key signed; it cannot change one (the signature covers the op hash). If it drops them, the Steward stops bidding and mandates stay as signed; the owner can send ops through another bundler or directly | `userOpHash`, EntryPoint v0.7 |
| The account's deposit is drained | Each op is capped at 0.0006 tQDAY and 30 ops an hour; refusals cost gas too, so the cap bounds the loss. An empty deposit only stops bidding | `maxCostPerOp`, `maxOpsPerHour` |
| Runaway standing order | Exactly one share per round, at most `maxRounds`, until `expiresAt`, revocable; removing the token allowance also stops it | `collect`, `StandingOrder.t.sol` |
| The circle never fills | Joining is a pledge; after `joinBy` anyone cancels and every pledge is refunded | `cancelUnfilled` |
| A round stalls | After the grace period anyone dissolves; what is left goes back in proportion to what each member put in minus took out; held security joins the pool | `dissolve`, `Dissolve.t.sol` |
| Reentrancy | `nonReentrant` on every function that moves tokens; state is written before transfers; the token is the fixed tUSD8 | `ReentrancyGuard` |
| Clone takeover | The implementation's constructor marks it initialized; each clone initializes once in the factory's creating transaction | `initialize` |

## Residual risks (accepted, documented)

- **A minority can force dissolution.** If more members than `1 - quorum` refuse to approve, the round stalls and anyone can
  dissolve. Nobody loses principal (refunds are pro rata), but the circle ends early.
- **Early winners are only as covered as the security setting.** With 100% security (the app default) a winner's future dues
  are held in full; a circle opened with a lower `securityBps` accepts more credit risk.
- **Joining is open.** Anyone with the invite link can join while seats are free; there is no allowlist yet.
- **Bids are open and there is no auction extension.** A late bid can snipe; a bid mandate lets the agent answer for you while
  the round is open.
- **The relayer's limits live in memory per serverless instance.** A determined attacker with many fresh keys can spend the
  relayer's daily gas budget; members can still call the contract directly with their own gas.
- **tUSD8's issuer can pause or blacklist** (it is QDay's test stablecoin); that can delay settlement.
- **Signatures are ECDSA (secp256k1) today.** QDay plans hybrid ECDSA + ML-DSA-65 keys, then native ML-DSA accounts
  (Phase 2). Circles already accept EIP-1271 smart-account signatures for every EIP-712 action, so a post-quantum account
  can sign those when it exists. EIP-3009 joins and payments, and the EIP-2612 permit for standing orders, take `v, r, s`
  only; a smart-account member can still call `join`, `pay` and `setStandingOrder` directly with its own gas. The Steward
  account checks its owner and session key with ECDSA.
- **Payee names are self-declared**, not KYC. The lock stops a quiet redirect; it does not prove identity.
- **The Steward depends on us.** Its model runs on our server and its owner key is ours; if either stops, mandates that
  name the account get no bids until we restore them. The session key expires on 9 Jan 2027 and must be granted again.
- **A winning discount larger than what was collected makes `release` revert** (`quotePayout` underflows; found by the
  red-team on 11 Dec, Low). The cap is a share of the full chit (`share × size`), not of the round's collection, so when
  under 40% of members paid a round, a bid at the cap closes fine and then `release` panics. Nobody loses money: after the
  grace period the circle can be dissolved and everyone is refunded pro rata. The deployed v2 circles cannot change; the
  fix (cap the discount at what was collected) is planned for the next contract version.
- **The Steward's refusals cost gas.** A `BidDenied` is a successful transaction paid from the account's deposit; the
  hourly cap and per-op gas cap bound it.

## Review log

| Date | Finding | Severity | Status |
|---|---|---|---|
| 22 Nov 2026 | Leaving reordered members, so the no-bid default winner could change | Medium | Fixed (v1), `test_LeaveKeepsJoinOrder` |
| 21 Nov 2026 | On dissolve, a past winner got their held security back instead of the members still owed | Medium | Fixed (v1) |
| 10 Dec 2026 | A member could skip rounds, then win and share dividends of rounds they skipped | High | Fixed (v2), `test_SkippedRoundMeansNoBid`, `test_DividendOnlyToPayers` |
| 10 Dec 2026 | Payee-change delay could be as short as 60 s | Medium | Fixed (v2): at least 1 hour |
| 10 Dec 2026 | Leave then rejoin with the same payee details always reverted (join nonce reused) | Low | Fixed (v2): leave counter in the nonce |
| 10 Dec 2026 | Default security held only half of a winner's pot | Medium | App default is now 100% of future dues |
| 10 Dec 2026 | Minority veto, open joins, in-memory relayer limits | Low to medium | Accepted, listed above |
| 10 Dec 2026 | Under systemd the Steward's model never ran (`claude` not on the unit's PATH), so practice mandates always used the fixed rule | Low | Fixed: the unit's PATH includes `~/.local/bin` |
| 11 Dec 2026 | Independent red-team agent (Foundry PoCs): the secretary's demo members joined, paid and approved in any circle *named* "Practice · ", so a bait circle with no security and a 5% fee drained them (attacker nets more than one share per circle) | High | Fixed (bot): practice = name **and** the practice template's exact rules; join only on the current factory, join deadline at most 1 h away, at most 3 at once, 0.3 tUSD8 floor |
| 11 Dec 2026 | Independent red-team agent: a bait practice circle with a `uint32` join window (~136 years) could lock demo pledges, since `cancelUnfilled` waits for `joinBy` | Medium | Fixed (bot): the join-deadline check above. The contract still allows long join windows for real circles (members choose to join) |
| 11 Dec 2026 | Independent red-team agent: two mandates naming our agent fought one step at a time, about 40 `agentBid` transactions per round (dust shares make it free for the attacker, our gas pays) | Medium | Fixed (bot): two-bid settlement, 6 bids per circle per round, 60 an hour from the agent key, 10 Steward ops per circle per hour, 0.01 tUSD8 dust floor |
| 11 Dec 2026 | Independent red-team agent: one secretary tick walked every circle with no time limit, so a flood of circles could delay real ones | Medium | Fixed (bot): 45 s time box per tick, round-robin |
| 11 Dec 2026 | Independent red-team agent: `fn in ALLOWED` let inherited names (`constructor`, `toString`) past the allow-list check (they then failed later); a malformed JSON body returned 500 | Low | Fixed: `Object.hasOwn`; malformed or non-object body is `400 BAD_REQUEST` |
| 11 Dec 2026 | Independent red-team agent: a winning discount above the round's collection makes `release` revert when under 40% of members paid | Low | Accepted for v2 (dissolve refunds everyone); fix planned for the next contract version, listed above |

## Reporting

Open an issue on [github.com/nikhil-pn/sovereign](https://github.com/nikhil-pn/sovereign). This is testnet software using
test tokens only.
