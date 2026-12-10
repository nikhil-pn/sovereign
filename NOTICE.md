# Third-party code and licenses

| What | Where it is used | License |
|---|---|---|
| [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit), Copyright (c) 2026 PQA Labs | `tools/check-shanghai.mjs` (copied, path changed); the gasless-payment pattern (EIP-3009 `receiveWithAuthorization` with a nonce bound to the action) and the relayer's safety rails are modelled on its `Checkout.sol` and `api/relay` | MIT |
| [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts) v5.1.0 | `EIP712`, `ECDSA`, `SignatureChecker`, `SafeERC20` (git submodule `lib/openzeppelin-contracts`) | MIT |
| [forge-std](https://github.com/foundry-rs/forge-std) v1.9.6 | tests and scripts (git submodule `lib/forge-std`) | MIT / Apache-2.0 |

## Design ideas credited (no code copied)

The Steward smart account (`src/agent/StewardAccount.sol`, `scripts/lib/userop.ts`) is our own code, written on
10 Dec 2026. These ideas came from reading other QDay Aevum Builder Challenge entries:

| Idea | Where we saw it | License of that repo |
|---|---|---|
| Count session-key ops per clock hour by naming the hour in the 192-bit UserOp nonce key (validation may not read the clock) and return that hour as the op's time range; cap gas cost per op in validation; refuse paymasters; turn a refusal into a successful tx with a "denied" event; hand-built UserOps for `bundler.qday.info` (flat fee, normal User-Agent, skip the last 90 s of an hour) | Worst Hour, [DmitriyTopka/aevum-allowance](https://github.com/DmitriyTopka/aevum-allowance) (`src/AllowanceAccount.sol`, `scripts/agent_pay.py`), Copyright (c) 2026 Dmytro Topka | MIT |
| Register the agent in QDay's ERC-8004 `AgentIdentity` registry from the agent's own address, and the agent-card (`registration-v1`) layout with `agentWallet` / `smartAccount` endpoints | Lifeboat, [VuBui6667/lifeboat](https://github.com/VuBui6667/lifeboat) | see that repo |

The EntryPoint v0.7 runtime bytecode in `test/agent/fixtures/entrypoint-v07.hex` was read from Aevum testnet
(`0x0000000071727De22E5E9d8BAf0edAc6f37da032`; byte-identical to Ethereum mainnet's) and is
[eth-infinitism/account-abstraction](https://github.com/eth-infinitism/account-abstraction) v0.7 (GPL-3.0), used
only in tests. The PackedUserOperation struct and EntryPoint calls in `src/agent/interfaces/IAccountV07.sol` are
written from the ERC-4337 v0.7 specification.
