// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {SovereignBase} from "./SovereignBase.t.sol";
import {SovereignCircle} from "../src/SovereignCircle.sol";

/// @dev Bid mandates (a member's agent may only bid, up to a cap, until it expires) and the
/// "skipping a round never pays" rules.
contract AgentsTest is SovereignBase {
    address internal agent = makeAddr("agent");

    function _payExcept(uint256 skip) internal {
        uint256 r = circle.currentRound();
        for (uint256 i; i < people.length; ++i) {
            if (i == skip || circle.paid(r, people[i])) continue;
            SovereignCircle.Authorization memory a = signPay(i, r);
            vm.prank(relayer);
            circle.payWithAuthorization(people[i], a);
        }
    }

    function _closeRelease() internal {
        endBidding();
        circle.closeAuction();
        approveBy(circle.quorumNeeded());
        circle.release();
    }

    function _terms(address a, uint256 cap, uint64 expiresAt)
        internal
        pure
        returns (SovereignCircle.MandateTerms memory t)
    {
        t.agent = a;
        t.maxDiscount = cap;
        t.expiresAt = expiresAt;
    }

    function sigMandate(uint256 i, SovereignCircle.MandateTerms memory t, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        return signAction(
            i,
            keccak256(
                abi.encode(
                    circle.MANDATE_TYPEHASH(), people[i], t.agent, t.maxDiscount, t.expiresAt, nonceOf(i), deadline
                )
            )
        );
    }

    function _mandate(uint256 i, address a, uint256 cap) internal {
        SovereignCircle.MandateTerms memory t = _terms(a, cap, uint64(block.timestamp + 30 days));
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = sigMandate(i, t, deadline);
        vm.prank(relayer);
        circle.setBidMandateWithSig(people[i], t, deadline, sig);
    }

    // ------------------------------------------------------------ skipping a round never pays

    /// The attack found in review: skip rounds 2 and 3, pay round 4, bid 0 and win. Now refused.
    function test_SkippedRoundMeansNoBid() public {
        fill();
        _payExcept(99);
        _closeRelease(); // round 1
        _payExcept(4);
        _closeRelease(); // round 2: Ka Ho skips
        _payExcept(99); // round 3: Ka Ho pays again
        assertFalse(circle.isEligible(people[4]));
        vm.prank(people[4]);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NotEligible.selector, people[4]));
        circle.bid(0);
    }

    /// With no bid, the default winner must also have paid every round; a skipper is passed over.
    function test_SkipperIsNotTheDefaultWinner() public {
        fill();
        _payExcept(99);
        _closeRelease(); // round 1: Ah Ming (earliest) wins with no bid
        _payExcept(1); // round 2: Kitty (next in line) skips
        endBidding();
        circle.closeAuction();
        assertEq(circle.getRound(2).winner, people[2]); // Wing, not Kitty
    }

    /// A round's dividend is shared only among the members who paid that round.
    function test_DividendOnlyToPayers() public {
        fill();
        _payExcept(99);
        _closeRelease(); // round 1
        _payExcept(4); // round 2: Ka Ho skips
        vm.prank(people[1]);
        circle.bid(5e6);
        _closeRelease();
        assertEq(circle.claimable(people[4]), 0);
        assertGt(circle.claimable(people[2]), 0);
        // Everything owed is still backed by the circle's balance.
        assertGe(usd.balanceOf(address(circle)), circle.totalClaimable() + circle.totalSecurity());
    }

    /// A circle whose last eligible member skipped cannot finish; it stalls and is dissolved, and the
    /// skipper's refund reflects only what they paid in.
    function test_SkipperStallsTheLastRoundAndDissolves() public {
        fill();
        _payExcept(99);
        _closeRelease();
        _payExcept(4);
        _closeRelease(); // Ka Ho skipped round 2
        _payExcept(99);
        _closeRelease();
        _payExcept(99);
        _closeRelease();
        _payExcept(99); // round 5: Ka Ho is the only one who has not won, but he is not eligible
        endBidding();
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NoWinner.selector, 5));
        circle.closeAuction();
        vm.warp(block.timestamp + GRACE + 1);
        circle.dissolve();
        assertEq(uint8(circle.phase()), uint8(SovereignCircle.Phase.Dissolved));
        uint256 before = usd.balanceOf(people[4]);
        circle.withdrawFor(people[4]);
        assertGt(usd.balanceOf(people[4]), before);
    }

    /// Leave, then rejoin with the same payee details: the join signature now carries a leave counter.
    function test_RejoinAfterLeaving() public {
        SovereignCircle.Authorization memory a = signJoin(0, circle, people[0], names[0]);
        vm.prank(relayer);
        circle.joinWithAuthorization(people[0], names[0], people[0], a);
        vm.prank(people[0]);
        circle.leave();
        SovereignCircle.Authorization memory b = signJoin(0, circle, people[0], names[0]);
        vm.prank(relayer);
        circle.joinWithAuthorization(people[0], names[0], people[0], b);
        assertTrue(circle.isMember(people[0]));
        // The first signature cannot be replayed for a third join.
        vm.prank(people[0]);
        circle.leave();
        vm.prank(relayer);
        vm.expectRevert();
        circle.joinWithAuthorization(people[0], names[0], people[0], a);
    }

    function test_PayeeDelayFloor() public {
        SovereignCircle.Params memory p = defaultParams();
        p.payeeDelay = 59 minutes;
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.BadParams.selector, 6));
        openCircle(p);
    }

    // ------------------------------------------------------------ bid mandates

    function test_AgentBidsWithinTheCap() public {
        fill();
        payAll();
        _mandate(2, agent, 4e6);
        vm.prank(agent);
        circle.agentBid(people[2], 3e6);
        assertEq(circle.getRound(1).bestBidder, people[2]);
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.OverMandate.selector, 5e6, 4e6));
        circle.agentBid(people[2], 5e6);
    }

    function test_OnlyTheNamedAgentCanBid() public {
        fill();
        payAll();
        _mandate(2, agent, 4e6);
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NotAgent.selector, relayer));
        circle.agentBid(people[2], 1e6);
        // The agent has no mandate from anyone else.
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NotAgent.selector, agent));
        circle.agentBid(people[3], 1e6);
    }

    function test_RevokeStopsTheAgentAtOnce() public {
        fill();
        payAll();
        _mandate(2, agent, 4e6);
        vm.prank(people[2]);
        circle.revokeBidMandate();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NotAgent.selector, agent));
        circle.agentBid(people[2], 1e6);
    }

    function test_GaslessRevoke() public {
        fill();
        payAll();
        _mandate(2, agent, 4e6);
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = signAction(
            2, keccak256(abi.encode(circle.REVOKE_MANDATE_TYPEHASH(), people[2], nonceOf(2), deadline))
        );
        vm.prank(relayer);
        circle.revokeBidMandateWithSig(people[2], deadline, sig);
        assertFalse(circle.mandateOf(people[2]).active);
    }

    function test_ExpiredMandateIsRefused() public {
        fill();
        SovereignCircle.MandateTerms memory t = _terms(agent, 4e6, uint64(block.timestamp + 1 hours));
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = sigMandate(2, t, deadline);
        vm.prank(relayer);
        circle.setBidMandateWithSig(people[2], t, deadline, sig);
        vm.warp(block.timestamp + 2 hours);
        payAll();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.MandateExpired.selector, people[2]));
        circle.agentBid(people[2], 1e6);
    }

    function test_MandateCannotExceedTheCircleCap() public {
        fill();
        SovereignCircle.MandateTerms memory t = _terms(agent, circle.maxDiscount() + 1, uint64(block.timestamp + 1 days));
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = sigMandate(2, t, deadline);
        vm.prank(relayer);
        vm.expectRevert(SovereignCircle.BadMandate.selector);
        circle.setBidMandateWithSig(people[2], t, deadline, sig);
    }

    /// The relayer cannot change a signed mandate: a different cap or agent breaks the signature.
    function test_MandateSignatureCannotBeAltered() public {
        fill();
        SovereignCircle.MandateTerms memory t = _terms(agent, 2e6, uint64(block.timestamp + 1 days));
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = sigMandate(2, t, deadline);
        t.maxDiscount = 9e6;
        vm.prank(relayer);
        vm.expectRevert(SovereignCircle.BadSignature.selector);
        circle.setBidMandateWithSig(people[2], t, deadline, sig);
        t.maxDiscount = 2e6;
        t.agent = relayer;
        vm.prank(relayer);
        vm.expectRevert(SovereignCircle.BadSignature.selector);
        circle.setBidMandateWithSig(people[2], t, deadline, sig);
    }

    /// An agent can only bid: it can't pay, approve, change the payee or leave for the member.
    function test_AgentHasNoOtherPowers() public {
        fill();
        _mandate(2, agent, 4e6);
        vm.startPrank(agent);
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NotMember.selector, agent));
        circle.requestPayeeChange(agent, "Agent");
        vm.expectRevert(abi.encodeWithSelector(SovereignCircle.NotMember.selector, agent));
        circle.approveRelease();
        vm.stopPrank();
        assertEq(usd.balanceOf(agent), 0);
    }

    /// Two members' agents outbid each other in steps; the higher cap wins, as in proxy bidding.
    function test_TwoAgentsProxyBid() public {
        fill();
        payAll();
        address agentB = makeAddr("agentB");
        _mandate(2, agent, 4e6);
        _mandate(3, agentB, 6e6);
        uint256 step = 1e6;
        uint256 best;
        bool turnA = true;
        for (uint256 k; k < 20; ++k) {
            uint256 next = best + step;
            (uint256 who, address a, uint256 cap) = turnA ? (2, agent, 4e6) : (3, agentB, 6e6);
            if (next > cap) break;
            vm.prank(a);
            circle.agentBid(people[who], next);
            best = next;
            turnA = !turnA;
        }
        SovereignCircle.Round memory rd = circle.getRound(1);
        assertEq(rd.bestBidder, people[3]);
        assertEq(rd.bestDiscount, 4e6); // A cannot go above its cap of 4, so B holds the lead at 4
    }

    /// Leaving deletes the mandate.
    function test_LeavingClearsTheMandate() public {
        SovereignCircle.Authorization memory a = signJoin(2, circle, people[2], names[2]);
        vm.prank(relayer);
        circle.joinWithAuthorization(people[2], names[2], people[2], a);
        _mandate(2, agent, 1e6);
        vm.prank(people[2]);
        circle.leave();
        assertFalse(circle.mandateOf(people[2]).active);
    }
}
