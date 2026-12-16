export interface FetchRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  init?: RequestInit;
}

export class HttpRequestError extends Error {
  status: number;
  retryable: boolean;

  constructor(message: string, status: number, retryable: boolean) {
    super(message);
    this.name = "HttpRequestError";
    this.status = status;
    this.retryable = retryable;
  }
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 30_000);
  }
  const timestamp = Date.parse(headerValue);
  if (!Number.isNaN(timestamp)) {
    return Math.min(Math.max(0, timestamp - Date.now()), 30_000);
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
  url: string,
  options: FetchRetryOptions = {},
): Promise<Response> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const timeoutMs = options.timeoutMs ?? 12_000;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options.init,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.ok) {
        return response;
      }

      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === maxRetries) {
        throw new HttpRequestError(
          `HTTP ${response.status} (${response.statusText || "request failed"})`,
          response.status,
          retryable,
        );
      }

      const retryAfter = parseRetryAfterMs(response.headers.get("retry-after"));
      const backoff = baseDelayMs * 2 ** attempt + Math.floor(Math.random() * 150);
      await sleep(retryAfter ?? backoff);
    } catch (error) {
      if (error instanceof HttpRequestError && !error.retryable) {
        throw error;
      }
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === maxRetries) {
        throw lastError;
      }
      const backoff = baseDelayMs * 2 ** attempt + Math.floor(Math.random() * 150);
      await sleep(backoff);
    }
  }

  throw lastError ?? new Error("Request failed after retries");
}
