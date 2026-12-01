// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {Entrypoint} from "contracts/Entrypoint.sol";

import {NuluviumRouter} from "../src/NuluviumRouter.sol";

/// @title HandoverMainnet
/// @notice Second step of the mainnet setup, the same as on testnet (docs/testnet.md, "Owner roles to
///         a Safe"): the deployer offers the Router to the Safe (Ownable2Step) and grants the Safe the
///         Entrypoint OWNER_ROLE. The Safe then signs one batch (MultiSendCallOnly): Router
///         acceptOwnership + Entrypoint revokeRole(OWNER_ROLE, deployer). After that the deployer
///         holds no role.
///
///      Run (from contracts/; SAFE = the mainnet Safe 2-of-2 the user created; needs the user's OK):
///        SAFE=0x… forge script script/HandoverMainnet.s.sol --rpc-url robinhood_mainnet --broadcast \
///          --private-key $MAINNET_DEPLOYER_KEY
contract HandoverMainnet is Script {
  using stdJson for string;

  bytes32 internal constant OWNER_ROLE = keccak256("OWNER_ROLE");

  error WrongChain(uint256 chainId);
  error SafeIsNotAContract(address safe);

  function run() external {
    if (block.chainid != 4663) revert WrongChain(block.chainid);
    address safe = vm.envAddress("SAFE");
    if (safe.code.length == 0) revert SafeIsNotAContract(safe);
    string memory deployment = vm.readFile("deployments/4663.json");
    NuluviumRouter router = NuluviumRouter(deployment.readAddress(".router"));
    Entrypoint entrypoint = Entrypoint(payable(deployment.readAddress(".entrypoint")));

    vm.startBroadcast();
    router.transferOwnership(safe); // pending until the Safe calls acceptOwnership
    entrypoint.grantRole(OWNER_ROLE, safe);
    vm.stopBroadcast();

    console.log("Router pending owner: %s", router.pendingOwner());
    console.log("Safe has OWNER_ROLE:  %s", entrypoint.hasRole(OWNER_ROLE, safe));
    console.log("Next: the Safe signs acceptOwnership (Router) + revokeRole(OWNER_ROLE, deployer) (Entrypoint)");
  }
}
