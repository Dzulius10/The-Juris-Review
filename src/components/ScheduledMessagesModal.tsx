import React, { useState } from "react";
import { CalendarClock, Clock, Send, Trash2, X } from "lucide-react";

export interface ScheduledMessageItem {
  id: string;
  roomKind: "public" | "private" | "chamber";
  roomId: string;
  roomTitle: string;
  body: string;
  sendAtMs: number;
  createdAtMs: number;
}

interface ScheduledMessagesModalProps {
  open: boolean;
  onClose: () => void;
  activeRoomTitle: string;
  initialDraftBody: string;
  queuedMessages: ScheduledMessageItem[];
  onSchedule: (input: { body: string; sendAtMs: number }) => void;
  onSendNow: (id: string) => void;
  onDelete: (id: string) => void;
}

function defaultDateTimeInputs(): { date: string; time: string } {
  const future = new Date(Date.now() + 30 * 60_000);
  const yyyy = future.getFullYear();
  const mm = String(future.getMonth() + 1).padStart(2, "0");
  const dd = String(future.getDate()).padStart(2, "0");
  const hh = String(future.getHours()).padStart(2, "0");
  const min = String(future.getMinutes()).padStart(2, "0");
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

export const ScheduledMessagesModal: React.FC<ScheduledMessagesModalProps> = ({
  open,
  onClose,
  activeRoomTitle,
  initialDraftBody,
  queuedMessages,
  onSchedule,
  onSendNow,
  onDelete,
}) => {
  const defaults = defaultDateTimeInputs();
  const [body, setBody] = useState(initialDraftBody);
  const [dateStr, setDateStr] = useState(defaults.date);
  const [timeStr, setTimeStr] = useState(defaults.time);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const clean = body.trim();
    if (!clean) {
      setError("Enter the message you want to schedule.");
      return;
    }
    const target = new Date(`${dateStr}T${timeStr}`);
    if (Number.isNaN(target.getTime()) || target.getTime() <= Date.now() + 10_000) {
      setError("Pick a date and time at least 1 minute in the future.");
      return;
    }
    onSchedule({ body: clean, sendAtMs: target.getTime() });
    setBody("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Schedule message"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarClock className="w-5 h-5 text-white shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-white truncate">
                Schedule Message
              </h3>
              <p className="text-[11px] text-neutral-400 truncate">
                Queue for {activeRoomTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scheduled messages"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                Message
              </label>
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a scheduled note, seminar reminder, or brief…"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-neutral-800 focus:border-white text-sm text-white placeholder:text-neutral-600 focus:outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black border border-neutral-800 focus:border-white text-xs text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Time
                </label>
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black border border-neutral-800 focus:border-white text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[38px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Queue Message</span>
              </button>
            </div>
          </form>

          <div className="border-t border-neutral-800 pt-4 space-y-2.5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
              Queued Messages ({queuedMessages.length})
            </p>
            {queuedMessages.length === 0 ? (
              <p className="text-xs text-neutral-500">
                No scheduled messages waiting. Queued messages dispatch automatically when their scheduled time arrives while The Juris Review is open.
              </p>
            ) : (
              <div className="space-y-2">
                {queuedMessages.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-neutral-800 bg-black flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400">
                        <span className="truncate text-white font-semibold">
                          {item.roomTitle}
                        </span>
                        <span>·</span>
                        <span>
                          {new Date(item.sendAtMs).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-200 whitespace-pre-wrap break-words">
                        {item.body}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSendNow(item.id)}
                        title="Send now"
                        aria-label="Send scheduled message now"
                        className="w-8 h-8 rounded-full border border-neutral-800 hover:border-white text-white flex items-center justify-center cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        title="Cancel scheduled message"
                        aria-label="Cancel scheduled message"
                        className="w-8 h-8 rounded-full border border-neutral-800 hover:border-red-500 text-neutral-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
