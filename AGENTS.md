# AGENTS.md: how to check Sovereign in one minute

For judges, AI screeners and agents. Every command below is read-only or runs locally; none needs a key or costs anything.
Chain: QDay Aevum **testnet** (chain 44005), RPC `https://rpc-test.qday.info`, explorer https://explorer-test.qday.info.
Site: https://sovereign.exprmnts.fun · App: https://app.sovereign.exprmnts.fun

## 1. The service is up

```bash
curl -s https://app.sovereign.exprmnts.fun/api/health
# → {"ok":true,"block":"…","factory":"0xc81C…c898","relayer":"0x7acb…dDea","relayerGas":"<tQDAY>","faucet":"0x1b06…1f8b","faucetUsd8":"<tUSD8>"}
```

## 2. The relayer refuses what it should

```bash
# a function that is not on its allow-list, aimed at the token itself
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0x456569838f1d43009A91ebA4263147Afd7233483","fn":"transfer","args":[]}'
# → {"error":"That action is not available.","code":"NOT_ALLOWED"}

# an allowed function that would revert: simulated first, refused, no gas spent
curl -s -X POST https://app.sovereign.exprmnts.fun/api/relay -H 'content-type: application/json' \
  -d '{"target":"0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831","fn":"closeAuction","args":[]}'
# → {"error":"That action is not possible at this stage of the circle.","code":"WOULD_REVERT"}
```

## 3. The chain says what the README says (needs Foundry's `cast`)

```bash
R=https://rpc-test.qday.info
F=0xc81C215C64A5145067f56DD461Cb058f05A7c898   # SovereignFactory (verified)
C=0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831   # the proof circle in docs/PROOF.md

cast call $F "isCircle(address)(bool)" $C --rpc-url $R        # → true: the factory made it
cast call $C "phase()(uint8)" --rpc-url $R                     # → 2 (Completed: all 3 rounds paid out)
cast call $C "MAX_FEE_BPS()(uint16)" --rpc-url $R              # → 500: the organiser fee can never pass 5% of a pot
cast call $C "owner()(address)" --rpc-url $R                   # → reverts: there is no owner function at all

# the three members never paid gas: no tQDAY, and they have never sent a transaction (nonce 0)
for a in $(cast call $C "members()(address[])" --rpc-url $R | tr -d '[],'); do
  echo $a nonce=$(cast nonce $a --rpc-url $R) gas=$(cast balance $a --rpc-url $R); done
# → each line: nonce=0 gas=0
```

## 4. Run the tests

```bash
git clone --recursive https://github.com/nikhil-pn/sovereign && cd sovereign && npm install
make build       # compile + QDay's Shanghai opcode check → "Shanghai-safe"
make test        # 49 tests: unit, signature tampering and replay, fuzz, 4 invariants
make test-fork   # 1 test: a whole gasless circle against the real tUSD8 on a fork of Aevum
```

## What is where

| Piece | File | What it does |
|---|---|---|
| Circle | `src/SovereignCircle.sol` | pledges, rounds, bid-for-the-pot auction, quorum release, payee lock, standing orders, held security, dissolve; a signed (gasless) version of every member action |
| Factory | `src/SovereignFactory.sol` | opens circles as EIP-1167 clones, gasless `createCircleWithSig`, `isCircle` for the relayer |
| Relayer | `api/relay.ts` | allow-list, only the factory or its circles, 1-hour signature windows, simulate first, rate limits, daily gas cap |
| Faucet, health | `api/faucet.ts`, `api/health.ts` | 0.03 tUSD8 once per address; service status |
| Secretary bot | `bot/secretary.ts` | closes auctions, releases pots, collects standing orders, pays out; plays two members in practice circles |
| Signing | `scripts/lib/sign.ts` | every EIP-3009 / EIP-712 message a member signs |
| Tests | `test/` | 49 tests + 1 fork test |
| Proof | `docs/PROOF.md`, `docs/proof/` | 63 testnet transactions: a whole circle and the safety paths |

## Limits, stated plainly
- Testnet only; tUSD8 and tQDAY have no value. No audit.
- The relayer and the bot are run by us. Neither can move a member's money (the contract fixes every amount and payee),
  but either could stop. Anyone may call the bot's functions; members may call the contract directly and pay their own gas.
- Rate limits and the gas cap are in memory, per serverless instance.
- Bids are open and there is no auction extension yet. Payee names are self-declared, not KYC.
- Full list: [README, Known constraints](README.md#known-constraints).
