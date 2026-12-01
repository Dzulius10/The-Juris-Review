import React, { useEffect, useState } from "react";
import {
  BarChart3,
  BellOff,
  CheckCheck,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  DiscussionAttachmentContactMeta,
  DiscussionAttachmentPollMeta,
  DiscussionMessage,
  MemberDirectoryEntry,
} from "../types/journal";

/* ---------------- Poll Creator Modal ---------------- */
type PollDeadlinePreset = "none" | "keep" | "1h" | "6h" | "24h" | "3d" | "7d";

const POLL_PRESET_MS: Record<Exclude<PollDeadlinePreset, "none" | "keep">, number> = {
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "3d": 3 * 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

interface PollCreatorModalProps {
  open: boolean;
  initialPoll?: DiscussionAttachmentPollMeta | null;
  onClose: () => void;
  onCreatePoll: (poll: DiscussionAttachmentPollMeta) => void;
}

export const PollCreatorModal: React.FC<PollCreatorModalProps> = ({
  open,
  initialPoll = null,
  onClose,
  onCreatePoll,
}) => {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [deadlinePreset, setDeadlinePreset] = useState<PollDeadlinePreset>("none");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (initialPoll) {
      setQuestion(initialPoll.question);
      setOptions(
        initialPoll.options.length >= 2 ? [...initialPoll.options] : ["", ""]
      );
      setAllowMultiple(initialPoll.allowMultiple);
      setAnonymous(Boolean(initialPoll.anonymous));
      setDeadlinePreset(initialPoll.closesAtMs ? "keep" : "none");
      setError("");
    } else {
      setQuestion("");
      setOptions(["", ""]);
      setAllowMultiple(false);
      setAnonymous(false);
      setDeadlinePreset("none");
      setError("");
    }
  }, [open, initialPoll]);

  if (!open) return null;

  const isEditing = Boolean(initialPoll);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ) {
      setError("Enter a poll question.");
      return;
    }
    if (cleanOpts.length < 2) {
      setError("Provide at least 2 options.");
      return;
    }
    let closesAtMs: number | null = null;
    if (deadlinePreset === "keep" && initialPoll?.closesAtMs) {
      closesAtMs = initialPoll.closesAtMs;
    } else if (deadlinePreset !== "none" && deadlinePreset !== "keep") {
      closesAtMs = Date.now() + POLL_PRESET_MS[deadlinePreset];
    }

    onCreatePoll({
      id:
        initialPoll?.id ??
        `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: cleanQ,
      options: cleanOpts.slice(0, 10),
      allowMultiple,
      anonymous,
      closesAtMs,
    });
    setQuestion("");
    setOptions(["", ""]);
    setAllowMultiple(false);
    setAnonymous(false);
    setDeadlinePreset("none");
    setError("");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Edit poll" : "Create poll"}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-white" />
            <h3 className="font-display text-base font-semibold">
              {isEditing ? "Edit Poll" : "Create Poll"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close poll modal"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
              Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask members a question…"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-neutral-800 focus:border-white text-sm text-white placeholder:text-neutral-600 focus:outline-none"
            />
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
              Options ({options.length}/10)
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 px-3 py-2 rounded-xl bg-black border border-neutral-800 focus:border-white text-xs text-white placeholder:text-neutral-600 focus:outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions(options.filter((_, i) => i !== idx))
                    }
                    aria-label="Remove option"
                    className="w-8 h-8 rounded-full hover:bg-neutral-900 text-neutral-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 10 && (
              <button
                type="button"
                onClick={() => setOptions([...options, ""])}
                className="text-xs font-semibold text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Option</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-neutral-800">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-neutral-300">Allow multiple answers</span>
              <input
                type="checkbox"
                checked={allowMultiple}
                onChange={(e) => setAllowMultiple(e.target.checked)}
                className="w-4 h-4 accent-white"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-neutral-300">
                Anonymous votes (hide voter names)
              </span>
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="w-4 h-4 accent-white"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="poll-auto-close-select"
                className="text-xs text-neutral-300 shrink-0"
              >
                Auto-close timer
              </label>
              <select
                id="poll-auto-close-select"
                value={deadlinePreset}
                onChange={(e) =>
                  setDeadlinePreset(e.target.value as PollDeadlinePreset)
                }
                className="px-2.5 py-1.5 rounded-lg bg-black border border-neutral-800 focus:border-white text-xs text-white focus:outline-none"
              >
                {initialPoll?.closesAtMs && (
                  <option value="keep">Keep existing deadline</option>
                )}
                <option value="none">No deadline</option>
                <option value="1h">1 hour</option>
                <option value="6h">6 hours</option>
                <option value="24h">24 hours</option>
                <option value="3d">3 days</option>
                <option value="7d">7 days</option>
              </select>
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-neutral-800 text-xs text-neutral-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 cursor-pointer"
            >
              {isEditing ? "Save Poll" : "Send Poll"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Contact Card Picker Modal ---------------- */
interface ContactPickerModalProps {
  open: boolean;
  members: MemberDirectoryEntry[];
  onClose: () => void;
  onSelectContact: (contact: DiscussionAttachmentContactMeta) => void;
}

export const ContactPickerModal: React.FC<ContactPickerModalProps> = ({
  open,
  members,
  onClose,
  onSelectContact,
}) => {
  const [query, setQuery] = useState("");
  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = members.filter(
    (m) =>
      !q ||
      m.displayName.toLowerCase().includes(q) ||
      m.lawLevel.toLowerCase().includes(q) ||
      (m.country ?? "").toLowerCase().includes(q)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share contact card"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-white" />
            <h3 className="font-display text-base font-semibold">
              Share Member Contact
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact picker"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-neutral-900">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search peers by name or track…"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-black border border-neutral-800 focus:border-white text-xs text-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-900">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-neutral-500">
              No matching peers found.
            </p>
          ) : (
            filtered.slice(0, 40).map((m) => (
              <button
                key={m.uid}
                type="button"
                onClick={() => {
                  onSelectContact({
                    uid: m.uid,
                    displayName: m.displayName,
                    track: m.lawLevel,
                    country: m.country,
                    role: m.role,
                    avatarUrl: m.avatarUrl,
                  });
                  onClose();
                }}
                className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-neutral-900 cursor-pointer transition-colors"
              >
                {m.avatarUrl ? (
                  <img
                    src={m.avatarUrl}
                    alt={m.displayName}
                    className="w-9 h-9 rounded-full object-cover border border-neutral-700 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-neutral-900 border border-neutral-700 flex items-center justify-center text-xs font-semibold shrink-0">
                    {m.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white truncate">
                    {m.displayName}
                  </p>
                  <p className="text-[11px] text-neutral-400 truncate">
                    {m.lawLevel}
                    {m.country ? ` · ${m.country}` : ""}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- Message Info / Reactions Inspector Modal ---------------- */
interface MessageInfoModalProps {
  open: boolean;
  message: DiscussionMessage | null;
  mode: "info" | "reactions";
  currentUid?: string;
  resolveMemberName: (uid: string) => { name: string; avatarUrl?: string };
  onRemoveMyReaction?: (messageId: string, emoji: string) => void;
  onClose: () => void;
}

export const MessageInfoModal: React.FC<MessageInfoModalProps> = ({
  open,
  message,
  mode,
  currentUid,
  resolveMemberName,
  onRemoveMyReaction,
  onClose,
}) => {
  if (!open || !message) return null;

  const readUids = (message.readBy ?? []).filter((u) => u !== message.senderUid);
  const emojiEntries = Object.entries(message.reactions ?? {}).filter(
    ([emoji, uids]) => !emoji.startsWith("__poll_") && uids.length > 0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "info" ? "Message info" : "Message reactions"}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCheck className="w-4 h-4 text-white" />
            <h3 className="font-display text-base font-semibold">
              {mode === "info" ? "Message Info" : "Reactions"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="p-3 rounded-xl border border-neutral-800 bg-black text-xs text-neutral-200">
            <p className="text-[10px] font-mono text-neutral-400 mb-1">
              {message.senderName} · {message.createdAtLabel}
              {message.edited ? " (Edited)" : ""}
            </p>
            <p className="line-clamp-3">
              {message.body ||
                message.attachments?.[0]?.name ||
                "Attachment message"}
            </p>
          </div>

          {mode === "info" ? (
            <>
              {message.attachments?.some(
                (a) => a.kind === "poll" && a.pollMeta?.anonymous
              ) && (
                <div className="p-2.5 rounded-xl border border-neutral-800 bg-neutral-900/70 text-[11px] text-neutral-300">
                  Anonymous poll — voter identities are hidden.
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                  Read By ({readUids.length})
                </p>
                {readUids.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Not read by other participants yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {readUids.map((uid) => {
                      const info = resolveMemberName(uid);
                      return (
                        <div key={uid} className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-white truncate">
                            {info.name}
                          </span>
                          <span className="text-[10px] font-mono text-sky-400 inline-flex items-center gap-1">
                            <CheckCheck className="w-3.5 h-3.5" /> Read
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-neutral-800 space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                  Delivered
                </p>
                <p className="text-xs text-neutral-300">
                  Sent at {message.createdAtLabel} · Cloud Firestore synced
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {emojiEntries.length === 0 ? (
                <p className="text-xs text-neutral-500">No reactions yet.</p>
              ) : (
                emojiEntries.map(([emoji, uids]) => {
                  const isSticker = emoji.startsWith("stk:");
                  const displayEmoji = isSticker ? emoji.slice(4) : emoji;
                  return (
                    <div key={emoji} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
                        <span>
                          {displayEmoji} ({uids.length})
                        </span>
                      </div>
                      <div className="space-y-1.5 pl-1">
                        {uids.map((uid) => {
                          const info = resolveMemberName(uid);
                          const isMine = uid === currentUid;
                          return (
                            <div
                              key={`${emoji}-${uid}`}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-white truncate">
                                {info.name} {isMine ? "(You)" : ""}
                              </span>
                              {isMine && onRemoveMyReaction && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRemoveMyReaction(message.id, emoji)
                                  }
                                  className="text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                                >
                                  Tap to remove
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- Timed Mute Modal ---------------- */
interface TimedMuteModalProps {
  open: boolean;
  roomTitle: string;
  isCurrentlyMuted: boolean;
  onSelectDuration: (durationMs: number | null) => void;
  onClose: () => void;
}

export const TimedMuteModal: React.FC<TimedMuteModalProps> = ({
  open,
  roomTitle,
  isCurrentlyMuted,
  onSelectDuration,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mute notifications"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xs rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <BellOff className="w-4 h-4 text-white shrink-0" />
            <h3 className="font-display text-sm font-semibold truncate">
              Mute {roomTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mute modal"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-1.5">
          {[
            { label: "8 hours", ms: 8 * 60 * 60 * 1000 },
            { label: "1 week", ms: 7 * 24 * 60 * 60 * 1000 },
            { label: "Always", ms: Number.MAX_SAFE_INTEGER },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                onSelectDuration(opt.ms);
                onClose();
              }}
              className="w-full px-4 py-2.5 rounded-xl text-left text-xs font-medium text-white hover:bg-neutral-900 border border-neutral-800 cursor-pointer transition-colors"
            >
              {opt.label}
            </button>
          ))}
          {isCurrentlyMuted && (
            <button
              type="button"
              onClick={() => {
                onSelectDuration(null);
                onClose();
              }}
              className="w-full px-4 py-2.5 rounded-xl text-left text-xs font-semibold text-black bg-white hover:bg-neutral-200 cursor-pointer transition-colors"
            >
              Unmute Notifications
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
