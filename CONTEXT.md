# Sovereign: glossary

Sovereign is a bidding savings circle (a hui, a chit fund, a kye) on QDay Aevum testnet, where agents pay and bid for
members under limits the members sign. The model proposes, the contract decides. Every rule in plain words: `docs/RULES.md`.

## The circle

**Circle**:
One savings group, deployed as its own contract (an EIP-1167 clone of `SovereignCircle`). It has no owner, admin or
upgrade key, and its rules can't change after it opens.
_Avoid_: pool, vault, fund

**Factory**:
`SovereignFactory`, which opens circles and answers `isCircle`. It holds no money. v2 is current; v1 stays on chain.

**Organiser**:
The member who signs the circle's rules when opening it. They earn the fee and nothing else; they never hold the pot.
_Avoid_: foreman, admin, owner

**Member**:
One of the 2 to 50 people in a circle. A member only signs messages and never needs gas.

**Share**:
The amount every member pays each round, in tUSD8.
_Avoid_: contribution, installment, deposit

**Pledge**:
The first share, paid when joining. If the circle does not fill by its join deadline, anyone may cancel it and every
pledge comes back in full (all or nothing). A member may leave before the circle fills and get it back.

**Round**:
One cycle: everyone pays a share, members bid, the auction closes, a quorum approves, the pot is released. A circle has
as many rounds as members.

**Pot**:
What a round collects: one share from each member who paid. It goes to the round's winner, minus the discount and the
held security.
_Avoid_: jackpot, prize, prize pool

**Bid / Discount**:
A bid is the discount a member accepts to take this round's pot now. The highest discount wins, up to the circle's limit
(at most 40% of the pot). With no bids, the earliest-joined eligible member wins at no discount.
_Avoid_: stake, wager

**Eligible**:
A member who paid every round so far and has not won yet. Only eligible members can bid or be the default winner.

**Dividend**:
The discount minus the fee, shared equally by the members who paid that round. A member who skipped the round gets none.

**Fee**:
The organiser's cut, taken only out of the discount and capped by the contract at 5% of the pot (`MAX_FEE_BPS`).

**Security**:
Part of a winner's pot that the circle holds back to cover their later shares, never more than they still owe. If a past
winner does not pay, the security pays for them at close. What is left is paid back when the circle completes.
_Avoid_: collateral, deposit

**Quorum / Approval**:
More than half of the members (or the circle's set quorum) must sign an approval, seeing the payee's name and address,
before a pot is released.

**Release**:
Paying out a closed, approved round. Anyone may call `release`.

**Grace period**:
How long a round may wait past its deadline before anyone may dissolve the circle.

**Dissolve**:
Ending a stalled circle. Everything left goes back pro rata, and held security joins that pool.

**Phase**:
A circle's state: Forming (joining), Running, Completed, Dissolved or Cancelled (did not fill).

## Payees

**Payee**:
The named address that receives a member's pot, refunds and dividends. Money never goes to whoever calls a function.

**Payee lock**:
The winner's payee is fixed when the auction closes. A payee change waits the circle's payee delay (at least 1 hour,
`MIN_PAYEE_DELAY`) in view of every member, and the member cancels it with one signature.
_Avoid_: withdrawal address, wallet

## Mandates and agents

**Standing order** (the pay mandate):
A member's signed permission for the circle to collect exactly one share a round, at most N rounds, until an expiry.
Revocable with one signature. Anyone may trigger `collect`; the secretary does.
_Avoid_: auto-debit, subscription

**Bid mandate**:
A member's signed permission for one named agent to bid for them: a cap (the highest discount) and an expiry. The agent
can only call `agentBid` for that member, never above the cap or after the expiry. Revocable with one signature.
_Avoid_: delegation, power of attorney, allowance

**Bidding agent**:
Sovereign's agent key (`bot/agent.ts`), ERC-8004 agent #1879. It holds gas only and proxy-bids one step (1% of the pot)
over the best bid for members whose mandate names it.

**Steward**:
An LLM with no tools that turns a member's goal in plain words ("never give up more than 10%") into a mandate proposal.
Its answer is clamped in code, and the member reads, changes or signs it. In the app it runs behind `/api/steward`; the
app marks its answer "Proposed by the model" or "Proposed by rules".
_Avoid_: AI agent with a wallet, autopilot

**Fixed rule**:
What proposes the cap when the model is not used or fails: the percent written in the goal, else 10% of the pot, within
the circle's limit.

**Steward account**:
`StewardAccount`, an ERC-4337 v0.7 smart account and ERC-8004 agent #1880. Members name it in a bid mandate. Its bids
leave as UserOperations through QDay's bundler. A refused bid is a successful transaction with a `BidDenied` event.

**Session key**:
The Steward account's limited key. It may sign ops that call `bid` and nothing else: 30 an hour, under a gas cap per op,
with no paymaster, until 9 Jan 2027. The owner key rotates or revokes it.
_Avoid_: API key, hot wallet

**Owner key** (of the Steward account):
The key that sets or revokes the session key and withdraws the account's gas deposit. It can't make a circle accept a
bid outside a member's mandate.

## Services

**Relayer**:
The gas-only key behind `/api/relay`. It submits members' signatures and can't change a detail inside them. It calls only
the functions on its allow-list, only on circles our factories made, after simulating each call first.
_Avoid_: custodian, operator

**Secretary**:
The bot (`bot/secretary.ts`) that does the "anyone may call" steps: collect standing orders, close auctions, release,
pay out, cancel unfilled circles, dissolve stalled ones. In practice circles it also plays two members, Ah Ming and Kitty.

**Faucet**:
`/api/faucet`, which sends 0.03 tUSD8 once to each new address.

**Practice circle**:
A circle opened in the app's demo mode with the practice template's exact rules. One-minute bidding rounds, real testnet
transactions, no wallet needed.
_Avoid_: simulation, mock

**Arena**:
A live circle where 29 attacks were sent as real transactions and refused on chain, next to 31 legit actions
(`bench/`). Re-check it with `node bench/verify.mjs`.

**Proof**:
The 221 linked testnet transactions in `docs/PROOF.md`, from six runs on v1 and v2.

## Chain

**Aevum**:
QDay's EVM chain. Testnet chain id 44005, Shanghai EVM (no Cancun opcodes), `eth_getLogs` capped at 1,000 blocks.

**tUSD8 / tQDAY**:
QDay's test dollar (6 decimals, EIP-3009 and EIP-2612), and the testnet's gas token. Neither has value.

**Bundler / UserOperation**:
QDay's ERC-4337 bundler (`bundler.qday.info`, EntryPoint v0.7) and the operations the Steward account's session key signs.

**ERC-8004 registry**:
QDay's agent identity registry, where the bidding agent is #1879 and the Steward account #1880.
