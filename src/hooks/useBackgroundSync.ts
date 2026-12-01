import { useEffect, useMemo, useState } from "react";
import {
  BackgroundSyncStatus,
  clearQueuedWrites,
  getBackgroundSyncStatus,
  initBackgroundSyncBridge,
  removeQueuedWrite,
  subscribeBackgroundSyncStatus,
  triggerBackgroundSync,
} from "../services/backgroundSync";

export function useBackgroundSync(uid?: string | null) {
  const [rawStatus, setRawStatus] = useState<BackgroundSyncStatus>(() =>
    getBackgroundSyncStatus()
  );

  useEffect(() => {
    initBackgroundSyncBridge();
    return subscribeBackgroundSyncStatus(setRawStatus);
  }, []);

  const scopedItems = useMemo(() => {
    if (!uid) return rawStatus.items;
    return rawStatus.items.filter((item) => !item.uid || item.uid === uid);
  }, [rawStatus.items, uid]);

  return {
    items: scopedItems,
    pendingCount: scopedItems.length,
    isSyncing: rawStatus.isSyncing,
    swReady: rawStatus.swReady,
    lastSyncedAt: rawStatus.lastSyncedAt,
    lastSyncedCount: rawStatus.lastSyncedCount,
    lastError: rawStatus.lastError,
    retryNow: () => triggerBackgroundSync("manual-retry", true, uid),
    removeItem: (id: string) => removeQueuedWrite(id),
    clearAll: () => clearQueuedWrites(uid),
  };
}
