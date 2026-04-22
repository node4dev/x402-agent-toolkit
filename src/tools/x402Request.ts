import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { decodePaymentResponseHeader } from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm';
import { getSigner, getNetworkConfig } from '../wallet.js';
import { getMaxUsdcBaseUnits, type SupportedNetwork } from '../config.js';

const FETCH_TIMEOUT_MS = 60_000;
const MAX_BODY_BYTES = 8192;

interface X402RequestInput {
  url: string;
  network: SupportedNetwork;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
}

export async function handleX402Request(input: X402RequestInput) {
  const { url, network, method = 'GET', headers = {}, body } = input;

  const networkConfig = getNetworkConfig(network);
  const signer = getSigner(network);

  const client = new x402Client().register(
    networkConfig.caip2,
    new ExactEvmScheme(signer),
  );

  const cap = getMaxUsdcBaseUnits();
  if (cap !== null) {
    client.registerPolicy((_version, requirements) =>
      requirements.filter((r) => {
        try {
          const amountStr = (r as unknown as { amount?: string; maxAmountRequired?: string })
            .amount ??
            (r as unknown as { amount?: string; maxAmountRequired?: string }).maxAmountRequired;
          if (!amountStr) return false;
          return BigInt(amountStr) <= cap;
        } catch {
          return false;
        }
      }),
    );
  }

  const paidFetch = wrapFetchWithPayment(fetch, client);

  const fetchOptions: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  };
  if (body && method !== 'GET' && method !== 'DELETE') {
    fetchOptions.body = body;
  }

  const response = await paidFetch(url, fetchOptions);

  const responseHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  const contentType = response.headers.get('content-type') || '';
  const rawText = await response.text();
  const truncated = rawText.length > MAX_BODY_BYTES;

  let responseBody: unknown;
  if (!truncated && contentType.includes('application/json')) {
    try {
      responseBody = JSON.parse(rawText);
    } catch {
      responseBody = rawText;
    }
  } else {
    responseBody = truncated
      ? rawText.slice(0, MAX_BODY_BYTES) + '... (truncated)'
      : rawText;
  }

  let settlement: unknown = null;
  const paymentResponseHeader =
    response.headers.get('payment-response') ||
    response.headers.get('x-payment-response');
  if (paymentResponseHeader) {
    try {
      settlement = decodePaymentResponseHeader(paymentResponseHeader);
    } catch {
      settlement = { error: 'Could not decode PAYMENT-RESPONSE header', raw: paymentResponseHeader };
    }
  }

  return {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
    body: responseBody,
    payment_made: settlement !== null,
    settlement,
    network: networkConfig.label,
  };
}
