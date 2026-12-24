import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { getChainIdsByNetwork } from "@spicenet-io/spiceflow-core";
import { SPICE_FLOW_CHAINS } from "./funding.ts";

const ROBINHOOD_CHAIN = 4663;

test("the chains we show are the ones the checkout accepts", () => {
  const accepted = getChainIdsByNetwork("mainnet").filter((id) => id !== ROBINHOOD_CHAIN);
  assert.deepEqual(SPICE_FLOW_CHAINS.map(({ id }) => id as number).sort((a, b) => a - b), [...accepted].sort((a, b) => a - b));
});

test("every chain has its logo file", () => {
  for (const { logo } of SPICE_FLOW_CHAINS) assert.ok(existsSync(new URL(`../public${logo}`, import.meta.url)), logo);
});
