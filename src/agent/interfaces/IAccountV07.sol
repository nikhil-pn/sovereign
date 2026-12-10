// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice The ERC-4337 v0.7 types and the EntryPoint calls the Steward account needs, written out by hand
/// (no account-abstraction library). The struct layout and selectors match EntryPoint v0.7
/// `0x0000000071727De22E5E9d8BAf0edAc6f37da032`, which QDay Aevum testnet runs.
struct PackedUserOperation {
    address sender;
    uint256 nonce;
    bytes initCode;
    bytes callData;
    /// verificationGasLimit (high 128 bits) | callGasLimit (low 128 bits)
    bytes32 accountGasLimits;
    uint256 preVerificationGas;
    /// maxPriorityFeePerGas (high 128 bits) | maxFeePerGas (low 128 bits)
    bytes32 gasFees;
    bytes paymasterAndData;
    bytes signature;
}

interface IAccountV07 {
    /// @return validationData 0 = valid, 1 = bad signature; bits 160..207 validUntil, 208..255 validAfter.
    function validateUserOp(PackedUserOperation calldata userOp, bytes32 userOpHash, uint256 missingAccountFunds)
        external
        returns (uint256 validationData);
}

interface IEntryPointV07 {
    function handleOps(PackedUserOperation[] calldata ops, address payable beneficiary) external;
    function getUserOpHash(PackedUserOperation calldata userOp) external view returns (bytes32);
    function getNonce(address sender, uint192 key) external view returns (uint256 nonce);
    function depositTo(address account) external payable;
    function balanceOf(address account) external view returns (uint256);
    function withdrawTo(address payable withdrawAddress, uint256 withdrawAmount) external;
}
