// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {ERC1967Proxy} from "@oz/proxy/ERC1967/ERC1967Proxy.sol";
import {IERC20} from "@oz/token/ERC20/IERC20.sol";
import {Script} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {console} from "forge-std/console.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {DeployLib} from "contracts/lib/DeployLib.sol";
import {Entrypoint} from "contracts/Entrypoint.sol";
import {PrivacyPoolComplex} from "contracts/implementations/PrivacyPoolComplex.sol";
import {CommitmentVerifier} from "contracts/verifiers/CommitmentVerifier.sol";
import {WithdrawalVerifier} from "contracts/verifiers/WithdrawalVerifier.sol";
import {IEntrypoint} from "interfaces/IEntrypoint.sol";
import {IPrivacyPool} from "interfaces/IPrivacyPool.sol";
import {ICreateX} from "interfaces/external/ICreateX.sol";

import {ISwapRouter02, NuluviumRouter} from "../src/NuluviumRouter.sol";

/// @title DeployMainnet
/// @notice Phase C (owner-only mainnet, docs/phase-c-plan.md): deploys Privacy Pools v1.3.0
///         unchanged with one pool for the real USDG, and NuluviumRouter v1 on the real Uniswap
///         SwapRouter02, then lists every stock token in deployments/4663-tokens.json at its tier.
///         The deployer owns everything at the end of this script; HandoverMainnet.s.sol moves the
///         owner roles to the Safe, which then accepts in one batch the Safe owners sign.
///
///      Rehearse on a mainnet fork first (free, nothing is sent):
///        forge script script/DeployMainnet.s.sol --fork-url robinhood_mainnet --sender <deployer>
///      Run (from contracts/, after loading ../.dev.vars; needs the user's OK):
///        forge script script/DeployMainnet.s.sol --rpc-url robinhood_mainnet --broadcast \
///          --private-key $MAINNET_DEPLOYER_KEY
contract DeployMainnet is Script {
  using stdJson for string;

  uint256 internal constant MAINNET_CHAIN_ID = 4663;
  ICreateX internal constant CREATEX = ICreateX(0xba5Ed099633D3B313e4D5F7bdc1305d3c28ba5Ed);
  /// @dev The real USDG and Uniswap SwapRouter02 on Robinhood Chain (same as the Router fork tests).
  address internal constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
  address internal constant SWAP_ROUTER = 0xCaf681a66D020601342297493863E78C959E5cb2;
  /// @dev ASP postman key for mainnet (MAINNET_POSTMAN_KEY in .dev.vars), generated 2026-12-01.
  address internal constant POSTMAN = 0x494B107720c1a601768785993BaDb41f2310EfF1;

  // Pool configuration for the owner-only run. Caps are enforced by the ASP ($100 per deposit,
  // $1,000 total), not by the contracts, which stay unchanged.
  uint256 internal constant MINIMUM_DEPOSIT = 1e6; // 1 USDG
  uint256 internal constant VETTING_FEE_BPS = 0; // no deposit fee
  uint256 internal constant MAX_RELAY_FEE_BPS = 100; // relayer may charge up to 1% per withdrawal

  error WrongChain(uint256 chainId);

  struct Deployment {
    address withdrawalVerifier;
    address ragequitVerifier;
    address entrypointImplementation;
    address entrypoint;
    address pool;
    uint256 scope;
    address router;
    uint256 listed;
  }

  function run() external returns (Deployment memory deployed) {
    if (block.chainid != MAINNET_CHAIN_ID) revert WrongChain(block.chainid);
    string memory list = vm.readFile("deployments/4663-tokens.json");

    vm.startBroadcast();
    (, address deployer,) = vm.readCallers();
    deployed = deploy(deployer, list);
    vm.stopBroadcast();

    _log(deployed, deployer);
    _save(deployed, deployer);
  }

  /// @notice Every step of the deploy. Public so a fork test can run the exact same steps.
  function deploy(address deployer, string memory list) public returns (Deployment memory d) {
    d.withdrawalVerifier = CREATEX.deployCreate2(
      DeployLib.salt(deployer, DeployLib.WITHDRAWAL_VERIFIER_SALT), type(WithdrawalVerifier).creationCode
    );
    d.ragequitVerifier = CREATEX.deployCreate2(
      DeployLib.salt(deployer, DeployLib.RAGEQUIT_VERIFIER_SALT), type(CommitmentVerifier).creationCode
    );

    // Entrypoint: UUPS proxy, initialised in the same transaction. Owner is the deployer until the
    // handover to the Safe; the postman is the ASP's own key.
    d.entrypointImplementation =
      CREATEX.deployCreate2(DeployLib.salt(deployer, DeployLib.ENTRYPOINT_IMPL_SALT), type(Entrypoint).creationCode);
    bytes memory initData = abi.encodeCall(Entrypoint.initialize, (deployer, POSTMAN));
    d.entrypoint = CREATEX.deployCreate2(
      DeployLib.salt(deployer, DeployLib.ENTRYPOINT_PROXY_SALT),
      abi.encodePacked(type(ERC1967Proxy).creationCode, abi.encode(d.entrypointImplementation, initData))
    );

    // ERC20 pool for USDG, salted by symbol exactly like upstream.
    bytes11 poolSalt = bytes11(keccak256(abi.encodePacked(DeployLib.COMPLEX_POOL_SALT, "USDG")));
    d.pool = CREATEX.deployCreate2(
      DeployLib.salt(deployer, poolSalt),
      abi.encodePacked(
        type(PrivacyPoolComplex).creationCode, abi.encode(d.entrypoint, d.withdrawalVerifier, d.ragequitVerifier, USDG)
      )
    );
    Entrypoint(payable(d.entrypoint)).registerPool(
      IERC20(USDG), IPrivacyPool(d.pool), MINIMUM_DEPOSIT, VETTING_FEE_BPS, MAX_RELAY_FEE_BPS
    );
    d.scope = IPrivacyPool(d.pool).SCOPE();

    // Router v1 (no protocol fee, any relayer), then every stock token at its tier. setPoolFee
    // reverts if the pool does not exist, so a wrong address or tier stops the whole deploy.
    NuluviumRouter router =
      new NuluviumRouter(IERC20(USDG), ISwapRouter02(SWAP_ROUTER), IEntrypoint(d.entrypoint), deployer);
    d.router = address(router);
    address[] memory tokens = list.readAddressArray(".addresses");
    uint256[] memory fees = list.readUintArray(".fees");
    for (uint256 i = 0; i < tokens.length; i++) {
      router.setPoolFee(tokens[i], uint24(fees[i]));
    }
    d.listed = tokens.length;
  }

  function _log(Deployment memory d, address deployer) private pure {
    console.log("Deployer (owner now): %s", deployer);
    console.log("WithdrawalVerifier:   %s", d.withdrawalVerifier);
    console.log("CommitmentVerifier:   %s", d.ragequitVerifier);
    console.log("Entrypoint (impl):    %s", d.entrypointImplementation);
    console.log("Entrypoint (proxy):   %s", d.entrypoint);
    console.log("USDG pool:            %s", d.pool);
    console.log("Pool scope:           %s", d.scope);
    console.log("NuluviumRouter (v1):  %s", d.router);
    console.log("Tokens listed:        %s", d.listed);
  }

  /// @dev Writes deployments/4663.json only for a real broadcast.
  function _save(Deployment memory d, address deployer) private {
    if (!vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) return;
    string memory key = "deployment";
    vm.serializeUint(key, "chainId", block.chainid);
    vm.serializeAddress(key, "deployer", deployer);
    vm.serializeAddress(key, "usdg", USDG);
    vm.serializeAddress(key, "swapRouter", SWAP_ROUTER);
    vm.serializeAddress(key, "postman", POSTMAN);
    vm.serializeAddress(key, "withdrawalVerifier", d.withdrawalVerifier);
    vm.serializeAddress(key, "ragequitVerifier", d.ragequitVerifier);
    vm.serializeAddress(key, "entrypointImplementation", d.entrypointImplementation);
    vm.serializeAddress(key, "entrypoint", d.entrypoint);
    vm.serializeAddress(key, "pool", d.pool);
    vm.serializeUint(key, "listed", d.listed);
    vm.serializeAddress(key, "router", d.router);
    string memory json = vm.serializeString(key, "scope", vm.toString(d.scope));
    vm.writeJson(json, "deployments/4663.json");
  }
}
