"use client";

// Mainnet / Practice switch, used in the sidebar, the mobile menu and the login screen. Switching
// reloads the app (lib/network.ts), so nothing from the other network stays in memory.

import { NETWORKS, switchNetwork, type NetworkId } from "@/lib/network";
import { useNetwork } from "@/lib/useNetwork";

export function NetworkSwitch({ light = false }: { light?: boolean }) {
  const network = useNetwork();
  return (
    <div className={light ? "net-switch on-light" : "net-switch"} role="group" aria-label="Network">
      {(["mainnet", "practice"] as NetworkId[]).map((id) => (
        <button key={id} type="button" aria-pressed={network.id === id} onClick={() => network.id !== id && switchNetwork(id)}>
          {NETWORKS[id].label}
        </button>
      ))}
    </div>
  );
}
