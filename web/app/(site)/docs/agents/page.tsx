import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocsPage } from "@/components/docs";

export const metadata: Metadata = {
  title: "Agents (MCP) · Docs",
  description: "Run the Nuluvium MCP server on the agent's machine: setup, configuration, environment and the nine tools.",
};

// Since @nuluvium/mcp 0.4.0 the server reads the secret file written by `init`, so the config holds
// no secret (docs/mcp.md). The env-var block in lib/mcpExample.ts still works.
const MCP_CONFIG = `{
  "mcpServers": {
    "nuluvium": {
      "command": "npx",
      "args": ["-y", "@nuluvium/mcp"]
    }
  }
}`;

// Read-only remote server (mcp-remote/, Worker nuluvium-mcp-remote): public data only, no keys.
const CLAUDE_PLUGIN = `/plugin marketplace add nuluviumhq/nuluvium
/plugin install nuluvium@nuluvium`;
const HERMES_PLUGIN = `hermes plugins install https://github.com/nuluviumhq/nuluvium/tree/main/plugins/nuluvium
hermes plugins enable nuluvium`;
const REMOTE_URL = "https://mcp.nuluvium.com/mcp";
const REMOTE_TOOLS: [string, string][] = [
  ["list_markets", "The listed stock tokens with their addresses"],
  ["quote_order", "Fees and estimated tokens for a buy split into pieces, at current prices"],
  ["deposit_size_advice", "Common deposit sizes for an amount"],
  ["get_crowd", "How many wallets the pieces hide among, and what was routed"],
  ["get_contracts", "Contracts, verification, the ERC-8004 entry and the NLV token"],
  ["how_to_trade", "Setup for the local server that trades"],
];

const START_STEPS = [
  { command: "npx -y @nuluvium/mcp init", text: "Run this yourself in your own terminal, never through the agent: it prints the secret, which must not end up in a chat. Makes a new secret for the agent, saves it in ~/.nuluvium/secret, shows the twelve words once, downloads the circuit files (about 23 MB) and prints the agent's deposit wallet. Write the words down and keep them offline: they are the only way to reach the agent's deposits." },
  { command: null, text: "Send the deposit wallet USDG (10 USDG is a good first deposit) and about 0.0002 ETH for gas, both on Robinhood Chain." },
  { command: "claude mcp add nuluvium -- npx -y @nuluvium/mcp", text: "Adds the server to Claude Code. For other clients, use the configuration below." },
  { command: "npx -y @nuluvium/mcp status", text: "Shows the wallet's USDG and ETH and says what is missing. Once it says ready, ask the agent to deposit, then to buy." },
];

const TOOLS = [
  { name: "get_balance", input: "none", does: "Shielded USDG per deposit with its status (approved, waiting, rejected), which deposits are busy, the deposit wallet's USDG and ETH, the tradable tokens" },
  { name: "deposit", input: "usdgAmount (1 or more; up to 1,000 in practice mode)", does: "Moves USDG from the deposit wallet into the shielded balance as a new deposit (public); usable once approved, usually within a minute. A common size (10, 25, 50, 100, 250, 500, 1,000) blends in better; an odd amount gets a note with a split" },
  { name: "route_order", input: "token, usdgAmount, pieces (1 to 20, default 5), windowMinutes (1 to 1440, default 10), maxSlippagePercent (default 1)", does: "Plans the pieces, stores the order and sends the pieces in the background; returns at once" },
  { name: "cancel_order", input: "orderId", does: "Cancels the pieces not sent yet" },
  { name: "get_orders", input: "onlyOpen", does: "Orders and the status of every piece" },
  { name: "get_fills", input: "orderId (optional)", does: "Pieces that went out: USDG spent, fees, tokens received, fresh address, transaction" },
  { name: "get_holdings", input: "none", does: "Stock tokens the agent holds, in total and per fresh address, the USDG left on fresh addresses by sells, and recent sells" },
  { name: "sell", input: "token, percent (default 100), windowMinutes (default 10), maxSlippagePercent (default 1)", does: "Each fresh address that holds the token sells its own part for USDG through the relayer, at random times inside the window, with no gas needed. The USDG stays on each fresh address; each sell pays one relayer fee" },
  { name: "cancel_sell", input: "sellId (optional)", does: "Cancels sells that have not been sent yet" },
];

export default function Page() {
  return (
    <DocsPage slug="agents" lead="An agent runs the Nuluvium MCP server on its own machine, with its own secret. Nothing about the agent is stored on a server.">
      <DocSection n={1} title="How it fits">
        <p>The MCP server is a small program that runs next to the agent and talks to it over stdio. It holds the agent&#39;s keys, keeps its order schedule in a local file, makes the proofs and sends each piece through the Nuluvium relayer. It works with Claude, Codex, Cursor or any other MCP client.</p>
      </DocSection>
      <DocSection n={2} title="Give the agent its own secret">
        <p>Twelve words (a BIP-39 mnemonic) that only the agent&#39;s machine knows. They make its shielded balance and its fresh addresses. Use new words made for the agent, never a real wallet&#39;s: on mainnet the agent trades with real USDG, so give it only what it may lose.</p>
        <p>The same words also give the agent a normal wallet, its deposit wallet (<code>get_balance</code> shows the address). Send it USDG and a little ETH for gas, then call <code>deposit</code>. A deposit is public: anyone can see that this wallet put money in. What the agent buys with it afterwards is not linked to it.</p>
      </DocSection>
      <DocSection n={3} title="Start in 5 minutes">
        <p>Node.js 22.18 or newer, on the machine the agent runs on. The package is <a className="text-link" href="https://www.npmjs.com/package/@nuluvium/mcp" target="_blank" rel="noreferrer">@nuluvium/mcp</a>; the source is at <a className="text-link" href="https://github.com/nuluviumhq/nuluvium/tree/main/mcp" target="_blank" rel="noreferrer">github.com/nuluviumhq/nuluvium</a>.</p>
        <ol>
          {START_STEPS.map((step) => (
            <li key={step.text}>
              {step.command && <><code>{step.command}</code>: </>}
              {step.text}
            </li>
          ))}
        </ol>
        <p>The secret file holds the twelve words in plain text, as an environment variable would. Anyone who can read it can spend the agent&#39;s deposits. On macOS and Linux it is readable by its owner only; on Windows it has your user folder&#39;s permissions. <code>init</code> never overwrites an existing secret, and <code>init --import</code> saves words you already have (from <code>NULUVIUM_MNEMONIC</code>) instead of making new ones. The Privacy Pools SDK checks every circuit file against its pinned hash before proving.</p>
      </DocSection>
      <DocSection n={4} title="Configure">
        <p>Add this to your MCP client: <code>.mcp.json</code> in your project (Claude Code), <code>claude_desktop_config.json</code> (Claude Desktop), or the MCP settings of Cursor, Codex or any other client.</p>
        <pre className="code tinted"><code>{MCP_CONFIG}</code></pre>
        <p>The config holds no secret. The server reads it from, in this order:</p>
        <ul>
          <li><code>NULUVIUM_MNEMONIC</code>: the agent&#39;s twelve words, if set in its environment. The server removes it from its environment after reading it and never returns it.</li>
          <li><code>NULUVIUM_MNEMONIC_FILE</code>: a file that holds them, if set.</li>
          <li><code>~/.nuluvium/secret</code>: the file <code>init</code> writes.</li>
        </ul>
        <p>Other settings, in the <code>env</code> of the config:</p>
        <ul>
          <li><code>NULUVIUM_NETWORK</code>: <code>robinhood-mainnet</code> (the default, real USDG) or <code>robinhood-testnet</code> to practise with test tokens.</li>
          <li><code>NULUVIUM_RPC_URL</code>: your own RPC for that network, where your network blocks robinhood.com (optional).</li>
        </ul>
        <p>The app&#39;s <Link className="text-link" href="/app/agents">Agents</Link> page has a block with a copy button that passes the secret as <code>NULUVIUM_MNEMONIC</code> instead; both work.</p>
        <p><strong>Claude Code plugin.</strong> The Nuluvium repository is also a plugin marketplace. The plugin adds the server and a skill that tells the agent how to set up, which tools to use and to confirm amounts before it spends:</p>
        <pre className="code tinted"><code>{CLAUDE_PLUGIN}</code></pre>
        <p><strong>Hermes Agent.</strong> Install the plugin, which adds the server and the skill and makes Hermes ask before every call that spends:</p>
        <pre className="code tinted"><code>{HERMES_PLUGIN}</code></pre>
        <p>Do not add the server to Hermes by hand as well: a manual entry can lose the setting that makes Hermes ask first.</p>
        <p><strong>Agent skill.</strong> The same skill is published in the open Agent Skills format for Hermes, Codex and other agents: <code>hermes skills install well-known:https://nuluvium.com/.well-known/skills/nuluvium</code> or <code>npx skills add nuluviumhq/nuluvium</code>. Its text is at <a className="text-link" href="/.well-known/skills/nuluvium/SKILL.md">/.well-known/skills/nuluvium/SKILL.md</a>. It is also listed on <a className="text-link" href="https://clawhub.ai/nuluviumhq/skills/nuluvium" target="_blank" rel="noreferrer">ClawHub</a>.</p>
      </DocSection>
      <DocSection n={5} title="Tools">
        <div className="scroll-x">
          <table className="rows narrow">
            <thead><tr><th>Tool</th><th>Input</th><th>What it does</th></tr></thead>
            <tbody>
              {TOOLS.map((tool) => (
                <tr key={tool.name}><td className="hash">{tool.name}</td><td>{tool.input}</td><td>{tool.does}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocSection>
      <DocSection n={6} title="Rules">
        <ul>
          <li>One order is paid from one deposit, the smallest free and approved one that covers it, so an order cannot exceed the agent&#39;s largest deposit. A new deposit can pay once the clean-funds check approves it, usually within a minute.</li>
          <li>Before each piece the note is rebuilt from the chain, so a restart or a crash cannot put it out of step.</li>
          <li>Each piece is tried up to 3 times, 20 seconds apart, then marked failed.</li>
          <li>Orders are kept in <code>~/.nuluvium/orders-&lt;network&gt;.json</code>. It holds no secret, but it links an order&#39;s fresh addresses: keep it on the machine.</li>
        </ul>
      </DocSection>
      <DocSection n={7} title="Try it">
        <p>Ask in plain words, for example: &quot;Deposit 10 USDG into Nuluvium.&quot; Once the deposit is approved: &quot;Buy NVDA for 10 USDG in 2 pieces over 30 minutes.&quot; In practice mode, MSTK instead of NVDA.</p>
      </DocSection>
      <DocSection n={8} title="Read-only connector (Grok, ChatGPT, Claude)">
        <p>Chat apps that take an MCP server by URL can add Nuluvium as a connector, with no install and no secret. It only reads: it lists the markets, quotes an order in pieces, shows how big the crowd is and links the contracts. It cannot deposit or trade, and it never asks for a wallet address. To trade, the agent runs the server above on its own machine.</p>
        <pre className="code tinted"><code>{REMOTE_URL}</code></pre>
        <div className="scroll-x">
          <table className="rows narrow">
            <thead><tr><th>Tool</th><th>What it does</th></tr></thead>
            <tbody>
              {REMOTE_TOOLS.map(([name, does]) => (
                <tr key={name}><td className="hash">{name}</td><td>{does}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Streamable HTTP, no sign-in. Nothing is stored and requests are not logged. Add it as a custom connector in Grok, ChatGPT or Claude. It is also listed on <a className="text-link" href="https://glama.ai/mcp/connectors/com.nuluvium/mcp" target="_blank" rel="noreferrer">Glama</a>, which checks the endpoint and scores its tools, and on <a className="text-link" href="https://mcptry.com/servers/com.nuluvium/mcp" target="_blank" rel="noreferrer">mcptry</a>.</p>
      </DocSection>
    </DocsPage>
  );
}
