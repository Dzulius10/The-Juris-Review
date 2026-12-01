import { useState } from "react";
import {
  CheckCircle2,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Target,
  TrendingUp,
} from "lucide-react";

interface StudySessionOverlayProps {
  sessionSeconds: number;
  todayTotalSeconds: number;
  dailyGoalMinutes: number;
  scrollPercent: number;
  isPaused: boolean;
  currentStreakDays: number;
  onTogglePause: () => void;
  onOpenProgress?: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatMinutesCompact(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.floor(Math.max(0, totalSeconds) % 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return `${secs}s`;
}

export function StudySessionOverlay({
  sessionSeconds,
  todayTotalSeconds,
  dailyGoalMinutes,
  scrollPercent,
  isPaused,
  currentStreakDays,
  onTogglePause,
  onOpenProgress,
}: StudySessionOverlayProps) {
  const [minimized, setMinimized] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );

  const safeGoalMinutes = Math.max(5, dailyGoalMinutes || 30);
  const goalSeconds = safeGoalMinutes * 60;
  const rawGoalPercent = Math.round((todayTotalSeconds / goalSeconds) * 100);
  const clampedGoalPercent = Math.min(100, Math.max(0, rawGoalPercent));
  const goalMet = todayTotalSeconds >= goalSeconds;
  const remainingMinutes = Math.max(
    1,
    Math.ceil((goalSeconds - todayTotalSeconds) / 60)
  );

  // Circular SVG gauge geometry (r = 18 -> circumference = 113.1)
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference * (1 - Math.min(1, todayTotalSeconds / goalSeconds));

  if (minimized) {
    return (
      <aside
        aria-label="Active study session overlay"
        className="fixed bottom-4 right-4 z-40 print:hidden bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-full shadow-lg px-3.5 h-11 flex items-center gap-3 text-black dark:text-white transition-all duration-150"
      >
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          {goalMet ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Target className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="font-semibold">{formatClock(sessionSeconds)}</span>
          <span className="text-neutral-400" aria-hidden="true">
            ·
          </span>
          <span className="text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
            {clampedGoalPercent}% daily goal
          </span>
        </div>

        <button
          type="button"
          onClick={onTogglePause}
          aria-label={isPaused ? "Resume study timer" : "Pause study timer"}
          title={isPaused ? "Resume timer" : "Pause timer"}
          className="w-7 h-7 rounded-full border border-neutral-300 dark:border-neutral-700 hover:border-black dark:hover:border-white inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          {isPaused ? (
            <Play className="w-3 h-3" />
          ) : (
            <Pause className="w-3 h-3" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Expand study session overlay"
          title="Expand study tracker"
          className="w-7 h-7 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Active study session and daily goal tracker"
      className="fixed bottom-3 right-3 left-3 sm:left-auto sm:bottom-5 sm:right-5 sm:w-[300px] z-40 print:hidden bg-black/95 backdrop-blur-md border border-neutral-700 rounded-xl shadow-lg p-3 sm:p-4 text-white transition-all duration-150"
    >
      {/* Mobile-compact layout + Desktop full readout */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {/* Daily Goal SVG Ring */}
          <div className="relative w-10 h-10 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center">
            <svg
              viewBox="0 0 44 44"
              className="w-10 h-10 sm:w-11 sm:h-11 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="22"
                cy="22"
                r={radius}
                fill="none"
                strokeWidth="3"
                className="stroke-neutral-800"
              />
              <circle
                cx="22"
                cy="22"
                r={radius}
                fill="none"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="stroke-white transition-all duration-300"
              />
            </svg>
            <span className="absolute text-[10px] font-mono font-semibold tabular-nums">
              {clampedGoalPercent}%
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-neutral-400">
              <span>{isPaused ? "Session Paused" : "Study Session"}</span>
              {currentStreakDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 text-white font-semibold tabular-nums">
                    <Flame className="w-3 h-3" />
                    <span>{currentStreakDays}d</span>
                  </span>
                </>
              )}
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums leading-none">
                {formatClock(sessionSeconds)}
              </span>
              <span className="text-[11px] font-mono text-neutral-400 tabular-nums truncate">
                {scrollPercent}% read
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={isPaused ? "Resume study timer" : "Pause study timer"}
            title={isPaused ? "Resume timer" : "Pause timer"}
            className="w-9 h-9 rounded-full border border-neutral-700 hover:border-white inline-flex items-center justify-center cursor-pointer active:scale-[0.95] transition-all"
          >
            {isPaused ? (
              <Play className="w-3.5 h-3.5" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize study session overlay"
            title="Minimize overlay"
            className="w-9 h-9 rounded-full hover:bg-neutral-900 text-neutral-400 hover:text-white inline-flex items-center justify-center cursor-pointer active:scale-[0.95] transition-all"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Daily Goal Progress Bar & Encouraging Guidance (hidden when ultra-short screens, clean on standard mobile & desktop) */}
      <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-900 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="inline-flex items-center gap-1 font-semibold text-black dark:text-white">
            {goalMet ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Daily Goal Met</span>
              </>
            ) : (
              <>
                <Target className="w-3.5 h-3.5 shrink-0" />
                <span>Today’s Goal</span>
              </>
            )}
          </span>
          <span className="text-neutral-600 dark:text-neutral-400">
            {formatMinutesCompact(todayTotalSeconds)} / {safeGoalMinutes}m
          </span>
        </div>

        <div className="h-1.5 w-full bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-black dark:bg-white origin-left transition-transform duration-300"
            style={{ transform: `scaleX(${clampedGoalPercent / 100})` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-snug">
            {goalMet
              ? "Target completed — keep building consistent mastery."
              : `${remainingMinutes}m left to hit today’s reading target.`}
          </p>
          {onOpenProgress && (
            <button
              type="button"
              onClick={onOpenProgress}
              className="text-[11px] font-semibold text-black dark:text-white hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <TrendingUp className="w-3 h-3" />
              <span>Stats</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
