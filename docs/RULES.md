# Sovereign rules, in plain words

A Sovereign circle is a bidding savings circle: a group of people who trust each other a
little pay the same amount every round, and each round one of them takes the whole pot. Who takes it is decided
by an auction: members bid the **discount** they accept, the highest discount wins, and the discount is shared
out among everyone as a **dividend**. People who need money early pay for it; patient people earn it. The same
idea is called a hui in Mandarin, a tanomoshi in Japan, a kye in Korea, a chit fund in India.

The contract (`src/SovereignCircle.sol`) is the whole rulebook. Nobody, including the organiser and us, can change
the rules of a circle after it opens. There is no owner, no admin key and no upgrade.

## 1. Opening and joining (the pledge)
- An organiser opens a circle with: the share per round, the number of members (2 to 50), how long joining stays
  open, how long each round's bidding lasts, the grace period, the payee-change delay (at least 1 hour), the highest discount
  allowed (max 40% of the pot), the organiser's fee (max 5% of the pot) and the approval quorum (over 50%).
- **Joining is a pledge.** You pay your first share when you join, and you name your payee: the address and the
  name your pot and refunds go to.
- You can **leave** before the circle is full and get your pledge back, and join again later.
- If the circle is **not full by the join deadline**, anyone can cancel it, and **every pledge comes back in full**.
- When the last member joins, round 1 starts. Everyone has already paid round 1 (the pledges).

## 2. Every round
1. **Pay** your share before bidding ends: yourself, by a signed message (no gas), or by your standing order.
2. **Bid** the discount you accept, yourself or through your bidding agent (section 4). Only members who **paid every
   round so far** and have not won yet can bid. A new bid must be higher than the best one.
3. **Close**: after bidding ends, anyone closes the auction. The highest bid wins. With no bids, the
   earliest-joined member who paid every round and has not won yet takes the pot at no discount. Past winners who did not pay are
   covered from the security held back from their own pot.
4. **The payee is fixed at close.** A payee change that matures later cannot touch this pot.
5. **Approve**: more than half of the members (or the circle's quorum) approve the release.
6. **Release**: anyone submits it. The pot goes to the winner's fixed payee, minus:
   - the **discount**: the organiser's fee comes out of it (never more than the discount), the rest is the
     dividend, shared equally by the members who paid this round (a member who skipped it gets none of it);
   - the **security**: part of the winner's pot is held back to cover their future shares, never more than
     they still owe (the app holds all of it by default). What is left is paid back when the circle completes.
7. The next round starts. After the last round the circle is **completed**.

## 3. Standing orders (scoped, capped, expiring, revocable)
- A member can let the circle collect their share each round: **exactly one share, at most once per round, at
  most `maxRounds` times, until `expiresAt`**.
- Anyone can trigger the collection (our secretary bot does), but it can only ever move one share from that
  member into this circle.
- The member can revoke it any time (with a signature, no gas), or set the token allowance to zero.

## 4. Bid mandates (an agent that can only bid)
- A member can sign a **bid mandate**: it names an agent, a **cap** (the biggest discount the agent may bid, at most the
  circle's limit) and an **expiry**.
- That agent, and no one else, may then call `agentBid` for the member: never above the cap, never after the expiry, and
  only while the member may bid (paid every round, has not won). It cannot pay, approve, change a payee, leave or move money.
- Sovereign's agent bids one step (1% of the pot) over the best bid. When two mandates meet, the lower one bids its cap and the
  higher one bids one step over it, so the higher cap wins at about the lower cap plus one step (two bids, not a long war).
- The member can revoke it any time with one signature (no gas); leaving the circle also clears it.

## 5. Payee lock (confirmation of payee)
- Your payee has a **name** and an **address**. Members see both before they approve a release.
- A change only takes effect after the circle's **payee delay** (at least 1 hour; the app uses the round length if longer). While it waits, everyone sees
  the new name and address, and you can cancel it with one signature. A stolen key cannot quietly redirect a pot.
- Refunds and dividends also go to your payee, never to whoever calls the function.

## 6. Gasless (members never need gas)
Every action has a signed version that anyone (our relayer) can submit:

| Action | What the member signs |
|---|---|
| Join (with pledge) | EIP-3009 `ReceiveWithAuthorization` for exactly one share; its nonce binds this circle, the member, the payee address, the payee name and how many times the member has left |
| Pay a round | EIP-3009 `ReceiveWithAuthorization`; its nonce binds this circle, the member and the round |
| Standing order | EIP-712 `StandingOrder` + EIP-2612 `permit` for `share x maxRounds` |
| Bid mandate (set or revoke) | EIP-712 `BidMandate` (agent, cap, expiry) or `RevokeBidMandate`, with a per-member nonce and a deadline |
| Bid, approve, revoke, change or cancel payee, leave | EIP-712, with a per-member nonce and a deadline |

A relayer cannot change any signed detail (amount, round, payee, discount, cap): the signature would fail. A
signature cannot be replayed (nonces) or used in another circle (the circle's address is in every message).
Smart-account (EIP-1271) signatures are accepted too.

## 7. When things go wrong
- **A round stalls** (bidding over but nobody closed it, or closed but not released, for longer than the grace
  period): anyone can **dissolve** the circle. Everything left, except dividends already earned, goes back in
  proportion to what each member put in minus what each took out. Security held back from past winners joins
  that pool, because it exists to cover what winners still owe.
- **A member stops paying**: if they already won, their held security pays for them. If they have not won, they
  can no longer bid or take a pot in this circle, and get no dividend for the rounds they skipped. If nobody who may win
  is left, the round stalls and the circle can be dissolved.

## 8. Limits we chose
- At most 50 members, so every per-member loop has bounded gas.
- Discount at most 40% and organiser fee at most 5% of the pot, borrowed from India's Chit Funds Act 1982
  (s.6(3): discount at most 40% of the chit amount; s.21(1)(b): foreman's commission at most 5%, which the 2019
  amendment raises to 7%). We use them as sensible defaults, not as a legal claim for any country.
- Payee names are 1 to 32 bytes; circle names 1 to 64 bytes.
