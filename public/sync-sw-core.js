/* eslint-disable no-restricted-globals */
/**
 * TJR Background Sync Service Worker Core
 * Owns the durable IndexedDB queue for pending Firestore writes and
 * coordinates automatic retries with window clients via postMessage
 * and Background Sync ('tjr-firestore-sync').
 */

const TJR_SYNC_DB_NAME = "tjr-firestore-sync-db";
const TJR_SYNC_DB_VERSION = 1;
const TJR_SYNC_STORE_NAME = "pendingWrites";
const TJR_SYNC_TAG = "tjr-firestore-sync";

let tjrSyncDbPromise = null;
let tjrSyncInProgress = false;
let tjrLastSyncedAt = null;
let tjrLastSyncError = null;
let tjrPendingSyncResolvers = new Map();

function openSyncDb() {
  if (tjrSyncDbPromise) return tjrSyncDbPromise;
  tjrSyncDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const request = indexedDB.open(TJR_SYNC_DB_NAME, TJR_SYNC_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TJR_SYNC_STORE_NAME)) {
        const store = db.createObjectStore(TJR_SYNC_STORE_NAME, {
          keyPath: "id",
        });
        store.createIndex("uid", "uid", { unique: false });
        store.createIndex("createdAt", "createdAt", { unique: false });
        store.createIndex("dedupeKey", "dedupeKey", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      tjrSyncDbPromise = null;
      reject(request.error || new Error("Failed to open sync IndexedDB."));
    };
  });
  return tjrSyncDbPromise;
}

async function getAllPendingWrites() {
  const db = await openSyncDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TJR_SYNC_STORE_NAME, "readonly");
    const store = tx.objectStore(TJR_SYNC_STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : [];
      rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

function mergeNumberMapMax(baseMap, incomingMap) {
  const merged = Object.assign({}, baseMap || {});
  if (incomingMap && typeof incomingMap === "object") {
    for (const key of Object.keys(incomingMap)) {
      const nextVal = Number(incomingMap[key]) || 0;
      const prevVal = Number(merged[key]) || 0;
      merged[key] = Math.max(prevVal, nextVal);
    }
  }
  return merged;
}

function mergeUserAccountPatch(prevPayload, nextPayload) {
  const prevPatch = (prevPayload && prevPayload.patch) || {};
  const nextPatch = (nextPayload && nextPayload.patch) || {};
  const mergedPatch = Object.assign({}, prevPatch, nextPatch);

  if (prevPatch.readingProgress || nextPatch.readingProgress) {
    mergedPatch.readingProgress = mergeNumberMapMax(
      prevPatch.readingProgress,
      nextPatch.readingProgress
    );
  }
  if (prevPatch.studySecondsByDate || nextPatch.studySecondsByDate) {
    mergedPatch.studySecondsByDate = mergeNumberMapMax(
      prevPatch.studySecondsByDate,
      nextPatch.studySecondsByDate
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

  return {
    uid: (nextPayload && nextPayload.uid) || (prevPayload && prevPayload.uid) || "",
    patch: mergedPatch,
  };
}

async function enqueuePendingWrite(entry) {
  const db = await openSyncDb();
  const existingRows = await getAllPendingWrites();

  let record = Object.assign({}, entry, {
    id:
      entry.id ||
      `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    attempts: typeof entry.attempts === "number" ? entry.attempts : 0,
    createdAt: typeof entry.createdAt === "number" ? entry.createdAt : Date.now(),
    updatedAt: Date.now(),
    nextRetryAt: 0,
    lastError: null,
  });

  const duplicateIdsToDelete = [];
  if (record.dedupeKey) {
    const matches = existingRows.filter(
      (item) => item.uid === record.uid && item.dedupeKey === record.dedupeKey
    );
    if (matches.length > 0) {
      const latestMatch = matches[matches.length - 1];
      if (
        record.mergeStrategy === "user_patch" &&
        latestMatch.operation === "updateUserAccountFields" &&
        record.operation === "updateUserAccountFields"
      ) {
        record.id = latestMatch.id;
        record.createdAt = latestMatch.createdAt || record.createdAt;
        record.payload = mergeUserAccountPatch(
          latestMatch.payload,
          record.payload
        );
      } else {
        for (const oldItem of matches) {
          duplicateIdsToDelete.push(oldItem.id);
        }
      }
    }
  }

  await new Promise((resolve, reject) => {
    const tx = db.transaction(TJR_SYNC_STORE_NAME, "readwrite");
    const store = tx.objectStore(TJR_SYNC_STORE_NAME);
    for (const oldId of duplicateIdsToDelete) {
      if (oldId !== record.id) {
        store.delete(oldId);
      }
    }
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  await registerOneOffBackgroundSync();
  await broadcastSyncStatus();
  return record;
}

async function ackPendingWrites(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const db = await openSyncDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(TJR_SYNC_STORE_NAME, "readwrite");
    const store = tx.objectStore(TJR_SYNC_STORE_NAME);
    for (const id of ids) {
      if (typeof id === "string" && id) {
        store.delete(id);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  tjrLastSyncedAt = Date.now();
  tjrLastSyncError = null;
  await broadcastSyncStatus();
}

async function reschedulePendingWrite(id, errorMessage) {
  if (!id) return;
  const db = await openSyncDb();
  const rows = await getAllPendingWrites();
  const target = rows.find((r) => r.id === id);
  if (!target) return;

  const attempts = (target.attempts || 0) + 1;
  const backoffMs = Math.min(60000, 1500 * Math.pow(2, Math.min(attempts - 1, 5)));
  const updated = Object.assign({}, target, {
    attempts,
    lastAttemptAt: Date.now(),
    nextRetryAt: Date.now() + backoffMs,
    lastError: String(errorMessage || "Network unavailable").slice(0, 240),
  });
  tjrLastSyncError = updated.lastError;

  await new Promise((resolve, reject) => {
    const tx = db.transaction(TJR_SYNC_STORE_NAME, "readwrite");
    tx.objectStore(TJR_SYNC_STORE_NAME).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  await registerOneOffBackgroundSync();
  await broadcastSyncStatus();
}

async function removePendingWrite(id) {
  if (!id) return;
  const db = await openSyncDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(TJR_SYNC_STORE_NAME, "readwrite");
    tx.objectStore(TJR_SYNC_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  await broadcastSyncStatus();
}

async function clearPendingWrites(uid) {
  const db = await openSyncDb();
  const rows = await getAllPendingWrites();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(TJR_SYNC_STORE_NAME, "readwrite");
    const store = tx.objectStore(TJR_SYNC_STORE_NAME);
    if (!uid) {
      store.clear();
    } else {
      for (const row of rows) {
        if (row.uid === uid) {
          store.delete(row.id);
        }
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  await broadcastSyncStatus();
}

async function registerOneOffBackgroundSync() {
  try {
    if (self.registration && "sync" in self.registration) {
      await self.registration.sync.register(TJR_SYNC_TAG);
    }
  } catch {
    // Background Sync API may be unavailable or denied; client trigger loop covers retry.
  }
}

async function buildSyncStatusPayload() {
  const items = await getAllPendingWrites().catch(() => []);
  return {
    type: "TJR_SYNC_STATUS",
    items,
    pendingCount: items.length,
    isSyncing: tjrSyncInProgress,
    lastSyncedAt: tjrLastSyncedAt,
    lastError: tjrLastSyncError,
  };
}

async function broadcastSyncStatus(targetClient) {
  const payload = await buildSyncStatusPayload();
  if (targetClient) {
    try {
      targetClient.postMessage(payload);
    } catch {
      // Ignore closed client
    }
    return payload;
  }
  const windowClients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  for (const client of windowClients) {
    try {
      client.postMessage(payload);
    } catch {
      // Ignore closed client
    }
  }
  return payload;
}

function selectPrimaryWindowClient(windowClients) {
  if (!windowClients || windowClients.length === 0) return null;
  const focused = windowClients.find((c) => c.focused);
  if (focused) return focused;
  const visible = windowClients.find((c) => c.visibilityState === "visible");
  return visible || windowClients[0];
}

async function requestClientFlush(reason, preferredUid, force) {
  if (tjrSyncInProgress) {
    return { skipped: true, reason: "already-syncing" };
  }
  const allItems = await getAllPendingWrites().catch(() => []);
  const now = Date.now();
  const dueItems = allItems.filter((item) => {
    if (preferredUid && item.uid && item.uid !== preferredUid) return false;
    if (force) return true;
    return !item.nextRetryAt || item.nextRetryAt <= now;
  });

  if (dueItems.length === 0) {
    await broadcastSyncStatus();
    return { flushed: 0 };
  }

  const windowClients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const targetClient = selectPrimaryWindowClient(windowClients);
  if (!targetClient) {
    // Keep queue safely persisted in IndexedDB until a window opens and reconnects.
    return { deferred: true, pending: dueItems.length };
  }

  const flushId = `flush-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  tjrSyncInProgress = true;
  await broadcastSyncStatus();

  const completionPromise = new Promise((resolve) => {
    const timer = setTimeout(() => {
      tjrPendingSyncResolvers.delete(flushId);
      tjrSyncInProgress = false;
      void broadcastSyncStatus();
      resolve({ timedOut: true, flushId });
    }, 25000);

    tjrPendingSyncResolvers.set(flushId, (result) => {
      clearTimeout(timer);
      tjrSyncInProgress = false;
      void broadcastSyncStatus();
      resolve(result || { completed: true, flushId });
    });
  });

  try {
    targetClient.postMessage({
      type: "TJR_SYNC_FLUSH_REQUEST",
      flushId,
      reason: reason || "manual",
      items: dueItems,
    });
  } catch (err) {
    const resolver = tjrPendingSyncResolvers.get(flushId);
    if (resolver) {
      tjrPendingSyncResolvers.delete(flushId);
      resolver({ error: err instanceof Error ? err.message : String(err) });
    }
  }

  return completionPromise;
}

self.addEventListener("sync", (event) => {
  if (event.tag === TJR_SYNC_TAG) {
    event.waitUntil(requestClientFlush("sw-background-sync", null, true));
  }
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  const replyPort = event.ports && event.ports[0] ? event.ports[0] : null;
  const senderClient =
    event.source && typeof event.source.postMessage === "function"
      ? event.source
      : null;

  const reply = (payload) => {
    if (replyPort) {
      try {
        replyPort.postMessage(payload);
      } catch {
        // Ignore port send error
      }
    }
  };

  switch (data.type) {
    case "SKIP_WAITING":
      self.skipWaiting();
      break;

    case "TJR_SYNC_PING":
      event.waitUntil(
        buildSyncStatusPayload().then((status) => {
          reply(Object.assign({ ok: true, pong: true }, status));
          if (senderClient) {
            senderClient.postMessage(status);
          }
        })
      );
      break;

    case "TJR_SYNC_GET_STATUS":
      event.waitUntil(
        broadcastSyncStatus(senderClient).then((status) => {
          reply(Object.assign({ ok: true }, status));
        })
      );
      break;

    case "TJR_SYNC_ENQUEUE":
      if (data.entry && typeof data.entry === "object") {
        event.waitUntil(
          enqueuePendingWrite(data.entry)
            .then((saved) => reply({ ok: true, entry: saved }))
            .catch((err) =>
              reply({
                ok: false,
                error: err instanceof Error ? err.message : String(err),
              })
            )
        );
      }
      break;

    case "TJR_SYNC_TRIGGER":
      event.waitUntil(
        requestClientFlush(
          data.reason || "client-trigger",
          data.uid || null,
          Boolean(data.force)
        ).then((result) => reply(Object.assign({ ok: true }, result)))
      );
      break;

    case "TJR_SYNC_ACK":
      event.waitUntil(
        ackPendingWrites(data.ids || [])
          .then(() => reply({ ok: true }))
          .catch((err) =>
            reply({
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          )
      );
      break;

    case "TJR_SYNC_RESCHEDULE":
      event.waitUntil(
        reschedulePendingWrite(data.id, data.error).then(() =>
          reply({ ok: true })
        )
      );
      break;

    case "TJR_SYNC_FLUSH_DONE":
      if (data.flushId && tjrPendingSyncResolvers.has(data.flushId)) {
        const resolver = tjrPendingSyncResolvers.get(data.flushId);
        tjrPendingSyncResolvers.delete(data.flushId);
        resolver({ ok: true });
      } else {
        tjrSyncInProgress = false;
        event.waitUntil(broadcastSyncStatus());
      }
      reply({ ok: true });
      break;

    case "TJR_SYNC_REMOVE":
      event.waitUntil(
        removePendingWrite(data.id).then(() => reply({ ok: true }))
      );
      break;

    case "TJR_SYNC_CLEAR":
      event.waitUntil(
        clearPendingWrites(data.uid || null).then(() => reply({ ok: true }))
      );
      break;

    case "TJR_SHOW_NOTIFICATION":
      if (
        self.registration &&
        typeof self.registration.showNotification === "function" &&
        data.title
      ) {
        const title = String(data.title).slice(0, 120);
        const targetTab =
          typeof data.targetTab === "string" ? data.targetTab : "issue";
        const targetArticleId =
          typeof data.targetArticleId === "string" ? data.targetArticleId : "";
        const targetThreadId =
          typeof data.targetThreadId === "string" ? data.targetThreadId : "";
        const targetRoomId =
          typeof data.targetRoomId === "string" ? data.targetRoomId : "";
        const targetRoomKind =
          typeof data.targetRoomKind === "string" ? data.targetRoomKind : "";
        const targetRoomTitle =
          typeof data.targetRoomTitle === "string" ? data.targetRoomTitle : "";
        const targetCallMode =
          typeof data.targetCallMode === "string" ? data.targetCallMode : "";
        const targetUrl =
          typeof data.url === "string" && data.url
            ? data.url
            : targetArticleId
              ? `/?essay=${encodeURIComponent(targetArticleId)}`
              : targetTab
                ? `/?view=${encodeURIComponent(targetTab)}`
                : "/";

        const notifOptions = {
          body: typeof data.body === "string" ? data.body.slice(0, 300) : "",
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
          tag:
            typeof data.tag === "string" && data.tag
              ? data.tag
              : `tjr-notif-${Date.now()}`,
          renotify: Boolean(data.renotify),
          requireInteraction: Boolean(data.requireInteraction),
          ...(Array.isArray(data.vibrate) ? { vibrate: data.vibrate } : {}),
          ...(Array.isArray(data.actions) ? { actions: data.actions } : {}),
          data: {
            targetTab,
            targetArticleId,
            targetThreadId,
            targetRoomId,
            targetRoomKind,
            targetRoomTitle,
            targetCallMode,
            url: targetUrl,
          },
        };

        event.waitUntil(
          self.registration
            .showNotification(title, notifOptions)
            .then(() => reply({ ok: true }))
            .catch((err) =>
              reply({
                ok: false,
                error: err instanceof Error ? err.message : String(err),
              })
            )
        );
      } else {
        reply({ ok: false, error: "Notifications unsupported in service worker." });
      }
      break;

    default:
      break;
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const action = event.action || "";
  const targetTab =
    typeof notifData.targetTab === "string" ? notifData.targetTab : "issue";
  const targetArticleId =
    typeof notifData.targetArticleId === "string"
      ? notifData.targetArticleId
      : "";
  const targetThreadId =
    typeof notifData.targetThreadId === "string"
      ? notifData.targetThreadId
      : "";
  const targetRoomId =
    typeof notifData.targetRoomId === "string" ? notifData.targetRoomId : "";
  const targetRoomKind =
    typeof notifData.targetRoomKind === "string" ? notifData.targetRoomKind : "";
  const targetRoomTitle =
    typeof notifData.targetRoomTitle === "string" ? notifData.targetRoomTitle : "";
  const targetCallMode =
    typeof notifData.targetCallMode === "string" ? notifData.targetCallMode : "";
  const targetUrl =
    typeof notifData.url === "string" && notifData.url ? notifData.url : "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        const primary = selectPrimaryWindowClient(windowClients);
        if (primary) {
          primary.postMessage({
            type: "TJR_NOTIFICATION_NAVIGATE",
            action,
            targetTab,
            targetArticleId,
            targetThreadId,
            targetRoomId,
            targetRoomKind,
            targetRoomTitle,
            targetCallMode,
          });
          if (typeof primary.focus === "function") {
            return primary.focus();
          }
          return undefined;
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

