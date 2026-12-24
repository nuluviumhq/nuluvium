"use client";

import { ROBINHOOD_MAINNET } from "@nuluvium/sdk/config";
import { useActiveWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import { getChainIdsByNetwork, SpiceFlowProvider, SpiceSupply, SpiceWithdraw, useSpiceAccount } from "@spicenet-io/spiceflow-ui";
import { useState } from "react";
import { createPublicClient, formatUnits, http, isAddressEqual, isHash } from "viem";
import { parseUsdg } from "@/lib/chain";
import { origins, requestFromApp, type FundingRequest } from "@/lib/fundingWindow";
import { NETWORKS } from "@/lib/network";
import { delivery, receivedUsdg } from "@/lib/usdgFunding";

const usdg = { chainId: ROBINHOOD_MAINNET.chainId, address: ROBINHOOD_MAINNET.usdg, decimals: 6, symbol: "USDG" };
const chains = getChainIdsByNetwork("mainnet");
const crossChainSources = chains.filter((id) => id !== usdg.chainId);
const rpcUrl = `${window.location.origin}/api/rpc${NETWORKS.mainnet.rpcQuery}`;
const rpcOverrides = {
  1: "https://eth.drpc.org",
  56: "https://bsc-dataseed.bnbchain.org",
  137: "https://polygon.drpc.org",
  143: "https://rpc.monad.xyz",
  4114: "https://rpc.mainnet.citrea.xyz",
  [usdg.chainId]: rpcUrl,
  8453: "https://mainnet.base.org",
  42161: "https://arb1.arbitrum.io/rpc",
  99901: "https://rpc.elysium.kinetiq.xyz",
};
const client = createPublicClient({ transport: http(rpcUrl) });
const theme = { primaryColor: "#0c3628", shell: "#f4f1ea", fontFamily: "var(--sans)", borderRadius: "8px" };
const styles = { button: { color: "#ffffff" } };

export default function Funding({ request }: { request: FundingRequest }) {
  return (
    <SpiceFlowProvider
      network="mainnet"
      mode="7702"
      privy="spicenet"
      appName="Nuluvium"
      nativeChainId={usdg.chainId}
      rpcOverrides={rpcOverrides}
      theme={theme}
    >
      <Checkout request={request} />
    </SpiceFlowProvider>
  );
}

function Checkout({ request }: { request: FundingRequest }) {
  const { recipient, target } = request;
  const { ready, authenticated, user, login, logout, connectWallet } = usePrivy();
  const { ready: walletsReady, wallets } = useWallets();
  const { setActiveWallet } = useActiveWallet();
  const { externalAddress, embeddedAddress } = useSpiceAccount();
  const [text, setText] = useState(formatUnits(request.amount, usdg.decimals));
  const [view, setView] = useState<"review" | "withdraw" | null>(null);
  const [delivered, setDelivered] = useState(false);
  const amount = parseUsdg(text);
  const [busy, setBusy] = useState(false);
  const isLinked = (address: string) => user?.linkedAccounts.some((account) =>
    account.type === "wallet" && account.chainType === "ethereum" && account.connectorType !== "embedded" &&
    account.address.toLowerCase() === address.toLowerCase());
  const linked = externalAddress && isLinked(externalAddress);
  const payers = wallets.filter((wallet) => wallet.connectorType !== "embedded" && isLinked(wallet.address));
  const readyToFund = authenticated && walletsReady && embeddedAddress && linked;
  const [returnTo, setReturnTo] = useState<typeof externalAddress>();

  async function checkRecipient() {
    const current = await requestFromApp();
    if (!isAddressEqual(current.recipient, recipient) || current.target !== target || current.amount !== request.amount) {
      throw new Error("Reopen funding from your current Nuluvium wallet.");
    }
  }

  return (
    <>
      <div className="add-funds-row">
        <span className="mono">Your wallet on Robinhood Chain</span>
        <span className="addr-full">{recipient}</span>
      </div>
      <div className="form-rows flush">
        <label>
          <span className="name">{target === null ? "Receive" : "Shortfall"}</span>
          <span className="value">
            <input aria-label="Amount to receive" type="text" inputMode="decimal" value={text}
              onChange={(event) => setText(event.target.value)} readOnly={target !== null || !!view || delivered || busy} />
            <small>USDG</small>
          </span>
        </label>
      </div>
      {delivered ? (
        <p role="status">USDG arrived. Return to Nuluvium to review your deposit.</p>
      ) : (
        <>
          <p>Fund this public wallet from another chain. Your Nuluvium deposit is a separate step and needs ETH for gas.</p>
          {!amount && <p role="alert">Enter a positive amount with up to six decimal places.</p>}
          {!ready || (authenticated && !walletsReady) ? <p role="status">Checking your funding wallet…</p>
            : !authenticated ? <button className="button full" type="button" disabled={!amount} onClick={() => login()}>Sign in with Spicenet</button>
            : !linked && payers.length ? payers.map((wallet) => (
              <button key={wallet.address} className="button full" type="button" onClick={() => setActiveWallet(wallet)}>
                Use {wallet.address.slice(0, 6)}…{wallet.address.slice(-4)} for funding
              </button>
            ))
            : !linked ? <button className="button full" type="button" onClick={() => connectWallet()}>Reconnect linked wallet</button>
            : !embeddedAddress ? <p role="status">Preparing your Spice Flow wallet…</p>
            : <button className="button full" type="button" disabled={!amount || !!view} onClick={() => setView("review")}>{busy ? "View funding status" : "Choose asset and review fees"}</button>}
        </>
      )}
      {authenticated && !busy && !delivered && (!view || (view === "review" && !readyToFund)) && (
        <button className="text-link" type="button" onClick={() => {
          setView(null);
          void logout();
        }}>Sign out of Spicenet</button>
      )}
      {readyToFund && !busy && !view && <button className="text-link" type="button" onClick={() => {
        setReturnTo(externalAddress);
        setView("withdraw");
      }}>Withdraw remaining Spice Flow funds</button>}
      {amount && readyToFund && (
        <SpiceSupply
          isOpen={view === "review"}
          styles={styles}
          title="Add USDG"
          actionLabel="Add USDG"
          subtitle={<span>To <span className="addr-full">{recipient}</span> on Robinhood Chain. Gas on the source network may cost extra.</span>}
          destinationToken={usdg}
          recipient={recipient}
          paymentAmount={formatUnits(amount, usdg.decimals)}
          amountDirection="output"
          sourceChains={crossChainSources}
          includeExternalWalletAssets
          includeCrossChainEmbeddedAssets
          buildActionCalls={(raw, context) => delivery(usdg, recipient, amount, raw, context)}
          beforeSubmit={checkRecipient}
          onStateChange={(state) => setBusy(state.isExecuting || state.pending || state.finalizing ||
            !!state.finalizationError || !!state.recoveryError || state.submissionStatus === "unknown")}
          onSuccess={async (hash) => {
            if (!isHash(hash)) throw new Error("Waiting for the Robinhood Chain receipt.");
            const receipt = await client.getTransactionReceipt({ hash });
            if (!receivedUsdg(usdg, receipt, recipient, amount)) throw new Error("Could not verify the USDG delivery.");
            setDelivered(true);
            const origin = origins.find((pair) => pair.checkout === window.location.origin)?.app;
            if (origin) window.opener?.postMessage("nuluvium:funded", origin);
          }}
          onClose={() => setView(null)}
        />
      )}
      {view === "withdraw" && returnTo && (
        <SpiceWithdraw
          isOpen
          styles={styles}
          recipient={returnTo}
          destinationChainIds={chains}
          beforeSubmit={({ recipient }) => {
            if (!readyToFund || !externalAddress || !isAddressEqual(externalAddress, returnTo) || !isAddressEqual(recipient, returnTo)) {
              throw new Error("Reconnect the original funding wallet.");
            }
          }}
          onClose={() => setView(null)}
        />
      )}
    </>
  );
}
