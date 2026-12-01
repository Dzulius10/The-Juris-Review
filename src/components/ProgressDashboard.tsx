import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookCheck,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Target,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { JournalArticle, StudentProfile } from "../types/journal";
import { tjrLogoUrl } from "../assets/media";
import { EditorialImage } from "./EditorialImage";

interface ProgressDashboardProps {
  articles: JournalArticle[];
  readingProgress: Record<string, number>;
  studySecondsByDate: Record<string, number>;
  totalStudySeconds: number;
  dailyGoalMinutes: number;
  bookmarkedIds: string[];
  endorsedIds: string[];
  notesCount: number;
  profile: StudentProfile | null;
  onBack: () => void;
  onOpenArticle: (articleId: string) => void;
  onOpenAccount: () => void;
  onUpdateDailyGoal?: (minutes: number) => void;
}

const QUICK_GOAL_PRESETS = [15, 30, 45, 60, 90];
const CALENDAR_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatStudyDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return safe > 0 ? `<1m` : "0m";
}

export function computeStreaks(studySecondsByDate: Record<string, number>): {
  currentStreak: number;
  longestStreak: number;
  activeDaysCount: number;
} {
  const activeDates = Object.entries(studySecondsByDate)
    .filter(([, secs]) => secs > 0)
    .map(([dateKey]) => dateKey)
    .sort();

  const activeSet = new Set(activeDates);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const todayKey = toLocalDateKey(today);
  const yesterdayKey = toLocalDateKey(yesterday);

  // Current streak stays alive if user studied today OR yesterday
  let currentStreak = 0;
  if (activeSet.has(todayKey) || activeSet.has(yesterdayKey)) {
    const cursor = new Date(activeSet.has(todayKey) ? today : yesterday);
    while (activeSet.has(toLocalDateKey(cursor))) {
      currentStreak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  // Longest streak across all recorded dates
  let longestStreak = currentStreak;
  let run = 0;
  let prevTime: number | null = null;
  for (const key of activeDates) {
    const [yy, mm, dd] = key.split("-").map(Number);
    const t = new Date(yy, (mm || 1) - 1, dd || 1).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevTime = t;
  }

  return {
    currentStreak,
    longestStreak,
    activeDaysCount: activeDates.length,
  };
}

export function ProgressDashboard({
  articles,
  readingProgress,
  studySecondsByDate,
  totalStudySeconds,
  dailyGoalMinutes,
  bookmarkedIds,
  endorsedIds,
  notesCount,
  profile,
  onBack,
  onOpenArticle,
  onOpenAccount,
  onUpdateDailyGoal,
}: ProgressDashboardProps) {
  const [ledgerFilter, setLedgerFilter] = useState<
    "all" | "finished" | "in_progress"
  >("all");
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);

  const safeGoalMinutes = Math.max(5, dailyGoalMinutes || 30);
  const todayKey = toLocalDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const todaySeconds = studySecondsByDate[todayKey] ?? 0;
  const todayMinutesExact = todaySeconds / 60;
  const todayMinutesRounded = Math.floor(todaySeconds / 60);
  const todayRemainderSecs = todaySeconds % 60;

  const dailyGoalRawPct = (todaySeconds / (safeGoalMinutes * 60)) * 100;
  const dailyGoalPct = Math.min(100, Math.round(dailyGoalRawPct));
  const goalReached = todaySeconds >= safeGoalMinutes * 60;
  const remainingSeconds = Math.max(0, safeGoalMinutes * 60 - todaySeconds);
  const remainingMinutes = Math.ceil(remainingSeconds / 60);

  // SVG Circular Progress Ring geometry
  const ringRadius = 48;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringStrokeOffset =
    ringCircumference - (dailyGoalPct / 100) * ringCircumference;

  const { currentStreak, longestStreak, activeDaysCount } = useMemo(
    () => computeStreaks(studySecondsByDate),
    [studySecondsByDate]
  );

  const articleProgressList = useMemo(() => {
    return articles
      .map((article) => ({
        article,
        progress: readingProgress[article.id] ?? 0,
      }))
      .filter((item) => item.progress > 0)
      .sort((a, b) => b.progress - a.progress);
  }, [articles, readingProgress]);

  const finishedCount = useMemo(
    () =>
      Object.values(readingProgress).filter(
        (pct) => typeof pct === "number" && pct >= 95
      ).length,
    [readingProgress]
  );

  const inProgressCount = useMemo(
    () =>
      Object.values(readingProgress).filter(
        (pct) => typeof pct === "number" && pct > 0 && pct < 95
      ).length,
    [readingProgress]
  );

  const visibleLedger = useMemo(() => {
    if (ledgerFilter === "finished") {
      return articleProgressList.filter((item) => item.progress >= 95);
    }
    if (ledgerFilter === "in_progress") {
      return articleProgressList.filter(
        (item) => item.progress > 0 && item.progress < 95
      );
    }
    return articleProgressList;
  }, [articleProgressList, ledgerFilter]);

  // Build last 30 days for Recharts duration chart, 28 days for consistency grid, 14 days for PDF
  const last30Days = useMemo(() => {
    const days: Array<{
      dateKey: string;
      shortDay: string;
      axisLabel: string;
      fullDateLabel: string;
      dayNum: string;
      minutes: number;
      isToday: boolean;
    }> = [];
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = toLocalDateKey(d);
      const secs = studySecondsByDate[key] ?? 0;
      days.push({
        dateKey: key,
        shortDay: d.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2),
        axisLabel: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        fullDateLabel: d.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        }),
        dayNum: String(d.getDate()),
        minutes: Math.round((secs / 60) * 10) / 10,
        isToday: i === 0,
      });
    }
    return days;
  }, [studySecondsByDate]);

  const last28Days = useMemo(() => last30Days.slice(-28), [last30Days]);
  const last14Days = useMemo(() => last30Days.slice(-14), [last30Days]);
  const maxBarMinutes = Math.max(
    safeGoalMinutes,
    ...last30Days.map((d) => d.minutes),
    15
  );

  const goalHitDays28 = useMemo(
    () => last28Days.filter((d) => d.minutes >= safeGoalMinutes).length,
    [last28Days, safeGoalMinutes]
  );

  // Longitudinal monthly activity calendar
  const calendarMonthData = useMemo(() => {
    const now = new Date();
    const firstOfMonth = new Date(
      now.getFullYear(),
      now.getMonth() + calendarMonthOffset,
      1
    );
    const year = firstOfMonth.getFullYear();
    const month = firstOfMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leadingEmptyCount = firstOfMonth.getDay();
    const monthLabel = firstOfMonth.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });

    const days: Array<{
      dateKey: string;
      dayNumber: number;
      seconds: number;
      minutes: number;
      goalMet: boolean;
      isToday: boolean;
      isFuture: boolean;
    }> = [];

    let totalSecondsInMonth = 0;
    let activeDaysInMonth = 0;
    let goalHitDaysInMonth = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateObj = new Date(year, month, day);
      const dateKey = toLocalDateKey(dateObj);
      const seconds = studySecondsByDate[dateKey] ?? 0;
      const minutes = Math.round((seconds / 60) * 10) / 10;
      const goalMet = seconds >= safeGoalMinutes * 60;
      if (seconds > 0) {
        totalSecondsInMonth += seconds;
        activeDaysInMonth += 1;
      }
      if (goalMet) {
        goalHitDaysInMonth += 1;
      }
      days.push({
        dateKey,
        dayNumber: day,
        seconds,
        minutes,
        goalMet,
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
      });
    }

    return {
      monthLabel,
      leadingEmptyCount,
      days,
      totalSecondsInMonth,
      activeDaysInMonth,
      goalHitDaysInMonth,
    };
  }, [calendarMonthOffset, safeGoalMinutes, studySecondsByDate, todayKey]);

  const selectedDayDetails = useMemo(() => {
    const [yy, mm, dd] = selectedDateKey.split("-").map(Number);
    const d = new Date(yy, (mm || 1) - 1, dd || 1);
    const formattedDate = d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const seconds = studySecondsByDate[selectedDateKey] ?? 0;
    const goalTargetSeconds = safeGoalMinutes * 60;
    const pct = Math.min(100, Math.round((seconds / goalTargetSeconds) * 100));
    const goalMet = seconds >= goalTargetSeconds;
    return {
      dateKey: selectedDateKey,
      formattedDate,
      seconds,
      pct,
      goalMet,
      statusLabel: goalMet
        ? "Goal Met"
        : seconds > 0
          ? "Studied"
          : "No study recorded",
    };
  }, [safeGoalMinutes, selectedDateKey, studySecondsByDate]);

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Utility Bar */}
      <div className="print:hidden border-b border-neutral-800 bg-neutral-950">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-700 text-xs font-medium text-white hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Back</span>
            </button>
            <span className="hidden sm:inline text-neutral-700">|</span>
            <span className="hidden sm:inline text-xs font-mono text-neutral-400 truncate">
              THE JURIS REVIEW · STUDY PROGRESS &amp; TELEMETRY
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenAccount}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-700 text-xs font-medium text-white hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{profile ? profile.displayName : "Create Account / Sync"}</span>
          </button>
        </div>
      </div>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8 pb-16 space-y-6">
        {/* Header */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="pb-6 border-b border-neutral-800 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
        >
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
              Reading Telemetry &amp; Milestones
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white mt-1.5">
              Study Progress Dashboard
            </h1>
            <p className="text-sm text-neutral-400 mt-1.5 max-w-2xl leading-relaxed">
              Live tracking of your daily study target, reading streak, completed
              essays, and longitudinal legal study calendar across The Juris Review.
            </p>
          </div>

          <div className="print:hidden flex flex-wrap items-center gap-2 shrink-0">
            {!profile && (
              <button
                type="button"
                onClick={onOpenAccount}
                className="px-4 py-2 text-xs font-medium rounded-full border border-neutral-700 text-white hover:border-white cursor-pointer transition-colors"
              >
                Sign Up / Log In to Sync
              </button>
            )}
          </div>
        </motion.section>

        {/* Daily Study Goal Progress Ring & Bar Spotlight */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.03 }}
          aria-label="Daily Study Goal Progress"
          className="p-6 sm:p-7 rounded-2xl border border-neutral-800 bg-neutral-950 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          {/* Visual SVG Progress Ring */}
          <div className="lg:col-span-4 flex items-center gap-5">
            <div
              className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0"
              role="progressbar"
              aria-valuenow={dailyGoalPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Daily study goal progress: ${dailyGoalPct}% of ${safeGoalMinutes} minutes`}
            >
              <svg
                viewBox="0 0 120 120"
                className="w-full h-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="60"
                  cy="60"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="10"
                  className="stroke-neutral-800"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringStrokeOffset}
                  className="stroke-white transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-2xl sm:text-3xl font-semibold text-white tabular-nums leading-none">
                  {dailyGoalPct}%
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 mt-1">
                  {goalReached ? "Goal Met" : "Today"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                <Target className="w-3.5 h-3.5 text-white shrink-0" />
                <span>Daily Study Goal</span>
              </div>
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="font-display text-2xl sm:text-3xl font-semibold text-white tabular-nums">
                  {todayMinutesRounded}m
                  {todayMinutesRounded === 0 && todayRemainderSecs > 0
                    ? ` ${todayRemainderSecs}s`
                    : ""}
                </span>
                <span className="text-xs sm:text-sm text-neutral-400 tabular-nums">
                  / {safeGoalMinutes} min target
                </span>
              </div>
              <p className="text-xs text-neutral-400 flex items-center gap-1.5">
                {goalReached ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                    <span className="font-medium text-white">
                      Target achieved for today ({Math.round(todayMinutesExact)}m studied)
                    </span>
                  </>
                ) : (
                  <span>
                    <span className="font-medium text-white tabular-nums">
                      {remainingMinutes} min
                    </span>{" "}
                    remaining to reach today&apos;s target
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Linear Progress Bar + Milestone Ticks & Goal Switcher */}
          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-neutral-400 tabular-nums">
                <span>0m</span>
                <span>{Math.round(safeGoalMinutes * 0.25)}m</span>
                <span>{Math.round(safeGoalMinutes * 0.5)}m</span>
                <span>{Math.round(safeGoalMinutes * 0.75)}m</span>
                <span className="font-semibold text-white">
                  {safeGoalMinutes}m goal
                </span>
              </div>

              <div className="relative h-3 w-full bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${dailyGoalPct}%` }}
                />
                {/* Quarter milestone dividers */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/4 w-px bg-black/40"
                />
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/2 w-px bg-black/40"
                />
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-3/4 w-px bg-black/40"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs text-neutral-400 tabular-nums">
                Goal met on{" "}
                <span className="font-semibold text-white">
                  {goalHitDays28} of last 28 days
                </span>{" "}
                while reading or studying with TJR AI.
              </p>

              {onUpdateDailyGoal ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-mono text-neutral-400 mr-1">
                    Target:
                  </span>
                  {QUICK_GOAL_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onUpdateDailyGoal(mins)}
                      aria-pressed={safeGoalMinutes === mins}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded-full border cursor-pointer tabular-nums transition-colors ${
                        safeGoalMinutes === mins
                          ? "bg-white text-black border-white font-semibold"
                          : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="text-xs font-medium underline text-white cursor-pointer self-start sm:self-auto"
                >
                  Adjust daily goal ({safeGoalMinutes}m)
                </button>
              )}
            </div>
          </div>
        </motion.section>

        {/* Primary KPI Metrics */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.06 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {/* Streak */}
          <div className="p-5 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 hover:border-neutral-700 transition-colors flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-neutral-400">
              <span>Reading Streak</span>
              <span className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                <Flame className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-semibold text-white tabular-nums">
                {currentStreak}
              </span>
              <span className="text-xs text-neutral-400">
                {currentStreak === 1 ? "day" : "days"}
              </span>
            </div>
            <p className="text-xs text-neutral-400 tabular-nums pt-2 border-t border-neutral-900">
              Best streak: {longestStreak} {longestStreak === 1 ? "day" : "days"} ·{" "}
              {activeDaysCount} active
            </p>
          </div>

          {/* Articles Finished */}
          <div className="p-5 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 hover:border-neutral-700 transition-colors flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-neutral-400">
              <span>Articles Finished</span>
              <span className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                <BookCheck className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-semibold text-white tabular-nums">
                {finishedCount}
              </span>
              <span className="text-xs text-neutral-400 tabular-nums">
                of {articles.length} readings
              </span>
            </div>
            <p className="text-xs text-neutral-400 tabular-nums pt-2 border-t border-neutral-900">
              {inProgressCount} currently in progress
            </p>
          </div>

          {/* Time Spent Studying */}
          <div className="p-5 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 hover:border-neutral-700 transition-colors flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-neutral-400">
              <span>Total Study Time</span>
              <span className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-semibold text-white tabular-nums">
                {formatStudyDuration(totalStudySeconds)}
              </span>
            </div>
            <div className="space-y-1.5 pt-2 border-t border-neutral-900">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400 tabular-nums">
                <span>Today: {todayMinutesRounded}m</span>
                <span>Goal: {safeGoalMinutes}m</span>
              </div>
              <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white origin-left transition-transform duration-300"
                  style={{ transform: `scaleX(${dailyGoalPct / 100})` }}
                />
              </div>
            </div>
          </div>

          {/* Study Engagement */}
          <div className="p-5 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 hover:border-neutral-700 transition-colors flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-neutral-400">
              <span>Library &amp; Notes</span>
              <span className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                <Award className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-semibold text-white tabular-nums">
                {bookmarkedIds.length}
              </span>
              <span className="text-xs text-neutral-400">
                saved essays
              </span>
            </div>
            <p className="text-xs text-neutral-400 tabular-nums pt-2 border-t border-neutral-900">
              {endorsedIds.length} endorsed · {notesCount} margin notes
            </p>
          </div>
        </motion.section>

        {/* Visual Charts Row */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.08 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          {/* 30-Day Interactive Study Duration Chart (Recharts) */}
          <div className="lg:col-span-7 p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  30-Day Study Duration
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Interactive daily reading and study minutes vs your{" "}
                  <span className="text-white font-medium tabular-nums">
                    {safeGoalMinutes}-minute
                  </span>{" "}
                  daily target.
                </p>
              </div>
              <span className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-300 shrink-0">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>

            <div className="h-[230px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={last30Days}
                  margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#262626"
                  />
                  <XAxis
                    dataKey="axisLabel"
                    tick={{ fill: "#737373", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#262626" }}
                    interval={4}
                  />
                  <YAxis
                    tick={{ fill: "#737373", fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, Math.ceil(maxBarMinutes * 1.1)]}
                    unit="m"
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.06)" }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0]?.payload as
                        | (typeof last30Days)[number]
                        | undefined;
                      if (!item) return null;
                      const met = item.minutes >= safeGoalMinutes;
                      return (
                        <div className="rounded-xl border border-neutral-700 bg-black/95 px-3 py-2 text-xs shadow-xl">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                            {item.fullDateLabel}
                            {item.isToday ? " · Today" : ""}
                          </p>
                          <p className="mt-1 font-semibold text-white tabular-nums">
                            {item.minutes.toFixed(1)} min studied
                          </p>
                          <p className="text-[11px] text-neutral-300 mt-0.5">
                            {met
                              ? `Daily goal met (${safeGoalMinutes}m)`
                              : item.minutes > 0
                                ? `${Math.max(0, safeGoalMinutes - item.minutes).toFixed(1)}m below goal`
                                : "No study recorded"}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine
                    y={safeGoalMinutes}
                    stroke="#737373"
                    strokeDasharray="4 4"
                    label={{
                      value: `${safeGoalMinutes}m goal`,
                      position: "insideTopRight",
                      fill: "#a3a3a3",
                      fontSize: 10,
                    }}
                  />
                  <Bar
                    dataKey="minutes"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={14}
                  >
                    {last30Days.map((entry) => (
                      <Cell
                        key={entry.dateKey}
                        fill={
                          entry.minutes >= safeGoalMinutes
                            ? "#ffffff"
                            : entry.minutes > 0
                              ? "#a3a3a3"
                              : "#262626"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 28-Day Streak Matrix */}
          <div className="lg:col-span-5 p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-5 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                28-Day Streak Matrix
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Each cell represents one day over the past four weeks.
              </p>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {last28Days.map((day) => {
                const ratio = day.minutes / Math.max(1, safeGoalMinutes);
                const cellClass =
                  day.minutes <= 0
                    ? "bg-neutral-900 border-neutral-800 text-neutral-500"
                    : ratio < 0.4
                      ? "bg-neutral-700 border-neutral-600 text-white"
                      : ratio < 0.9
                        ? "bg-neutral-300 border-neutral-200 text-black"
                        : "bg-white border-white text-black";

                return (
                  <div
                    key={day.dateKey}
                    title={`${day.dateKey}: ${day.minutes} minutes studied`}
                    className={`aspect-square rounded-lg border flex flex-col items-center justify-center text-[11px] font-mono tabular-nums transition-transform hover:scale-105 ${cellClass} ${
                      day.isToday
                        ? "ring-2 ring-offset-2 ring-white ring-offset-neutral-950"
                        : ""
                    }`}
                  >
                    <span>{day.dayNum}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400 pt-2 border-t border-neutral-900">
              <span>Less</span>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-neutral-900 border border-neutral-700" />
                <span className="w-3 h-3 rounded-xs bg-neutral-700" />
                <span className="w-3 h-3 rounded-xs bg-neutral-300" />
                <span className="w-3 h-3 rounded-xs bg-white" />
              </div>
              <span>Goal+</span>
            </div>
          </div>
        </motion.section>

        {/* Longitudinal Monthly Study Activity Calendar */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.12 }}
          aria-label="Longitudinal Study Activity Calendar"
          className="p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-400">
                <Calendar className="w-3.5 h-3.5 text-white" />
                <span>Longitudinal Study Log</span>
              </div>
              <h2 className="font-display text-xl font-semibold text-white">
                {calendarMonthData.monthLabel}
              </h2>
              <p className="text-xs text-neutral-400 tabular-nums">
                {calendarMonthData.activeDaysInMonth} active{" "}
                {calendarMonthData.activeDaysInMonth === 1 ? "day" : "days"} ·{" "}
                {calendarMonthData.goalHitDaysInMonth} goal{" "}
                {calendarMonthData.goalHitDaysInMonth === 1 ? "hit" : "hits"} ·{" "}
                {formatStudyDuration(calendarMonthData.totalSecondsInMonth)} total this
                month
              </p>
            </div>

            <div className="print:hidden flex items-center gap-1.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setCalendarMonthOffset((o) => o - 1)}
                aria-label="Previous month"
                title="Previous month"
                className="w-9 h-9 rounded-lg border border-neutral-800 bg-black text-white hover:border-neutral-600 inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalendarMonthOffset(0);
                  setSelectedDateKey(todayKey);
                }}
                className="px-3 h-9 rounded-lg border border-neutral-800 bg-black text-xs font-medium text-white hover:border-neutral-600 cursor-pointer transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCalendarMonthOffset((o) => Math.min(0, o + 1))}
                disabled={calendarMonthOffset >= 0}
                aria-label="Next month"
                title="Next month"
                className="w-9 h-9 rounded-lg border border-neutral-800 bg-black text-white hover:border-neutral-600 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Month Grid */}
            <div className="lg:col-span-8 space-y-2">
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {CALENDAR_WEEKDAYS.map((wd) => (
                  <span
                    key={wd}
                    className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 py-1"
                  >
                    {wd}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: calendarMonthData.leadingEmptyCount }).map(
                  (_, idx) => (
                    <div
                      key={`pad-${idx}`}
                      aria-hidden="true"
                      className="h-12 sm:h-14 rounded-lg bg-transparent"
                    />
                  )
                )}

                {calendarMonthData.days.map((day) => {
                  const ratio = day.minutes / Math.max(1, safeGoalMinutes);
                  const isSelected = selectedDateKey === day.dateKey;
                  const intensityClass = day.isFuture
                    ? "bg-transparent border-neutral-900 text-neutral-700"
                    : day.seconds <= 0
                      ? "bg-black border-neutral-800 text-neutral-400"
                      : ratio < 0.4
                        ? "bg-neutral-800 border-neutral-700 text-white"
                        : ratio < 0.9
                          ? "bg-neutral-300 border-neutral-200 text-black"
                          : "bg-white border-white text-black";

                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(day.dateKey)}
                      title={`${day.dateKey}: ${formatStudyDuration(day.seconds)} studied`}
                      className={`h-12 sm:h-14 rounded-lg border px-1.5 py-1 flex flex-col items-center justify-between text-center cursor-pointer transition-all ${intensityClass} ${
                        isSelected
                          ? "ring-2 ring-offset-2 ring-white ring-offset-neutral-950"
                          : day.isToday
                            ? "ring-1 ring-white"
                            : "hover:border-neutral-500"
                      }`}
                    >
                      <span className="text-[11px] font-mono tabular-nums font-semibold leading-none self-start">
                        {day.dayNumber}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums leading-none truncate max-w-full opacity-90">
                        {day.seconds > 0 ? formatStudyDuration(day.seconds) : "—"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] font-mono text-neutral-400 border-t border-neutral-900">
                <span>Tap any date to inspect daily minutes</span>
                <div className="flex items-center gap-1.5">
                  <span>0m</span>
                  <span className="w-3 h-3 rounded-xs bg-black border border-neutral-700" />
                  <span className="w-3 h-3 rounded-xs bg-neutral-800" />
                  <span className="w-3 h-3 rounded-xs bg-neutral-300" />
                  <span className="w-3 h-3 rounded-xs bg-white" />
                  <span>Goal+</span>
                </div>
              </div>
            </div>

            {/* Selected Day Inspector */}
            <div className="lg:col-span-4 p-5 rounded-xl border border-neutral-800 bg-black space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Selected Date
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    {selectedDayDetails.formattedDate}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[10px] font-mono uppercase tracking-wider border shrink-0 ${
                    selectedDayDetails.goalMet
                      ? "bg-white text-black border-white font-semibold"
                      : selectedDayDetails.seconds > 0
                        ? "border-neutral-600 text-white"
                        : "border-neutral-800 text-neutral-400"
                  }`}
                >
                  {selectedDayDetails.statusLabel}
                </span>
              </div>

              <div className="space-y-1">
                <p className="font-display text-3xl font-semibold text-white tabular-nums">
                  {formatStudyDuration(selectedDayDetails.seconds)}
                </p>
                <p className="text-xs text-neutral-400 tabular-nums">
                  {selectedDayDetails.pct}% of {safeGoalMinutes}-minute daily target
                </p>
              </div>

              <div className="h-2 w-full bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: `${selectedDayDetails.pct}%` }}
                />
              </div>

              <p className="text-xs text-neutral-400 leading-relaxed">
                Includes active reading inside essays and focused legal study sessions
                with TJR AI.
              </p>
            </div>
          </div>
        </motion.section>

        {/* Reading Completion Ledger */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.16 }}
          className="p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Reading Completion Ledger
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Essays automatically mark complete at 95% scroll depth.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `Started (${articleProgressList.length})` },
                  { id: "finished", label: `Finished (${finishedCount})` },
                  { id: "in_progress", label: `In Progress (${inProgressCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer tabular-nums transition-colors ${
                    ledgerFilter === tab.id
                      ? "bg-white text-black border-white font-semibold"
                      : "bg-black border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleLedger.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-neutral-800 rounded-xl bg-black/50">
              <p className="text-sm font-medium text-white">
                {articleProgressList.length === 0
                  ? "No reading sessions recorded yet"
                  : "No essays in this filter"}
              </p>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                Open any essay from The Juris Review Channel to start tracking your
                reading progress, streak, and study duration.
              </p>
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-white text-black hover:bg-neutral-200 cursor-pointer transition-colors"
              >
                Browse Readings
              </button>
            </div>
          ) : (
            <div className="divide-y divide-neutral-900">
              {visibleLedger.map(({ article, progress }) => {
                const isDone = progress >= 95;
                return (
                  <div
                    key={article.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-14 h-14 rounded-xl overflow-hidden border border-neutral-800 shrink-0 bg-neutral-900">
                        <EditorialImage
                          src={article.image ?? tjrLogoUrl}
                          alt={article.title}
                          title={article.title}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400">
                          <span>{article.column ?? article.subject}</span>
                          <span>·</span>
                          <span>{article.readTimeMinutes} min read</span>
                        </div>
                        <h3 className="text-sm font-semibold text-white truncate">
                          {article.title}
                        </h3>
                        <div className="flex items-center gap-2 max-w-xs">
                          <div className="flex-1 h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-white origin-left transition-transform duration-300"
                              style={{ transform: `scaleX(${Math.min(1, progress / 100)})` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono text-neutral-400 tabular-nums shrink-0">
                            {isDone ? "Finished" : `${progress}%`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenArticle(article.id)}
                      className="px-3.5 py-2 text-xs font-medium rounded-xl border border-neutral-800 bg-black text-white hover:bg-white hover:text-black inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer transition-colors"
                    >
                      <span>{isDone ? "Review" : "Continue"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </motion.section>
      </main>
    </div>
  );
}
