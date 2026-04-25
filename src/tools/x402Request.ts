import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { decodePaymentResponseHeader } from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm';
import { getSigner, getNetworkConfig } from '../wallet.js';
import { getMaxUsdcBaseUnits, type SupportedNetwork } from '../config.js';

const FETCH_TIMEOUT_MS = 60_000;
const MAX_TEXT_BYTES = 8192;
const MAX_BINARY_BYTES = 5 * 1024 * 1024; // 5MB cap before refusing to inline-base64

function isTextContentType(ct: string): boolean {
  const c = ct.toLowerCase();
  if (!c) return true;
  if (c.startsWith('text/')) return true;
  if (c.startsWith('application/json')) return true;
  if (c.startsWith('application/ld+json')) return true;
  if (c.startsWith('application/xml')) return true;
  if (c.startsWith('application/javascript')) return true;
  if (c.startsWith('application/x-www-form-urlencoded')) return true;
  return false;
}

interface MultipartField {
  filename?: string;
  content_type?: string;
  text?: string;
  base64?: string;
}

interface X402RequestInput {
  url: string;
  network: SupportedNetwork;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
  multipart_form?: Record<string, MultipartField>;
}

export async function handleX402Request(input: X402RequestInput) {
  const { url, network, method = 'GET', headers = {}, body, multipart_form } = input;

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

  // If multipart_form is set, drop any caller-supplied Content-Type so fetch can
  // pick the boundary itself.
  let outgoingHeaders = headers;
  if (multipart_form && Object.keys(multipart_form).length > 0) {
    outgoingHeaders = Object.fromEntries(
      Object.entries(headers).filter(([k]) => k.toLowerCase() !== 'content-type'),
    );
  }

  const fetchOptions: RequestInit = {
    method,
    headers: outgoingHeaders,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  };

  if (multipart_form && Object.keys(multipart_form).length > 0) {
    const fd = new FormData();
    for (const [name, field] of Object.entries(multipart_form)) {
      if (typeof field.base64 === 'string') {
        const bytes = Buffer.from(field.base64, 'base64');
        const blob = new Blob([bytes], {
          type: field.content_type ?? 'application/octet-stream',
        });
        fd.append(name, blob, field.filename ?? name);
      } else if (typeof field.text === 'string') {
        fd.append(name, field.text);
      } else {
        throw new Error(
          `multipart_form field "${name}" must define either "text" or "base64".`,
        );
      }
    }
    fetchOptions.body = fd;
  } else if (body && method !== 'GET' && method !== 'DELETE') {
    fetchOptions.body = body;
  }

  const response = await paidFetch(url, fetchOptions);

  const responseHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  const contentType = response.headers.get('content-type') || '';
  const buf = Buffer.from(await response.arrayBuffer());
  const bodyBytes = buf.length;

  let responseBody: unknown;
  let bodyFormat: 'json' | 'text' | 'base64';
  let truncated = false;

  if (isTextContentType(contentType)) {
    const rawText = buf.toString('utf-8');
    if (rawText.length > MAX_TEXT_BYTES) {
      responseBody = rawText.slice(0, MAX_TEXT_BYTES) + '... (truncated)';
      bodyFormat = 'text';
      truncated = true;
    } else if (contentType.toLowerCase().includes('json')) {
      try {
        responseBody = JSON.parse(rawText);
        bodyFormat = 'json';
      } catch {
        responseBody = rawText;
        bodyFormat = 'text';
      }
    } else {
      responseBody = rawText;
      bodyFormat = 'text';
    }
  } else if (bodyBytes > MAX_BINARY_BYTES) {
    // Binary body too large to safely inline; refuse rather than corrupt by truncating.
    responseBody =
      `Binary response of ${bodyBytes} bytes exceeds the ${MAX_BINARY_BYTES}-byte (` +
      `${(MAX_BINARY_BYTES / 1024 / 1024).toFixed(0)}MB) inline-transfer cap. Truncating ` +
      `would corrupt the payload, so the body is omitted. Call this endpoint with a ` +
      `streaming client (e.g. wrapFetchWithPayment from @x402/fetch) for larger payloads.`;
    bodyFormat = 'text';
    truncated = true;
  } else {
    // Binary body within cap — base64-encode the full payload so the agent can
    // decode it back to bytes (PDF, image, audio, etc.).
    responseBody = buf.toString('base64');
    bodyFormat = 'base64';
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
    body_format: bodyFormat,
    body_bytes: bodyBytes,
    truncated,
    payment_made: settlement !== null,
    settlement,
    network: networkConfig.label,
  };
}
