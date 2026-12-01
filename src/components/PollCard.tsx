import React, { useEffect, useMemo, useState } from "react";
import { BarChart3, Check, Clock, EyeOff, Pencil } from "lucide-react";
import { DiscussionAttachmentPollMeta } from "../types/journal";

interface PollCardProps {
  poll: DiscussionAttachmentPollMeta;
  reactions?: Record<string, string[]>;
  currentUid?: string;
  isMine: boolean;
  onVote: (optionIndex: number, exclusive: boolean) => void;
  onInspectVoters?: (optionLabel: string, voterUids: string[]) => void;
  onEditPoll?: () => void;
}

function formatRemainingPollTime(closesAtMs: number, nowMs: number): string {
  const diff = closesAtMs - nowMs;
  if (diff <= 0) return "Poll closed";
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Closes in <1m";
  if (mins < 60) return `Closes in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return `Closes in ${hrs}h${remMins > 0 ? ` ${remMins}m` : ""}`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return `Closes in ${days}d${remHrs > 0 ? ` ${remHrs}h` : ""}`;
}

export const PollCard: React.FC<PollCardProps> = ({
  poll,
  reactions = {},
  currentUid,
  isMine,
  onVote,
  onInspectVoters,
  onEditPoll,
}) => {
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    setNowTick(Date.now());
    if (!poll.closesAtMs || poll.closesAtMs <= Date.now()) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [poll.closesAtMs]);

  const isExpired = Boolean(poll.closesAtMs && nowTick >= poll.closesAtMs);
  const deadlineLabel = poll.closesAtMs
    ? formatRemainingPollTime(poll.closesAtMs, nowTick)
    : null;

  const { optionVotes, totalUniqueVoters, maxVotes } = useMemo(() => {
    const voterSet = new Set<string>();
    let highest = 0;
    const counts = poll.options.map((_, idx) => {
      const uids = reactions[`__poll_${idx}`] ?? [];
      uids.forEach((u) => voterSet.add(u));
      if (uids.length > highest) highest = uids.length;
      return uids;
    });
    return {
      optionVotes: counts,
      totalUniqueVoters: voterSet.size,
      maxVotes: highest,
    };
  }, [poll.options, reactions]);

  return (
    <div
      data-testid="discussion-poll-card"
      className={`rounded-xl border p-3.5 space-y-3 min-w-[245px] max-w-[340px] shadow-sm ${
        isMine
          ? "border-neutral-600 bg-neutral-950 text-white"
          : "border-neutral-700 bg-neutral-950 text-white"
      }`}
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800 flex-wrap">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-700 text-[10px] font-mono uppercase tracking-wider text-neutral-200">
          <BarChart3 className="w-3.5 h-3.5 text-white shrink-0" />
          <span>{poll.allowMultiple ? "Poll · Multi-choice" : "Poll · Single choice"}</span>
        </div>
        <span className="text-[11px] font-mono font-semibold text-neutral-200 tabular-nums px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-800">
          {totalUniqueVoters} {totalUniqueVoters === 1 ? "vote" : "votes"}
        </span>
      </div>

      {(poll.anonymous || deadlineLabel) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {poll.anonymous && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-mono text-neutral-300">
              <EyeOff className="w-3 h-3 shrink-0" />
              <span>Anonymous votes</span>
            </span>
          )}
          {deadlineLabel && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono ${
                isExpired
                  ? "bg-neutral-900 border-red-900/70 text-red-300"
                  : "bg-neutral-900 border-neutral-800 text-neutral-300"
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>{deadlineLabel}</span>
            </span>
          )}
        </div>
      )}

      <p className="text-sm font-semibold leading-snug text-white">
        {poll.question}
      </p>

      <div className="space-y-2">
        {poll.options.map((optLabel, idx) => {
          const voters = optionVotes[idx] ?? [];
          const count = voters.length;
          const votedByMe = Boolean(currentUid && voters.includes(currentUid));
          const pct =
            totalUniqueVoters > 0
              ? Math.round((count / totalUniqueVoters) * 100)
              : 0;
          const isLeading = count > 0 && count === maxVotes;

          return (
            <button
              key={`${poll.id}-opt-${idx}`}
              type="button"
              disabled={isExpired}
              onClick={() => {
                if (!isExpired) onVote(idx, !poll.allowMultiple);
              }}
              aria-pressed={votedByMe}
              className={`relative w-full text-left rounded-xl border px-3 py-2.5 overflow-hidden transition-colors ${
                isExpired
                  ? "cursor-not-allowed opacity-80"
                  : "cursor-pointer"
              } ${
                votedByMe
                  ? "border-white bg-neutral-900"
                  : isLeading
                    ? "border-neutral-600 bg-neutral-900/70 hover:border-neutral-400"
                    : "border-neutral-800 bg-black/70 hover:border-neutral-600"
              }`}
            >
              <div className="relative flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-4 h-4 ${
                      poll.allowMultiple ? "rounded" : "rounded-full"
                    } border flex items-center justify-center shrink-0 transition-colors ${
                      votedByMe
                        ? "bg-white border-white text-black"
                        : "border-neutral-500 bg-neutral-950"
                    }`}
                  >
                    {votedByMe && <Check className="w-2.5 h-2.5 stroke-[2.75]" />}
                  </span>
                  <span className="text-xs font-medium text-white break-words">
                    {optLabel}
                  </span>
                </div>
                <span className="text-[11px] font-mono font-semibold tabular-nums shrink-0 text-neutral-100">
                  {count} · {pct}%
                </span>
              </div>

              {/* Dedicated high-visibility vote tally progress bar */}
              <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-800 overflow-hidden">
                <div
                  aria-hidden="true"
                  className={`h-full rounded-full transition-all duration-300 ${
                    votedByMe
                      ? "bg-white"
                      : isLeading
                        ? "bg-neutral-300"
                        : "bg-neutral-500"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800">
        {poll.anonymous ? (
          <span className="text-[10px] font-mono text-neutral-400">
            Anonymous votes · voter identities hidden
          </span>
        ) : onInspectVoters && totalUniqueVoters > 0 ? (
          <button
            type="button"
            onClick={() => {
              const summary = poll.options
                .map((o, idx) => `${o} (${(optionVotes[idx] ?? []).length})`)
                .join(" · ");
              const allVoters = Array.from(new Set(optionVotes.flat()));
              onInspectVoters(summary, allVoters);
            }}
            className="text-[11px] font-semibold text-neutral-200 hover:text-white hover:underline cursor-pointer"
          >
            View votes ({totalUniqueVoters})
          </button>
        ) : (
          <span className="text-[10px] font-mono text-neutral-500">
            {isExpired ? "Final results" : "Tap an option to vote"}
          </span>
        )}

        {onEditPoll && isMine && !isExpired && (
          <button
            type="button"
            onClick={onEditPoll}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-300 hover:text-white cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            <span>Edit poll</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const Poll = PollCard;


