#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { handleX402Request } from './tools/x402Request.js';
import { handleSendToken } from './tools/sendToken.js';
import { handleWalletBalance } from './tools/walletBalance.js';

const server = new McpServer({
  name: 'x402-agent-toolkit',
  version: '0.1.0',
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
  'Make an HTTP request and return the full response including status code, headers, and body. ' +
    '402 Payment Required responses are returned as data (not errors) so you can read the payment instructions. ' +
    'Use this to call x402 endpoints and any other HTTP APIs.',
  {
    url: z
      .string()
      .describe(
        'The full URL to request (e.g. https://sandbox.node4all.com/v1/x402-test?chain=base&network=sepolia)'
      ),
    method: z
      .enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
      .optional()
      .describe('HTTP method. Defaults to GET.'),
    headers: z
      .record(z.string(), z.string())
      .optional()
      .describe('HTTP headers as key-value pairs (e.g. {"Payment-Signature": "0xabc..."})'),
    body: z
      .string()
      .optional()
      .describe('Request body for POST/PUT/PATCH. Set Content-Type header if needed.'),
  },
  (args) => toTextResult(() => handleX402Request(args))()
);

server.tool(
  'send_token',
  'Send ETH or USDC from your wallet to a destination address on Base (Sepolia testnet or mainnet). ' +
    'Signs and broadcasts the transaction, waits for confirmation, returns tx hash and explorer URL. ' +
    'Use this to pay for x402 endpoints after receiving a 402 Payment Required challenge.',
  {
    to: z.string().describe('Destination wallet address (0x-prefixed, 42 characters)'),
    amount: z.string().describe('Amount to send as a decimal string (e.g. "0.001")'),
    token: z.enum(['ETH', 'USDC']).describe('Token to send: ETH (native) or USDC (ERC-20)'),
    network: z
      .enum(['base-sepolia', 'base-mainnet'])
      .describe('Network to send on. Use base-sepolia for testing.'),
  },
  (args) => toTextResult(() => handleSendToken(args))()
);

server.tool(
  'wallet_balance',
  'Check the ETH and USDC balance of your wallet on Base (Sepolia testnet or mainnet). ' +
    'Returns wallet address, ETH balance (for gas), and USDC balance. ' +
    'Use this before sending payments to confirm you have sufficient funds.',
  {
    network: z.enum(['base-sepolia', 'base-mainnet']).describe('Network to check balance on.'),
  },
  (args) => toTextResult(() => handleWalletBalance(args))()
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
