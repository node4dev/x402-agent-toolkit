import { getNetworkConfig } from '../wallet.js';
import type { SupportedNetwork } from '../config.js';

const FETCH_TIMEOUT_MS = 30_000;
const MAX_BODY_BYTES = 4096;

interface X402QuoteInput {
  url: string;
  network: SupportedNetwork;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
}

/**
 * Probe an x402 v2 endpoint without paying. Sends an unauthenticated request,
 * decodes the resulting PAYMENT-REQUIRED challenge, and returns the structured
 * accepts[] options (price, asset, network, payTo, scheme, …) so an agent can
 * decide whether to call x402_request next.
 */
export async function handleX402Quote(input: X402QuoteInput) {
  const { url, network, method = 'GET', headers = {}, body } = input;
  const networkConfig = getNetworkConfig(network);

  const fetchOptions: RequestInit = {
    method,
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  };
  if (body && method !== 'GET' && method !== 'DELETE') {
    fetchOptions.body = body;
  }

  const response = await fetch(url, fetchOptions);

  const paymentRequiredHeader =
    response.headers.get('payment-required') ??
    response.headers.get('x-payment-required');

  // Endpoint not gated, or the unauthenticated request was accepted on the merits.
  if (response.status !== 402) {
    const peek = await response
      .text()
      .then((t) => (t.length > MAX_BODY_BYTES ? t.slice(0, MAX_BODY_BYTES) + '… (truncated)' : t))
      .catch(() => '');
    return {
      status: response.status,
      payment_required: false,
      url: response.url,
      network: networkConfig.label,
      message:
        'Endpoint did not return 402. It is either free, gated by a different scheme, or the request bypassed the gate (e.g. a redirect to a non-x402 path).',
      body_preview: peek,
    };
  }

  if (!paymentRequiredHeader) {
    return {
      status: 402,
      payment_required: true,
      url: response.url,
      network: networkConfig.label,
      message:
        'Got HTTP 402 but no PAYMENT-REQUIRED header was set — server is misconfigured for x402 v2.',
    };
  }

  let decoded: unknown;
  try {
    const decodedJson = Buffer.from(paymentRequiredHeader, 'base64').toString('utf-8');
    decoded = JSON.parse(decodedJson);
  } catch (err) {
    return {
      status: 402,
      payment_required: true,
      url: response.url,
      network: networkConfig.label,
      message: 'Could not decode PAYMENT-REQUIRED header (expected base64-encoded JSON).',
      raw_header: paymentRequiredHeader,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  return {
    status: 402,
    payment_required: true,
    url: response.url,
    network: networkConfig.label,
    payment_required_decoded: decoded,
  };
}
