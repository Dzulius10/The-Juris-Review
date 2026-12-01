export const ONLINE_HEARTBEAT_WINDOW_MS = 120_000;

export function isUserCurrentlyOnline(
  isOnline?: boolean,
  lastSeenAtMs?: number,
  nowMs = Date.now()
): boolean {
  if (!isOnline) return false;
  if (!lastSeenAtMs || !Number.isFinite(lastSeenAtMs)) return true;
  return nowMs - lastSeenAtMs < ONLINE_HEARTBEAT_WINDOW_MS;
}

export function formatLastSeenLabel(
  isOnline?: boolean,
  lastSeenAtMs?: number,
  nowMs = Date.now()
): string {
  if (isUserCurrentlyOnline(isOnline, lastSeenAtMs, nowMs)) {
    return "Online";
  }
  if (!lastSeenAtMs || !Number.isFinite(lastSeenAtMs) || lastSeenAtMs <= 0) {
    return "Offline";
  }
  const diffMs = Math.max(0, nowMs - lastSeenAtMs);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) {
    return "Last seen just now";
  }
  if (diffMin < 60) {
    return `Last seen ${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `Last seen ${diffHours}h ago`;
  }
  const date = new Date(lastSeenAtMs);
  const datePart = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const timePart = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Last seen ${datePart}, ${timePart}`;
}
