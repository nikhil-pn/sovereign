# Verify Sovereign yourself (read-only, about five minutes)

Everything here only reads the chain. You need [Foundry](https://book.getfoundry.sh/getting-started/installation)
(`cast`, `forge`) and this repository. No key, no gas, no tokens.

```sh
export R=https://rpc-test.qday.info                         # QDay Aevum testnet, chain 44005
export F=0x578caD8b205a9d7C005A5b881146D7205fd172B6          # SovereignFactory v2
export I=0x26D8c7630A20838a3f004EE892DFeA0051CEa209          # SovereignCircle implementation v2
export T=0x456569838f1d43009A91ebA4263147Afd7233483          # tUSD8
```

## 1. The deployed code is this repository's code

Both contracts are verified on Blockscout ([factory](https://explorer-test.qday.info/address/0x578caD8b205a9d7C005A5b881146D7205fd172B6),
[implementation](https://explorer-test.qday.info/address/0x26D8c7630A20838a3f004EE892DFeA0051CEa209)). To check it
byte for byte against your own build (solc 0.8.28, 200 optimizer runs, Shanghai, as in `foundry.toml`):

```sh
forge verify-bytecode $I src/SovereignCircle.sol:SovereignCircle  --rpc-url $R --verifier blockscout --verifier-url https://explorer-test.qday.info/api/
forge verify-bytecode $F src/SovereignFactory.sol:SovereignFactory --rpc-url $R --verifier blockscout --verifier-url https://explorer-test.qday.info/api/
```

Expected for both (checked 10 Dec 2026 at commit `898f351`):

```text
Creation code matched with status full
Runtime code matched with status full
```

A plain `cast code` diff against `out/` will differ in a few places: those are immutables (the EIP-712 domain cache and
the factory's token and implementation addresses), filled in at deploy time. `verify-bytecode` accounts for them.

## 2. The rules are what the README says

```sh
cast call $F "token()(address)"                 --rpc-url $R   # tUSD8: the factory forces its own token
cast call $F "implementation()(address)"        --rpc-url $R   # = $I
cast call $F "circleCount()(uint256)"           --rpc-url $R   # circles opened on v2
cast call $I "MAX_FEE_BPS()(uint16)"            --rpc-url $R   # 500 = organiser fee cap, 5% of a pot
cast call $I "MAX_DISCOUNT_CAP_BPS()(uint16)"   --rpc-url $R   # 4000 = bids can discount at most 40%
cast call $I "MIN_PAYEE_DELAY()(uint32)"        --rpc-url $R   # 3600 = a payee change waits at least an hour
cast call $I "initialized()(bool)"              --rpc-url $R   # true: the implementation itself can never be set up
cast call $F "owner()(address)"                 --rpc-url $R   # reverts: there is no owner
```

## 3. A circle's state

Pick any circle from `cast call $F "circles()(address[])" --rpc-url $R` (or from [docs/PROOF.md](PROOF.md)):

```sh
export C=<circle address>
cast call $F "isCircle(address)(bool)"           $C --rpc-url $R   # true only for circles this factory made
cast call $C "phase()(uint8)"                       --rpc-url $R   # 0 forming, 1 running, 2 completed, 3 dissolved, 4 cancelled
cast call $C "members()(address[])"                 --rpc-url $R
cast call $C "currentRound()(uint256)"              --rpc-url $R
cast call $C "isEligible(address)(bool)"         <member> --rpc-url $R   # paid every round so far and has not won
cast call $C "mandateOf(address)((address,uint64,bool,uint256))" <member> --rpc-url $R   # agent, expiry, active, cap
cast call $T "balanceOf(address)(uint256)"       $C --rpc-url $R   # what the circle holds, 6 decimals
```

## 4. Members paid no gas

A gasless member has never sent a transaction, so their nonce is 0 and they hold no gas token:

```sh
cast nonce   <member> --rpc-url $R          # 0
cast balance <member> --rpc-url $R          # 0
```

## 5. Run the tests

```sh
make build      # compile and check the bytecode is Shanghai-safe (Aevum has no Cancun opcodes)
make test       # unit, fuzz and invariant tests
make test-fork  # a whole gasless circle against the real tUSD8 on a local fork of Aevum
```

The v1 factory (`0xc81C215C64A5145067f56DD461Cb058f05A7c898`, 22 Nov) and its circles are still on chain; the same commands
work on it. It was replaced on 10 Dec by v2, which fixes the eligibility bug in [SECURITY.md](SECURITY.md#review-log) and
adds bid mandates.
