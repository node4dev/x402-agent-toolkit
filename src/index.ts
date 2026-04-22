#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { handleX402Request } from './tools/x402Request.js';
import { handleWalletBalance } from './tools/walletBalance.js';

const server = new McpServer({
  name: 'x402-agent-toolkit',
  version: '0.1.1',
});

function toTextResult<T>(fn: () => Promise<T>) {
  return async () => {
    try {
      const result = await fn();
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { content: [{ type: 'text' as const, text: `Error: ${message}` }], isError: true };
    }
  };
}

server.tool(
  'x402_request',
  'Make an HTTP request that automatically handles x402 v2 Payment Required challenges. ' +
    'On a 402 response, the tool signs an EIP-3009 transferWithAuthorization with the agent wallet ' +
    'and resubmits the request with a PAYMENT-SIGNATURE header. The facilitator (Coinbase CDP) ' +
    'verifies the signature and settles the transfer on-chain; the agent never broadcasts a tx itself. ' +
    'Returns the final response status, headers, body, and — if payment was made — a decoded settlement ' +
    'receipt with the on-chain tx hash. Use this as the sole entry point for calling any x402 v2 endpoint.',
  {
    url: z
      .string()
      .describe(
        'The full URL to request (e.g. https://sandbox.node4all.com/v1/coinbase/x402-test, ' +
          'or the public alias https://sandbox.node4all.com/v1/x402-test which 301-redirects).',
      ),
    network: z
      .enum(['base-sepolia', 'base-mainnet'])
      .describe(
        'Network the agent wallet is on and will sign payment authorizations for. ' +
          'Use `base-sepolia` against sandbox.node4all.com, `base-mainnet` against api.node4all.com.',
      ),
    method: z
      .enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
      .optional()
      .describe('HTTP method. Defaults to GET.'),
    headers: z
      .record(z.string(), z.string())
      .optional()
      .describe('Extra HTTP headers to send. Do not set PAYMENT-SIGNATURE yourself; the tool manages it.'),
    body: z
      .string()
      .optional()
      .describe('Request body for POST/PUT/PATCH. Set a Content-Type header if needed.'),
  },
  (args) => toTextResult(() => handleX402Request(args))(),
);

server.tool(
  'wallet_balance',
  'Check the ETH and USDC balance of the agent wallet on Base Sepolia or Base Mainnet. ' +
    'Use this before calling a paid x402 endpoint to confirm sufficient USDC for the quoted amount ' +
    '(gas is paid by the facilitator, not the agent, so a tiny ETH balance is not required).',
  {
    network: z
      .enum(['base-sepolia', 'base-mainnet'])
      .describe('Network to check balance on.'),
  },
  (args) => toTextResult(() => handleWalletBalance(args))(),
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('x402-agent-toolkit MCP server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
