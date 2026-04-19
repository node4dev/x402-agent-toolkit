const FETCH_TIMEOUT_MS = 30_000;
const MAX_BODY_BYTES = 8192;

interface X402RequestInput {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
}

export async function handleX402Request(input: X402RequestInput) {
  const { url, method = 'GET', headers = {}, body } = input;

  const fetchOptions: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  };

  if (body && method !== 'GET' && method !== 'DELETE') {
    fetchOptions.body = body;
  }

  const response = await fetch(url, fetchOptions);

  const responseHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  const truncated = text.length > MAX_BODY_BYTES;

  let responseBody: unknown;
  if (!truncated && contentType.includes('application/json')) {
    try {
      responseBody = JSON.parse(text);
    } catch {
      responseBody = text;
    }
  } else {
    responseBody = truncated ? text.slice(0, MAX_BODY_BYTES) + '... (truncated)' : text;
  }

  return {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
    body: responseBody,
  };
}
