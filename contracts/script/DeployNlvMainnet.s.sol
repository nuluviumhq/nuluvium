// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {console} from "forge-std/console.sol";

import {NlvMainnetSetup} from "./NlvMainnetSetup.sol";

/// @title DeployNlvMainnet
/// @notice Deploys the relayer model on mainnet: RelayerRegistry (bonds in NLV) and NuluviumRouterV2 on
///         the live USDG, Uniswap SwapRouter02 and Privacy Pools Entrypoint, lists the stock tokens in
///         deployments/4663-tokens.json, and offers the Router to the Safe, which accepts with the batch from
///         NlvSafeBatchMainnet.s.sol. The registry belongs to the Safe from the start. Router v1 stays as
///         it is. The deployment file is written before the receipts are in: check them before using it.
///
///      Rehearse first (free, nothing is sent), from contracts/:
///        forge script script/DeployNlvMainnet.s.sol --fork-url robinhood_mainnet --sender <deployer>
///      Run (needs the owner's OK):
///        forge script script/DeployNlvMainnet.s.sol --rpc-url robinhood_mainnet --broadcast \
///          --private-key $MAINNET_DEPLOYER_KEY
contract DeployNlvMainnet is Script, NlvMainnetSetup {
  error WrongChain(uint256 chainId);

  function run() external {
    if (block.chainid != MAINNET_CHAIN_ID) revert WrongChain(block.chainid);
    Existing memory existing = _existing();

    vm.startBroadcast();
    (, address deployer,) = vm.readCallers();
    NlvDeployment memory deployed = _deployNlv(existing, deployer);
    vm.stopBroadcast();
    _checkDeployment(existing, deployed);

    console.log("RelayerRegistry:     %s", address(deployed.registry));
    console.log("NuluviumRouterV2:    %s", address(deployed.router));
    console.log("Tokens listed:       %s", existing.tokens.length);
    console.log("Safe (owns the registry, pending owner of the Router): %s", existing.safe);

    if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
      string memory key = "nlv";
      vm.serializeAddress(key, "nlv", NLV);
      vm.serializeAddress(key, "relayerRegistry", address(deployed.registry));
      vm.serializeAddress(key, "routerV2", address(deployed.router));
      vm.serializeAddress(key, "treasury", existing.safe);
      vm.serializeAddress(key, "pendingOwner", existing.safe);
      vm.serializeAddress(key, "deployer", deployer);
      vm.serializeUint(key, "listed", existing.tokens.length);
      vm.serializeString(key, "initialMinBond", vm.toString(INITIAL_MIN_BOND));
      vm.serializeUint(key, "unbondDelaySeconds", deployed.registry.UNBOND_DELAY());
      vm.serializeUint(key, "protocolFeeBps", deployed.router.PROTOCOL_FEE_BPS());
      string memory json = vm.serializeUint(key, "relayerShareBps", deployed.router.RELAYER_SHARE_BPS());
      vm.writeJson(json, "deployments/4663-nlv.json");
    }
  }
}
