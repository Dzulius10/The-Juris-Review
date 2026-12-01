import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  AudioLines,
  Calendar,
  MessageSquareText,
  Phone,
  PhoneCall,
  PhoneMissed,
  Trash2,
  Video,
} from "lucide-react";

export interface CallsWorkspaceHistoryItem {
  id: string;
  roomKind: "private" | "public" | "chamber";
  roomId: string;
  roomTitle: string;
  mode: "audio" | "video";
  direction: "outgoing" | "incoming" | "missed";
  statusLabel: string;
  createdAtMs: number;
}

export interface CallsWorkspaceScheduledItem {
  callId: string;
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
  organizerUid: string;
  organizerName: string;
}

interface CallsWorkspacePanelProps {
  callHistory: CallsWorkspaceHistoryItem[];
  scheduledCalls: CallsWorkspaceScheduledItem[];
  selectedCallId: string | null;
  onSelectCallId: (id: string | null) => void;
  selectedScheduledId: string | null;
  onSelectScheduledId: (id: string | null) => void;
  onOpenNewCallPicker: () => void;
  onOpenScheduleCall: () => void;
  onStartCall: (
    roomKind: "private" | "public" | "chamber",
    roomId: string,
    mode: "audio" | "video",
    roomTitle: string
  ) => void;
  onOpenRoomChat: (
    roomKind: "private" | "public" | "chamber",
    roomId: string
  ) => void;
  onClearHistory?: () => void;
  onBackToChats?: () => void;
  isRoomVoiceChatOnly?: (
    roomKind: "private" | "public" | "chamber",
    roomId: string
  ) => boolean;
}

function formatCallTime(ms: number): string {
  try {
    const d = new Date(ms);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return `Today, ${d.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }
    return d.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Recent";
  }
}

export const CallsWorkspacePanel: React.FC<CallsWorkspacePanelProps> = ({
  callHistory,
  scheduledCalls,
  selectedCallId,
  onSelectCallId,
  selectedScheduledId,
  onSelectScheduledId,
  onOpenNewCallPicker,
  onOpenScheduleCall,
  onStartCall,
  onOpenRoomChat,
  onClearHistory,
  onBackToChats,
  isRoomVoiceChatOnly,
}) => {
  const [filterMode, setFilterMode] = useState<"all" | "missed">("all");

  const filteredHistory = useMemo(() => {
    const sorted = [...callHistory].sort((a, b) => b.createdAtMs - a.createdAtMs);
    if (filterMode === "missed") {
      return sorted.filter((c) => c.direction === "missed");
    }
    return sorted;
  }, [callHistory, filterMode]);

  const missedCount = useMemo(
    () => callHistory.filter((c) => c.direction === "missed").length,
    [callHistory]
  );

  const selectedCall = useMemo(
    () => callHistory.find((c) => c.id === selectedCallId) ?? null,
    [callHistory, selectedCallId]
  );

  const selectedScheduled = useMemo(
    () => scheduledCalls.find((s) => s.callId === selectedScheduledId) ?? null,
    [scheduledCalls, selectedScheduledId]
  );

  const focusedRoom = selectedScheduled
    ? {
        roomKind: selectedScheduled.roomKind,
        roomId: selectedScheduled.roomId,
        roomTitle: selectedScheduled.roomTitle,
        subtitle: `${selectedScheduled.title} · ${selectedScheduled.dateLabel}${
          selectedScheduled.timeRangeLabel
            ? ` · ${selectedScheduled.timeRangeLabel}`
            : ""
        }`,
        description: selectedScheduled.description,
        isMissed: false,
        mode: selectedScheduled.mode,
      }
    : selectedCall
      ? {
          roomKind: selectedCall.roomKind,
          roomId: selectedCall.roomId,
          roomTitle: selectedCall.roomTitle,
          subtitle: `${
            selectedCall.mode === "video" ? "Video call" : "Voice call"
          } · ${selectedCall.statusLabel || formatCallTime(selectedCall.createdAtMs)}`,
          description: undefined,
          isMissed: selectedCall.direction === "missed",
          mode: selectedCall.mode,
        }
      : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black text-white">
      {/* Header */}
      <div className="px-6 py-4 border-b border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBackToChats && (
            <button
              type="button"
              onClick={onBackToChats}
              aria-label="Back to chats"
              className="w-10 h-10 rounded-full bg-neutral-900 border border-neutral-700 text-white hover:bg-neutral-800 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Calls
            </h2>
            <p className="text-xs text-neutral-400">
              Voice &amp; video calls across direct chats, groups, and chambers.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewCallPicker}
            aria-label="New Call"
            title="New Call"
            className="w-10 h-10 rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <PhoneCall className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenScheduleCall}
            aria-label="Schedule Call"
            title="Schedule Call"
            className="w-10 h-10 rounded-full border border-neutral-700 text-neutral-200 hover:border-white hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
        {/* Selected Call / Scheduled Call Detail Card */}
        {focusedRoom ? (
          <div className="p-5 rounded-2xl border border-neutral-700 bg-neutral-950 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 border ${
                    focusedRoom.isMissed
                      ? "bg-red-950/60 border-red-800 text-red-400"
                      : "bg-neutral-900 border-neutral-700 text-white"
                  }`}
                >
                  {isRoomVoiceChatOnly?.(focusedRoom.roomKind, focusedRoom.roomId) ? (
                    <AudioLines className="w-5 h-5" />
                  ) : focusedRoom.mode === "video" ? (
                    <Video className="w-5 h-5" />
                  ) : (
                    <Phone className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold text-white truncate">
                    {focusedRoom.roomTitle}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      focusedRoom.isMissed ? "text-red-400" : "text-neutral-400"
                    }`}
                  >
                    {focusedRoom.subtitle}
                  </p>
                  {focusedRoom.description && (
                    <p className="text-xs text-neutral-300 mt-1 line-clamp-2">
                      {focusedRoom.description}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectCallId(null);
                  onSelectScheduledId(null);
                }}
                className="text-[11px] font-mono text-neutral-400 hover:text-white cursor-pointer"
              >
                Clear selection
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-neutral-800">
              {isRoomVoiceChatOnly?.(focusedRoom.roomKind, focusedRoom.roomId) ? (
                <button
                  type="button"
                  onClick={() =>
                    onStartCall(
                      focusedRoom.roomKind,
                      focusedRoom.roomId,
                      "audio",
                      focusedRoom.roomTitle
                    )
                  }
                  className="min-h-[38px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <AudioLines className="w-3.5 h-3.5" />
                  <span>Voice Chat</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall(
                        focusedRoom.roomKind,
                        focusedRoom.roomId,
                        "audio",
                        focusedRoom.roomTitle
                      )
                    }
                    className="min-h-[38px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Voice Call</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall(
                        focusedRoom.roomKind,
                        focusedRoom.roomId,
                        "video",
                        focusedRoom.roomTitle
                      )
                    }
                    className="min-h-[38px] px-4 py-2 rounded-full border border-neutral-700 text-white hover:border-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Video Call</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenRoomChat(focusedRoom.roomKind, focusedRoom.roomId)
                }
                className="min-h-[38px] px-4 py-2 rounded-full border border-neutral-800 text-neutral-300 hover:border-white hover:text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>Open Chat</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 rounded-2xl border border-neutral-800 bg-neutral-950/70 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Ready for live legal conferences
                </p>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Select a recent or scheduled call on the left, or start a new voice or video session.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Upcoming Scheduled Calls */}
        {scheduledCalls.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
              Upcoming ({scheduledCalls.length})
            </p>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {scheduledCalls.map((item) => (
                <div
                  key={item.callId}
                  onClick={() => {
                    onSelectCallId(null);
                    onSelectScheduledId(item.callId);
                  }}
                  className={`p-4 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                    selectedScheduledId === item.callId
                      ? "border-white bg-neutral-900"
                      : "border-neutral-800 bg-neutral-950 hover:border-neutral-600"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-neutral-900 border border-neutral-700 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-neutral-400 truncate">
                        {item.roomTitle} · {item.dateLabel}
                        {item.timeRangeLabel ? ` · ${item.timeRangeLabel}` : ""}
                      </p>
                      {item.description && (
                        <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const voiceOnly = Boolean(
                        isRoomVoiceChatOnly?.(item.roomKind, item.roomId)
                      );
                      onStartCall(
                        item.roomKind,
                        item.roomId,
                        voiceOnly ? "audio" : item.mode,
                        item.roomTitle
                      );
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {isRoomVoiceChatOnly?.(item.roomKind, item.roomId) ? (
                      <AudioLines className="w-3.5 h-3.5" />
                    ) : item.mode === "video" ? (
                      <Video className="w-3.5 h-3.5" />
                    ) : (
                      <Phone className="w-3.5 h-3.5" />
                    )}
                    <span>Join</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Call Log */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Recent Calls
              </p>
              <div className="inline-flex items-center rounded-full border border-neutral-800 bg-neutral-950 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFilterMode("all")}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    filterMode === "all"
                      ? "bg-white text-black font-semibold"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("missed")}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    filterMode === "missed"
                      ? "bg-white text-black font-semibold"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  Missed{missedCount > 0 ? ` (${missedCount})` : ""}
                </button>
              </div>
            </div>

            {callHistory.length > 0 && onClearHistory && (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-xs text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear log</span>
              </button>
            )}
          </div>

          {filteredHistory.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-neutral-800 text-center text-xs text-neutral-500">
              {filterMode === "missed"
                ? "No missed calls."
                : "No recent calls yet. Use New Call or tap the phone/video button in any chat."}
            </div>
          ) : (
            <div className="divide-y divide-neutral-900 rounded-2xl border border-neutral-800 bg-neutral-950 overflow-hidden">
              {filteredHistory.map((entry) => {
                const isMissed = entry.direction === "missed";
                const isSelected = selectedCallId === entry.id;
                return (
                  <div
                    key={entry.id}
                    onClick={() => {
                      onSelectScheduledId(null);
                      onSelectCallId(entry.id);
                    }}
                    className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isSelected ? "bg-neutral-900" : "hover:bg-neutral-900/60"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                          isMissed
                            ? "border-red-900 bg-red-950/50 text-red-400"
                            : "border-neutral-800 bg-black text-neutral-200"
                        }`}
                      >
                        {isMissed ? (
                          <PhoneMissed className="w-4 h-4" />
                        ) : entry.direction === "outgoing" ? (
                          <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            isMissed ? "text-red-400" : "text-white"
                          }`}
                        >
                          {entry.roomTitle}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">
                          {entry.statusLabel || formatCallTime(entry.createdAtMs)} ·{" "}
                          {formatCallTime(entry.createdAtMs)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const voiceOnly = Boolean(
                            isRoomVoiceChatOnly?.(entry.roomKind, entry.roomId)
                          );
                          onStartCall(
                            entry.roomKind,
                            entry.roomId,
                            voiceOnly ? "audio" : entry.mode,
                            entry.roomTitle
                          );
                        }}
                        aria-label={`Call back ${entry.roomTitle}`}
                        className="w-9 h-9 rounded-full border border-neutral-800 hover:border-white text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        {isRoomVoiceChatOnly?.(entry.roomKind, entry.roomId) ? (
                          <AudioLines className="w-4 h-4" />
                        ) : entry.mode === "video" ? (
                          <Video className="w-4 h-4" />
                        ) : (
                          <Phone className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
