import { AppNotification, NotificationCategory, NotificationPrefs } from "../types/journal";

const NOTIFICATIONS_STORAGE_KEY = "tjr_notifications_v1";
const PREFS_STORAGE_KEY = "tjr_notification_prefs_v1";
const LAST_DAILY_REMINDER_KEY = "tjr_last_daily_reminder_date_v1";
const MAX_NOTIFICATIONS = 40;

const DEFAULT_PREFS: NotificationPrefs = {
  desktopEnabled: false,
  studyRemindersEnabled: true,
  discussionAlertsEnabled: true,
  directiveAlertsEnabled: true,
  dailyReminderTime: "19:00",
};

type NotificationsListener = (items: AppNotification[]) => void;
type PrefsListener = (prefs: NotificationPrefs) => void;

const notificationListeners = new Set<NotificationsListener>();
const prefsListeners = new Set<PrefsListener>();
const recentDedupeMap = new Map<string, number>();

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota failures
  }
}

let cachedNotifications: AppNotification[] = readJson<AppNotification[]>(
  NOTIFICATIONS_STORAGE_KEY,
  []
);
let cachedPrefs: NotificationPrefs = {
  ...DEFAULT_PREFS,
  ...readJson<Partial<NotificationPrefs>>(PREFS_STORAGE_KEY, {}),
};

function emitNotifications() {
  writeJson(NOTIFICATIONS_STORAGE_KEY, cachedNotifications);
  for (const listener of notificationListeners) {
    try {
      listener(cachedNotifications);
    } catch {
      // Isolate listener errors
    }
  }
}

function emitPrefs() {
  writeJson(PREFS_STORAGE_KEY, cachedPrefs);
  for (const listener of prefsListeners) {
    try {
      listener(cachedPrefs);
    } catch {
      // Isolate listener errors
    }
  }
}

export function getNotifications(): AppNotification[] {
  return cachedNotifications;
}

export function getUnreadNotificationCount(
  items: AppNotification[] = cachedNotifications
): number {
  return items.reduce((acc, item) => (item.read ? acc : acc + 1), 0);
}

export function subscribeNotifications(
  listener: NotificationsListener
): () => void {
  notificationListeners.add(listener);
  listener(cachedNotifications);
  return () => {
    notificationListeners.delete(listener);
  };
}

export function getNotificationPrefs(): NotificationPrefs {
  return cachedPrefs;
}

export function subscribeNotificationPrefs(listener: PrefsListener): () => void {
  prefsListeners.add(listener);
  listener(cachedPrefs);
  return () => {
    prefsListeners.delete(listener);
  };
}

export function updateNotificationPrefs(
  patch: Partial<NotificationPrefs>
): NotificationPrefs {
  cachedPrefs = {
    ...cachedPrefs,
    ...patch,
    dailyReminderTime:
      typeof patch.dailyReminderTime === "string" &&
      /^\d{2}:\d{2}$/.test(patch.dailyReminderTime)
        ? patch.dailyReminderTime
        : cachedPrefs.dailyReminderTime,
  };
  emitPrefs();
  return cachedPrefs;
}

export function getBrowserNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestDesktopNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  try {
    const result = await Notification.requestPermission();
    if (result === "granted") {
      updateNotificationPrefs({ desktopEnabled: true });
    } else if (result === "denied") {
      updateNotificationPrefs({ desktopEnabled: false });
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

async function dispatchSystemNotification(payload: {
  title: string;
  body: string;
  tag: string;
  renotify?: boolean;
  requireInteraction?: boolean;
  vibrate?: number[];
  actions?: Array<{ action: string; title: string }>;
  targetTab?: string;
  targetArticleId?: string;
  targetThreadId?: string;
  targetRoomId?: string;
  targetRoomKind?: string;
  targetRoomTitle?: string;
  targetCallMode?: string;
}): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = await Promise.race<ServiceWorkerRegistration | null>([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
      ]);
      const sw = navigator.serviceWorker.controller || reg?.active;
      if (sw) {
        sw.postMessage({
          type: "TJR_SHOW_NOTIFICATION",
          title: payload.title,
          body: payload.body,
          tag: payload.tag,
          renotify: Boolean(payload.renotify),
          requireInteraction: Boolean(payload.requireInteraction),
          vibrate: payload.vibrate,
          actions: payload.actions,
          targetTab: payload.targetTab,
          targetArticleId: payload.targetArticleId,
          targetThreadId: payload.targetThreadId,
          targetRoomId: payload.targetRoomId,
          targetRoomKind: payload.targetRoomKind,
          targetRoomTitle: payload.targetRoomTitle,
          targetCallMode: payload.targetCallMode,
        });
        return true;
      }
    }
  } catch {
    // Fall back to direct Web Notification API below
  }

  try {
    const notif = new Notification(payload.title, {
      body: payload.body,
      icon: "/pwa-192x192.png",
      tag: payload.tag,
      requireInteraction: Boolean(payload.requireInteraction),
    });
    notif.onclick = () => {
      window.focus();
      window.dispatchEvent(
        new CustomEvent("tjr:notification-navigate", {
          detail: {
            targetTab: payload.targetTab,
            targetArticleId: payload.targetArticleId,
            targetThreadId: payload.targetThreadId,
            targetRoomId: payload.targetRoomId,
            targetRoomKind: payload.targetRoomKind,
            targetRoomTitle: payload.targetRoomTitle,
            targetCallMode: payload.targetCallMode,
          },
        })
      );
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function triggerIncomingCallSystemNotification(invite: {
  callId: string;
  roomId: string;
  roomKind: "private" | "public" | "chamber";
  roomTitle: string;
  mode: "audio" | "video";
  callerName: string;
}): void {
  if (!cachedPrefs.discussionAlertsEnabled) return;
  const shouldDesktop =
    cachedPrefs.desktopEnabled &&
    getBrowserNotificationPermission() === "granted";
  if (!shouldDesktop) return;
  const label = invite.mode === "video" ? "WhatsApp-style Video Call" : "Voice Call";
  const body =
    invite.roomTitle && invite.roomTitle !== invite.callerName
      ? `Incoming ${label} · ${invite.roomTitle}`
      : `Incoming ${label}`;
  void dispatchSystemNotification({
    title: `${invite.callerName} is calling`,
    body,
    tag: `tjr-call-${invite.roomId}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [350, 150, 350, 150, 350],
    actions: [
      { action: "answer", title: "Answer" },
      { action: "decline", title: "Decline" },
    ],
    targetTab: "discussions",
    targetRoomId: invite.roomId,
    targetRoomKind: invite.roomKind,
    targetRoomTitle: invite.roomTitle,
    targetCallMode: invite.mode,
  });
}

export interface PushNotificationInput {
  id?: string;
  dedupeKey?: string;
  dedupeWindowMs?: number;
  title: string;
  body: string;
  category: NotificationCategory;
  targetTab?: string;
  targetArticleId?: string;
  targetThreadId?: string;
  forceDesktop?: boolean;
}

export function pushAppNotification(
  input: PushNotificationInput
): AppNotification | null {
  const now = Date.now();
  if (input.dedupeKey) {
    const prevAt = recentDedupeMap.get(input.dedupeKey);
    const windowMs = input.dedupeWindowMs ?? 30000;
    if (prevAt && now - prevAt < windowMs) {
      return null;
    }
    recentDedupeMap.set(input.dedupeKey, now);
  }

  const entry: AppNotification = {
    id:
      input.id ||
      `notif-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: input.title.trim().slice(0, 120),
    body: input.body.trim().slice(0, 280),
    category: input.category,
    createdAtMs: now,
    read: false,
    ...(input.targetTab ? { targetTab: input.targetTab } : {}),
    ...(input.targetArticleId ? { targetArticleId: input.targetArticleId } : {}),
    ...(input.targetThreadId ? { targetThreadId: input.targetThreadId } : {}),
  };

  cachedNotifications = [
    entry,
    ...cachedNotifications.filter((n) => n.id !== entry.id),
  ].slice(0, MAX_NOTIFICATIONS);
  emitNotifications();

  const shouldDesktop =
    input.forceDesktop ||
    (cachedPrefs.desktopEnabled &&
      getBrowserNotificationPermission() === "granted");

  if (shouldDesktop) {
    void dispatchSystemNotification({
      title: entry.title,
      body: entry.body,
      tag: input.dedupeKey || entry.id,
      targetTab: entry.targetTab,
      targetArticleId: entry.targetArticleId,
      targetThreadId: entry.targetThreadId,
    });
  }

  return entry;
}

export function markNotificationRead(id: string): void {
  let changed = false;
  cachedNotifications = cachedNotifications.map((item) => {
    if (item.id === id && !item.read) {
      changed = true;
      return { ...item, read: true };
    }
    return item;
  });
  if (changed) emitNotifications();
}

export function markAllNotificationsRead(): void {
  if (!cachedNotifications.some((n) => !n.read)) return;
  cachedNotifications = cachedNotifications.map((item) => ({
    ...item,
    read: true,
  }));
  emitNotifications();
}

export function deleteNotification(id: string): void {
  const next = cachedNotifications.filter((item) => item.id !== id);
  if (next.length !== cachedNotifications.length) {
    cachedNotifications = next;
    emitNotifications();
  }
}

export function clearNotifications(): void {
  if (cachedNotifications.length === 0) return;
  cachedNotifications = [];
  emitNotifications();
}

export function checkAndTriggerDailyStudyReminder(options: {
  todayDateKey: string;
  todayStudySeconds: number;
  dailyGoalMinutes: number;
  streakDays: number;
}): boolean {
  if (!cachedPrefs.studyRemindersEnabled) return false;
  const goalSeconds = Math.max(60, options.dailyGoalMinutes * 60);
  if (options.todayStudySeconds >= goalSeconds) return false;

  try {
    if (localStorage.getItem(LAST_DAILY_REMINDER_KEY) === options.todayDateKey) {
      return false;
    }
  } catch {
    // ignore storage errors
  }

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (hhmm < (cachedPrefs.dailyReminderTime || "19:00")) {
    return false;
  }

  try {
    localStorage.setItem(LAST_DAILY_REMINDER_KEY, options.todayDateKey);
  } catch {
    // ignore
  }

  const remainingMin = Math.max(
    1,
    Math.ceil((goalSeconds - options.todayStudySeconds) / 60)
  );
  const streakNote =
    options.streakDays > 0
      ? ` Keep your ${options.streakDays}-day reading streak alive.`
      : "";

  pushAppNotification({
    dedupeKey: `daily-reminder:${options.todayDateKey}`,
    dedupeWindowMs: 86_400_000,
    title: "Daily Study Reminder",
    body: `${remainingMin} min left to reach today's ${options.dailyGoalMinutes}-min reading goal.${streakNote}`,
    category: "study",
    targetTab: "progress",
  });
  return true;
}

export async function sendTestNotification(): Promise<void> {
  const perm = getBrowserNotificationPermission();
  if (perm === "default") {
    await requestDesktopNotificationPermission();
  }
  pushAppNotification({
    title: "TJR Study Alert Active",
    body: "Reminders for daily reading goals, founder directives, and peer discussions are working.",
    category: "study",
    targetTab: "issue",
    forceDesktop: getBrowserNotificationPermission() === "granted",
  });
}
