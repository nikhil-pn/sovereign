# How AI built Sovereign

Sovereign was built by Nikhil P N, with ideas and product direction from Hina Hanan, working with an AI coding agent,
[Claude Code](https://claude.com/claude-code) (Anthropic), running in a terminal on our own Linux machine and driven from a phone.

- **Written by the agent:** the contracts, tests, scripts, relayer and faucet, secretary bot, bidding agent, website, app and docs in
  this repository, during the challenge's build window (first commit 21 Nov 2026).
- **Done by the humans:** choosing the challenge, the track and the name; the product calls (members never need gas, the
  payee lock, practice circles with bot members); the visual design, from a reference wallet screenshot; trying every
  version on a phone; and every step only a person can do: signing in, Discord verification, claiming test tokens with
  QDay's `/faucet`, and approving anything that could cost money.
- **Commits:** made by the agent in small, one-concern steps, under the owner's git name with a `Co-Authored-By` line.
- **Copied, not written:** `tools/check-shanghai.mjs` and the gasless-payment pattern come from QDay's
  [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT). OpenZeppelin and forge-std are submodules.
  See [`NOTICE.md`](NOTICE.md).

Sovereign itself uses no AI at run time. The contracts, relayer, secretary, bidding agent and app are deterministic code.

## How the agent worked
The owner asks in plain words, often voice-typed ("make members never need gas"). The agent researches first: QDay's
docs and the starter kit, then the chain itself. Before designing gasless actions it confirmed on chain that tUSD8 supports
EIP-3009 and EIP-2612, and it found that Aevum runs the Shanghai EVM with no supported bundler or paymaster for this
challenge, so gasless had to be EIP-3009 plus our own relayer, and every limit had to live in our own contract.
It then builds in small commits, proves each feature on the Aevum testnet, screenshots anything visual at phone and
desktop sizes, and the owner tries it on his phone and sends feedback.

## v2 (9 and 10 December)
Before the final release, a panel of independent AI review agents read the v1 contract and found a high-severity bug: a member could skip rounds,
pay one later round, bid and win, and still share the dividends of rounds they skipped. Coding agents then wrote the fix
(`isEligible`: only members who paid every round may bid or win by default; a round's dividend goes only to its payers),
the bid mandates and the bidding agent, the relayer and app changes, and three smaller fixes from the same review (payee
delay at least 1 hour, rejoining after leaving, 100% security by default in the app). It was checked the same way as v1:
16 new tests (65 in all), 23 relayer checks on a fork, `forge verify-bytecode` against the deployed v2 contracts (full
match), and a live circle on the testnet where the agent bid 7 times and 8 refused actions were proven by simulation
([PROOF.md section 4](docs/PROOF.md#4-bid-mandates-and-the-bidding-agent-live-on-v2-2026-12-09-2010-utc)). The review log
is in [`docs/SECURITY.md`](docs/SECURITY.md#review-log).

## How each part was checked
| Part | How it was checked | Where |
|---|---|---|
| Contract rules | 65 Foundry tests: unit, signature tampering and replay (another circle, another round, an altered payee or mandate), eligibility, bid mandates, fuzz, and 4 invariants over random action sequences (money conserved, always solvent, rounds consistent, withdrawals covered) | `test/`, `make test` |
| Against the real token | a whole gasless circle on a local fork of Aevum with the real tUSD8 | `test/fork/AevumFork.t.sol`, `make test-fork` |
| Aevum compatibility | QDay's own Shanghai opcode check on every build | `tools/check-shanghai.mjs`, `make build` |
| Relayer rails | 23 checks against a fork: replay, wrong target, off-list function, tampered or over-cap mandate, `agentBid` never relayed, v1 circles accepted, a signature window over an hour, rate limit, faucet once per address | `scripts/test-relay.ts` |
| On chain | 123 transactions on the real testnet: on v1 a whole circle (29), the safety paths (34) and a practice circle played in the app (27); on v2 the agent circle (33). Every member address still holds no tQDAY and has nonce 0 | [`docs/PROOF.md`](docs/PROOF.md) |
| App and site | headless Chrome clicking through at phone and desktop widths, screenshots read by eye after each change | (not in the repo) |
| Docs | every address, transaction and test count in the README re-read from the chain or the test run before publishing; a one-minute check for judges | [`AGENTS.md`](AGENTS.md) |

## Where the agent was wrong (and what caught it)
| When | Mistake | Caught by | Fix |
|---|---|---|---|
| 21 Nov | On dissolve, a past winner got their held security back while members who never won took a loss | its own dissolve test | held security joins the refund pool (commit `9126027`, `test/Dissolve.t.sol`) |
| 21 Nov | Functions with many signature fields hit "stack too deep" | the compiler | fields grouped into small structs |
| 21 Nov | A factory that embedded the whole circle was over the 24 KB contract limit | `forge build --sizes` | circles are EIP-1167 clones of one implementation |
| 21 Nov | Settings that move constants around (IR, low optimizer runs) produced bytecode QDay's check reads as Cancun opcodes | `check-shanghai.mjs` | optimizer runs 200, no IR; the reason is written in `foundry.toml` |
| 21 Nov | The site's home page was 464 px wide on a 412 px phone, so it panned sideways | a phone-width screenshot | the phone's glow is clipped on narrow screens |
| 21 Nov | The first front end looked machine-made | the owner's review | rebuilt in the reference wallet design, with a Live/Demo toggle |
| 23 Nov | Leaving a forming circle swapped the last member into the leaver's seat, so "earliest-joined" (who takes a pot nobody bid on) could change | a re-read of the contract before the final deploy | leaving keeps the join order, pinned by `test_LeaveKeepsJoinOrder` (commit `e7ad021`); contracts redeployed and the proof re-run |
| 10 Dec | v1 let a member who skipped rounds still win a later round and share the dividends of rounds they skipped | independent AI review agents, before the final release | `isEligible` and payer-only dividends; v2 deployed, `test_SkippedRoundMeansNoBid`, `test_DividendOnlyToPayers` |

## Things that did not work
- **QDay's ERC-4337 bundler and ERC-8004 registry.** When we designed Sovereign the starter kit listed no supported
  bundler or paymaster, and the registry was not open. Both went live during the challenge (the bundler at
  `bundler.qday.info` with EntryPoint v0.7, the registry at `0xF45E7f39Caba1d2055f613970575a7e7069636Be`). We do not use
  them yet: members sign EIP-3009 and EIP-712 messages, our relayer pays the gas, and the caps, expiry and revocation of
  standing orders and bid mandates live in the circle contract. Using both is on the roadmap.
- **Post-quantum signatures.** Aevum accounts are still ECDSA today, so Sovereign makes no post-quantum claim.
- **Logs over long ranges.** Aevum's RPC caps `eth_getLogs` at 1,000 blocks; the site and app read logs in chunks.

## What the agent did not do
It did not decide what Sovereign is for or who it serves, hold or move anything of value, solve a human check, or type
passwords or codes. Every key it used is a throwaway testnet key kept outside the repository, and the relayer and bot keys
hold only test gas.

## Reproduce the checks
```bash
make build       # compile + QDay's Shanghai opcode check
make test        # 65 tests (unit, fuzz, invariant)
make test-fork   # 1 fork test: a whole gasless circle with the real tUSD8
```
Everything else (a local fork, the app, the bot, the demo circle and the safety paths) is in the README's
[step-by-step reproduction](README.md#reproduce-it-step-by-step).
