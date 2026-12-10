// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {StewardAccount} from "../src/agent/StewardAccount.sol";
import {IEntryPointV07} from "../src/agent/interfaces/IAccountV07.sol";

/// @notice Deploys the Steward account (ERC-4337 v0.7) and funds its EntryPoint gas deposit.
/// The sender pays gas only; STEWARD_OWNER gets full control of the account. No session key is set
/// here: the owner grants it afterwards with a UserOperation (scripts/steward-setup.ts).
///   STEWARD_OWNER=0x… DEPOSIT_WEI=40000000000000000 \
///   forge script script/DeploySteward.s.sol --rpc-url aevum --broadcast --legacy --private-key …
contract DeploySteward is Script {
    address internal constant ENTRY_POINT = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;
    address internal constant FACTORY_V2 = 0x578caD8b205a9d7C005A5b881146D7205fd172B6;
    address internal constant FACTORY_V1 = 0xc81C215C64A5145067f56DD461Cb058f05A7c898;

    function run() external returns (StewardAccount account) {
        address owner = vm.envAddress("STEWARD_OWNER");
        uint256 deposit = vm.envOr("DEPOSIT_WEI", uint256(0));
        address[] memory factories = new address[](2);
        factories[0] = FACTORY_V2;
        factories[1] = FACTORY_V1;
        vm.startBroadcast();
        account = new StewardAccount(IEntryPointV07(ENTRY_POINT), owner, factories);
        if (deposit != 0) account.addDeposit{value: deposit}();
        vm.stopBroadcast();
        console.log("steward", address(account));
        console.log("owner", owner);
        console.log("deposit", account.getDeposit());
    }
}
