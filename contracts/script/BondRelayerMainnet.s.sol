// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {IERC20} from "@oz/token/ERC20/IERC20.sol";
import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";

import {RelayerRegistry} from "../src/RelayerRegistry.sol";

/// @title BondRelayerMainnet
/// @notice Run by a relayer operator with the relayer's own key: approves the registry for exactly the
///         minimum bond and registers the key with its public URL. The key must already hold the NLV and a
///         little ETH for two transactions. The bond comes back to this same key after it leaves
///         (requestUnbond, 7 days, withdraw).
///
///      From contracts/ (leave out --broadcast to rehearse):
///        RELAYER_URL=https://relayer.example forge script script/BondRelayerMainnet.s.sol \
///          --rpc-url robinhood_mainnet --broadcast --private-key $RELAYER_KEY
contract BondRelayerMainnet is Script {
  error WrongChain(uint256 chainId);
  error RegistryNotOwnedByTheSafe(address owner);
  error NotEnoughNlv(address relayer, uint256 balance, uint256 bond);

  function run() external {
    if (block.chainid != 4663) revert WrongChain(block.chainid);
    string memory file = vm.readFile("deployments/4663-nlv.json");
    RelayerRegistry registry = RelayerRegistry(vm.parseJsonAddress(file, ".relayerRegistry"));
    // The registry's owner can slash the bond, so never bond while anyone else holds that role.
    address safe = vm.parseJsonAddress(vm.readFile("deployments/4663.json"), ".safe");
    if (registry.owner() != safe) revert RegistryNotOwnedByTheSafe(registry.owner());
    IERC20 token = registry.BOND_TOKEN();
    string memory url = vm.envString("RELAYER_URL");
    uint256 bond = registry.minBond();

    vm.startBroadcast();
    (, address relayer,) = vm.readCallers();
    uint256 balance = token.balanceOf(relayer);
    if (balance < bond) revert NotEnoughNlv(relayer, balance, bond);
    token.approve(address(registry), bond);
    registry.register(url, bond);
    vm.stopBroadcast();

    console.log("Registered %s at %s with %s NLV", relayer, url, bond / 1e18);
  }
}
