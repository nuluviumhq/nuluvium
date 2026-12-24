// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";

import {NuluviumRouterV2} from "../src/NuluviumRouterV2.sol";
import {RelayerRegistry} from "../src/RelayerRegistry.sol";
import {NlvMainnetSetup} from "./NlvMainnetSetup.sol";

/// @title NlvSafeBatchMainnet
/// @notice Builds the Safe batch after DeployNlvMainnet: acceptOwnership on NuluviumRouterV2.
///         Checks the deployment, simulates the call as the Safe on a fork, then writes
///         a Safe Transaction Builder file (app.safe.global, Apps, Transaction Builder, drag the file in).
///         Sends nothing: run it without --broadcast.
///
///      From contracts/:
///        forge script script/NlvSafeBatchMainnet.s.sol --rpc-url robinhood_mainnet
contract NlvSafeBatchMainnet is Script, NlvMainnetSetup {
  string internal constant OUT = "deployments/4663-nlv-safe-batch.json";

  error WrongChain(uint256 chainId);

  function run() external {
    if (block.chainid != MAINNET_CHAIN_ID) revert WrongChain(block.chainid);
    string memory file = vm.readFile("deployments/4663-nlv.json");
    NlvDeployment memory deployed = NlvDeployment({
      registry: RelayerRegistry(vm.parseJsonAddress(file, ".relayerRegistry")),
      router: NuluviumRouterV2(vm.parseJsonAddress(file, ".routerV2"))
    });
    Existing memory existing = _existing();
    SafeCall[] memory calls = _safeCalls(deployed);
    _simulateAsSafe(calls, existing, deployed);
    console.log("Simulated as the Safe %s: all %s calls ok", existing.safe, calls.length);

    vm.writeFile(OUT, _transactionBuilderJson(calls, existing.safe));
    console.log("Safe batch written: contracts/%s", OUT);
    for (uint256 i = 0; i < calls.length; ++i) {
      console.log("  %s on %s", calls[i].decoded, calls[i].to);
    }
  }

  function _transactionBuilderJson(SafeCall[] memory calls, address safe) private view returns (string memory) {
    string memory transactions;
    for (uint256 i = 0; i < calls.length; ++i) {
      transactions = string.concat(
        transactions,
        i == 0 ? "" : ",",
        '\n    {"to": "',
        vm.toString(calls[i].to),
        '", "value": "0", "data": "',
        vm.toString(calls[i].data),
        '", "contractMethod": null, "contractInputsValues": null, "_decoded": "',
        calls[i].decoded,
        '"}'
      );
    }
    return string.concat(
      '{\n  "version": "1.0",\n  "chainId": "4663",\n  "createdAt": ',
      vm.toString(block.timestamp * 1000),
      ',\n  "meta": {\n    "name": "Nuluvium relayer model (mainnet)",\n',
      '    "description": "Accept ownership of NuluviumRouterV2",\n',
      '    "txBuilderVersion": "1.18.0",\n    "createdFromSafeAddress": "',
      vm.toString(safe),
      '",\n    "createdFromOwnerAddress": ""\n  },\n  "transactions": [',
      transactions,
      "\n  ]\n}\n"
    );
  }
}
