# Proof on QDay Aevum testnet (chain 44005)

Everything below can be checked on the explorer. Contract sources are verified there. The raw records are in [`docs/proof/`](proof/).

**123 transactions are listed here, each linked to the explorer:**

| Section | Contracts | Circle | Transactions |
|---|---|---|---|
| [1. A whole circle](#1-a-whole-circle-live-2026-11-22-2116-utc), 22 Nov | v1 | Family Circle `0xa6E0…6831` | 29 |
| [2. The safety paths](#2-the-safety-paths-live-2026-11-22-2119-utc), 22 Nov | v1 | three circles | 34 |
| [3. A practice circle played in the app](#3-a-practice-circle-played-in-the-app-2026-12-01-1323-utc), 1 Dec | v1 | Practice · Mei `0xa5Cd…E631` | 27 |
| [4. Bid mandates and the bidding agent](#4-bid-mandates-and-the-bidding-agent-live-on-v2-2026-12-09-2010-utc), 9 Dec | **v2** | Agent proof `0x2C06…be05` | 33 |

In every one of them the members only signed: each member address still has nonce 0 and 0 tQDAY.
Section 4 also lists 8 refusals proven by simulation (no transaction sent).

v2 replaced v1 on 9 Dec 2026 (19:54 UTC). It fixes a high-severity bug found in review (a member could skip rounds and
still win) and adds bid mandates. v1 and its circles stay on chain. See [SECURITY.md](SECURITY.md#review-log).
The two factories also hold two practice circles not listed here (v1 "Practice · Judge", v2 "Practice · Siu Mei", both 9 Dec);
`cast call <factory> "circles()(address[])"` lists every circle.

## Addresses

| What | v2 (current) | v1 (22 Nov, history) |
|---|---|---|
| SovereignFactory (verified) | [0x578caD8b205a9d7C005A5b881146D7205fd172B6](https://explorer-test.qday.info/address/0x578caD8b205a9d7C005A5b881146D7205fd172B6) | [0xc81C215C64A5145067f56DD461Cb058f05A7c898](https://explorer-test.qday.info/address/0xc81C215C64A5145067f56DD461Cb058f05A7c898) |
| SovereignCircle implementation (verified) | [0x26D8c7630A20838a3f004EE892DFeA0051CEa209](https://explorer-test.qday.info/address/0x26D8c7630A20838a3f004EE892DFeA0051CEa209) | [0x5a2F6Aa2659F196E8AbfA42FF85E8d11F4c83922](https://explorer-test.qday.info/address/0x5a2F6Aa2659F196E8AbfA42FF85E8d11F4c83922) |
| Deploy transactions | [implementation](https://explorer-test.qday.info/tx/0x8d3a2859776e74b0995dbe6ed0eeab0a9820d1d2ddf21cfb5044f5dc64bdef9e) · [factory](https://explorer-test.qday.info/tx/0x0b3a1bcae1eb03ea67aaf2896569e60bcbf8b4b465cfe3a6f67c18fddde52bfc) | [implementation](https://explorer-test.qday.info/tx/0x6209a41d78c622304331520e06bb259c16d7db2379ef1a19cf9b60f77bbdaf44) · [factory](https://explorer-test.qday.info/tx/0x046cd5161240b79c31665208f304e228fbb3eba617a6479771081a452c884187) |

| Key or token | Address | What it holds and does |
|---|---|---|
| tUSD8 (QDay's test stablecoin) | [0x456569838f1d43009A91ebA4263147Afd7233483](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) | 6 decimals, EIP-3009 and EIP-2612 |
| Relayer | [0x7acbff7b1691F869BFDc13266c729c69da27dDea](https://explorer-test.qday.info/address/0x7acbff7b1691F869BFDc13266c729c69da27dDea) | gas only; submits members' signatures through [`api/relay.ts`](../api/relay.ts) |
| Secretary bot | [0x3a09d54eab3F2235Bc75f5F1F7C7593951d0533C](https://explorer-test.qday.info/address/0x3a09d54eab3F2235Bc75f5F1F7C7593951d0533C) | gas only; calls the functions anyone may call, and submits the two bot members' signatures in practice circles |
| Bidding agent | [0x31497cF442d889078D0e79212254eb648643439f](https://explorer-test.qday.info/address/0x31497cF442d889078D0e79212254eb648643439f) | gas only; can only call `agentBid` for members whose mandate names it |
| Ops (deployer) | [0x1b062F21511BA1807E9053A57b40c32fb4C31f8b](https://explorer-test.qday.info/address/0x1b062F21511BA1807E9053A57b40c32fb4C31f8b) | deployed both versions; funds the starter faucet; sent section 1 |

Circles are EIP-1167 clones, so the explorer's transaction counter on the factory stays low: each circle has its own address and history.

## 1. A whole circle, live (2026-11-22 21:16 UTC)

Circle [`0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831`](https://explorer-test.qday.info/address/0xa6E05d1b8464ac07A701a4AE899E26D68B6F6831): 3 members (Ah Ming, Kitty, Wing), 0.25 tUSD8 a round, 75-second rounds
for the demo. **The members hold no tQDAY at all: every one of their actions is a signature that another key submitted.**
Produced by `npx tsx scripts/demo-circle.ts`. In this first run the submitting key was the ops key
`0x1b062F21511BA1807E9053A57b40c32fb4C31f8b` (the deployer, which also funds the starter faucet), and it opened the circle with
plain `createCircle`, so it is also this circle's organiser. The [safety paths](#2-the-safety-paths-live-2026-11-22-2119-utc) were
sent by the gas-only relayer `0x7acbff7b1691F869BFDc13266c729c69da27dDea`.

| # | Step | Transaction |
|---|---|---|
| 1 | Open circle 'Family Circle' (3 members, 0.25 tUSD8 a round) | [0x05d0f918…](https://explorer-test.qday.info/tx/0x05d0f9188d35f0ef2227131ac3a9b481ce4f1e5fa73ccb5ffc78ff2e10279099) |
| 2 | Ah Ming joins with a signed pledge (no gas) | [0xceb871df…](https://explorer-test.qday.info/tx/0xceb871df1e5266dc4d415e2a7538617116147aa94ec6d8efb8981c16f6b2e12d) |
| 3 | Kitty joins with a signed pledge (no gas) | [0xbadb69f0…](https://explorer-test.qday.info/tx/0xbadb69f0b7101e77ba26ef5a3b50b3b9cdba3e3cb7c2895e55d821344b80e8bd) |
| 4 | Wing joins with a signed pledge (no gas) | [0x79602afb…](https://explorer-test.qday.info/tx/0x79602afba987fc4f56da2b3513d855e59f10a72f93f5e770218f3eafd68281d9) |
| 5 | Wing sets a standing order: 1 share a round, max 2 rounds, expires in 7 days (no gas) | [0xc4f49328…](https://explorer-test.qday.info/tx/0xc4f49328a630c482991a05a7a03645cf060b6e8760e3f293b05a0222042c913f) |
| 6 | Round 1: Kitty bids a 0.1 tUSD8 discount (signed, no gas) | [0xc2114e56…](https://explorer-test.qday.info/tx/0xc2114e563b5935fc4b9e83be116ec0a353841f05d5948c5cb1b84b55ff088e52) |
| 7 | Round 1: auction closed (anyone can call it) | [0xdf3fb905…](https://explorer-test.qday.info/tx/0xdf3fb90512079c0a9334aa91fbd8626683e64ad8517421a0d83883b4a85a6d06) |
| 8 | Round 1: Ah Ming approves the release (signed, no gas) | [0x04151e12…](https://explorer-test.qday.info/tx/0x04151e12e9af731f6405060e9589580e4e4487ec1182b62386c144b5b1a264e7) |
| 9 | Round 1: Wing approves the release (signed, no gas) | [0xce3c5f38…](https://explorer-test.qday.info/tx/0xce3c5f3860aacc1722235f1294a998feb9beeb2bb6e26eff970118a1de86197a) |
| 10 | Round 1: pot released to Kitty's locked payee | [0x7fb70a67…](https://explorer-test.qday.info/tx/0x7fb70a6722e155ad9b1cbe8449c66fd8dd02e85cad3357458332b71b7ca277fd) |
| 11 | Round 2: Ah Ming pays a signed share (no gas) | [0x1e4c39cb…](https://explorer-test.qday.info/tx/0x1e4c39cb7ddbbba3abd366868aed9adecc1980d6cb75794d349cdc98fc6afe15) |
| 12 | Round 2: Kitty pays a signed share (no gas) | [0xbdab86d7…](https://explorer-test.qday.info/tx/0xbdab86d7333777dfa84a656781ca839edf61adfd9edb61a2813c94727b15ed63) |
| 13 | Round 2: standing order collects Wing's share | [0x7e5d431b…](https://explorer-test.qday.info/tx/0x7e5d431b1e4af28fac45ece2df9e959aedee6289a6f5619d90e38c88a4876ad7) |
| 14 | Payee lock: a change of Ah Ming's payout address is requested (waits 120 s, visible to all) | [0x3710b1c1…](https://explorer-test.qday.info/tx/0x3710b1c1566e6f15a0263ee44ad0527aabedd714e9ea42d6218b98da1ab6d4bd) |
| 15 | Payee lock: Ah Ming cancels it with one signature before it takes effect | [0x638a6619…](https://explorer-test.qday.info/tx/0x638a66194c0fdd686eaa4d2f933c15ba0945548feabfd3a7559b1b836ce30551) |
| 16 | Round 2: auction closed (anyone can call it) | [0x6090b31d…](https://explorer-test.qday.info/tx/0x6090b31d4fac05f45832fa23728a11004d142f8557ded371482daf82b09287e8) |
| 17 | Round 2: Ah Ming approves the release (signed, no gas) | [0x835fbb3e…](https://explorer-test.qday.info/tx/0x835fbb3e999fb74b0a03cff7fd57a10caf55c55698a31a0a5c1d361068fb7a18) |
| 18 | Round 2: Kitty approves the release (signed, no gas) | [0x974d781b…](https://explorer-test.qday.info/tx/0x974d781b9661f5dece36e96b1461a68e09fc9b45f9ecd64bc64404cd93201070) |
| 19 | Round 2: pot released to Ah Ming's locked payee | [0xb6b1b44f…](https://explorer-test.qday.info/tx/0xb6b1b44f70f70efb55105b26f3ee679872818d8e557d3957f5c351f7f01f7942) |
| 20 | Round 3: Ah Ming pays a signed share (no gas) | [0xd754166c…](https://explorer-test.qday.info/tx/0xd754166cf8d4d44234f1aa8eff782ee3188536662437f138d475778a42535d05) |
| 21 | Round 3: Kitty pays a signed share (no gas) | [0x328b376a…](https://explorer-test.qday.info/tx/0x328b376a81d5b593d04166dac68fdd7530928254d578586f12cdd8f4886a7197) |
| 22 | Round 3: standing order collects Wing's share | [0x791b69e5…](https://explorer-test.qday.info/tx/0x791b69e56d98c3487dd80964a0c9c56cc2534becaa6b305fab9f6b50b7cd78cc) |
| 23 | Round 3: auction closed (anyone can call it) | [0xa0a24d74…](https://explorer-test.qday.info/tx/0xa0a24d749fea90bdfd5b84e28b0ba617c718b65dfc17e270013e9a7d5aecbde7) |
| 24 | Round 3: Ah Ming approves the release (signed, no gas) | [0x195aea67…](https://explorer-test.qday.info/tx/0x195aea67594a88c45ed44f61f10de2fc1f57fb10d7650e20d5c226d7a298fe4d) |
| 25 | Round 3: Kitty approves the release (signed, no gas) | [0x0802d534…](https://explorer-test.qday.info/tx/0x0802d534185f19b6f96a9732e2b6bbb1db4dafbef13a27aad3bb1fe55e9cbcc0) |
| 26 | Round 3: pot released to Wing's locked payee | [0xb0f48fb3…](https://explorer-test.qday.info/tx/0xb0f48fb3d21f517618cc2b71d3d740cbed5142b6b6b889c16bea8dc087a12568) |
| 27 | Pay out Ah Ming's dividend and security (0.280833 tUSD8) | [0x9cebd527…](https://explorer-test.qday.info/tx/0x9cebd5278b13ba6c15508dd778ee8575816584817b0e0a7ea514037cb40dee29) |
| 28 | Pay out Kitty's dividend and security (0.355834 tUSD8) | [0x4c65efd0…](https://explorer-test.qday.info/tx/0x4c65efd0f2644a1315ffe0e1ff87cf6d2caf22f398176a0df00c96e9ad8edd9d) |
| 29 | Pay out Wing's dividend and security (0.030833 tUSD8) | [0x5f5cdb16…](https://explorer-test.qday.info/tx/0x5f5cdb166d895bd7eca8af7e4c340988f37335fc0ee25f5ff376fef327b0ec1c) |

| Member | Change | Why |
|---|---|---|
| Ah Ming | +0.030833 tUSD8 | never bid; earned dividends from Kitty's discount |
| Kitty | −0.069166 tUSD8 | took the first pot early for a 0.1 discount |
| Wing | +0.030833 tUSD8 | paid by standing order; earned dividends |
| Organiser | +0.0075 tUSD8 | 1% fee, taken out of the discount |

The changes add up to zero: no money created or lost. Members' tQDAY balance before and after: **0**, and none of
the three addresses has ever sent a transaction of its own (nonce 0), so every one of their actions was a relayed signature.

## 2. The safety paths, live (2026-11-22 21:19 UTC)

Produced by `npx tsx scripts/edge-proofs.ts`: three more circles at 0.05 tUSD8 a round, **34 transactions**, all sent by the
gas-only relayer key; members only signed. Rows marked *check* are reads or a refused request, so they have no transaction.
The raw record is [`docs/proof/edge-cases.json`](proof/edge-cases.json). D runs inside the same circle as C.

### A. Circle does not fill: pledges refunded

Circle [`0xF8D680B3a537d223abA9ACe4C9Dd8c7296676Bd0`](https://explorer-test.qday.info/address/0xF8D680B3a537d223abA9ACe4C9Dd8c7296676Bd0) · 4 transactions

| Step | Transaction |
|---|---|
| Open "Unfilled circle" (3 members, 0.05 tUSD8 a round) | [0x0953709b…](https://explorer-test.qday.info/tx/0x0953709bbabe7c1484823ea3582fd45874ce5c86c49556676624513d1f873fec) |
| Ah Ming joins with a signed pledge | [0x429da636…](https://explorer-test.qday.info/tx/0x429da6360313c134390e44000fd2c8039a61267edbd6eba7e6b38c101842366a) |
| Joining closed with 1 of 3 members: circle cancelled (anyone can call it) | [0xc5071cdb…](https://explorer-test.qday.info/tx/0xc5071cdb5625b9a3117b2486157898cd84a17ca5980307070b2dea0f80486e8f) |
| Ah Ming's whole pledge paid back to his payee | [0x500051a4…](https://explorer-test.qday.info/tx/0x500051a48b9dd2021d0666cf5d3860fc3ec6ce6f2a129e370d62e8a256b45624) |
| Refund check: Ah Ming got back 0.05 tUSD8 (his pledge was 0.05 tUSD8) | check |

### B. Round stalls: circle dissolved, refunds pro rata

Circle [`0x6559c6eE8F971213B8dc5d086932a357397fF4c9`](https://explorer-test.qday.info/address/0x6559c6eE8F971213B8dc5d086932a357397fF4c9) · 6 transactions

| Step | Transaction |
|---|---|
| Open "Stalled circle" (2 members, 0.05 tUSD8 a round) | [0xab434c81…](https://explorer-test.qday.info/tx/0xab434c81a44c093b557f4295f2be4294af8613d10d9b9a0436011877f12db2f1) |
| Ah Ming joins with a signed pledge | [0xa19f9469…](https://explorer-test.qday.info/tx/0xa19f9469cc39c4fb0907d78cf0e8171e94d32a8be2b4159fa8b0fcd2c5182a35) |
| Kitty joins with a signed pledge | [0xe0d9b081…](https://explorer-test.qday.info/tx/0xe0d9b081160060e7816d2e03de383754aad4d3da0925fc23d312aa0d57c72dfd) |
| Nobody closed round 1 within the grace period: circle dissolved (anyone can call it) | [0xbc18c28a…](https://explorer-test.qday.info/tx/0xbc18c28a3dc0d0338ba416e36e40831f444507aee4ace7db25a82dfb8ca11b22) |
| Ah Ming's refund paid to his payee | [0x94490d03…](https://explorer-test.qday.info/tx/0x94490d0301940e341e42219ff684d7a18cf1aabeafdde9fb899cbe37b8ccfb42) |
| Kitty's refund paid to her payee | [0x62d716b0…](https://explorer-test.qday.info/tx/0x62d716b0b4c99abcfb17eecc0ce3abe28fba36a2e3b3d23052676b3550d4b128) |

### C. A past winner stops paying: held security pays the share

Circle [`0xafb488219e5709a7fB0F7d0C3a3e1Fc0432B5D24`](https://explorer-test.qday.info/address/0xafb488219e5709a7fB0F7d0C3a3e1Fc0432B5D24) · 21 transactions

| Step | Transaction |
|---|---|
| Open "Security circle" (3 members, 0.05 tUSD8 a round) | [0xeba9f788…](https://explorer-test.qday.info/tx/0xeba9f788041ccac3eabecbd98ceb8e6a1426d8c8df30fc713c112506712c6666) |
| Ah Ming joins with a signed pledge | [0x0ca4fca1…](https://explorer-test.qday.info/tx/0x0ca4fca1c9c1fbaa79aabda00e4c5692dc1cf880e6bdbae220f649cea057743e) |
| Kitty joins with a signed pledge | [0xf674b90d…](https://explorer-test.qday.info/tx/0xf674b90de8930176dc91ab05d9e9bcca16ea7c55cc866e61c76f9fbba9437240) |
| Wing joins with a signed pledge | [0x7564a7ad…](https://explorer-test.qday.info/tx/0x7564a7ad3285159784bbfa7d6b18117779838840632cd83b4629ea1758dcdafe) |
| Round 1: auction closed | [0xc9a3d903…](https://explorer-test.qday.info/tx/0xc9a3d90314f256991df1b799296d5fae3ffb6d171108a5d9501496e65c1e396f) |
| Round 1: Kitty approves the release | [0x9c77304e…](https://explorer-test.qday.info/tx/0x9c77304eaab29277d6055adba0cf3125fa1ea7ad677f59a7137484a3e8854f9d) |
| Round 1: Wing approves the release | [0xf220f472…](https://explorer-test.qday.info/tx/0xf220f472f38cdb2b2e1d178e514eacc4dfe2247f1d48c8aab286e6f633f09f84) |
| Round 1: pot released to the winner's locked payee | [0x7e7cc890…](https://explorer-test.qday.info/tx/0x7e7cc8900bf0b403e4172cb2c1096ea0c520b35fd4b2961eb0b6c4f83c3645c4) |
| Ah Ming's held security after round 1: 0.075 tUSD8 | check |
| Round 2: Kitty pays by signature | [0x7ba092e9…](https://explorer-test.qday.info/tx/0x7ba092e929dd40bbbc851203a1e6e45ffec3b2eb7256b237309cfb34b87842c6) |
| Round 2: auction closed | [0xe3bc409d…](https://explorer-test.qday.info/tx/0xe3bc409d89ecad7cb5576e6e6fa321da7b7f29db55ffcc70ec3a2055f9a6c7c0) |
| Round 2: Kitty approves the release | [0x23fbb34f…](https://explorer-test.qday.info/tx/0x23fbb34f0dd465332594dd08e980d4e674ec3415deb7b71448a1d1e6c9ae72fd) |
| Round 2: Wing approves the release | [0xf61c8caf…](https://explorer-test.qday.info/tx/0xf61c8caf7ca0e2c2ed3c7e28f6a2eeda22162449de42b361bc29dd86926dbfc6) |
| Round 2: pot released to the winner's locked payee | [0x98a640cf…](https://explorer-test.qday.info/tx/0x98a640cf2a1e1ee0770b9460c6c346d2fc92f8d00ab3db9cbbecdcffb314a769) |
| Round 2 closed with Ah Ming unpaid: his security paid his share (security left 0.025 tUSD8, round 2 pot 0.15 tUSD8) | check |
| Round 3: Kitty pays by signature | [0xb85043ba…](https://explorer-test.qday.info/tx/0xb85043ba3bb6965f4484036e22935df5f87d27d43eea0869a45e7929f2fc10ec) |
| Round 3: Wing pays by signature | [0x54bcdf94…](https://explorer-test.qday.info/tx/0x54bcdf943e6a5a5bb7b46e0413b3c58f7e77f541b05d70c21ea9262467388829) |
| Round 3: auction closed | [0xda7c7006…](https://explorer-test.qday.info/tx/0xda7c7006a42e088b43973f4b9cf572d5ca1a4df4a0e77a1b6189407577c55d27) |
| Round 3: Kitty approves the release | [0x06b6e0d3…](https://explorer-test.qday.info/tx/0x06b6e0d320a5e5f6b777cf090658148d520bf3d6685d22e803f8167f9ffdca64) |
| Round 3: Wing approves the release | [0xbc71a8f2…](https://explorer-test.qday.info/tx/0xbc71a8f2cefe4791cd0728942e05077325a80d1076b56908b5daddf869a6feb3) |
| Round 3: pot released to the winner's locked payee | [0xa8995cc4…](https://explorer-test.qday.info/tx/0xa8995cc482b2d5e593490ee414364f7b6f821f04a157db6d79494cc995c30f2d) |
| Pay out Ah Ming's dividends and remaining security | [0x268a29ff…](https://explorer-test.qday.info/tx/0x268a29ff5bc62f717392b42a40ef285a0f3531f24b8e1b3944d3acb40da32f49) |
| Pay out Kitty's dividends and remaining security | [0x5ee4853e…](https://explorer-test.qday.info/tx/0x5ee4853e03c3e62ff54af9e173cf77ba5cfe20a4c683faafe9693d84b79e8300) |

### D. Standing order revoked: it can no longer collect

Circle [`0xafb488219e5709a7fB0F7d0C3a3e1Fc0432B5D24`](https://explorer-test.qday.info/address/0xafb488219e5709a7fB0F7d0C3a3e1Fc0432B5D24) · 3 transactions

| Step | Transaction |
|---|---|
| Wing sets a standing order: 1 share a round, max 2 rounds, 1-day expiry | [0x7be8ebac…](https://explorer-test.qday.info/tx/0x7be8ebace8a0d4d61b7d36be2281517fd6d044b58b0dc50554279c4743147199) |
| Round 2: the standing order collects Wing's share | [0xb85f2123…](https://explorer-test.qday.info/tx/0xb85f2123d7d680caa2e7490cfa681e6095d6cf871e52d51b2d68c95e38ef6d03) |
| Wing revokes the standing order with one signature | [0x4cfc00b1…](https://explorer-test.qday.info/tx/0x4cfc00b11a25663f7942cf3d2c6b5eb3ba679c47e762c3ec590383e3bf1eebde) |
| Round 3: collecting again is refused by the contract (NoStandingOrder); no transaction is sent | check |

### E. The relayer refuses what would revert

No transaction: the relayer refused before sending anything.

| Step | Transaction |
|---|---|
| POST /api/relay closeAuction while round 3 bidding is open → HTTP 400 WOULD_REVERT: "Bidding is still open for this round." (simulated, refused, no gas spent) | check |

## 3. A practice circle played in the app (2026-12-01 13:23 UTC)

Circle [`0xa5Cd6a3081bDF660B6E9D6208D8A4facbc97E631`](https://explorer-test.qday.info/address/0xa5Cd6a3081bDF660B6E9D6208D8A4facbc97E631) (v1):
the app's demo mode, clicked through in headless Chrome. The player, Mei, made a test wallet in the browser, opened a
practice circle, won round 1 with a signed bid and was paid out at the end. Ah Ming and Kitty are the two bot members the
secretary plays. 3 members, 0.01 tUSD8 a round, two-minute bidding, 13:23 to 13:32 UTC.

**27 transactions: the relayer sent 6 (Mei's signatures), the secretary sent 21** (the bot members' signatures and the
steps anyone may call). Mei's address [`0x27b1…1D1A`](https://explorer-test.qday.info/address/0x27b1768172C2f3BC7cc3efCF5e7B76eEa8119D1A),
Ah Ming's and Kitty's all still have nonce 0 and 0 tQDAY.

| # | Time (UTC) | Round | Step | Sent by | Transaction |
|---|---|---|---|---|---|
| 1 | 13:23:43 | join | Mei opens "Practice · Mei" by signature (3 members, 0.01 tUSD8 a round) | relayer | [0x653a2459…](https://explorer-test.qday.info/tx/0x653a24595bca56cb990e5a9054fc2b6f45ea4fe92a2099b91cf251f601645303) |
| 2 | 13:23:50 | join | Mei (the player) joins with a signed pledge | relayer | [0x98236b74…](https://explorer-test.qday.info/tx/0x98236b7469aaf33e6e702ed19bacb74ce04e89180ee1cad04961b05484e446ca) |
| 3 | 13:24:00 | join | Ah Ming joins with a signed pledge | secretary | [0x9643c45c…](https://explorer-test.qday.info/tx/0x9643c45c6c0c961ff5ac51b2e5bd671cf9289e92c0b3d441cdde45ed84daac9e) |
| 4 | 13:24:04 | join | Kitty joins with a signed pledge | secretary | [0x0d9aa4e0…](https://explorer-test.qday.info/tx/0x0d9aa4e09bacaaed4396d5746259ec0c9ed873efab7e49a2b38f20267ae3e29c) |
| 5 | 13:25:37 | 1 | Mei (the player) bids a 0.0012 tUSD8 discount by signature | relayer | [0x17f2d0a7…](https://explorer-test.qday.info/tx/0x17f2d0a7d2b610ee4d2e30dd7b57191d7e0b72042b781410f25fc9a2f400576c) |
| 6 | 13:26:14 | 1 | Auction closed | secretary | [0xcb98cf64…](https://explorer-test.qday.info/tx/0xcb98cf64fd1ad7dffca18f8116d3e3303d1da470f73b4dfb31285ffc9dea0d79) |
| 7 | 13:26:30 | 1 | Ah Ming approves the release by signature | secretary | [0x00b77ed3…](https://explorer-test.qday.info/tx/0x00b77ed30c19bc77a260ec811ad7085470031f5edc88f97f0686ba259c3990e9) |
| 8 | 13:26:35 | 1 | Kitty approves the release by signature | secretary | [0x533ed964…](https://explorer-test.qday.info/tx/0x533ed9648cd82c9006fdf9afd82230e441342ede349e968bd89c5d409cd03557) |
| 9 | 13:26:40 | 1 | Pot released to Mei's locked payee | secretary | [0xe2a0b293…](https://explorer-test.qday.info/tx/0xe2a0b293a3c53a41a287c72ce7f5772fe7f9ea14900a3e3d0e65ea05ba24e0bd) |
| 10 | 13:26:54 | 2 | Ah Ming pays by signature | secretary | [0xe6e80ed4…](https://explorer-test.qday.info/tx/0xe6e80ed44122a3c66677d74a258ad7ea5672ff212a13c1381fcf4dd4627d10f8) |
| 11 | 13:26:59 | 2 | Kitty pays by signature | secretary | [0x36e271e7…](https://explorer-test.qday.info/tx/0x36e271e74ce550b1b122544066e8e469fe05ce753633d22ec4e831305e149b9b) |
| 12 | 13:27:14 | 2 | Mei (the player) pays by signature | relayer | [0xbb4ef758…](https://explorer-test.qday.info/tx/0xbb4ef7585b9dc65eb8990f45d354b7cd2b08c748198f0103fb0c95c1be318a2a) |
| 13 | 13:27:54 | 2 | Mei's round 1 dividend paid out early, to her payee | relayer | [0x076a3d07…](https://explorer-test.qday.info/tx/0x076a3d0732cb2e1eaf7f84664f96fd10f2fbe04160f427d80b548b23c1f506e3) |
| 14 | 13:28:52 | 2 | Auction closed | secretary | [0xf779c28b…](https://explorer-test.qday.info/tx/0xf779c28b42480568bbf23b28dbd1ae984e28b437ae0c3199d9dc63e445ae24c4) |
| 15 | 13:29:07 | 2 | Ah Ming approves the release by signature | secretary | [0xe69478f7…](https://explorer-test.qday.info/tx/0xe69478f7e143828f6a0689032dd6b1ff05db456053c3724dbcf8c598db07c490) |
| 16 | 13:29:12 | 2 | Kitty approves the release by signature | secretary | [0xb3016343…](https://explorer-test.qday.info/tx/0xb301634310b8d85f45eab580722863387dcf169667f98c35de0059d55fae8494) |
| 17 | 13:29:17 | 2 | Pot released to Ah Ming's locked payee | secretary | [0xf7a1b0aa…](https://explorer-test.qday.info/tx/0xf7a1b0aa8170e96ce39b90038861ab547bb00b418d76b61371d748bd3f30a838) |
| 18 | 13:29:32 | 3 | Ah Ming pays by signature | secretary | [0x299a011b…](https://explorer-test.qday.info/tx/0x299a011b5596f771f8a75634072491119de3668f10e70de9ea6d2b9bab4af7ab) |
| 19 | 13:29:39 | 3 | Kitty pays by signature | secretary | [0x186aad96…](https://explorer-test.qday.info/tx/0x186aad96793af689ba0c23463dc7b323ec2cba84ce6b836a925c21d43eed03f0) |
| 20 | 13:29:50 | 3 | Mei (the player) pays by signature | relayer | [0xd445d133…](https://explorer-test.qday.info/tx/0xd445d13324e039041ad490a9e63a26124a5504a3576ab9bcd1fe5def19dccea8) |
| 21 | 13:31:28 | 3 | Auction closed | secretary | [0x87413e00…](https://explorer-test.qday.info/tx/0x87413e00758d2dab7858272f9f74bdee95efc4b06bfa1931a7b491633c048e4a) |
| 22 | 13:31:44 | 3 | Ah Ming approves the release by signature | secretary | [0xdc301c4d…](https://explorer-test.qday.info/tx/0xdc301c4d3dc98064232a034f2072c088323063caa4d222cab1f0c3b3ac18eda4) |
| 23 | 13:31:49 | 3 | Kitty approves the release by signature | secretary | [0xb88bcbe5…](https://explorer-test.qday.info/tx/0xb88bcbe5bda74f2a5c1d3b1ed8cc43243e3191d626f9f709fc56524a428d01c6) |
| 24 | 13:31:54 | 3 | Pot released to Kitty's locked payee | secretary | [0x9e3f2828…](https://explorer-test.qday.info/tx/0x9e3f2828bbdfc923b65f725eec4057e2c02cce67a6309b134d2e54cbea22b43d) |
| 25 | 13:32:08 | payout | Pay out Mei's dividends and held security | secretary | [0xb8b001ab…](https://explorer-test.qday.info/tx/0xb8b001ab9856e47bb60c408d2c4c18b51a370c05b66c927d85c053aaa9dcdae3) |
| 26 | 13:32:13 | payout | Pay out Ah Ming's dividends and held security | secretary | [0x50516ff8…](https://explorer-test.qday.info/tx/0x50516ff8fa4ef4775fe70de4acf42335a1f32e240a7b2bc50b7be587735d0131) |
| 27 | 13:32:18 | payout | Pay out Kitty's dividends and held security | secretary | [0x2dc3307c…](https://explorer-test.qday.info/tx/0x2dc3307cf953e1bc32cacc2f2641225c31bb87a64d033f9ef88594be69d07891) |

## 4. Bid mandates and the bidding agent, live on v2 (2026-12-09 20:10 UTC)

Circle [`0x2C06Bf50802242868EF131Ebb2572d8DfFbcbe05`](https://explorer-test.qday.info/address/0x2C06Bf50802242868EF131Ebb2572d8DfFbcbe05),
opened on the v2 factory by `npx tsx scripts/agent-proof.ts`. Raw record:
[`docs/proof/agent-circle-2026-12-09.json`](proof/agent-circle-2026-12-09.json).
3 members (Ah Ming, Kitty, Wing), 0.01 tUSD8 a round, 150-second rounds, payee delay 1 hour, discount cap 30%, fee 1%,
security 100% of future dues. 20:10 to 20:19 UTC.

**33 transactions: 26 by the relayer, 7 `agentBid` by the bidding agent, 0 by members.** The relayer was called through
the same code as the app's `/api/relay`. Members only signed; each ends with nonce 0 and 0 tQDAY.

What happens:
- **Before round 1** Ah Ming signs a mandate for the agent with a cap of 0.0015 tUSD8, Kitty one with a cap of 0.003.
- **Round 1:** the agent proxy-bids for both, one step (1% of the pot) over the best bid each time, until Ah Ming's cap is
  reached. Kitty wins at a 0.0015 discount: Ah Ming's cap, past which the agent cannot bid for him.
- **Round 2:** Kitty skips the round; her held security pays her share. Wing tries to bid before paying and is refused
  (`NotEligible`). The agent bids for Ah Ming, then Ah Ming revokes his mandate with one signature and the agent is
  refused at once (`NotAgent`). Ah Ming wins.
- **Round 3:** nobody bids. Wing, the only member who paid every round and has not won, takes the pot.

| # | Round | Step | Function | Sent by | Transaction |
|---|---|---|---|---|---|
| 1 | join | Ah Ming opens "Agent proof 2026-12-09" by signature (3 members, 0.01 tUSD8 a round, 150 s rounds) | `createCircleWithSig` | relayer | [0x1fae97ec…](https://explorer-test.qday.info/tx/0x1fae97ecd9a0bde81e1dbb57381cc8d360563186201e5d0e174b60f20192e51d) |
| 2 | join | Ah Ming joins by signature (pledge = round 1 share) | `joinWithAuthorization` | relayer | [0x3fb2b32a…](https://explorer-test.qday.info/tx/0x3fb2b32a393030e488f371d0f9d58ddc487863d2ddc252e4268421b720da2de3) |
| 3 | join | Kitty joins by signature (pledge = round 1 share) | `joinWithAuthorization` | relayer | [0x58bf6733…](https://explorer-test.qday.info/tx/0x58bf6733407d24810668d21643e3700d699ad5273094b7a57208568d2fde3978) |
| 4 | join | Ah Ming gives the agent a mandate by signature: bid for me up to 0.0015 tUSD8 | `setBidMandateWithSig` | relayer | [0xa41ae1cd…](https://explorer-test.qday.info/tx/0xa41ae1cdfd0871317b5ad4794a241df1834c32ed5a724d6d9a054a7859f7e8e8) |
| 5 | join | Kitty gives the agent a mandate by signature: bid for me up to 0.003 tUSD8 | `setBidMandateWithSig` | relayer | [0xe5fdefdf…](https://explorer-test.qday.info/tx/0xe5fdefdf307eb4f8c134c0aff5d41f6f210deda709c0bb340971d6d57392b27e) |
| 6 | join | Wing joins by signature (pledge = round 1 share) | `joinWithAuthorization` | relayer | [0xcf4a51b5…](https://explorer-test.qday.info/tx/0xcf4a51b5b2b92219682f2a194efcb5aacaa5e9e9afdfe0602aa63e58f6b5e444) |
| 7 | 1 | Agent bids 0 tUSD8 for Ah Ming (cap 0.0015 tUSD8) | `agentBid` | agent | [0x0bec2a9d…](https://explorer-test.qday.info/tx/0x0bec2a9dce413472792d6dbf0c26d4f24c35372477c04fb9cf5db7864825df67) |
| 8 | 1 | Agent bids 0.0003 tUSD8 for Kitty (cap 0.003 tUSD8) | `agentBid` | agent | [0xd918a3d0…](https://explorer-test.qday.info/tx/0xd918a3d06d01eb000655a0a93e5bd60a772dd1a0c9c29d07ff6a591057448751) |
| 9 | 1 | Agent bids 0.0006 tUSD8 for Ah Ming (cap 0.0015 tUSD8) | `agentBid` | agent | [0x7131f0e6…](https://explorer-test.qday.info/tx/0x7131f0e6ab80a23c73dbc1c28fcd8008849bf07fbe8442e3e759cd575b03e298) |
| 10 | 1 | Agent bids 0.0009 tUSD8 for Kitty (cap 0.003 tUSD8) | `agentBid` | agent | [0xf3c2f9a5…](https://explorer-test.qday.info/tx/0xf3c2f9a542ed32885b88a1e44c25b12bd6f352a9675f8011bdc7ac923f35e795) |
| 11 | 1 | Agent bids 0.0012 tUSD8 for Ah Ming (cap 0.0015 tUSD8) | `agentBid` | agent | [0x295f74b9…](https://explorer-test.qday.info/tx/0x295f74b934ba935cf5659eb6175ad7b0c3741a9b799309bbb489b403c8fb28be) |
| 12 | 1 | Agent bids 0.0015 tUSD8 for Kitty (cap 0.003 tUSD8) | `agentBid` | agent | [0xbba5fb78…](https://explorer-test.qday.info/tx/0xbba5fb7828405c0b612dbd4a97a4421f07f4c1f75d05bdef09bac8df925a1f15) |
| 13 | 1 | Close round 1 (anyone may; the rules pick the winner) | `closeAuction` | relayer | [0x8c0e61fe…](https://explorer-test.qday.info/tx/0x8c0e61fedb66107bd398e619f690d2a5b9ef9908cf9fb4c3c69b2266510de4c7) |
| 14 | 1 | Ah Ming approves the round 1 release by signature | `approveReleaseWithSig` | relayer | [0x44646465…](https://explorer-test.qday.info/tx/0x44646465c9531b0bc35b74835dfcd2d3c9a54289aac98d5e6a3d78c095052654) |
| 15 | 1 | Wing approves the round 1 release by signature | `approveReleaseWithSig` | relayer | [0xe4739acf…](https://explorer-test.qday.info/tx/0xe4739acff6f204d8cd2e2d8d3911c3bc9b8685e84e0cf8034f256c4171238e0a) |
| 16 | 1 | Release round 1 to Kitty's locked payee | `release` | relayer | [0x324be3f6…](https://explorer-test.qday.info/tx/0x324be3f6ecab7f6541bb271e66435f0b5e97666acbffd6fa327110acae1915b4) |
| 17 | 2 | Ah Ming pays round 2 by signature | `payWithAuthorization` | relayer | [0xeb24b4fa…](https://explorer-test.qday.info/tx/0xeb24b4fa42e967b36d9e1110b4add7f82bdeebffc8ea273155705fe1f28a271d) |
| 18 | 2 | Wing pays round 2 by signature | `payWithAuthorization` | relayer | [0x079e2a03…](https://explorer-test.qday.info/tx/0x079e2a039ce2c2bc710c4b9dc973ee965e13a107f471236a9ff645d274d75ea2) |
| 19 | 2 | Agent bids 0 tUSD8 for Ah Ming (cap 0.0015 tUSD8) | `agentBid` | agent | [0x9cda2512…](https://explorer-test.qday.info/tx/0x9cda2512a51e049fcae0f352c1051adff1e8824bb40a488695ba6fc320297d27) |
| 20 | 2 | Ah Ming revokes his mandate by signature | `revokeBidMandateWithSig` | relayer | [0x837384ac…](https://explorer-test.qday.info/tx/0x837384acc69f70cb5e6f4ba805671034c9d14e80bbd89c47bd29c8033b5deef5) |
| 21 | 2 | Close round 2 (anyone may; the rules pick the winner) | `closeAuction` | relayer | [0x2a31d942…](https://explorer-test.qday.info/tx/0x2a31d9428913bddcb2ff0ca92f44ed39990159589b75f4305402b459de2cb491) |
| 22 | 2 | Ah Ming approves the round 2 release by signature | `approveReleaseWithSig` | relayer | [0x98a1a02a…](https://explorer-test.qday.info/tx/0x98a1a02a27b32fb7f878e50658c8bf71817221e9d5bd4b1c4ea0f27df5b6f0a3) |
| 23 | 2 | Wing approves the round 2 release by signature | `approveReleaseWithSig` | relayer | [0xabc07506…](https://explorer-test.qday.info/tx/0xabc075060563702de8dca8cc7a1423c9a42070529e6aa9642cbb597d53d535ee) |
| 24 | 2 | Release round 2 to Ah Ming's locked payee | `release` | relayer | [0xee67e2c3…](https://explorer-test.qday.info/tx/0xee67e2c319d40dc745c41302040f244101c098913cdc33c6f1890084d002efd3) |
| 25 | 3 | Ah Ming pays round 3 by signature | `payWithAuthorization` | relayer | [0x9f14a486…](https://explorer-test.qday.info/tx/0x9f14a48622e3f6f32cf756f3748cf9866fe2b78439987154cc59b74cf970a6d9) |
| 26 | 3 | Wing pays round 3 by signature | `payWithAuthorization` | relayer | [0x1c4cd6c5…](https://explorer-test.qday.info/tx/0x1c4cd6c54198118a5fbeea463aab5990c516a9742a19a77f1cf01faab525b850) |
| 27 | 3 | Close round 3 (anyone may; the rules pick the winner) | `closeAuction` | relayer | [0x67c4479a…](https://explorer-test.qday.info/tx/0x67c4479a5f6dea8fc30255e51adeddac33fa5705f6cca71731df2a69d3275aa2) |
| 28 | 3 | Ah Ming approves the round 3 release by signature | `approveReleaseWithSig` | relayer | [0x3778b281…](https://explorer-test.qday.info/tx/0x3778b28143f36e87d6613f012f89c899890db43b054a1aaabd6c86c09c48569c) |
| 29 | 3 | Wing approves the round 3 release by signature | `approveReleaseWithSig` | relayer | [0x788566a2…](https://explorer-test.qday.info/tx/0x788566a23d6d93dc2bd657f6acdfde3663df2f6ad62c6860664c5eaa04db2d84) |
| 30 | 3 | Release round 3 to Wing's locked payee | `release` | relayer | [0xa53f9c44…](https://explorer-test.qday.info/tx/0xa53f9c4403e1a042de6897c9975010f727cec3047b7bd20534d550a53bfd6925) |
| 31 | payout | Pay out Ah Ming's dividends and security (0.0104 tUSD8) to their payee | `withdrawFor` | relayer | [0x84bb86cd…](https://explorer-test.qday.info/tx/0x84bb86cd209a9ecb6321e64efc483a472116b6fb09b1641a5911bcfaf78152b9) |
| 32 | payout | Pay out Kitty's dividends and security (0.0004 tUSD8) to their payee | `withdrawFor` | relayer | [0xa6f095d2…](https://explorer-test.qday.info/tx/0xa6f095d232cf5f839f3b0c296f4f34d63a4ef9f05b0c04c59f06097a1908fa8f) |
| 33 | payout | Pay out Wing's dividends and security (0.0004 tUSD8) to their payee | `withdrawFor` | relayer | [0x79a793fe…](https://explorer-test.qday.info/tx/0x79a793feb3489a96a80ed6d6c47f44ac5e62dba77a4edd90a5b6a758a5260af3) |

### Refused, proven by simulation (no transaction sent)

Each was run with `eth_call` from the named caller; the contract's revert reason is recorded in the JSON.

| Round | What was tried | Function, caller | Refused with |
|---|---|---|---|
| join | A relayer raises Ah Ming's signed cap from 0.0015 to 0.009 (tampered mandate) | `setBidMandateWithSig`, relayer | `BadSignature` |
| join | Ah Ming's mandate submitted for Kitty (signature of another member) | `setBidMandateWithSig`, relayer | `BadSignature` |
| 1 | The relayer (not the named agent) tries to bid for Kitty | `agentBid`, relayer | `NotAgent` |
| 1 | The agent tries 0.0018 tUSD8 for Ah Ming, over his cap | `agentBid`, agent | `OverMandate` |
| 2 | Wing bids before paying round 2 (has not paid every round) | `bidWithSig`, relayer | `NotEligible` |
| 2 | Kitty (won round 1) bids again | `bidWithSig`, relayer | `NotEligible` |
| 2 | The agent bids for Kitty (mandate still active, but she cannot win again) | `agentBid`, agent | `NotEligible` |
| 2 | The agent bids for Ah Ming after he revoked | `agentBid`, agent | `NotAgent` |

| Member | Change | Why |
|---|---|---|
| Ah Ming | +0.0007 tUSD8 | the 0.0003 organiser fee (he opened the circle) and a 0.0004 dividend |
| Kitty | −0.0011 tUSD8 | took the first pot early for a 0.0015 discount, got a 0.0004 dividend back |
| Wing | +0.0004 tUSD8 | a 0.0004 dividend |

The changes add up to zero. Gas spent: relayer 0.004053741 tQDAY, agent 0.000496153 tQDAY, members 0.
