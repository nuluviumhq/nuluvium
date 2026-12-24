// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {IERC20} from "@oz/token/ERC20/IERC20.sol";
import {Ownable2Step} from "@oz/access/Ownable2Step.sol";
import {CommonBase} from "forge-std/Base.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {IEntrypoint} from "interfaces/IEntrypoint.sol";

import {ISwapRouter02} from "../src/NuluviumRouter.sol";
import {IRelayerRegistry, NuluviumRouterV2} from "../src/NuluviumRouterV2.sol";
import {RelayerRegistry} from "../src/RelayerRegistry.sol";

/// @title NlvMainnetSetup
/// @notice Shared by the mainnet deploy script, the Safe batch script and the mainnet fork test, so the
///         test checks exactly what the scripts do. Router v1 stays deployed and unchanged.
abstract contract NlvMainnetSetup is CommonBase {
  using stdJson for string;

  uint256 internal constant MAINNET_CHAIN_ID = 4663;
  /// @notice The NLV token, live since 2026-12-21.
  address internal constant NLV = 0xAA26a276d39465dBCFC4e8051be5829d4A12C6aD;
  /// @notice First minimum bond: 1% of the 1 billion supply. The Safe can change it (setMinBond).
  uint256 internal constant INITIAL_MIN_BOND = 10_000_000e18;

  /// @dev Contracts already live on mainnet (deployments/4663.json) and the stock tokens to list.
  struct Existing {
    address usdg;
    address entrypoint;
    address swapRouter;
    address routerV1;
    address safe;
    address[] tokens;
    uint256[] tiers;
  }

  struct NlvDeployment {
    RelayerRegistry registry;
    NuluviumRouterV2 router;
  }

  struct SafeCall {
    address to;
    bytes data;
    string decoded;
  }

  function _existing() internal view returns (Existing memory existing) {
    string memory main = vm.readFile("deployments/4663.json");
    string memory list = vm.readFile("deployments/4663-tokens.json");
    existing.usdg = main.readAddress(".usdg");
    existing.entrypoint = main.readAddress(".entrypoint");
    existing.swapRouter = main.readAddress(".swapRouter");
    existing.routerV1 = main.readAddress(".router");
    existing.safe = main.readAddress(".safe");
    existing.tokens = list.readAddressArray(".addresses");
    existing.tiers = list.readUintArray(".fees");
    require(existing.tokens.length == existing.tiers.length, "token list");
  }

  /// @dev The registry belongs to the Safe from its first block: its owner can slash bonds, so the
  ///      deployer key must never hold that role. Router v2 starts with `deployer`, which lists the stock
  ///      tokens (setPoolFee reverts when a pool does not exist, so a wrong tier stops the deploy) and
  ///      then offers it to the Safe. Must run with msg.sender = `deployer`.
  function _deployNlv(Existing memory existing, address deployer) internal returns (NlvDeployment memory deployed) {
    deployed.registry = new RelayerRegistry(IERC20(NLV), INITIAL_MIN_BOND, existing.safe);
    deployed.router = new NuluviumRouterV2(
      IERC20(existing.usdg),
      ISwapRouter02(existing.swapRouter),
      IEntrypoint(existing.entrypoint),
      IRelayerRegistry(address(deployed.registry)),
      existing.safe,
      deployer
    );
    for (uint256 i = 0; i < existing.tokens.length; ++i) {
      deployed.router.setPoolFee(existing.tokens[i], uint24(existing.tiers[i]));
    }
    deployed.router.transferOwnership(existing.safe);
  }

  /// @dev What both Safe owners sign: take ownership of Router v2.
  function _safeCalls(NlvDeployment memory deployed) internal pure returns (SafeCall[] memory calls) {
    calls = new SafeCall[](1);
    calls[0] = SafeCall(
      address(deployed.router), abi.encodeCall(Ownable2Step.acceptOwnership, ()), "NuluviumRouterV2.acceptOwnership()"
    );
  }

  /// @dev Checks what was deployed before anyone signs: every fixed address, the listing, the owners.
  function _checkDeployment(Existing memory existing, NlvDeployment memory deployed) internal view {
    NuluviumRouterV2 router = deployed.router;
    RelayerRegistry registry = deployed.registry;
    require(address(registry.BOND_TOKEN()) == NLV, "bond token");
    require(registry.minBond() == INITIAL_MIN_BOND, "minimum bond");
    require(address(router.USDG()) == existing.usdg, "usdg");
    require(address(router.SWAP_ROUTER()) == existing.swapRouter, "swap router");
    require(address(router.ENTRYPOINT()) == existing.entrypoint, "entrypoint");
    require(address(router.REGISTRY()) == address(registry), "registry");
    require(router.TREASURY() == existing.safe, "treasury");
    for (uint256 i = 0; i < existing.tokens.length; ++i) {
      require(router.poolFee(existing.tokens[i]) == existing.tiers[i], "token not listed at its tier");
    }
    require(registry.owner() == existing.safe && registry.pendingOwner() == address(0), "registry owner");
    require(router.owner() == existing.safe || router.pendingOwner() == existing.safe, "router hand-over");
  }

  /// @dev Runs each call in order with msg.sender = the Safe (as MultiSendCallOnly does) and checks the
  ///      end state. Reverts on the first failing call.
  function _simulateAsSafe(SafeCall[] memory calls, Existing memory existing, NlvDeployment memory deployed) internal {
    for (uint256 i = 0; i < calls.length; ++i) {
      vm.prank(existing.safe);
      (bool ok, bytes memory result) = calls[i].to.call(calls[i].data);
      if (!ok) {
        assembly {
          revert(add(result, 32), mload(result))
        }
      }
    }
    _checkDeployment(existing, deployed);
    require(deployed.router.owner() == existing.safe && deployed.router.pendingOwner() == address(0), "router owner");
  }
}
