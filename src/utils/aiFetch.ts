const TRANSIENT_FETCH_ERROR_RE =
  /failed to fetch|networkerror|load failed|network request failed|err_network|econnreset/i;

export function isTransientNetworkError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") {
    return false;
  }
  const message = err instanceof Error ? err.message : String(err);
  return TRANSIENT_FETCH_ERROR_RE.test(message);
}

export function formatClientAiError(err: unknown, fallbackMessage: string): string {
  if (err instanceof DOMException && err.name === "AbortError") {
    return "";
  }
  const message = err instanceof Error ? err.message : String(err);
  if (TRANSIENT_FETCH_ERROR_RE.test(message)) {
    return "Connection was interrupted before the AI finished responding. Please tap Retry.";
  }
  return message || fallbackMessage;
}

export async function fetchWithNetworkRetry(
  input: RequestInfo | URL,
  init: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (init.signal?.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }
    try {
      const response = await fetch(input, init);
      if ((response.status === 502 || response.status === 503 || response.status === 504) && attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
        continue;
      }
      return response;
    } catch (err) {
      lastErr = err;
      if (!isTransientNetworkError(err) || attempt >= maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastErr;
}
