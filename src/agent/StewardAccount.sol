// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {IAccountV07, IEntryPointV07, PackedUserOperation} from "./interfaces/IAccountV07.sol";

interface ISovereignCircleAgent {
    function agentBid(address member, uint256 discount) external;
}

interface ISovereignFactoryView {
    function isCircle(address circle) external view returns (bool);
}

/// @title StewardAccount
/// @notice Sovereign's bidding agent as an ERC-4337 (EntryPoint v0.7) smart account. Members name this
/// account as the `agent` in their bid mandate; the circle's own checks (cap, expiry, revoke,
/// eligibility) still decide every bid.
///
/// Two keys:
/// - The OWNER signs UserOperations (or sends transactions) with full control: `execute`, rotate or
///   revoke the session key, change limits, withdraw the gas deposit.
/// - One SESSION key, used by the Steward model, may sign UserOperations that call `bid` and nothing
///   else. Its validation enforces, before any gas is spent on execution:
///     - selector allow-list (only `bid`, with exactly one well-formed ABI encoding and a reason of at
///       most 140 bytes),
///     - key active (not revoked) and inside its validAfter/validUntil window (enforced by the EntryPoint),
///     - a gas-cost cap per op and no paymaster,
///     - at most `maxOpsPerHour` ops per clock hour. Validation may not read the clock, so each op names
///       its hour in the 192-bit nonce key; the account counts ops per hour and returns that hour as the
///       op's time range, so the EntryPoint refuses an op that names any other hour.
///
/// `bid` never reverts on a refusal: it emits `BidPlaced` or `BidDenied` (with the circle's revert data),
/// so every refusal is a successful transaction with a readable reason, and the model's one-line
/// rationale is recorded on chain next to it as an audit trail.
contract StewardAccount is IAccountV07 {
    /// @notice The rationale the model gives for a bid is at most this many bytes.
    uint256 public constant MAX_REASON_BYTES = 140;
    uint256 internal constant SIG_VALIDATION_FAILED = 1;
    uint256 internal constant HOUR = 3600;

    struct Session {
        address key;
        uint48 validAfter;
        uint48 validUntil;
        uint16 maxOpsPerHour;
        uint128 maxCostPerOp; // in wei: (verificationGas + callGas + preVerificationGas) * maxFeePerGas
    }

    IEntryPointV07 public immutable entryPoint;
    address public owner;
    Session public session;
    /// @notice Ops validated per clock hour (hour = unix time / 3600), session key only.
    mapping(uint256 => uint256) public opsInHour;
    /// @notice A revoked key can never be granted again, so an old leaked key stays dead.
    mapping(address => bool) public revoked;
    /// @notice Sovereign factories whose circles the Steward may bid in.
    address[] internal _factories;

    event OwnerChanged(address indexed previousOwner, address indexed newOwner);
    event SessionKeySet(
        address indexed key, uint48 validAfter, uint48 validUntil, uint16 maxOpsPerHour, uint128 maxCostPerOp
    );
    event SessionKeyRevoked(address indexed key);
    event FactoriesSet(address[] factories);
    event BidPlaced(address indexed circle, address indexed member, uint256 discount, string reason);
    event BidDenied(address indexed circle, address indexed member, uint256 discount, string reason, bytes revertData);

    error NotAllowed(address caller);
    error ZeroAddress();
    error KeyRevoked(address key);
    error BadSessionTerms();
    error SelectorNotAllowed(bytes4 selector);
    error BadCallData();
    error ReasonTooLong(uint256 length);
    error PaymasterNotAllowed();
    error InitCodeNotAllowed();
    error GasCostAboveCap(uint256 cost, uint256 cap);
    error BadHour(uint256 hour);
    error OpsCapReached(uint256 hour, uint256 cap);
    error SessionNotActive();
    /// @dev Used inside `BidDenied.revertData` when `circle` is not a Sovereign circle.
    error NotSovereignCircle(address circle);

    constructor(IEntryPointV07 entryPoint_, address owner_, address[] memory factories_) {
        if (address(entryPoint_) == address(0) || owner_ == address(0)) revert ZeroAddress();
        entryPoint = entryPoint_;
        owner = owner_;
        _factories = factories_;
        emit OwnerChanged(address(0), owner_);
        emit FactoriesSet(factories_);
    }

    receive() external payable {}

    /// @dev The EntryPoint (only for ops the owner signed, or `bid` ops the session key signed: validation
    /// refuses any other session-key call), the owner directly, or the account itself via `execute`.
    modifier onlyOwnerPath() {
        if (msg.sender != address(entryPoint) && msg.sender != owner && msg.sender != address(this)) {
            revert NotAllowed(msg.sender);
        }
        _;
    }

    // ---------------------------------------------------------------- ERC-4337 validation

    function validateUserOp(PackedUserOperation calldata op, bytes32 opHash, uint256 missingAccountFunds)
        external
        returns (uint256 validationData)
    {
        if (msg.sender != address(entryPoint)) revert NotAllowed(msg.sender);
        validationData = _validate(op, opHash);
        if (missingAccountFunds != 0) {
            (bool ok,) = payable(msg.sender).call{value: missingAccountFunds}("");
            ok; // the EntryPoint checks the prefund itself
        }
    }

    function _validate(PackedUserOperation calldata op, bytes32 opHash) internal returns (uint256) {
        (address signer, ECDSA.RecoverError err,) =
            ECDSA.tryRecover(MessageHashUtils.toEthSignedMessageHash(opHash), op.signature);
        if (err != ECDSA.RecoverError.NoError) return SIG_VALIDATION_FAILED;
        if (signer == owner) return 0;

        Session memory s = session;
        if (revoked[signer]) revert KeyRevoked(signer);
        if (signer != s.key || s.key == address(0)) return SIG_VALIDATION_FAILED;

        _checkBidCall(op.callData);
        if (op.paymasterAndData.length != 0) revert PaymasterNotAllowed();
        if (op.initCode.length != 0) revert InitCodeNotAllowed();
        uint256 gasTotal = uint256(op.accountGasLimits >> 128) + uint128(uint256(op.accountGasLimits))
            + op.preVerificationGas;
        uint256 cost = gasTotal * uint128(uint256(op.gasFees));
        if (cost > s.maxCostPerOp) revert GasCostAboveCap(cost, s.maxCostPerOp);

        uint256 hour = op.nonce >> 64;
        if (hour > type(uint32).max) revert BadHour(hour);
        uint256 used = opsInHour[hour] + 1;
        if (used > s.maxOpsPerHour) revert OpsCapReached(hour, s.maxOpsPerHour);
        opsInHour[hour] = used;

        uint256 start = hour * HOUR;
        uint256 end = start + HOUR - 1;
        if (s.validAfter > start) start = s.validAfter;
        if (s.validUntil < end) end = s.validUntil;
        if (end < start) revert SessionNotActive();
        return (uint256(end) << 160) | (uint256(start) << 208);
    }

    /// @dev The session key may only call `bid(circle, member, discount, reason)`, encoded exactly as
    /// the ABI encoder does it, with a reason of at most 140 bytes.
    function _checkBidCall(bytes calldata data) internal pure {
        if (data.length < 4) revert BadCallData();
        bytes4 sel = bytes4(data[:4]);
        if (sel != this.bid.selector) revert SelectorNotAllowed(sel);
        if (data.length < 4 + 160) revert BadCallData();
        if (uint256(bytes32(data[100:132])) != 0x80) revert BadCallData();
        uint256 len = uint256(bytes32(data[132:164]));
        if (len > MAX_REASON_BYTES) revert ReasonTooLong(len);
        if (data.length != 164 + ((len + 31) / 32) * 32) revert BadCallData();
        // the two address words must be clean addresses
        if (uint256(bytes32(data[4:36])) >> 160 != 0 || uint256(bytes32(data[36:68])) >> 160 != 0) {
            revert BadCallData();
        }
    }

    // ---------------------------------------------------------------- the one thing the session key can do

    /// @notice Bid `discount` for `member` in `circle` through the member's mandate. Never reverts on a
    /// refusal: the circle's answer is recorded as `BidPlaced` or `BidDenied`, with the model's reason.
    function bid(address circle, address member, uint256 discount, string calldata reason) external onlyOwnerPath {
        if (bytes(reason).length > MAX_REASON_BYTES) revert ReasonTooLong(bytes(reason).length);
        if (!isSovereignCircle(circle)) {
            emit BidDenied(circle, member, discount, reason, abi.encodeWithSelector(NotSovereignCircle.selector, circle));
            return;
        }
        try ISovereignCircleAgent(circle).agentBid(member, discount) {
            emit BidPlaced(circle, member, discount, reason);
        } catch (bytes memory revertData) {
            emit BidDenied(circle, member, discount, reason, revertData);
        }
    }

    /// @notice True if one of the trusted Sovereign factories created `circle`.
    function isSovereignCircle(address circle) public view returns (bool) {
        if (circle.code.length == 0) return false;
        for (uint256 i; i < _factories.length; ++i) {
            try ISovereignFactoryView(_factories[i]).isCircle(circle) returns (bool yes) {
                if (yes) return true;
            } catch {}
        }
        return false;
    }

    function factories() external view returns (address[] memory) {
        return _factories;
    }

    // ---------------------------------------------------------------- owner

    /// @notice Run any call. Owner only: the session key's ops can never reach this.
    function execute(address target, uint256 value, bytes calldata data)
        external
        onlyOwnerPath
        returns (bytes memory result)
    {
        bool ok;
        (ok, result) = target.call{value: value}(data);
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(result, 32), mload(result))
            }
        }
    }

    /// @notice Grant (or rotate to) a session key. The old key stops at once.
    function setSessionKey(address key, uint48 validAfter, uint48 validUntil, uint16 maxOpsPerHour, uint128 maxCostPerOp)
        external
        onlyOwnerPath
    {
        if (key == address(0) || key == owner || key == address(this)) revert BadSessionTerms();
        if (revoked[key]) revert KeyRevoked(key);
        if (validUntil <= validAfter || maxOpsPerHour == 0 || maxCostPerOp == 0) revert BadSessionTerms();
        address old = session.key;
        if (old != address(0) && old != key) {
            revoked[old] = true;
            emit SessionKeyRevoked(old);
        }
        session = Session(key, validAfter, validUntil, maxOpsPerHour, maxCostPerOp);
        emit SessionKeySet(key, validAfter, validUntil, maxOpsPerHour, maxCostPerOp);
    }

    /// @notice Stop the session key at once. It can never be granted again.
    function revokeSessionKey() external onlyOwnerPath {
        address key = session.key;
        if (key == address(0)) return;
        revoked[key] = true;
        delete session;
        emit SessionKeyRevoked(key);
    }

    function setFactories(address[] calldata factories_) external onlyOwnerPath {
        _factories = factories_;
        emit FactoriesSet(factories_);
    }

    function transferOwnership(address newOwner) external onlyOwnerPath {
        if (newOwner == address(0)) revert ZeroAddress();
        if (newOwner == session.key) revert BadSessionTerms();
        emit OwnerChanged(owner, newOwner);
        owner = newOwner;
    }

    // ---------------------------------------------------------------- gas deposit

    /// @notice Add to this account's gas deposit at the EntryPoint (there is no paymaster on Aevum).
    function addDeposit() external payable {
        entryPoint.depositTo{value: msg.value}(address(this));
    }

    function getDeposit() external view returns (uint256) {
        return entryPoint.balanceOf(address(this));
    }

    function withdrawDepositTo(address payable to, uint256 amount) external onlyOwnerPath {
        entryPoint.withdrawTo(to, amount);
    }

    // ---------------------------------------------------------------- tokens

    /// @notice The ERC-8004 identity registry safe-mints the agent NFT, so the account must accept it.
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }
}
