#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { handleX402Request } from './tools/x402Request.js';
import { handleWalletBalance } from './tools/walletBalance.js';
import { handleX402Quote } from './tools/x402Quote.js';

const server = new McpServer({
  name: 'x402-agent-toolkit',
  version: '0.1.4',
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
    'and resubmits the request with a PAYMENT-SIGNATURE header. The configured x402 facilitator ' +
    'verifies the signature and settles the transfer on-chain; the agent never broadcasts a tx itself. ' +
    'Returns the final response status, headers, body (text/JSON inline; binary content like PDFs, ' +
    'images, or audio is base64-encoded and the `body_format` field tells you which it is), and — ' +
    'if payment was made — a decoded settlement receipt with the on-chain tx hash. Use this as the ' +
    'sole entry point for calling any x402 v2 endpoint.',
  {
    url: z
      .string()
      .describe(
        'The full URL to request (e.g. https://sandbox.node4all.com/v1/x402-test, ' +
          'https://sandbox.node4all.com/v1/md2pdf, or https://sandbox.node4all.com/v1/pdf2md).',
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
      .describe(
        'Text request body for POST/PUT/PATCH (e.g. JSON). Set Content-Type via `headers`. ' +
          'For binary/file uploads, use `multipart_form` instead.',
      ),
    multipart_form: z
      .record(
        z.string(),
        z.object({
          filename: z.string().optional().describe('Filename for file fields (e.g. "doc.pdf").'),
          content_type: z
            .string()
            .optional()
            .describe('MIME type of a file field (e.g. "application/pdf"). Defaults to application/octet-stream.'),
          text: z.string().optional().describe('Plain text value for non-file fields.'),
          base64: z
            .string()
            .optional()
            .describe('Base64-encoded bytes of a file field. Use together with filename + content_type.'),
        }),
      )
      .optional()
      .describe(
        'Send a multipart/form-data request. Keys are field names. Use either `text` ' +
          '(non-file value) or `base64` + `filename` + `content_type` (file upload). The tool ' +
          'computes the boundary and sets the right Content-Type. Mutually exclusive with `body`.',
      ),
  },
  (args) => toTextResult(() => handleX402Request(args))(),
);

server.tool(
  'x402_quote',
  'Probe an x402 v2 endpoint and return its price quote without paying. Sends an ' +
    'unauthenticated request, decodes the resulting PAYMENT-REQUIRED challenge header, ' +
    'and returns the structured `accepts[]` (price, asset, network, payTo, scheme). ' +
    'Use this for budget-aware planning before calling `x402_request` — for example, ' +
    'to confirm an endpoint costs what you expect, or to compare prices across providers. ' +
    'Returns `payment_required: false` if the endpoint is not gated by x402.',
  {
    url: z
      .string()
      .describe(
        'The full URL to probe (e.g. https://sandbox.node4all.com/v1/md2pdf or ' +
          'https://api.node4all.com/v1/x402-test).',
      ),
    network: z
      .enum(['base-sepolia', 'base-mainnet'])
      .describe(
        'Network the agent wallet is on. Used only to label the response — the probe ' +
          'itself never signs or pays, so the wallet is not touched.',
      ),
    method: z
      .enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
      .optional()
      .describe('HTTP method. Defaults to GET. Some endpoints only 402 on the right method.'),
    headers: z
      .record(z.string(), z.string())
      .optional()
      .describe('Extra HTTP headers to send with the probe.'),
    body: z
      .string()
      .optional()
      .describe(
        'Request body for POST/PUT/PATCH. Most x402 v2 servers 402 before reading the ' +
          'body, so this is rarely needed; include only if the server gates by content.',
      ),
  },
  (args) => toTextResult(() => handleX402Quote(args))(),
);

server.tool(
  'wallet_balance',
  'Check the ETH and USDC balance of the agent wallet on Base Sepolia or Base Mainnet. ' +
    'Use this before calling a paid x402 endpoint to confirm sufficient USDC for the quoted amount ' +
    '(gas is paid by the x402 facilitator, not the agent, so a tiny ETH balance is not required).',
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
