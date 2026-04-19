# @node4all/x402-agent-toolkit

MCP server that gives AI agents wallet tools for [x402](https://x402.org) payment flows on Base.

Connect it to **Claude Desktop** and the agent can autonomously detect a 402 Payment Required challenge, send USDC on-chain, and verify the transaction — no hardcoded logic required.

## Tools

| Tool | Purpose |
|------|---------|
| `x402_request` | HTTP client that returns 402 responses as data (not errors) so the agent can read payment instructions |
| `send_token` | Sign and broadcast ETH or USDC transfers on Base (Sepolia or mainnet) |
| `wallet_balance` | Check ETH and USDC balances on Base |

## Quick start

### 1. Prepare a dedicated wallet

Generate a fresh key — never reuse a personal wallet:

```bash
node -e "console.log(require('ethers').Wallet.createRandom().privateKey)"
```

Fund it for testnet:
- ETH (gas): [Alchemy faucet](https://www.alchemy.com/faucets/base-sepolia)
- USDC: [Circle faucet](https://faucet.circle.com/)

### 2. Add to Claude Desktop

Edit `claude_desktop_config.json`:

- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "x402-agent-toolkit": {
      "command": "npx",
      "args": ["-y", "@node4all/x402-agent-toolkit"],
      "env": {
        "PRIVATE_KEY": "0x_YOUR_PRIVATE_KEY",
        "MAX_USDC_PER_TX": "1",
        "MAX_ETH_PER_TX": "0.001"
      }
    }
  }
}
```

Restart Claude Desktop — the three tools will appear.

### 3. Try it

Ask Claude:

> Check my wallet balance on base-sepolia, then call `https://sandbox.node4all.com/v1/x402-test?chain=base&network=sepolia` — handle the full x402 payment flow autonomously.

Claude will:
1. Call `wallet_balance` to check funds
2. Call `x402_request` — get a 402 with payment instructions
3. Call `send_token` — send 0.001 USDC to the destination
4. Call `x402_request` again with the tx hash as `Payment-Signature` — get 200 + the response

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PRIVATE_KEY` | yes | Agent wallet private key (0x-prefixed, 64 hex chars) |
| `MAX_USDC_PER_TX` | no | Per-tx USDC cap, decimal string (e.g. `"1"`). Strongly recommended on mainnet. |
| `MAX_ETH_PER_TX` | no | Per-tx ETH cap, decimal string (e.g. `"0.001"`). Strongly recommended on mainnet. |

When a cap is set, `send_token` rejects requests that exceed it — a safety net against a hallucinating or jailbroken agent.

## Networks

| Network | Chain ID | USDC contract |
|---------|----------|---------------|
| `base-sepolia` | 84532 | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` |
| `base-mainnet` | 8453 | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |

## Security

- Private key stays on your machine — read from env vars, never transmitted.
- Use a **dedicated** agent wallet. Never your personal wallet.
- On **mainnet**, always set `MAX_USDC_PER_TX` and `MAX_ETH_PER_TX`.
- Keep the balance small. Monitor via the block explorer.

## Development

```bash
git clone https://github.com/node4dev/x402-agent-toolkit.git
cd x402-agent-toolkit
npm install
npm run build
```

Run from source via Claude Desktop:

```json
{
  "mcpServers": {
    "x402-agent-toolkit": {
      "command": "npx",
      "args": ["tsx", "src/index.ts"],
      "cwd": "/absolute/path/to/x402-agent-toolkit",
      "env": { "PRIVATE_KEY": "0x_YOUR_KEY" }
    }
  }
}
```

On Windows, escape backslashes in `cwd`: `"C:\\path\\to\\x402-agent-toolkit"`.

## Requirements

- Node.js >= 20

## Links

- [node4all.com](https://node4all.com) — x402 documentation & sandbox
- [x402 fundamentals](https://node4all.com/blog/x402-fundamentals)
- [Sandbox API docs](https://sandbox.node4all.com/docs)
- [GitHub](https://github.com/node4dev/x402-agent-toolkit)

## License

MIT
