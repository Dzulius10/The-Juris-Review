const QUOTA_EVENT_NAME = "tjr:quota-changed";

export function subscribeAiQuotaChange(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener(QUOTA_EVENT_NAME, handler);
  return () => {
    window.removeEventListener(QUOTA_EVENT_NAME, handler);
  };
}

export function getAiQuotaStatus(): {
  count: number;
  used: number;
  limit: number;
  remaining: number;
  isExceeded: boolean;
} {
  return {
    count: 0,
    used: 0,
    limit: 999999,
    remaining: 999999,
    isExceeded: false,
  };
}

export function incrementAiQuota(): boolean {
  return true;
}
