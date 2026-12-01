import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react";
import { useBackgroundSync } from "../hooks/useBackgroundSync";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

interface OfflineIndicatorProps {
  uid?: string | null;
}

export function OfflineIndicator({ uid }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();
  const {
    items,
    pendingCount,
    isSyncing,
    lastSyncedAt,
    lastSyncedCount,
    retryNow,
    removeItem,
  } = useBackgroundSync(uid);

  const [expanded, setExpanded] = useState(false);
  const [recentSyncBanner, setRecentSyncBanner] = useState<number | null>(null);
  const prevSyncedAtRef = useRef<number | null>(lastSyncedAt);

  useEffect(() => {
    if (
      lastSyncedAt &&
      lastSyncedAt !== prevSyncedAtRef.current &&
      pendingCount === 0 &&
      lastSyncedCount > 0
    ) {
      prevSyncedAtRef.current = lastSyncedAt;
      setRecentSyncBanner(lastSyncedCount);
      setExpanded(false);
      const timer = setTimeout(() => setRecentSyncBanner(null), 3500);
      return () => clearTimeout(timer);
    }
    prevSyncedAtRef.current = lastSyncedAt;
  }, [lastSyncedAt, lastSyncedCount, pendingCount]);

  if (isOnline && pendingCount === 0 && !isSyncing && !recentSyncBanner) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 max-w-[calc(100vw-2rem)] sm:max-w-sm print:hidden"
    >
      {expanded && pendingCount > 0 && (
        <div className="mb-2 rounded-2xl border border-neutral-800 bg-neutral-950/95 backdrop-blur-md p-3.5 shadow-2xl space-y-2.5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-neutral-400">
                PENDING CLOUD WRITES
              </p>
              <p className="text-xs text-neutral-300 mt-0.5">
                {isOnline
                  ? "Queued updates are ready to retry."
                  : "Saved locally; will retry automatically when online."}
              </p>
            </div>
            {isOnline && (
              <button
                type="button"
                onClick={() => void retryNow()}
                disabled={isSyncing}
                className="px-3 min-h-[34px] rounded-full bg-white text-black text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-neutral-200 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3 h-3 shrink-0 ${isSyncing ? "animate-spin" : ""}`}
                />
                <span>Retry Now</span>
              </button>
            )}
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-neutral-800/90 bg-black px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-white truncate">{item.label}</p>
                  <p className="text-[10px] font-mono text-neutral-500 truncate tabular-nums">
                    {item.attempts > 0
                      ? `${item.attempts} ${item.attempts === 1 ? "retry" : "retries"}`
                      : "Queued"}
                    {item.lastError ? ` · ${item.lastError}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void removeItem(item.id)}
                  aria-label={`Discard queued update: ${item.label}`}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-white cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-2xl border border-neutral-800 bg-neutral-950/95 backdrop-blur-md px-3.5 min-h-[40px] py-1.5 text-xs font-medium text-white shadow-xl">
        {!isOnline ? (
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-neutral-300" />
        ) : isSyncing ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-white" />
        ) : pendingCount > 0 ? (
          <RefreshCw className="w-3.5 h-3.5 shrink-0 text-neutral-300" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-white" />
        )}

        <span className="truncate tabular-nums">
          {!isOnline
            ? pendingCount > 0
              ? `Offline · ${pendingCount} queued to sync`
              : "Offline Mode — Cached readings available"
            : isSyncing
              ? `Syncing ${pendingCount} pending ${
                  pendingCount === 1 ? "write" : "writes"
                }...`
              : pendingCount > 0
                ? `${pendingCount} pending ${
                    pendingCount === 1 ? "write" : "writes"
                  } waiting`
                : `Synced ${recentSyncBanner} pending ${
                    recentSyncBanner === 1 ? "update" : "updates"
                  }`}
        </span>

        {pendingCount > 0 && (
          <div className="flex items-center gap-1 shrink-0">
            {isOnline && !isSyncing && (
              <button
                type="button"
                onClick={() => void retryNow()}
                className="px-2.5 min-h-[28px] rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={
                expanded ? "Collapse pending writes" : "Inspect pending writes"
              }
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white cursor-pointer shrink-0"
            >
              {expanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
