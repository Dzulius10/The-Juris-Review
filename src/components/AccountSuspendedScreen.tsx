import { FormEvent, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  FileWarning,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { StudentProfile, UserModerationStatus } from "../types/journal";
import { tjrLogoUrl } from "../assets/media";

interface AccountSuspendedScreenProps {
  profile: StudentProfile;
  moderation: UserModerationStatus;
  onSubmitAppeal: (note: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AccountSuspendedScreen({
  profile,
  moderation,
  onSubmitAppeal,
  onSignOut,
}: AccountSuspendedScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [reviewOpen, setReviewOpen] = useState(false);
  const [appealNote, setAppealNote] = useState(moderation.appealNote ?? "");
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealSent, setAppealSent] = useState(Boolean(moderation.appealSubmittedAtMs));
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (moderation.appealSubmittedAtMs) {
      setAppealSent(true);
    }
  }, [moderation.appealSubmittedAtMs]);

  const remainingMs = Math.max(0, moderation.suspendedUntilMs - nowMs);
  const unlockTimeLabel = new Date(moderation.suspendedUntilMs).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  const handleAppealSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!appealNote.trim() || submittingAppeal) return;
    setSubmittingAppeal(true);
    setAppealError(null);
    try {
      await onSubmitAppeal(appealNote.trim());
      setAppealSent(true);
      setReviewOpen(false);
    } catch (err) {
      setAppealError(
        err instanceof Error ? err.message : "Could not submit review request."
      );
    } finally {
      setSubmittingAppeal(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-between px-4 py-6 sm:px-8">
      {/* Top Bar (WhatsApp-style restrained monochrome header) */}
      <header className="max-w-xl w-full mx-auto flex items-center justify-between gap-3 pb-4 border-b border-neutral-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={tjrLogoUrl}
            alt="The Juris Review"
            className="w-8 h-8 rounded-full border border-neutral-700 object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white truncate">
              The Juris Review
            </p>
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-400">
              Account Safety Notice
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-mono uppercase tracking-wider text-neutral-300 shrink-0">
          Restricted · 8h Hold
        </span>
      </header>

      {/* Main Centered WhatsApp-Style Restriction View */}
      <main className="max-w-lg w-full mx-auto my-8 space-y-6">
        <div className="rounded-3xl bg-neutral-950 border border-neutral-800 shadow-2xl p-6 sm:p-8 space-y-6 text-center">
          {/* Shield Alert Icon */}
          <div className="flex justify-center">
            <div className="relative">
              <div className="w-20 h-20 rounded-full bg-neutral-900 border border-neutral-700 flex items-center justify-center shadow-inner">
                <ShieldAlert className="w-10 h-10 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-white text-black border-2 border-neutral-950 flex items-center justify-center">
                <Clock className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <h1 className="font-display text-2xl sm:text-[26px] font-bold text-white leading-tight">
              This account is temporarily unavailable
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-md mx-auto">
              <span className="text-white font-semibold">{profile.displayName}</span>,
              your account received more than 5 community reports within the past 7 days.
              To protect chamber integrity, access is paused for{" "}
              <strong className="text-white font-semibold">8 hours</strong>.
            </p>
          </div>

          {/* Live Countdown Timer */}
          <div className="rounded-2xl bg-black border border-neutral-800 p-4 space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400">
              Time Remaining Until Restoration
            </p>
            <p className="font-mono text-3xl sm:text-4xl font-bold tracking-wider text-white tabular-nums">
              {formatCountdown(remainingMs)}
            </p>
            <p className="text-[11px] text-neutral-400">
              Unlocks automatically at <span className="text-neutral-200 font-medium">{unlockTimeLabel}</span>
            </p>
          </div>

          {/* WhatsApp-Style Restriction Details Card */}
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 divide-y divide-neutral-800/80 text-left text-xs">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-neutral-400">Reports in past 7 days</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {moderation.weeklyReportCount} reports (limit: 5)
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-neutral-400">Recent report category</span>
              <span className="text-neutral-200 font-medium text-right truncate max-w-[210px]">
                {moderation.lastReportReason || "Community guidelines review"}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-neutral-400">Restriction duration</span>
              <span className="font-mono text-neutral-200">8 Hours</span>
            </div>
          </div>

          {/* WhatsApp-Style Review Notice / Appeal Action */}
          <div className="space-y-3 text-left">
            {appealSent ? (
              <div className="rounded-2xl bg-neutral-900 border border-neutral-700 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-white">
                    Review request submitted
                  </p>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Founders have been notified of your appeal. Your restriction will also
                    automatically clear once the 8-hour timer reaches 00:00:00.
                  </p>
                </div>
              </div>
            ) : reviewOpen ? (
              <form
                onSubmit={handleAppealSubmit}
                className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <FileWarning className="w-4 h-4 text-neutral-300" />
                  <span>Tell Founders why this should be reviewed</span>
                </div>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={appealNote}
                  onChange={(e) => setAppealNote(e.target.value)}
                  placeholder="Provide brief context for our editorial Founders..."
                  className="w-full px-3 py-2 rounded-xl bg-black border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
                {appealError && (
                  <p className="text-[11px] text-white bg-black border border-neutral-700 rounded-lg px-2.5 py-1.5">
                    {appealError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewOpen(false)}
                    className="px-3.5 py-2 rounded-full border border-neutral-700 text-xs text-neutral-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAppeal || !appealNote.trim()}
                    className="px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    {submittingAppeal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit Review</span>
                  </button>
                </div>
              </form>
            ) : null}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {!appealSent && !reviewOpen && (
                <button
                  type="button"
                  onClick={() => setReviewOpen(true)}
                  className="flex-1 min-h-[44px] px-4 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Request a review</span>
                </button>
              )}
              <button
                type="button"
                disabled={signingOut}
                onClick={async () => {
                  setSigningOut(true);
                  try {
                    await onSignOut();
                  } finally {
                    setSigningOut(false);
                  }
                }}
                className="flex-1 min-h-[44px] px-4 rounded-full border border-neutral-700 bg-neutral-900 hover:border-white text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {signingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-neutral-500 leading-relaxed px-4">
          While restricted, chats, discussions, calls, and AI tools remain locked for 8 hours.
          Repeated violations across multiple weeks may result in permanent chamber removal.
        </p>
      </main>

      <footer className="max-w-xl w-full mx-auto pt-4 border-t border-neutral-900 text-center text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500">
        The Juris Review · Community Conduct &amp; Peer Safety
      </footer>
    </div>
  );
}
