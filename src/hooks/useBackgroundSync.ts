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
    if (!uid) return [];
    return rawStatus.items.filter((item) => item.uid === uid);
  }, [rawStatus.items, uid]);

  return {
    items: scopedItems,
    pendingCount: scopedItems.length,
    isSyncing: Boolean(uid) && rawStatus.isSyncing,
    swReady: rawStatus.swReady,
    lastSyncedAt: rawStatus.lastSyncedAt,
    lastSyncedCount: rawStatus.lastSyncedCount,
    lastError: rawStatus.lastError,
    retryNow: () => (uid ? triggerBackgroundSync("manual-retry", true, uid) : Promise.resolve()),
    removeItem: (id: string) => removeQueuedWrite(id),
    clearAll: () => (uid ? clearQueuedWrites(uid) : Promise.resolve()),
  };
}
