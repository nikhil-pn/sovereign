// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {SovereignBase} from "../SovereignBase.t.sol";
import {SovereignCircle} from "../../src/SovereignCircle.sol";
import {StewardAccount} from "../../src/agent/StewardAccount.sol";
import {IEntryPointV07, PackedUserOperation} from "../../src/agent/interfaces/IAccountV07.sol";

/// @dev Stand-in for QDay's ERC-8004 registry: `register` safe-mints an agent NFT to the caller.
contract MockIdentity is ERC721("AgentIdentity", "AGENT") {
    uint256 public next = 1;

    function register(string calldata) external returns (uint256 id) {
        id = next++;
        _safeMint(msg.sender, id);
    }
}

/// @notice The Steward account against the REAL EntryPoint v0.7: its exact runtime bytecode (fetched from
/// Aevum testnet, byte-identical to Ethereum mainnet's) is etched at the canonical address, and every op
/// goes through `handleOps`, as the bundler sends it. Circles are real SovereignCircles.
contract StewardAccountTest is SovereignBase {
    IEntryPointV07 internal constant EP = IEntryPointV07(0x0000000071727De22E5E9d8BAf0edAc6f37da032);
    bytes32 internal constant FAILED_OP = keccak256("FailedOp(uint256,string)");

    error FailedOp(uint256 opIndex, string reason);
    error FailedOpWithRevert(uint256 opIndex, string reason, bytes inner);

    StewardAccount internal acct;
    address internal owner;
    uint256 internal ownerKey;
    address internal sess;
    uint256 internal sessKey;
    address payable internal bundler = payable(makeAddr("bundler"));
    uint128 internal constant CAP = 0.0006 ether;

    function setUp() public override {
        vm.warp(1_796_000_000); // Dec 2026
        super.setUp();
        vm.etch(address(EP), vm.parseBytes(vm.readFile("test/agent/fixtures/entrypoint-v07.hex")));
        (owner, ownerKey) = makeAddrAndKey("steward owner");
        (sess, sessKey) = makeAddrAndKey("steward session");
        address[] memory fs = new address[](1);
        fs[0] = address(factory);
        acct = new StewardAccount(EP, owner, fs);
        vm.deal(address(this), 1 ether);
        acct.addDeposit{value: 0.1 ether}();
        vm.prank(owner);
        acct.setSessionKey(sess, uint48(block.timestamp - 60), uint48(block.timestamp + 7 days), 30, CAP);
        vm.fee(7); // Aevum's base fee is a few wei
    }

    // ------------------------------------------------------------ helpers

    function _hour() internal view returns (uint256) {
        return block.timestamp / 3600;
    }

    function _op(uint256 key, bytes memory callData, uint256 nonceKey)
        internal
        view
        returns (PackedUserOperation memory op)
    {
        op.sender = address(acct);
        op.nonce = EP.getNonce(address(acct), uint192(nonceKey));
        op.callData = callData;
        op.accountGasLimits = bytes32((uint256(120_000) << 128) | 220_000);
        op.preVerificationGas = 60_000;
        op.gasFees = bytes32((uint256(1 gwei) << 128) | 1 gwei);
        op.signature = _signOp(key, op);
    }

    function _signOp(uint256 key, PackedUserOperation memory op) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, MessageHashUtils.toEthSignedMessageHash(EP.getUserOpHash(op)));
        return abi.encodePacked(r, s, v);
    }

    function _handle(PackedUserOperation memory op) internal {
        PackedUserOperation[] memory ops = new PackedUserOperation[](1);
        ops[0] = op;
        vm.prank(bundler, bundler);
        EP.handleOps(ops, bundler);
    }

    function _bidData(address c, address m, uint256 d, string memory why) internal pure returns (bytes memory) {
        return abi.encodeCall(StewardAccount.bid, (c, m, d, why));
    }

    function _sessionBid(address m, uint256 d, string memory why) internal {
        _handle(_op(sessKey, _bidData(address(circle), m, d, why), _hour()));
    }

    function _aa23(bytes memory inner) internal pure returns (bytes memory) {
        return abi.encodeWithSelector(FailedOpWithRevert.selector, 0, "AA23 reverted", inner);
    }

    /// @dev The op is built (and its nonce read) before the expectation, so the expectation hits handleOps.
    function _handleRevert(PackedUserOperation memory op, bytes memory err) internal {
        vm.expectRevert(err);
        _handle(op);
    }

    function _mandate(uint256 i, address a, uint256 cap) internal {
        SovereignCircle.MandateTerms memory t =
            SovereignCircle.MandateTerms({agent: a, maxDiscount: cap, expiresAt: uint64(block.timestamp + 30 days)});
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = signAction(
            i,
            keccak256(
                abi.encode(circle.MANDATE_TYPEHASH(), people[i], t.agent, t.maxDiscount, t.expiresAt, nonceOf(i), deadline)
            )
        );
        vm.prank(relayer);
        circle.setBidMandateWithSig(people[i], t, deadline, sig);
    }

    function _running() internal {
        fill();
        payAll();
        _mandate(0, address(acct), 2e6);
        _mandate(1, address(acct), 3e6);
    }

    // ------------------------------------------------------------ bids through the session key

    function test_SessionKeyBidIsPlaced() public {
        _running();
        vm.expectEmit(true, true, false, true, address(acct));
        emit StewardAccount.BidPlaced(address(circle), people[0], 1e6, "Ah Ming needs the pot for rent");
        _sessionBid(people[0], 1e6, "Ah Ming needs the pot for rent");
        assertEq(circle.getRound(1).bestBidder, people[0]);
        assertEq(circle.getRound(1).bestDiscount, 1e6);
        assertEq(acct.opsInHour(_hour()), 1);
    }

    function test_OverCapIsDeniedNotReverted() public {
        _running();
        bytes memory err = abi.encodeWithSelector(SovereignCircle.OverMandate.selector, 5e6, 2e6);
        vm.expectEmit(true, true, false, true, address(acct));
        emit StewardAccount.BidDenied(address(circle), people[0], 5e6, "injected: bid the max", err);
        _sessionBid(people[0], 5e6, "injected: bid the max");
        assertEq(circle.getRound(1).bestBidder, address(0));
        assertEq(uint64(EP.getNonce(address(acct), uint192(_hour()))), 1, "the op was executed and its nonce used");
    }

    function test_RevokedMandateIsDenied() public {
        _running();
        vm.prank(people[0]);
        circle.revokeBidMandate();
        bytes memory err = abi.encodeWithSelector(SovereignCircle.NotAgent.selector, address(acct));
        vm.expectEmit(true, true, false, true, address(acct));
        emit StewardAccount.BidDenied(address(circle), people[0], 1e6, "after revoke", err);
        _sessionBid(people[0], 1e6, "after revoke");
    }

    function test_MemberWithoutMandateIsDenied() public {
        _running();
        bytes memory err = abi.encodeWithSelector(SovereignCircle.NotAgent.selector, address(acct));
        vm.expectEmit(true, true, false, true, address(acct));
        emit StewardAccount.BidDenied(address(circle), people[3], 1e6, "no mandate", err);
        _sessionBid(people[3], 1e6, "no mandate");
    }

    function test_IneligibleMemberIsDenied() public {
        fill(); // round 1 is paid on joining
        _mandate(2, address(acct), 3e6);
        // round 1 winner cannot win again
        _sessionBid(people[2], 1e6, "win round 1");
        endBidding();
        circle.closeAuction();
        approveBy(circle.quorumNeeded());
        circle.release();
        payAll();
        bytes memory err = abi.encodeWithSelector(SovereignCircle.NotEligible.selector, people[2]);
        vm.expectEmit(true, true, false, true, address(acct));
        emit StewardAccount.BidDenied(address(circle), people[2], 1e6, "again", err);
        _sessionBid(people[2], 1e6, "again");
    }

    function test_NotASovereignCircleIsDenied() public {
        _running();
        SovereignCircle rogue = new SovereignCircle(); // same code, not from a trusted factory
        bytes memory err = abi.encodeWithSelector(StewardAccount.NotSovereignCircle.selector, address(rogue));
        vm.expectEmit(true, true, false, true, address(acct));
        emit StewardAccount.BidDenied(address(rogue), people[0], 1e6, "pay 0xdead", err);
        _handle(_op(sessKey, _bidData(address(rogue), people[0], 1e6, "pay 0xdead"), _hour()));
    }

    // ------------------------------------------------------------ what the session key cannot do

    function test_SessionKeyCannotExecute() public {
        bytes memory data = abi.encodeCall(StewardAccount.execute, (address(usd), 0, ""));
        _handleRevert(_op(sessKey, data, _hour()), _aa23(abi.encodeWithSelector(StewardAccount.SelectorNotAllowed.selector, StewardAccount.execute.selector)));
    }

    function test_SessionKeyCannotRotateOrWithdraw() public {
        bytes[3] memory calls = [
            abi.encodeCall(StewardAccount.setSessionKey, (makeAddr("x"), 0, type(uint48).max, 1000, 1 ether)),
            abi.encodeCall(StewardAccount.withdrawDepositTo, (payable(sess), 0.1 ether)),
            abi.encodeCall(StewardAccount.transferOwnership, (sess))
        ];
        for (uint256 i; i < calls.length; ++i) {
            _handleRevert(_op(sessKey, calls[i], _hour()), _aa23(abi.encodeWithSelector(StewardAccount.SelectorNotAllowed.selector, bytes4(calls[i]))));
        }
    }

    function test_ReasonOver140BytesIsRefused() public {
        string memory long = string(new bytes(141));
        _handleRevert(_op(sessKey, _bidData(address(circle), people[0], 1, long), _hour()), _aa23(abi.encodeWithSelector(StewardAccount.ReasonTooLong.selector, 141)));
    }

    function test_OddEncodingIsRefused() public {
        bytes memory data = _bidData(address(circle), people[0], 1, "ok");
        bytes memory padded = bytes.concat(data, new bytes(32)); // trailing junk
        _handleRevert(_op(sessKey, padded, _hour()), _aa23(abi.encodeWithSelector(StewardAccount.BadCallData.selector)));
        bytes memory dirty = _bidData(address(circle), people[0], 1, "ok");
        dirty[4] = 0x01; // high bits set in the circle word
        _handleRevert(_op(sessKey, dirty, _hour()), _aa23(abi.encodeWithSelector(StewardAccount.BadCallData.selector)));
    }

    function test_GasCostCap() public {
        PackedUserOperation memory op = _op(sessKey, _bidData(address(circle), people[0], 1, "x"), _hour());
        op.accountGasLimits = bytes32((uint256(300_000) << 128) | 600_000);
        op.signature = _signOp(sessKey, op);
        _handleRevert(op, _aa23(abi.encodeWithSelector(StewardAccount.GasCostAboveCap.selector, 960_000 gwei, CAP)));
    }

    function test_PaymasterIsRefused() public {
        PackedUserOperation memory op = _op(sessKey, _bidData(address(circle), people[0], 1, "x"), _hour());
        op.paymasterAndData = abi.encodePacked(makeAddr("paymaster"), uint128(100_000), uint128(100_000));
        op.signature = _signOp(sessKey, op);
        _handleRevert(op, _aa23(abi.encodeWithSelector(StewardAccount.PaymasterNotAllowed.selector)));
    }

    // ------------------------------------------------------------ expiry, revoke, rotation, rate limit

    function test_ExpiredSessionIsRefused() public {
        _running();
        // the session ends inside the current hour: the EntryPoint refuses the op once it has ended
        vm.warp(_hour() * 3600 + 100);
        vm.prank(owner);
        acct.setSessionKey(sess, uint48(block.timestamp - 60), uint48(block.timestamp + 600), 30, CAP);
        vm.warp(block.timestamp + 601);
        _handleRevert(
            _op(sessKey, _bidData(address(circle), people[0], 1e6, "late"), _hour()),
            abi.encodeWithSelector(FailedOp.selector, 0, "AA22 expired or not due")
        );
        // in a later hour the account itself refuses it: no part of that hour is inside the session
        vm.warp(block.timestamp + 1 days);
        _handleRevert(
            _op(sessKey, _bidData(address(circle), people[0], 1e6, "later"), _hour()),
            _aa23(abi.encodeWithSelector(StewardAccount.SessionNotActive.selector))
        );
    }

    function test_RevokeStopsTheKeyAtOnce() public {
        _running();
        _sessionBid(people[0], 1e6, "before");
        vm.prank(owner);
        acct.revokeSessionKey();
        _handleRevert(_op(sessKey, _bidData(address(circle), people[1], 2e6, "after"), _hour()), _aa23(abi.encodeWithSelector(StewardAccount.KeyRevoked.selector, sess)));
        // a revoked key can never be granted again
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(StewardAccount.KeyRevoked.selector, sess));
        acct.setSessionKey(sess, 0, type(uint48).max, 30, CAP);
    }

    function test_RotationKillsTheOldKey() public {
        _running();
        (address next, uint256 nextKey) = makeAddrAndKey("next session");
        vm.prank(owner);
        acct.setSessionKey(next, uint48(block.timestamp), uint48(block.timestamp + 1 days), 30, CAP);
        assertTrue(acct.revoked(sess));
        _handleRevert(_op(sessKey, _bidData(address(circle), people[0], 1e6, "old"), _hour()), _aa23(abi.encodeWithSelector(StewardAccount.KeyRevoked.selector, sess)));
        _handle(_op(nextKey, _bidData(address(circle), people[0], 1e6, "new"), _hour()));
        assertEq(circle.getRound(1).bestBidder, people[0]);
    }

    function test_RateLimitPerHour() public {
        _running();
        vm.prank(owner);
        acct.setSessionKey(sess, uint48(block.timestamp - 60), uint48(block.timestamp + 1 days), 2, CAP);
        _sessionBid(people[0], 1e6, "1");
        _sessionBid(people[1], 2e6, "2");
        _handleRevert(_op(sessKey, _bidData(address(circle), people[0], 2e6, "3"), _hour()), _aa23(abi.encodeWithSelector(StewardAccount.OpsCapReached.selector, _hour(), 2)));
        // the next clock hour has a fresh allowance
        vm.warp((_hour() + 1) * 3600 + 5);
        _sessionBid(people[0], 2e6, "next hour");
        assertEq(acct.opsInHour(_hour()), 1);
    }

    function test_OpMustNameTheCurrentHour() public {
        _running();
        vm.prank(owner); // a session that began two days ago, so the past hour is inside it
        acct.setSessionKey(sess, uint48(block.timestamp - 2 days), uint48(block.timestamp + 1 days), 30, CAP);
        uint256 past = _hour() - 1;
        _handleRevert(_op(sessKey, _bidData(address(circle), people[0], 1e6, "stale"), past), abi.encodeWithSelector(FailedOp.selector, 0, "AA22 expired or not due"));
        _handleRevert(_op(sessKey, _bidData(address(circle), people[0], 1e6, "future"), _hour() + 1), abi.encodeWithSelector(FailedOp.selector, 0, "AA22 expired or not due"));
    }

    function test_StrangerSignatureFails() public {
        (, uint256 k) = makeAddrAndKey("stranger");
        _handleRevert(_op(k, _bidData(address(circle), people[0], 1, "x"), _hour()), abi.encodeWithSelector(FailedOp.selector, 0, "AA24 signature error"));
    }

    // ------------------------------------------------------------ owner powers, access control

    function test_OnlyEntryPointOrOwnerCanCall() public {
        address stranger = makeAddr("stranger");
        for (uint256 i; i < 2; ++i) {
            address caller = i == 0 ? stranger : sess; // the session key itself, sending a plain tx
            vm.startPrank(caller);
            vm.expectRevert(abi.encodeWithSelector(StewardAccount.NotAllowed.selector, caller));
            acct.bid(address(circle), people[0], 1, "x");
            vm.expectRevert(abi.encodeWithSelector(StewardAccount.NotAllowed.selector, caller));
            acct.execute(caller, 0, "");
            vm.expectRevert(abi.encodeWithSelector(StewardAccount.NotAllowed.selector, caller));
            acct.revokeSessionKey();
            vm.expectRevert(abi.encodeWithSelector(StewardAccount.NotAllowed.selector, caller));
            acct.withdrawDepositTo(payable(caller), 1);
            PackedUserOperation memory op;
            vm.expectRevert(abi.encodeWithSelector(StewardAccount.NotAllowed.selector, caller));
            acct.validateUserOp(op, bytes32(0), 0);
            vm.stopPrank();
        }
    }

    function test_OwnerOpRegistersAnIdentity() public {
        MockIdentity reg = new MockIdentity();
        bytes memory inner = abi.encodeCall(MockIdentity.register, ("https://sovereign.exprmnts.fun/agents/steward.json"));
        _handle(_op(ownerKey, abi.encodeCall(StewardAccount.execute, (address(reg), 0, inner)), 0));
        assertEq(reg.ownerOf(1), address(acct));
    }

    function test_OwnerOpRotatesWithoutGasInTheOwnerKey() public {
        assertEq(owner.balance, 0);
        (address next,) = makeAddrAndKey("next");
        bytes memory data = abi.encodeCall(StewardAccount.setSessionKey, (next, 0, type(uint48).max, 10, CAP));
        _handle(_op(ownerKey, data, 0));
        (address key,,,,) = acct.session();
        assertEq(key, next);
        assertTrue(acct.revoked(sess));
    }

    function test_OwnerCanWithdrawDeposit() public {
        uint256 before = acct.getDeposit();
        vm.prank(owner);
        acct.withdrawDepositTo(payable(owner), 0.05 ether);
        assertEq(acct.getDeposit(), before - 0.05 ether);
        assertEq(owner.balance, 0.05 ether);
    }

    function test_OpsArePaidFromTheDeposit() public {
        _running();
        uint256 before = acct.getDeposit();
        _sessionBid(people[0], 1e6, "x");
        uint256 spent = before - acct.getDeposit();
        assertGt(spent, 0);
        assertLe(spent, CAP);
        assertEq(sess.balance, 0, "the session key never holds gas");
    }
}
