import React, { useMemo, useState } from "react";
import {
  AudioLines,
  Calendar,
  Clock,
  Phone,
  Plus,
  Send,
  Video,
  X,
} from "lucide-react";

export interface ScheduleCallRoomOption {
  kind: "private" | "public" | "chamber";
  id: string;
  label: string;
  roomTitle: string;
}

export interface ScheduleCallSubmitPayload {
  roomKind: "private" | "public" | "chamber";
  roomId: string;
  roomTitle: string;
  title: string;
  description?: string;
  mode: "audio" | "video";
  startsAtMs: number;
  endsAtMs: number;
  dateLabel: string;
  timeRangeLabel: string;
}

interface ScheduleCallModalProps {
  open: boolean;
  defaultOrganizerName?: string;
  roomOptions: ScheduleCallRoomOption[];
  initialRoomKey?: string;
  isRoomVoiceChatOnly: (
    kind: "private" | "public" | "chamber",
    id: string
  ) => boolean;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (payload: ScheduleCallSubmitPayload) => Promise<void> | void;
}

function toLocalDateInput(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTimeInput(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function getDefaultStartSlot(): { dateStr: string; startTimeStr: string; endTimeStr: string } {
  const nextSlot = new Date(Date.now() + 30 * 60_000);
  const mins = nextSlot.getMinutes();
  nextSlot.setMinutes(mins < 30 ? 30 : 0, 0, 0);
  if (mins >= 30) nextSlot.setHours(nextSlot.getHours() + 1);
  const endSlot = new Date(nextSlot.getTime() + 30 * 60_000);
  return {
    dateStr: toLocalDateInput(nextSlot),
    startTimeStr: toLocalTimeInput(nextSlot),
    endTimeStr: toLocalTimeInput(endSlot),
  };
}

function formatDateAndRange(
  start: Date,
  end: Date
): { dateLabel: string; timeRangeLabel: string } {
  const now = new Date();
  const todayStr = toLocalDateInput(now);
  const tmr = new Date(now);
  tmr.setDate(now.getDate() + 1);
  const tmrStr = toLocalDateInput(tmr);
  const pickedStr = toLocalDateInput(start);
  const shortMonthDay = start.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

  const dateLabel =
    pickedStr === todayStr
      ? `Today, ${shortMonthDay}`
      : pickedStr === tmrStr
        ? `Tomorrow, ${shortMonthDay}`
        : start.toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
          });

  const fmt12 = (dt: Date) =>
    dt.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  const startPeriod = start.getHours() >= 12 ? "PM" : "AM";
  const endPeriod = end.getHours() >= 12 ? "PM" : "AM";
  const startNoMeridiem = fmt12(start).replace(/\s?(AM|PM)$/i, "");
  const timeRangeLabel =
    startPeriod === endPeriod
      ? `${startNoMeridiem} – ${fmt12(end)}`
      : `${fmt12(start)} – ${fmt12(end)}`;

  return { dateLabel, timeRangeLabel };
}

export const ScheduleCallModal: React.FC<ScheduleCallModalProps> = ({
  open,
  defaultOrganizerName,
  roomOptions,
  initialRoomKey,
  isRoomVoiceChatOnly,
  submitLabel = "Schedule & Send",
  onClose,
  onSubmit,
}) => {
  const defaults = useMemo(() => getDefaultStartSlot(), [open]);

  const resolvedInitialRoom = useMemo(() => {
    if (
      initialRoomKey &&
      roomOptions.some((r) => `${r.kind}:${r.id}` === initialRoomKey)
    ) {
      return initialRoomKey;
    }
    const first = roomOptions[0];
    return first ? `${first.kind}:${first.id}` : "";
  }, [initialRoomKey, roomOptions, open]);

  const [roomKey, setRoomKey] = useState(resolvedInitialRoom);
  const [callName, setCallName] = useState("");
  const [description, setDescription] = useState("");
  const [dateStr, setDateStr] = useState(defaults.dateStr);
  const [startTimeStr, setStartTimeStr] = useState(defaults.startTimeStr);
  const [hasEndTime, setHasEndTime] = useState(false);
  const [endTimeStr, setEndTimeStr] = useState(defaults.endTimeStr);
  const [mode, setMode] = useState<"audio" | "video">("video");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const slot = getDefaultStartSlot();
    setRoomKey(resolvedInitialRoom);
    setCallName("");
    setDescription("");
    setDateStr(slot.dateStr);
    setStartTimeStr(slot.startTimeStr);
    setHasEndTime(false);
    setEndTimeStr(slot.endTimeStr);
    const [k, id] = resolvedInitialRoom.split(":") as [
      "private" | "public" | "chamber" | undefined,
      string | undefined,
    ];
    setMode(k && id && isRoomVoiceChatOnly(k, id) ? "audio" : "video");
    setErrorMsg(null);
    setSubmitting(false);
  }, [open, resolvedInitialRoom]);

  if (!open) return null;

  const [selectedKind, selectedId] = roomKey.split(":") as [
    "private" | "public" | "chamber" | undefined,
    string | undefined,
  ];
  const voiceOnly = Boolean(
    selectedKind && selectedId && isRoomVoiceChatOnly(selectedKind, selectedId)
  );
  const effectiveMode: "audio" | "video" = voiceOnly ? "audio" : mode;
  const fallbackTitle = `${defaultOrganizerName?.trim() || "Member"}'s call`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedKind || !selectedId) {
      setErrorMsg("Select a chat, group, or discussion room.");
      return;
    }

    const startDt = new Date(`${dateStr}T${startTimeStr}`);
    if (Number.isNaN(startDt.getTime())) {
      setErrorMsg("Select a valid start date and time.");
      return;
    }

    let endDt = new Date(startDt.getTime() + 30 * 60_000);
    if (hasEndTime) {
      const parsedEnd = new Date(`${dateStr}T${endTimeStr}`);
      if (Number.isNaN(parsedEnd.getTime())) {
        setErrorMsg("Select a valid end time.");
        return;
      }
      if (parsedEnd.getTime() <= startDt.getTime()) {
        // If user sets an end time earlier than start time (past midnight), advance by 1 day
        parsedEnd.setDate(parsedEnd.getDate() + 1);
      }
      endDt = parsedEnd;
    }

    const matchedRoom = roomOptions.find(
      (r) => r.kind === selectedKind && r.id === selectedId
    );
    const { dateLabel, timeRangeLabel } = formatDateAndRange(startDt, endDt);

    setSubmitting(true);
    try {
      await onSubmit({
        roomKind: selectedKind,
        roomId: selectedId,
        roomTitle: matchedRoom?.roomTitle || "Discussion Room",
        title: callName.trim() || fallbackTitle,
        ...(description.trim() ? { description: description.trim() } : {}),
        mode: effectiveMode,
        startsAtMs: startDt.getTime(),
        endsAtMs: endDt.getTime(),
        dateLabel,
        timeRangeLabel,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not schedule call."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Schedule Call"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close schedule call"
              className="w-10 h-10 -ml-1 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold text-white truncate">
              Schedule call
            </h2>
          </div>

          <button
            type="submit"
            disabled={submitting || !roomKey}
            aria-label={submitLabel}
            className="min-h-[38px] px-4 rounded-full bg-white text-black hover:bg-neutral-200 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitLabel}</span>
          </button>
        </div>

        {/* WhatsApp-Fidelity Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Room / Contact Row */}
          <div>
            <label
              htmlFor="schedule-call-room"
              className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5"
            >
              Chat / Room
            </label>
            <select
              id="schedule-call-room"
              value={roomKey}
              onChange={(e) => {
                const next = e.target.value;
                setRoomKey(next);
                const [k, id] = next.split(":") as [
                  "private" | "public" | "chamber" | undefined,
                  string | undefined,
                ];
                if (k && id && isRoomVoiceChatOnly(k, id)) {
                  setMode("audio");
                }
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-black border border-neutral-800 focus:border-white text-sm text-white focus:outline-none"
            >
              {roomOptions.length === 0 && (
                <option value="" disabled>
                  No rooms available
                </option>
              )}
              {roomOptions.map((opt) => (
                <option key={`${opt.kind}:${opt.id}`} value={`${opt.kind}:${opt.id}`}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Call Name & Description */}
          <div className="rounded-xl bg-neutral-900/70 border border-neutral-800 divide-y divide-neutral-800">
            <div className="px-3.5 py-2.5">
              <label htmlFor="schedule-call-name" className="sr-only">
                Call name
              </label>
              <input
                id="schedule-call-name"
                type="text"
                value={callName}
                onChange={(e) => setCallName(e.target.value)}
                maxLength={100}
                placeholder="Call name"
                className="w-full bg-transparent text-sm text-white placeholder:text-neutral-500 focus:outline-none"
              />
            </div>
            <div className="px-3.5 py-2.5">
              <label htmlFor="schedule-call-desc" className="sr-only">
                Description (optional)
              </label>
              <textarea
                id="schedule-call-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={280}
                placeholder="Description (optional)"
                className="w-full resize-none bg-transparent text-xs sm:text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Starts & Optional End Time */}
          <div className="rounded-xl bg-neutral-900/70 border border-neutral-800 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-neutral-300 inline-flex items-center gap-2 shrink-0">
                <Calendar className="w-4 h-4 text-neutral-400" />
                <span>Starts</span>
              </span>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                <input
                  type="date"
                  value={dateStr}
                  min={toLocalDateInput(new Date())}
                  onChange={(e) => setDateStr(e.target.value)}
                  aria-label="Start date"
                  required
                  className="px-2.5 py-1.5 rounded-lg bg-black border border-neutral-800 text-xs text-white focus:outline-none focus:border-white"
                />
                <input
                  type="time"
                  value={startTimeStr}
                  onChange={(e) => setStartTimeStr(e.target.value)}
                  aria-label="Start time"
                  required
                  className="px-2.5 py-1.5 rounded-lg bg-black border border-neutral-800 text-xs text-white focus:outline-none focus:border-white"
                />
              </div>
            </div>

            {!hasEndTime ? (
              <button
                type="button"
                onClick={() => {
                  const base = new Date(`${dateStr}T${startTimeStr}`);
                  if (!Number.isNaN(base.getTime())) {
                    setEndTimeStr(
                      toLocalTimeInput(new Date(base.getTime() + 45 * 60_000))
                    );
                  }
                  setHasEndTime(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:underline cursor-pointer pt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add end time</span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800">
                <span className="text-xs font-medium text-neutral-300 inline-flex items-center gap-2 shrink-0">
                  <Clock className="w-4 h-4 text-neutral-400" />
                  <span>Ends</span>
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={endTimeStr}
                    onChange={(e) => setEndTimeStr(e.target.value)}
                    aria-label="End time"
                    required
                    className="px-2.5 py-1.5 rounded-lg bg-black border border-neutral-800 text-xs text-white focus:outline-none focus:border-white"
                  />
                  <button
                    type="button"
                    onClick={() => setHasEndTime(false)}
                    aria-label="Remove end time"
                    title="Remove end time"
                    className="w-8 h-8 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Call Type */}
          <div className="rounded-xl bg-neutral-900/70 border border-neutral-800 px-3.5 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-neutral-300">Call type</span>
            {voiceOnly ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold">
                <AudioLines className="w-3.5 h-3.5" />
                <span>Voice Chat Only</span>
              </span>
            ) : (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode("video")}
                  aria-label="Video call"
                  title="Video call"
                  className={`min-h-[36px] px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    effectiveMode === "video"
                      ? "bg-white text-black border-white"
                      : "bg-black border-neutral-800 text-neutral-300 hover:border-neutral-600"
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("audio")}
                  aria-label="Voice call"
                  title="Voice call"
                  className={`min-h-[36px] px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    effectiveMode === "audio"
                      ? "bg-white text-black border-white"
                      : "bg-black border-neutral-800 text-neutral-300 hover:border-neutral-600"
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Voice</span>
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs text-red-400 bg-red-950/30 border border-red-900/60 rounded-xl px-3 py-2"
            >
              {errorMsg}
            </p>
          )}
        </div>
      </form>
    </div>
  );
};
