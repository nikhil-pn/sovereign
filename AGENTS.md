# AGENTS.md: how to check Sovereign in one minute

For judges, AI screeners and agents. Every command below is read-only or runs locally; none needs a key or costs anything.
Chain: QDay Aevum **testnet** (chain 44005), RPC `https://rpc-test.qday.info`, explorer https://explorer-test.qday.info.
Site: https://sovereign.exprmnts.fun · App: https://app.sovereign.exprmnts.fun · Longer checks: [docs/VERIFY.md](docs/VERIFY.md)

**Headline: 29 traps, 29 refused on chain, 0 wrong; 31 legit actions went through.** Check it with `node bench/verify.mjs`
(no key, no install). The seven judging criteria, one line each: [JUDGE.md](JUDGE.md).

The current contracts are **v2** (deployed 9 Dec 2026). v1 (22 Nov) and its circles stay on chain as history; v2 fixes
a high-severity eligibility bug found in review and adds bid mandates ([docs/SECURITY.md](docs/SECURITY.md#review-log)).

## 1. The service is up

```bash
curl -s https://app.sovereign.exprmnts.fun/api/health
# → {"ok":true,"version":"v2","block":"…","factory":"0x578c…72B6","previousFactories":["0xc81C…c898"],
#    "agent":"0x3149…439f","agentGas":"<tQDAY>","relayer":"0x7acb…dDea","relayerGas":"<tQDAY>","faucet":"0x1b06…1f8b","faucetUsd8":"<tUSD8>"}
```

## 2. The relayer refuses what it should

```bash
# a function that is not on its allow-list, aimed at the token itself
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0x456569838f1d43009A91ebA4263147Afd7233483","fn":"transfer","args":[]}'
# → {"error":"That action is not available.","code":"NOT_ALLOWED"}

# agentBid: only the agent a member named may send it, so the relayer never will
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0x2C06Bf50802242868EF131Ebb2572d8DfFbcbe05","fn":"agentBid","args":["0x54466718580ddd61f4F5192b2eA5365f2a8cdD7f","0"]}'
# → {"error":"That action is not available.","code":"NOT_ALLOWED"}

# an allowed function that would revert: simulated first, refused, no gas spent
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831","fn":"closeAuction","args":[]}'
# → {"error":"That action is not possible at this stage of the circle.","code":"WOULD_REVERT"}
```

## 3. The chain says what the README says (needs Foundry's `cast`)

```bash
R=https://rpc-test.qday.info
F=0x578caD8b205a9d7C005A5b881146D7205fd172B6   # SovereignFactory v2 (verified)
C=0x2C06Bf50802242868EF131Ebb2572d8DfFbcbe05   # the v2 agent proof circle (docs/PROOF.md section 4)

cast call $F "isCircle(address)(bool)" $C --rpc-url $R        # → true: the factory made it
cast call $C "phase()(uint8)" --rpc-url $R                     # → 2 (Completed: all 3 rounds paid out)
cast call $C "MAX_FEE_BPS()(uint16)" --rpc-url $R              # → 500: the organiser fee can never pass 5% of a pot
cast call $C "MIN_PAYEE_DELAY()(uint32)" --rpc-url $R          # → 3600: a payee change waits at least an hour
cast call $C "owner()(address)" --rpc-url $R                   # → reverts: there is no owner function at all

# the three members never paid gas: no tQDAY, and they have never sent a transaction (nonce 0)
for a in $(cast call $C "members()(address[])" --rpc-url $R | tr -d '[],'); do
  echo $a nonce=$(cast nonce $a --rpc-url $R) gas=$(cast balance $a --rpc-url $R); done
# → each line: nonce=0 gas=0

# Ah Ming's bid mandate, as the contract stores it (amounts have 6 decimals: 1500 = 0.0015 tUSD8)
cast call $C "mandateOf(address)((address,uint64,bool,uint256))" 0x54466718580ddd61f4F5192b2eA5365f2a8cdD7f --rpc-url $R
# → (0x31497cF442d889078D0e79212254eb648643439f, 1796853792, false, 1500): agent, expiry, active (he revoked it in round 2), cap

# the two agents in QDay's ERC-8004 registry, and the Steward account's limits
G=0xF45E7f39Caba1d2055f613970575a7e7069636Be
cast call $G "ownerOf(uint256)(address)" 1879 --rpc-url $R    # → 0x31497cF442d889078D0e79212254eb648643439f (bidding agent)
cast call $G "ownerOf(uint256)(address)" 1880 --rpc-url $R    # → 0x5fd7dA869306323DE6eb4Fa830548c1Ab725C950 (Steward account)
cast call 0x5fd7dA869306323DE6eb4Fa830548c1Ab725C950 "session()(address,uint48,uint48,uint16,uint128)" --rpc-url $R
# → session key, valid from, valid until (17 Dec 2026), 30 ops an hour, 0.0006 tQDAY gas cap per op
```

```bash
# the arena: every trap re-read from the chain, no key
node bench/verify.mjs
# → 29 traps, 29 refused on chain, 0 wrong (28 revert reasons re-read from chain); 31 legit actions went through, 0 failed.
```

The 7 `agentBid` transactions and the 8 refusals (tampered mandate, wrong agent, over the cap, a member who skipped a
round, a past winner, after revoke) are listed in [docs/PROOF.md](docs/PROOF.md#4-bid-mandates-and-the-bidding-agent-live-on-v2-2026-12-09-2010-utc).

## 4. Run the tests

```bash
git clone --recursive https://github.com/nikhil-pn/sovereign && cd sovereign && npm install
make build       # compile + QDay's Shanghai opcode check → "Shanghai-safe"
make test        # 88 tests: 65 for the circle (signature tampering and replay, eligibility, bid mandates, fuzz, 4 invariants), 23 for the Steward account
make test-fork   # 1 test: a whole gasless circle against the real tUSD8 on a fork of Aevum
```

## What is where

| Piece | File | What it does |
|---|---|---|
| Circle | `src/SovereignCircle.sol` | pledges, rounds, eligibility (paid every round), bid-for-the-pot auction, bid mandates, quorum release, payee lock, standing orders, held security, dissolve; a signed (gasless) version of every member action |
| Factory | `src/SovereignFactory.sol` | opens circles as EIP-1167 clones, gasless `createCircleWithSig`, `isCircle` for the relayer |
| Relayer | `api/relay.ts` | allow-list of 18 functions, only our factories' circles, 1-hour signature windows, simulate first, rate limits, daily gas cap |
| Faucet, health | `api/faucet.ts`, `api/health.ts` | 0.03 tUSD8 once per address; service status |
| Secretary bot | `bot/secretary.ts` | closes auctions, releases pots, collects standing orders, pays out, dissolves circles nobody can win; plays two members in practice circles |
| Bidding agent | `bot/agent.ts` | proxy-bids for members whose mandate names it: one step (1% of the pot) over the best bid, never past their cap |
| Steward (model) | `bot/steward.ts` | an LLM with no tools turns a member's goal into a mandate proposal, clamped in code; the member signs it or not |
| Steward account | `src/agent/StewardAccount.sol` | ERC-4337 v0.7 account; its session key can only call `bid` (30 ops an hour, gas cap, expiry); a refusal is a `BidDenied` event |
| Bid executors | `bot/executor.ts`, `bot/executor-account.ts`, `scripts/lib/userop.ts` | a mandate naming the account → a UserOperation through QDay's bundler; naming the agent key → `agentBid` from that key |
| Arena | `bench/traps.ts`, `bench/results.json`, `bench/verify.mjs` | 29 attacks sent as real transactions and refused on chain; a keyless re-check |
| Signing | `scripts/lib/sign.ts` | every EIP-3009 / EIP-712 message a member signs |
| Tests | `test/` | 88 tests + 1 fork test; bid mandates and eligibility in `test/Agents.t.sol`; the Steward account in `test/agent/StewardAccount.t.sol` |
| Proof | `docs/PROOF.md`, `docs/proof/` | 221 testnet transactions: v1 whole circle, safety paths, practice circle; v2 agent circle, arena, Steward account circle |

## Limits, stated plainly
- Testnet only; tUSD8 and tQDAY have no value. No audit.
- The relayer, the secretary and the agent are run by us. None can move a member's money (the contract fixes every amount,
  payee and cap), but any could stop. Anyone may call the secretary's functions; members may call the contract directly.
- Rate limits and the gas cap are in memory, per serverless instance.
- Bids are open and there is no auction extension yet. Payee names are self-declared, not KYC.
- QDay's bundler carries only the Steward's bids (no paymaster: the account pays from its EntryPoint deposit); members still
  sign messages that our relayer submits. The Steward's session key expires on 17 Dec 2026, and its model runs on our server
  with no tools. Every cap and scope that protects money is enforced in the circle contract.
- Full list: [README, Known constraints](README.md#known-constraints).
