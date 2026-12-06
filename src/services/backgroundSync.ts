/**
 * Client-side Background Sync Service coordinating durable Firestore write queuing
 * and automatic retry via Service Worker messaging (`postMessage` + IndexedDB + SyncManager).
 */

export type SyncOperationType =
  | "updateUserAccountFields"
  | "saveUserNote"
  | "deleteUserNote"
  | "saveUserFlashcard"
  | "deleteUserFlashcard"
  | "saveUserCustomArticle"
  | "deleteUserCustomArticle"
  | "saveUserAiChat"
  | "deleteUserAiChat"
  | "createDiscussionThread"
  | "sendDiscussionReply"
  | "deleteDiscussionThread"
  | "deleteDiscussionMessage"
  | "sendPrivateReply"
  | "deletePrivateDiscussion"
  | "deletePrivateMessage"
  | "createChamberRoom"
  | "sendChamberReply"
  | "deleteChamberRoom"
  | "deleteChamberMessage"
  | "publishEssay"
  | "submitEssayForApproval"
  | "markEssaySharedPlatform"
  | "approveEssaySubmission"
  | "declineEssaySubmission"
  | "deleteEssaySubmission"
  | "deletePublishedEssay"
  | "createFounderNotice"
  | "updateFounderNotice"
  | "deleteFounderNotice"
  | "upsertRoleGrant"
  | "deleteRoleGrant";

export interface PendingSyncEntry {
  id: string;
  uid: string;
  operation: SyncOperationType;
  path: string;
  label: string;
  payload: Record<string, unknown>;
  dedupeKey?: string;
  mergeStrategy?: "user_patch" | "replace";
  createdAt: number;
  updatedAt?: number;
  attempts: number;
  lastAttemptAt?: number;
  nextRetryAt?: number;
  lastError?: string | null;
}

export interface BackgroundSyncStatus {
  pendingCount: number;
  items: PendingSyncEntry[];
  isSyncing: boolean;
  swReady: boolean;
  lastSyncedAt: number | null;
  lastSyncedCount: number;
  lastError: string | null;
}

export interface EnqueueWriteInput {
  id?: string;
  uid: string;
  operation: SyncOperationType;
  path: string;
  label: string;
  payload: Record<string, unknown>;
  dedupeKey?: string;
  mergeStrategy?: "user_patch" | "replace";
}

type SyncExecutor = (entry: PendingSyncEntry) => Promise<void>;
type SyncStatusListener = (status: BackgroundSyncStatus) => void;

const SYNC_DB_NAME = "tjr-firestore-sync-db";
const SYNC_DB_VERSION = 1;
const SYNC_STORE_NAME = "pendingWrites";

let bridgeInitialized = false;
let registeredExecutor: SyncExecutor | null = null;
let authUidResolver: (() => string | null) | null = null;
let activeFlushPromise: Promise<void> | null = null;
let sweepIntervalId: ReturnType<typeof setInterval> | null = null;

let currentStatus: BackgroundSyncStatus = {
  pendingCount: 0,
  items: [],
  isSyncing: false,
  swReady: false,
  lastSyncedAt: null,
  lastSyncedCount: 0,
  lastError: null,
};

const listeners = new Set<SyncStatusListener>();

function emitStatus(partial?: Partial<BackgroundSyncStatus>) {
  if (partial) {
    currentStatus = { ...currentStatus, ...partial };
  }
  for (const listener of listeners) {
    try {
      listener(currentStatus);
    } catch {
      // Isolate subscriber errors
    }
  }
}

export function getBackgroundSyncStatus(): BackgroundSyncStatus {
  return currentStatus;
}

export function subscribeBackgroundSyncStatus(
  listener: SyncStatusListener
): () => void {
  listeners.add(listener);
  listener(currentStatus);
  return () => {
    listeners.delete(listener);
  };
}

export function registerSyncRuntimeHandlers(options: {
  executor: SyncExecutor;
  getCurrentUid: () => string | null;
}) {
  registeredExecutor = options.executor;
  authUidResolver = options.getCurrentUid;
  initBackgroundSyncBridge();
}

export function isConnectivityOrTransientError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return true;
  }
  const msg = (
    err instanceof Error ? err.message : typeof err === "string" ? err : String(err)
  ).toLowerCase();

  return (
    msg.includes("client is offline") ||
    msg.includes("the client is offline") ||
    msg.includes("unavailable") ||
    msg.includes("deadline-exceeded") ||
    msg.includes("network-request-failed") ||
    msg.includes("failed to fetch") ||
    msg.includes("fetch failed") ||
    msg.includes("networkerror") ||
    msg.includes("network error") ||
    msg.includes("tjr_sync_offline") ||
    msg.includes("tjr_sync_timeout") ||
    msg.includes("connection") ||
    msg.includes("timed out") ||
    msg.includes("timeout")
  );
}

function isIdempotentAlreadyDoneError(
  operation: SyncOperationType,
  err: unknown
): boolean {
  const msg = (
    err instanceof Error ? err.message : String(err)
  ).toLowerCase();
  if (
    operation.startsWith("delete") &&
    (msg.includes("not-found") || msg.includes("no document to update"))
  ) {
    return true;
  }
  if (
    (operation === "sendDiscussionReply" ||
      operation === "sendPrivateReply" ||
      operation === "sendChamberReply" ||
      operation === "approveEssaySubmission" ||
      operation === "declineEssaySubmission") &&
    (msg.includes("not-found") || msg.includes("no document to update"))
  ) {
    return true;
  }
  if (
    (operation === "saveUserNote" ||
      operation === "saveUserCustomArticle" ||
      operation === "createDiscussionThread" ||
      operation === "createFounderNotice") &&
    msg.includes("already-exists")
  ) {
    return true;
  }
  return false;
}

function isPermanentRuleError(err: unknown): boolean {
  const msg = (
    err instanceof Error ? err.message : String(err)
  ).toLowerCase();
  return (
    msg.includes("permission-denied") ||
    msg.includes("missing or insufficient permissions") ||
    msg.includes("invalid-argument")
  );
}

// ---------- Fallback IndexedDB access (used only before SW finishes installing) ----------

function openLocalSyncDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(SYNC_DB_NAME, SYNC_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SYNC_STORE_NAME)) {
        const store = db.createObjectStore(SYNC_STORE_NAME, { keyPath: "id" });
        store.createIndex("uid", "uid", { unique: false });
        store.createIndex("createdAt", "createdAt", { unique: false });
        store.createIndex("dedupeKey", "dedupeKey", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

async function readFallbackQueue(): Promise<PendingSyncEntry[]> {
  try {
    const db = await openLocalSyncDb();
    return await new Promise<PendingSyncEntry[]>((resolve, reject) => {
      const tx = db.transaction(SYNC_STORE_NAME, "readonly");
      const req = tx.objectStore(SYNC_STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result)
          ? (req.result as PendingSyncEntry[])
          : [];
        rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return currentStatus.items;
  }
}

function mergeNumberMapMax(
  baseMap: Record<string, number> | undefined,
  incomingMap: Record<string, number> | undefined
): Record<string, number> {
  const merged: Record<string, number> = { ...(baseMap ?? {}) };
  if (incomingMap) {
    for (const [k, v] of Object.entries(incomingMap)) {
      merged[k] = Math.max(merged[k] ?? 0, Number(v) || 0);
    }
  }
  return merged;
}

async function enqueueFallbackIndexedDb(
  input: EnqueueWriteInput
): Promise<PendingSyncEntry> {
  const existing = await readFallbackQueue();
  let entry: PendingSyncEntry = {
    ...input,
    id:
      input.id ||
      `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    attempts: 0,
    nextRetryAt: 0,
    lastError: null,
  };

  const toDelete: string[] = [];
  if (entry.dedupeKey) {
    const matches = existing.filter(
      (item) => item.uid === entry.uid && item.dedupeKey === entry.dedupeKey
    );
    if (matches.length > 0) {
      const prev = matches[matches.length - 1];
      if (
        entry.mergeStrategy === "user_patch" &&
        prev.operation === "updateUserAccountFields" &&
        entry.operation === "updateUserAccountFields"
      ) {
        const prevPatch = (prev.payload?.patch ?? {}) as Record<string, unknown>;
        const nextPatch = (entry.payload?.patch ?? {}) as Record<string, unknown>;
        const mergedPatch: Record<string, unknown> = {
          ...prevPatch,
          ...nextPatch,
        };
        if (prevPatch.readingProgress || nextPatch.readingProgress) {
          mergedPatch.readingProgress = mergeNumberMapMax(
            prevPatch.readingProgress as Record<string, number> | undefined,
            nextPatch.readingProgress as Record<string, number> | undefined
          );
        }
        if (prevPatch.studySecondsByDate || nextPatch.studySecondsByDate) {
          mergedPatch.studySecondsByDate = mergeNumberMapMax(
            prevPatch.studySecondsByDate as Record<string, number> | undefined,
            nextPatch.studySecondsByDate as Record<string, number> | undefined
          );
        }
        if (
          typeof prevPatch.totalStudySeconds === "number" ||
          typeof nextPatch.totalStudySeconds === "number"
        ) {
          mergedPatch.totalStudySeconds = Math.max(
            Number(prevPatch.totalStudySeconds) || 0,
            Number(nextPatch.totalStudySeconds) || 0
          );
        }
        entry = {
          ...entry,
          id: prev.id,
          createdAt: prev.createdAt,
          payload: { uid: entry.uid, patch: mergedPatch },
        };
      } else {
        for (const m of matches) {
          toDelete.push(m.id);
        }
      }
    }
  }

  const db = await openLocalSyncDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SYNC_STORE_NAME, "readwrite");
    const store = tx.objectStore(SYNC_STORE_NAME);
    for (const oldId of toDelete) {
      if (oldId !== entry.id) store.delete(oldId);
    }
    store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const nextItems = await readFallbackQueue();
  emitStatus({
    items: nextItems,
    pendingCount: nextItems.length,
  });
  return entry;
}

async function rescheduleFallbackIndexedDb(
  id: string,
  errorMessage: string
): Promise<void> {
  if (!id) return;
  try {
    const existing = await readFallbackQueue();
    const target = existing.find((r) => r.id === id);
    if (!target) return;
    const attempts = (target.attempts || 0) + 1;
    const backoffMs = Math.min(
      60000,
      1500 * Math.pow(2, Math.min(attempts - 1, 5))
    );
    const updated: PendingSyncEntry = {
      ...target,
      attempts,
      lastAttemptAt: Date.now(),
      nextRetryAt: Date.now() + backoffMs,
      lastError: String(errorMessage || "Network unavailable").slice(0, 240),
    };
    const db = await openLocalSyncDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SYNC_STORE_NAME, "readwrite");
      tx.objectStore(SYNC_STORE_NAME).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const nextItems = await readFallbackQueue();
    emitStatus({
      items: nextItems,
      pendingCount: nextItems.length,
      lastError: updated.lastError ?? null,
    });
  } catch {
    // ignore fallback update failure
  }
}

// ---------- Service Worker Messaging ----------

async function resolveServiceWorkerTarget(): Promise<ServiceWorker | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  if (navigator.serviceWorker.controller) {
    return navigator.serviceWorker.controller;
  }
  try {
    const reg = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    return reg?.active ?? reg?.waiting ?? reg?.installing ?? null;
  } catch {
    return null;
  }
}

async function sendSwMessage<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
  timeoutMs = 2500
): Promise<T | null> {
  const sw = await resolveServiceWorkerTarget();
  if (!sw) return null;

  return new Promise<T | null>((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.onmessage = null;
      resolve(null);
    }, timeoutMs);

    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve((event.data ?? null) as T | null);
    };

    try {
      sw.postMessage(payload, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

function applySwStatusMessage(msg: Record<string, unknown>) {
  const items = Array.isArray(msg.items)
    ? (msg.items as PendingSyncEntry[])
    : currentStatus.items;
  emitStatus({
    items,
    pendingCount:
      typeof msg.pendingCount === "number" ? msg.pendingCount : items.length,
    isSyncing: Boolean(msg.isSyncing),
    swReady: true,
    lastSyncedAt:
      typeof msg.lastSyncedAt === "number"
        ? msg.lastSyncedAt
        : currentStatus.lastSyncedAt,
    lastError:
      typeof msg.lastError === "string" || msg.lastError === null
        ? (msg.lastError as string | null)
        : currentStatus.lastError,
  });
}

async function executeFlushBatch(
  flushId: string,
  items: PendingSyncEntry[],
  _reason: string
): Promise<void> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    const executor = registeredExecutor;
    if (!executor || items.length === 0) {
      await sendSwMessage({ type: "TJR_SYNC_FLUSH_DONE", flushId });
      return;
    }

    const activeUid = authUidResolver ? authUidResolver() : null;
    const ackedIds: string[] = [];
    let transientFailure = false;

    emitStatus({ isSyncing: true });

    try {
      for (const item of items) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          break;
        }
        // Purge corrupt legacy empty-uid entries or non-essential share-metric writes
        if (!item.uid || item.operation === "markEssaySharedPlatform") {
          ackedIds.push(item.id);
          continue;
        }
        if (!activeUid || item.uid !== activeUid) {
          continue;
        }

        let itemTimeoutId: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            executor(item),
            new Promise<never>((_, reject) => {
              itemTimeoutId = setTimeout(
                () => reject(new Error("TJR_SYNC_TIMEOUT")),
                18000
              );
            }),
          ]);
          ackedIds.push(item.id);
        } catch (err) {
          if (isIdempotentAlreadyDoneError(item.operation, err)) {
            ackedIds.push(item.id);
          } else if (isPermanentRuleError(err)) {
            ackedIds.push(item.id);
            emitStatus({
              lastError:
                err instanceof Error
                  ? err.message
                  : "Permission or validation error prevented sync.",
            });
          } else {
            transientFailure = true;
            const errMsg =
              err instanceof Error ? err.message : "Network unavailable";
            const swAck = await sendSwMessage({
              type: "TJR_SYNC_RESCHEDULE",
              id: item.id,
              error: errMsg,
            });
            if (!swAck) {
              await rescheduleFallbackIndexedDb(item.id, errMsg);
            }
          }
        } finally {
          if (itemTimeoutId !== undefined) {
            clearTimeout(itemTimeoutId);
          }
        }
      }

      if (ackedIds.length > 0) {
        const ackReply = await sendSwMessage({
          type: "TJR_SYNC_ACK",
          ids: ackedIds,
        });
        if (!ackReply) {
          // Clean up fallback IndexedDB directly if SW didn't respond
          try {
            const db = await openLocalSyncDb();
            await new Promise<void>((resolve) => {
              const tx = db.transaction(SYNC_STORE_NAME, "readwrite");
              const store = tx.objectStore(SYNC_STORE_NAME);
              for (const id of ackedIds) store.delete(id);
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            });
            const remaining = await readFallbackQueue();
            emitStatus({
              items: remaining,
              pendingCount: remaining.length,
              lastSyncedAt: Date.now(),
              lastSyncedCount: ackedIds.length,
            });
          } catch {
            // ignore
          }
        } else {
          emitStatus({
            lastSyncedAt: Date.now(),
            lastSyncedCount: ackedIds.length,
            ...(transientFailure ? {} : { lastError: null }),
          });
        }
      }
    } finally {
      await sendSwMessage({ type: "TJR_SYNC_FLUSH_DONE", flushId });
      emitStatus({ isSyncing: false });
      activeFlushPromise = null;
    }
  })();

  return activeFlushPromise;
}

export async function refreshSyncStatus(): Promise<BackgroundSyncStatus> {
  const res = await sendSwMessage<Record<string, unknown>>({
    type: "TJR_SYNC_GET_STATUS",
  });
  if (res) {
    applySwStatusMessage(res);
    return currentStatus;
  }
  const fallbackItems = await readFallbackQueue();
  emitStatus({
    items: fallbackItems,
    pendingCount: fallbackItems.length,
    swReady: false,
  });
  return currentStatus;
}

export async function enqueuePendingWrite(
  entry: EnqueueWriteInput
): Promise<PendingSyncEntry> {
  if (!entry.uid || !entry.uid.trim()) {
    throw new Error("Please sign in before saving cloud changes.");
  }
  initBackgroundSyncBridge();
  const res = await sendSwMessage<{ ok?: boolean; entry?: PendingSyncEntry }>({
    type: "TJR_SYNC_ENQUEUE",
    entry,
  });
  if (res?.ok && res.entry) {
    await refreshSyncStatus();
    return res.entry;
  }
  // Fallback store while SW is still activating; SW shares the exact same IndexedDB!
  return enqueueFallbackIndexedDb(entry);
}

export async function triggerBackgroundSync(
  reason = "manual",
  force = true,
  uid?: string | null
): Promise<void> {
  initBackgroundSyncBridge();
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return;
  }

  const swReply = await sendSwMessage<{
    ok?: boolean;
    skipped?: boolean;
    deferred?: boolean;
  }>({
    type: "TJR_SYNC_TRIGGER",
    reason,
    force,
    uid: uid ?? (authUidResolver ? authUidResolver() : null),
  });

  if (swReply?.ok) {
    return;
  }

  // Direct client flush fallback if SW isn't controlling yet
  const items = await readFallbackQueue();
  const now = Date.now();
  const due = items.filter(
    (item) => force || !item.nextRetryAt || item.nextRetryAt <= now
  );
  if (due.length > 0) {
    await executeFlushBatch(`local-${Date.now()}`, due, reason);
  }
}

export async function removeQueuedWrite(id: string): Promise<void> {
  const res = await sendSwMessage({ type: "TJR_SYNC_REMOVE", id });
  if (!res) {
    try {
      const db = await openLocalSyncDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(SYNC_STORE_NAME, "readwrite");
        tx.objectStore(SYNC_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }
  await refreshSyncStatus();
}

export async function clearQueuedWrites(uid?: string | null): Promise<void> {
  const res = await sendSwMessage({
    type: "TJR_SYNC_CLEAR",
    uid: uid ?? null,
  });
  if (!res) {
    try {
      const db = await openLocalSyncDb();
      const rows = await readFallbackQueue();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(SYNC_STORE_NAME, "readwrite");
        const store = tx.objectStore(SYNC_STORE_NAME);
        if (!uid) {
          store.clear();
        } else {
          for (const row of rows) {
            if (row.uid === uid) store.delete(row.id);
          }
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }
  await refreshSyncStatus();
}

/**
 * Wraps a Firestore write with offline + transient-failure Service Worker queueing.
 * Returns `optimisticResult` cleanly when queued so the UI stays responsive offline.
 */
export async function executeFirestoreWriteWithSync<T>(
  descriptor: EnqueueWriteInput & { timeoutMs?: number },
  executor: () => Promise<T>,
  optimisticResult: T,
  onNonConnectivityError: (err: unknown) => never
): Promise<T> {
  const { timeoutMs = 18000, ...queueInput } = descriptor;

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await enqueuePendingWrite(queueInput);
    return optimisticResult;
  }

  let onOfflineHandler: (() => void) | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  try {
    const guardPromise = new Promise<never>((_, reject) => {
      onOfflineHandler = () => reject(new Error("TJR_SYNC_OFFLINE"));
      if (typeof window !== "undefined") {
        window.addEventListener("offline", onOfflineHandler, { once: true });
      }
      timerId = setTimeout(
        () => reject(new Error("TJR_SYNC_TIMEOUT")),
        timeoutMs
      );
    });

    const result = await Promise.race<T>([executor(), guardPromise]);
    return result;
  } catch (err) {
    if (isConnectivityOrTransientError(err)) {
      await enqueuePendingWrite(queueInput);
      return optimisticResult;
    }
    return onNonConnectivityError(err);
  } finally {
    if (onOfflineHandler && typeof window !== "undefined") {
      window.removeEventListener("offline", onOfflineHandler);
    }
    if (timerId) clearTimeout(timerId);
  }
}

export function initBackgroundSyncBridge(): void {
  if (typeof window === "undefined" || bridgeInitialized) return;
  bridgeInitialized = true;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event) => {
      const data = event.data as Record<string, unknown> | undefined;
      if (!data || typeof data !== "object") return;

      if (data.type === "TJR_SYNC_STATUS") {
        applySwStatusMessage(data);
      } else if (data.type === "TJR_SYNC_FLUSH_REQUEST") {
        const flushId = String(data.flushId || `flush-${Date.now()}`);
        const items = Array.isArray(data.items)
          ? (data.items as PendingSyncEntry[])
          : [];
        const reason = String(data.reason || "sw-request");
        void executeFlushBatch(flushId, items, reason);
      }
    });

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      void refreshSyncStatus().then((status) => {
        if (status.pendingCount > 0 && navigator.onLine) {
          void triggerBackgroundSync("sw-controller-claimed", true);
        }
      });
    });
  }

  window.addEventListener("online", () => {
    void triggerBackgroundSync("connection-restored", true);
  });

  document.addEventListener("visibilitychange", () => {
    if (
      !document.hidden &&
      navigator.onLine &&
      currentStatus.pendingCount > 0
    ) {
      void triggerBackgroundSync("tab-visible", false);
    }
  });

  if (!sweepIntervalId) {
    sweepIntervalId = setInterval(() => {
      if (
        typeof navigator !== "undefined" &&
        navigator.onLine &&
        currentStatus.pendingCount > 0 &&
        !currentStatus.isSyncing
      ) {
        void triggerBackgroundSync("periodic-retry", false);
      }
    }, 10000);
  }

  void refreshSyncStatus().then((status) => {
    if (status.pendingCount > 0 && navigator.onLine) {
      void triggerBackgroundSync("boot-resume", true);
    }
  });
}
