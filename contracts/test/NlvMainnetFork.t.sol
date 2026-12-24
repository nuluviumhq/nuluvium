// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {Ownable} from "@oz/access/Ownable.sol";
import {IERC20} from "@oz/token/ERC20/IERC20.sol";

import {NlvMainnetSetup} from "../script/NlvMainnetSetup.sol";
import {NuluviumRouter} from "../src/NuluviumRouter.sol";
import {NuluviumRouterV2} from "../src/NuluviumRouterV2.sol";
import {ForkTest} from "./ForkTest.sol";
import {RouterV2Signing} from "./NuluviumRouterV2.t.sol";

/// The mainnet relayer model with the scripts' own steps, on live mainnet state: deploy, the Safe batch,
/// two relayers bonding the real NLV, then a buy and a sell of every listed stock token.
contract NlvMainnetForkTest is NlvMainnetSetup, RouterV2Signing, ForkTest {
  uint256 private constant FRESH_KEY = 0xF8E5;
  uint256 private constant GAS_FEE = 0.1e6;
  uint256 private constant PIECE = 20e6;

  Existing private existing;
  NlvDeployment private deployed;
  address private deployer;
  address private fresh;
  address private relayer1 = makeAddr("mainnet relayer 1");
  address private relayer2 = makeAddr("mainnet relayer 2");
  uint256 private nextNonce;

  function setUp() public {
    _fork("robinhood_mainnet");
    existing = _existing();
    deployer = vm.parseJsonAddress(vm.readFile("deployments/4663.json"), ".deployer");
    fresh = vm.addr(FRESH_KEY);
    vm.startPrank(deployer);
    deployed = _deployNlv(existing, deployer);
    vm.stopPrank();
    _checkDeployment(existing, deployed);
  }

  function _bond(address relayer, string memory url) private {
    deal(NLV, relayer, INITIAL_MIN_BOND);
    vm.startPrank(relayer);
    IERC20(NLV).approve(address(deployed.registry), INITIAL_MIN_BOND);
    deployed.registry.register(url, INITIAL_MIN_BOND);
    vm.stopPrank();
  }

  function _acceptAndBond() private {
    _simulateAsSafe(_safeCalls(deployed), existing, deployed);
    _bond(relayer1, "https://one.example");
    _bond(relayer2, "https://two.example");
  }

  function _send(address relayer, address tokenIn, address tokenOut, uint256 amountIn) private returns (uint256) {
    NuluviumRouterV2.Order memory order = NuluviumRouterV2.Order({
      owner: fresh,
      tokenIn: tokenIn,
      tokenOut: tokenOut,
      amountIn: amountIn,
      minAmountOut: 1,
      maxFee: GAS_FEE,
      nonce: nextNonce++,
      deadline: block.timestamp + 10 minutes
    });
    bytes memory signature = _signOrderV2(deployed.router, order, FRESH_KEY);
    NuluviumRouterV2.PermitSignature memory permit =
      _signPermitV2(tokenIn, address(deployed.router), amountIn, FRESH_KEY);
    vm.prank(relayer);
    return deployed.router.swap(order, signature, permit, GAS_FEE);
  }

  function test_deployerNeverOwnsTheRegistry() public {
    assertEq(deployed.registry.owner(), existing.safe);
    _bond(relayer1, "https://one.example"); // before the Safe signs anything
    bytes memory refused = abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, deployer);
    vm.startPrank(deployer);
    vm.expectRevert(refused);
    deployed.registry.slash(relayer1, 1, "");
    vm.expectRevert(refused);
    deployed.registry.transferOwnership(deployer);
    vm.stopPrank();
  }

  function test_deployerHasNoPowerOnceTheSafeAccepts() public {
    SafeCall[] memory calls = _safeCalls(deployed);
    for (uint256 i = 0; i < calls.length; ++i) {
      vm.prank(deployer);
      (bool ok,) = calls[i].to.call(calls[i].data);
      assertFalse(ok, "only the Safe accepts");
    }
    _simulateAsSafe(calls, existing, deployed);

    vm.startPrank(deployer);
    bytes memory refused = abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, deployer);
    vm.expectRevert(refused);
    deployed.router.pause();
    vm.expectRevert(refused);
    deployed.router.setPoolFee(existing.tokens[0], 0);
    vm.expectRevert(refused);
    deployed.registry.setMinBond(1);
    vm.expectRevert(refused);
    deployed.registry.slash(relayer1, 1, "");
    vm.stopPrank();
  }

  // Every listed token, in three tests: each token's pool is read from the RPC, which takes a while.
  function test_tokensBuyAndSellWithTheFeeSplit_firstThird() public {
    _buyAndSellThird(0);
  }

  function test_tokensBuyAndSellWithTheFeeSplit_secondThird() public {
    _buyAndSellThird(1);
  }

  function test_tokensBuyAndSellWithTheFeeSplit_lastThird() public {
    _buyAndSellThird(2);
  }

  function _buyAndSellThird(uint256 third) private {
    _acceptAndBond();
    IERC20 usdg = IERC20(existing.usdg);
    uint256 count = existing.tokens.length;
    deal(existing.usdg, fresh, PIECE * count);

    for (uint256 i = (count * third) / 3; i < (count * (third + 1)) / 3; ++i) {
      address stock = existing.tokens[i];
      uint256 relayerBefore = usdg.balanceOf(relayer1);
      uint256 safeBefore = usdg.balanceOf(existing.safe);
      uint256 bought = _send(relayer1, existing.usdg, stock, PIECE);
      assertGt(bought, 0);
      assertEq(IERC20(stock).balanceOf(fresh), bought, "stock goes to the fresh address");
      // 0.1% of 20 USDG is 0.02: half to the relayer on top of its gas fee, half to the Safe.
      assertEq(usdg.balanceOf(relayer1) - relayerBefore, GAS_FEE + 0.01e6);
      assertEq(usdg.balanceOf(existing.safe) - safeBefore, 0.01e6);

      assertGt(_send(relayer2, stock, existing.usdg, bought), 0);
      assertEq(IERC20(stock).balanceOf(fresh), 0);
      assertEq(IERC20(stock).balanceOf(address(deployed.router)), 0);
      assertEq(usdg.balanceOf(address(deployed.router)), 0);
    }
  }

  function test_bondsAreRealNlvAndComeBack() public {
    _acceptAndBond();
    IERC20 nlv = IERC20(NLV);
    assertEq(nlv.balanceOf(address(deployed.registry)), 2 * INITIAL_MIN_BOND);
    uint256 safeBefore = nlv.balanceOf(existing.safe);
    vm.prank(existing.safe);
    deployed.registry.slash(relayer1, 1e18, "test");
    assertEq(nlv.balanceOf(existing.safe) - safeBefore, 1e18);

    vm.warp(block.timestamp + 7 days);
    vm.prank(relayer1);
    deployed.registry.withdraw();
    assertEq(nlv.balanceOf(relayer1), INITIAL_MIN_BOND - 1e18);
  }

  function test_routerV1IsUntouchedAndUnbondedSendersAreRefused() public {
    _acceptAndBond();
    NuluviumRouter v1 = NuluviumRouter(existing.routerV1);
    assertEq(v1.owner(), existing.safe);
    assertFalse(v1.paused());
    for (uint256 i = 0; i < existing.tokens.length; ++i) {
      assertEq(v1.poolFee(existing.tokens[i]), existing.tiers[i]);
    }
    address stranger = makeAddr("stranger");
    deal(existing.usdg, fresh, PIECE);
    vm.expectRevert(abi.encodeWithSelector(NuluviumRouterV2.NotARegisteredRelayer.selector, stranger));
    this.sendExternal(stranger, existing.usdg, existing.tokens[0], PIECE);
  }

  function sendExternal(address relayer, address tokenIn, address tokenOut, uint256 amountIn) external returns (uint256) {
    return _send(relayer, tokenIn, tokenOut, amountIn);
  }
}
