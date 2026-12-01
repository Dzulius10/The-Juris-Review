import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  CheckCheck,
  CheckCircle2,
  Download,
  Megaphone,
  MessageSquareText,
  RefreshCw,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import {
  AppNotification,
  NotificationCategory,
  NotificationPrefs,
} from "../types/journal";
import {
  getBrowserNotificationPermission,
  requestDesktopNotificationPermission,
  sendTestNotification,
} from "../services/notifications";

interface NotificationCenterProps {
  notifications: AppNotification[];
  unreadCount: number;
  prefs: NotificationPrefs;
  externalOpenRequest?: number;
  onUpdatePrefs: (patch: Partial<NotificationPrefs>) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onNavigate: (item: AppNotification) => void;
}

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function CategoryIcon({ category }: { category: NotificationCategory }) {
  switch (category) {
    case "directive":
      return <Megaphone className="w-3.5 h-3.5 text-white shrink-0" />;
    case "discussion":
      return <MessageSquareText className="w-3.5 h-3.5 text-white shrink-0" />;
    case "submission":
      return <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />;
    case "sync":
      return <RefreshCw className="w-3.5 h-3.5 text-white shrink-0" />;
    case "study":
    default:
      return <BookOpen className="w-3.5 h-3.5 text-white shrink-0" />;
  }
}

export function NotificationCenter({
  notifications,
  unreadCount,
  prefs,
  externalOpenRequest = 0,
  onUpdatePrefs,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClearAll,
  onNavigate,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >(() => getBrowserNotificationPermission());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (externalOpenRequest > 0) {
      setOpen(true);
      setPermission(getBrowserNotificationPermission());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [externalOpenRequest]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleEnableBrowserAlerts = async () => {
    const next = await requestDesktopNotificationPermission();
    setPermission(next);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setPermission(getBrowserNotificationPermission());
        }}
        aria-expanded={open}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        className={`relative min-w-[40px] min-h-[40px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center rounded-full border transition-all active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
          open
            ? "bg-white text-black border-white"
            : "border-neutral-700 bg-black text-white hover:border-white"
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold tabular-nums inline-flex items-center justify-center border ${
              open
                ? "bg-black text-white border-white"
                : "bg-white text-black border-black"
            }`}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification center"
          className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-1rem)] sm:w-[390px] max-h-[80vh] flex flex-col rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-white shrink-0" />
              <span className="text-sm font-semibold text-white truncate">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-white text-black text-[10px] font-mono font-semibold tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                aria-label="Notification settings"
                title="Notification preferences"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer ${
                  showSettings
                    ? "bg-white text-black border-white"
                    : "border-neutral-800 text-neutral-300 hover:border-white hover:text-white"
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center border border-neutral-800 text-neutral-400 hover:border-white hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Browser / Lock-Screen Permission Banner */}
          {permission === "default" && (
            <div className="px-4 py-2.5 bg-black border-b border-neutral-800 flex items-center justify-between gap-3">
              <p className="text-[11px] text-neutral-300 leading-snug">
                Turn on device alerts for study reminders, founder directives, and peer replies.
              </p>
              <button
                type="button"
                onClick={() => void handleEnableBrowserAlerts()}
                className="px-3 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85"
              >
                Enable
              </button>
            </div>
          )}

          {permission === "denied" && (
            <div className="px-4 py-2 bg-black border-b border-neutral-800">
              <p className="text-[11px] text-neutral-400">
                Browser alerts are blocked in site settings; in-app alerts remain active.
              </p>
            </div>
          )}

          {/* Settings Drawer */}
          {showSettings ? (
            <div className="p-4 space-y-3 overflow-y-auto text-xs">
              <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Alert Preferences
              </p>

              <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                <span className="text-neutral-200">Device &amp; browser alerts</span>
                <input
                  type="checkbox"
                  checked={prefs.desktopEnabled && permission === "granted"}
                  onChange={(e) => {
                    if (e.target.checked && permission !== "granted") {
                      void handleEnableBrowserAlerts();
                    } else {
                      onUpdatePrefs({ desktopEnabled: e.target.checked });
                    }
                  }}
                  className="accent-white w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                <span className="text-neutral-200">Daily study goal reminders</span>
                <input
                  type="checkbox"
                  checked={prefs.studyRemindersEnabled}
                  onChange={(e) =>
                    onUpdatePrefs({ studyRemindersEnabled: e.target.checked })
                  }
                  className="accent-white w-4 h-4 cursor-pointer"
                />
              </label>

              {prefs.studyRemindersEnabled && (
                <label className="flex items-center justify-between gap-3 py-1.5">
                  <span className="text-neutral-400">Reminder time</span>
                  <input
                    type="time"
                    value={prefs.dailyReminderTime}
                    onChange={(e) =>
                      onUpdatePrefs({ dailyReminderTime: e.target.value })
                    }
                    className="px-2.5 py-1 rounded-lg bg-black border border-neutral-800 text-white text-xs font-mono tabular-nums"
                  />
                </label>
              )}

              <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                <span className="text-neutral-200">Peer discussion activity</span>
                <input
                  type="checkbox"
                  checked={prefs.discussionAlertsEnabled}
                  onChange={(e) =>
                    onUpdatePrefs({ discussionAlertsEnabled: e.target.checked })
                  }
                  className="accent-white w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                <span className="text-neutral-200">Founder directives &amp; essay updates</span>
                <input
                  type="checkbox"
                  checked={prefs.directiveAlertsEnabled}
                  onChange={(e) =>
                    onUpdatePrefs({ directiveAlertsEnabled: e.target.checked })
                  }
                  className="accent-white w-4 h-4 cursor-pointer"
                />
              </label>

              <div className="p-2.5 rounded-xl border border-neutral-800 bg-black space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-white">
                    APK &amp; Web Push JSON
                  </span>
                  <a
                    href="/manifest.json"
                    download="manifest.json"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[10px] font-semibold hover:bg-neutral-200 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>manifest.json</span>
                  </a>
                </div>
                <p className="text-[10px] text-neutral-400 leading-relaxed">
                  Sender ID:{" "}
                  <span className="font-mono text-neutral-200">708285598976</span>.
                  For Android push alerts on freewebtoapk.com, download{" "}
                  <span className="font-mono text-neutral-200">google-services.json</span>{" "}
                  from Firebase Console project{" "}
                  <span className="font-mono text-neutral-200">fleet-nirvana-q7cdj</span>{" "}
                  after entering your APK package name.
                </p>
              </div>

              <div className="pt-2 border-t border-neutral-900 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void sendTestNotification()}
                  className="px-3.5 py-1.5 rounded-full border border-neutral-700 text-white hover:border-white text-[11px] font-medium cursor-pointer"
                >
                  Send Test Alert
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="px-3.5 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Action Row */}
              {notifications.length > 0 && (
                <div className="px-4 py-2 border-b border-neutral-900 flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    disabled={unreadCount === 0}
                    className="inline-flex items-center gap-1 text-neutral-300 hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="inline-flex items-center gap-1 text-neutral-400 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear all</span>
                  </button>
                </div>
              )}

              {/* Notification List */}
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-900">
                {notifications.length === 0 ? (
                  <div className="px-6 py-10 text-center space-y-2">
                    <Bell className="w-6 h-6 text-neutral-600 mx-auto" />
                    <p className="text-xs font-medium text-neutral-300">
                      No notifications yet
                    </p>
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                      Daily study reminders, goal milestones, founder directives, and peer discussion updates appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                        item.read ? "bg-neutral-950" : "bg-black"
                      }`}
                    >
                      <div className="w-7 h-7 rounded-full border border-neutral-800 bg-neutral-900 flex items-center justify-center shrink-0 mt-0.5">
                        <CategoryIcon category={item.category} />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onMarkRead(item.id);
                          setOpen(false);
                          onNavigate(item);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white group-hover:underline truncate">
                            {item.title}
                          </p>
                          <span className="text-[10px] font-mono text-neutral-500 tabular-nums shrink-0">
                            {formatRelativeTime(item.createdAtMs)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-neutral-400 leading-snug line-clamp-2">
                          {item.body}
                        </p>
                      </button>

                      <div className="flex flex-col items-center gap-1.5 shrink-0">
                        {!item.read && (
                          <span
                            aria-label="Unread"
                            className="w-2 h-2 rounded-full bg-white mt-1"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label="Dismiss notification"
                          className="p-1 text-neutral-600 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
