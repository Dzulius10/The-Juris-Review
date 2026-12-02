import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bookmark,
  Flame,
  Layers,
  Minus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-react";
import { DashboardWidgetId, DiscussionThread } from "../types/journal";
import { AppNavTab } from "./TopBar";

const PINNED_WIDGETS_STORAGE_KEY = "tjr_pinned_widgets_v1";

const ALL_WIDGETS: Array<{ id: DashboardWidgetId; label: string }> = [
  { id: "study-goal", label: "Daily Study Goal" },
  { id: "quick-actions", label: "Quick Shortcuts" },
  { id: "peer-lounge", label: "Peer Lounge" },
  { id: "reading-focus", label: "Shelf & Alerts" },
];

function readPinnedWidgets(): DashboardWidgetId[] {
  try {
    const raw = localStorage.getItem(PINNED_WIDGETS_STORAGE_KEY);
    if (!raw) return ALL_WIDGETS.map((w) => w.id);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return ALL_WIDGETS.map((w) => w.id);
    const valid = parsed.filter((id): id is DashboardWidgetId =>
      ALL_WIDGETS.some((w) => w.id === id)
    );
    return valid;
  } catch {
    return ALL_WIDGETS.map((w) => w.id);
  }
}

interface DashboardWidgetsProps {
  todayStudySeconds: number;
  dailyGoalMinutes: number;
  currentStreakDays: number;
  bookmarkedCount: number;
  endorsedCount: number;
  notesCount: number;
  flashcardsCount?: number;
  unreadNotificationsCount: number;
  recentThreads: DiscussionThread[];
  onSelectTab: (tab: AppNavTab) => void;
  onOpenDiscussionThread: (threadId: string) => void;
  onOpenImport: () => void;
  onOpenSummarizer?: () => void;
  onUpdateDailyGoal: (minutes: number) => void;
  onOpenNotifications: () => void;
  onOpenShelf?: (subTab?: "saved" | "endorsed" | "queued" | "notes") => void;
}

const WIDGETS_EXPANDED_STORAGE_KEY = "tjr_widgets_expanded_v1";

function readWidgetsExpanded(): boolean {
  try {
    return localStorage.getItem(WIDGETS_EXPANDED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function DashboardWidgets({
  todayStudySeconds,
  dailyGoalMinutes,
  currentStreakDays,
  bookmarkedCount,
  endorsedCount,
  notesCount,
  flashcardsCount = 0,
  unreadNotificationsCount,
  recentThreads,
  onSelectTab,
  onOpenDiscussionThread,
  onOpenImport,
  onOpenSummarizer,
  onUpdateDailyGoal,
  onOpenNotifications,
  onOpenShelf,
}: DashboardWidgetsProps) {
  const [pinnedWidgets, setPinnedWidgets] = useState<DashboardWidgetId[]>(() =>
    readPinnedWidgets()
  );
  const [expanded, setExpanded] = useState<boolean>(() => readWidgetsExpanded());
  const [customizing, setCustomizing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        PINNED_WIDGETS_STORAGE_KEY,
        JSON.stringify(pinnedWidgets)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [pinnedWidgets]);

  useEffect(() => {
    try {
      localStorage.setItem(
        WIDGETS_EXPANDED_STORAGE_KEY,
        expanded ? "true" : "false"
      );
    } catch {
      // ignore storage quota errors
    }
  }, [expanded]);

  const toggleWidget = (id: DashboardWidgetId) => {
    setPinnedWidgets((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id]
    );
  };

  const goalSeconds = Math.max(60, dailyGoalMinutes * 60);
  const goalPct = Math.min(100, Math.round((todayStudySeconds / goalSeconds) * 100));
  const todayMinutes = Math.floor(todayStudySeconds / 60);

  return (
    <section aria-label="Study widgets" className="space-y-3 w-full min-w-0">
      {/* Compact Study Status Strip */}
      <div className="px-3.5 py-2.5 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-300 min-w-0">
          <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
            Study Pulse
          </span>
          <span className="tabular-nums font-medium text-white">
            {todayMinutes}m / {dailyGoalMinutes}m ({goalPct}%)
          </span>
          <span aria-hidden="true" className="text-neutral-600">·</span>
          <span className="inline-flex items-center gap-1 tabular-nums text-neutral-300">
            <Flame className="w-3.5 h-3.5 text-white shrink-0" />
            <span>{currentStreakDays}d streak</span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-neutral-600">·</span>
          <span className="hidden sm:inline tabular-nums text-neutral-400">
            {bookmarkedCount} saved · {notesCount} notes
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {expanded && (
            <button
              type="button"
              onClick={() => setCustomizing((prev) => !prev)}
              aria-expanded={customizing}
              className={`min-h-[34px] px-3 py-1 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                customizing
                  ? "bg-white text-black border-white font-semibold"
                  : "border-neutral-800 bg-black text-neutral-300 hover:border-white hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{customizing ? "Done" : "Customize"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setExpanded((prev) => {
                const next = !prev;
                if (!next) setCustomizing(false);
                return next;
              });
            }}
            aria-expanded={expanded}
            className="min-h-[34px] px-3 py-1 rounded-full border border-neutral-800 bg-black text-neutral-200 hover:border-white hover:text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <span>{expanded ? "Hide Study Tools" : "Study Tools"}</span>
          </button>
        </div>
      </div>

      {expanded && customizing && (
        <div className="p-3 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-neutral-400 mr-1">
            Show on dashboard:
          </span>
          {ALL_WIDGETS.map((widget) => {
            const active = pinnedWidgets.includes(widget.id);
            return (
              <button
                key={widget.id}
                type="button"
                onClick={() => toggleWidget(widget.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-full border text-[11px] font-medium cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "border-neutral-800 bg-black text-neutral-400 hover:border-neutral-600"
                }`}
              >
                {active ? "✓ " : "+ "}
                {widget.label}
              </button>
            );
          })}
        </div>
      )}

      {expanded && pinnedWidgets.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 min-w-0">
          {/* 1. Daily Study Goal & Streak Widget */}
          {pinnedWidgets.includes("study-goal") && (
            <article className="p-4 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-3 min-w-0 overflow-hidden">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Daily Study Goal
                  </p>
                  <p className="mt-1 text-lg font-semibold text-white tabular-nums">
                    {todayMinutes}m{" "}
                    <span className="text-xs font-normal text-neutral-400">
                      / {dailyGoalMinutes}m ({goalPct}%)
                    </span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-800 bg-black text-[11px] font-mono text-white tabular-nums shrink-0">
                  <Flame className="w-3 h-3" />
                  <span>{currentStreakDays}d</span>
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-neutral-900 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-300 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.03, goalPct / 100)})` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateDailyGoal(dailyGoalMinutes - 5)}
                    aria-label="Decrease daily goal by 5 minutes"
                    className="w-7 h-7 rounded-full border border-neutral-800 bg-black text-neutral-300 hover:border-white hover:text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateDailyGoal(dailyGoalMinutes + 5)}
                    aria-label="Increase daily goal by 5 minutes"
                    className="w-7 h-7 rounded-full border border-neutral-800 bg-black text-neutral-300 hover:border-white hover:text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTab("progress")}
                  className="text-[11px] font-medium text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Analytics</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </article>
          )}

          {/* 2. Quick Shortcuts Widget */}
          {pinnedWidgets.includes("quick-actions") && (
            <article className="p-4 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-3 min-w-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  Quick Shortcuts
                </p>
                <Sparkles className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectTab("flashcards")}
                  className="min-w-0 px-2.5 py-2 rounded-lg border border-neutral-800 bg-black hover:border-white text-left transition-colors cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-white mb-1" />
                  <p className="text-xs font-medium text-white truncate tabular-nums">
                    Flashcards ({flashcardsCount})
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenSummarizer ? onOpenSummarizer() : onSelectTab("ask")
                  }
                  className="min-w-0 px-2.5 py-2 rounded-lg border border-neutral-800 bg-black hover:border-white text-left transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-white mb-1" />
                  <p className="text-xs font-medium text-white truncate">
                    Summarize AI
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab("discussions")}
                  className="min-w-0 px-2.5 py-2 rounded-lg border border-neutral-800 bg-black hover:border-white text-left transition-colors cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-white mb-1" />
                  <p className="text-xs font-medium text-white truncate">
                    Discussions
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab("progress")}
                  className="min-w-0 px-2.5 py-2 rounded-lg border border-neutral-800 bg-black hover:border-white text-left transition-colors cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-white mb-1" />
                  <p className="text-xs font-medium text-white truncate">
                    Progress
                  </p>
                </button>
              </div>
            </article>
          )}

          {/* 3. Live Peer Lounge Widget */}
          {pinnedWidgets.includes("peer-lounge") && (
            <article className="p-4 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-2.5 min-w-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  Peer Lounge
                </p>
                <button
                  type="button"
                  onClick={() => onSelectTab("discussions")}
                  className="text-[11px] font-medium text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Open</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {recentThreads.length === 0 ? (
                <div className="py-2 space-y-2">
                  <p className="text-xs text-neutral-400 leading-snug">
                    Start a topic or drop a voice note with fellow readers and thinkers.
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectTab("discussions")}
                    className="px-3 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold cursor-pointer"
                  >
                    Join Discussions
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {recentThreads.slice(0, 2).map((thread) => (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => onOpenDiscussionThread(thread.id)}
                      className="w-full px-2.5 py-2 rounded-lg border border-neutral-900 bg-black hover:border-neutral-600 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-white truncate">
                          {thread.title}
                        </p>
                        <span className="text-[10px] font-mono text-neutral-400 tabular-nums shrink-0">
                          {thread.replyCount} replies
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                        {thread.lastMessagePreview || thread.body}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </article>
          )}

          {/* 4. Study Shelf & Alerts Widget */}
          {pinnedWidgets.includes("reading-focus") && (
            <article className="p-4 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-3 min-w-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  Shelf &amp; Alerts
                </p>
                <Bookmark className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    onOpenShelf ? onOpenShelf("saved") : onSelectTab("bookmarks")
                  }
                  className="py-2 px-1 rounded-lg border border-neutral-900 bg-black hover:border-white active:scale-[0.97] min-w-0 cursor-pointer transition-all text-center focus:outline-none focus-visible:border-white"
                  title="Open Saved Readings"
                >
                  <p className="text-base font-semibold text-white tabular-nums">
                    {bookmarkedCount}
                  </p>
                  <p className="text-[10px] text-neutral-400 truncate">Saved</p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenShelf ? onOpenShelf("endorsed") : onSelectTab("bookmarks")
                  }
                  className="py-2 px-1 rounded-lg border border-neutral-900 bg-black hover:border-white active:scale-[0.97] min-w-0 cursor-pointer transition-all text-center focus:outline-none focus-visible:border-white"
                  title="Open Endorsed Essays"
                >
                  <p className="text-base font-semibold text-white tabular-nums">
                    {endorsedCount}
                  </p>
                  <p className="text-[10px] text-neutral-400 truncate">Endorsed</p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenShelf ? onOpenShelf("notes") : onSelectTab("bookmarks")
                  }
                  className="py-2 px-1 rounded-lg border border-neutral-900 bg-black hover:border-white active:scale-[0.97] min-w-0 cursor-pointer transition-all text-center focus:outline-none focus-visible:border-white"
                  title="Open Margin Notes & Summary Notes"
                >
                  <p className="text-base font-semibold text-white tabular-nums">
                    {notesCount}
                  </p>
                  <p className="text-[10px] text-neutral-400 truncate">Notes</p>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 min-w-0">
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="text-xs font-medium text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  + Add Case
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenShelf ? onOpenShelf("saved") : onSelectTab("bookmarks")
                  }
                  className="text-xs font-medium text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  Open Shelf
                </button>
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-neutral-800 bg-black hover:border-white text-[11px] font-medium text-white cursor-pointer whitespace-nowrap tabular-nums"
                >
                  <Bell className="w-3 h-3" />
                  <span>
                    {unreadNotificationsCount > 0
                      ? `${unreadNotificationsCount} alerts`
                      : "Alerts"}
                  </span>
                </button>
              </div>
            </article>
          )}
        </div>
      )}
    </section>
  );
}
