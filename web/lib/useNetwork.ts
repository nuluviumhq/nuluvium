"use client";

// The active network for React render. The server and the first (hydrating) render always use
// mainnet; the stored choice is applied right after, so a practice page never mismatches on hydration.

import { useSyncExternalStore } from "react";
import { DEFAULT_NETWORK, NETWORKS, activeNetworkId, type NetworkInfo } from "./network";

// The choice only changes through switchNetwork, which reloads the page: nothing to subscribe to.
const subscribe = () => () => {};

export function useNetwork(): NetworkInfo {
  const id = useSyncExternalStore(subscribe, activeNetworkId, () => DEFAULT_NETWORK);
  return NETWORKS[id];
}
