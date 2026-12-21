import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocsPage } from "@/components/docs";
import { MAINNET_CONTRACTS, TESTNET_CONTRACTS, explorerAddress, type ContractRow } from "@/lib/contracts";
import type { NetworkId } from "@/lib/network";
import { TokenAddress } from "@/components/TokenAddress";
import { launchedToken } from "@/lib/token";

export const metadata: Metadata = {
  title: "Contracts · Docs",
  description: "Nuluvium's contracts and services on Robinhood Chain mainnet and testnet, with explorer links.",
};

// The testnet ragequit verifier is not on the Proof page; it belongs with the full list here (docs/testnet.md).
const TESTNET_ALL = [...TESTNET_CONTRACTS, { name: "Deposit proof verifier (ragequit)", address: "0x1df3124F265B398Cd84630eA70eBb65d30Cc1c3a" }];

const MAINNET_SERVICES = [
  { name: "Approved-set provider", url: "https://asp-mainnet.nuluvium.com", does: "Screens deposits, publishes the approved set, posts its root" },
  { name: "Relayer 1", url: "https://relayer-mainnet.nuluvium.com", does: "Quotes the fee (GET /quote), sends pieces (POST /piece) and sales (POST /sell)" },
  { name: "Relayer 2", url: "https://relayer2-mainnet.nuluvium.com", does: "Same API, own key; the app and SDK try both in random order and fall back to the other" },
];

const TESTNET_SERVICES = [
  { name: "Approved-set provider", url: "https://asp.nuluvium.com", does: "Screens deposits, publishes the approved set, posts its root" },
  { name: "Relayer 1", url: "https://relayer.nuluvium.com", does: "Bonded in the registry. Quotes the fees (GET /quote), sends pieces (POST /piece) and sales (POST /sell)" },
  { name: "Relayer 2", url: "https://relayer2.nuluvium.com", does: "Same API, own key and bond; the app and SDK try the registry's relayers in random order and fall back to another" },
];

function ContractTable({ rows, network }: { rows: ContractRow[]; network: NetworkId }) {
  return (
    <div className="ledger-box"><div className="scroll-x">
      <table className="rows narrow">
        <thead><tr><th>Contract</th><th>Address</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.address}>
              <td>{row.name}</td>
              <td className="hash" style={{ overflowWrap: "anywhere" }}><a className="text-link" href={explorerAddress(row.address, network)} target="_blank" rel="noreferrer">{row.address}</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div></div>
  );
}

function ServiceTable({ rows }: { rows: typeof MAINNET_SERVICES }) {
  return (
    <div className="ledger-box"><div className="scroll-x">
      <table className="rows narrow">
        <thead><tr><th>Service</th><th>Address</th><th>What it does</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}><td>{row.name}</td><td className="hash"><a className="text-link" href={row.url} target="_blank" rel="noreferrer">{row.url.replace("https://", "")}</a></td><td>{row.does}</td></tr>
          ))}
        </tbody>
      </table>
    </div></div>
  );
}

export default function Page() {
  return (
    <DocsPage slug="contracts" lead="Everything Nuluvium runs on Robinhood Chain mainnet (chain 4663) and on testnet for practice (chain 46630), so you can check it yourself.">
      <DocSection n={1} title="Mainnet contracts">
        <ContractTable rows={MAINNET_CONTRACTS} network="mainnet" />
        <p>The Privacy Pools v1.3.0 contracts (pool, Entrypoint, verifiers) are deployed unchanged. The Router is Nuluvium&#39;s own: it checks the order signed by the fresh address, swaps on Uniswap v3 for the 21 listed stock tokens only, and can be paused by its owner, a Safe that needs both of its 2 signers. Mainnet runs Router v1: no protocol fee and no relayer registry; each piece pays only the relayer&#39;s gas fee. The contracts are not audited yet.</p>
        <p>Nuluvium is registered as agent 28589 in the ERC-8004 IdentityRegistry on mainnet (<a className="text-link" href="https://robin.etherscan.io/token/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432?a=28589" target="_blank" rel="noreferrer">0x8004A169…a432</a>). The Safe owns the entry, and its <a className="text-link" href="/.well-known/agent-registration.json">registration file</a> is served from this domain.</p>
        {launchedToken() ? (
          <>
            <p>The ${launchedToken()?.symbol} token is a community token on Robinhood Chain mainnet. You do not need it to use Nuluvium.</p>
            <TokenAddress className="in-docs" />
          </>
        ) : null}
      </DocSection>
      <DocSection n={2} title="Mainnet services">
        <ServiceTable rows={MAINNET_SERVICES} />
        <p>The live approved set, with its content hash and the transaction that posted its root, is on the app&#39;s <Link className="text-link" href="/app/proof">Proof</Link> page.</p>
      </DocSection>
      <DocSection n={3} title="Testnet (practice mode)">
        <ContractTable rows={TESTNET_ALL} network="practice" />
        <ServiceTable rows={TESTNET_SERVICES} />
        <p>Testnet runs Router v2, which also takes the 0.1% protocol fee (half to the sending relayer, half to the treasury Safe) and only accepts pieces from relayers active in the relayer registry. The registry holds the relayers&#39; tNLV bonds; tNLV is a faucet test token with no value.</p>
      </DocSection>
      <DocSection n={4} title="Source code">
        <p>Contracts, approved-set provider, relayer, SDK, MCP server and this site are public at <a className="text-link" href="https://github.com/nuluviumhq/nuluvium" target="_blank" rel="noreferrer">github.com/nuluviumhq/nuluvium</a>. The forked Privacy Pools contracts come in unchanged as a git submodule.</p>
      </DocSection>
    </DocsPage>
  );
}
