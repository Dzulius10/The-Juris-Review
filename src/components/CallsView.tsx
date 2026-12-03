import React, { useEffect, useMemo, useState } from "react";
import {
  AudioLines,
  Phone,
  Video,
  X,
} from "lucide-react";
import {
  ChamberRoomThread,
  DiscussionThread,
  MemberDirectoryEntry,
  PrivateDiscussionThread,
  StudentProfile,
} from "../types/journal";
import { ActiveCallSession } from "./DiscussionsView";
import {
  DEFAULT_CHAMBER_ROOM_ID,
  subscribeChamberRooms,
  subscribeDiscussions,
  subscribeMemberDirectory,
  subscribePrivateDiscussions,
} from "../firebase";
import {
  CallsWorkspaceHistoryItem,
  CallsWorkspacePanel,
  CallsWorkspaceScheduledItem,
} from "./CallsWorkspacePanel";
import {
  ScheduleCallModal,
  ScheduleCallRoomOption,
} from "./ScheduleCallModal";

const CALL_HISTORY_STORAGE_KEY = "tjr_call_history_v1";
const SCHEDULED_CALLS_STORAGE_KEY = "tjr_scheduled_calls_v1";

interface CallsViewProps {
  profile: StudentProfile | null;
  activeCall: ActiveCallSession | null;
  onStartCall: (call: ActiveCallSession) => void;
  onFocusActiveCall?: () => void;
  onOpenRoomChat: (roomKind: "private" | "public" | "chamber", roomId: string) => void;
  onBack: () => void;
  onOpenAuth: (mode: "login" | "signup") => void;
}

export function CallsView({
  profile,
  activeCall,
  onStartCall,
  onFocusActiveCall,
  onOpenRoomChat,
  onBack,
}: CallsViewProps) {
  const [callHistory, setCallHistory] = useState<CallsWorkspaceHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(CALL_HISTORY_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as CallsWorkspaceHistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  const [scheduledCalls, setScheduledCalls] = useState<CallsWorkspaceScheduledItem[]>(() => {
    try {
      const raw = localStorage.getItem(SCHEDULED_CALLS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as CallsWorkspaceScheduledItem[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [selectedScheduledId, setSelectedScheduledId] = useState<string | null>(null);

  // Rooms data for starting/scheduling new calls
  const [privateChats, setPrivateChats] = useState<PrivateDiscussionThread[]>([]);
  const [chamberRooms, setChamberRooms] = useState<ChamberRoomThread[]>([]);
  const [threads, setThreads] = useState<DiscussionThread[]>([]);

  const [memberDirectory, setMemberDirectory] = useState<MemberDirectoryEntry[]>([]);

  useEffect(() => {
    const uid = profile?.uid ?? "";
    if (!uid) {
      setPrivateChats([]);
      setThreads([]);
      setMemberDirectory([]);
      setChamberRooms([]);
      return;
    }
    const unsubPriv = subscribePrivateDiscussions(uid, setPrivateChats, () => {});
    const unsubThreads = subscribeDiscussions(setThreads, () => {});
    const unsubDir = subscribeMemberDirectory(setMemberDirectory, () => {});
    let unsubChamber = () => {};
    if (profile?.role === "founder" || profile?.role === "member") {
      unsubChamber = subscribeChamberRooms(setChamberRooms, () => {});
    } else {
      setChamberRooms([]);
    }
    return () => {
      unsubPriv();
      unsubChamber();
      unsubThreads();
      unsubDir();
    };
  }, [profile?.uid, profile?.role]);

  const chamberMemberCount = useMemo(
    () =>
      memberDirectory.filter(
        (m) => m.role === "founder" || m.role === "member"
      ).length,
    [memberDirectory]
  );

  const isRoomVoiceChatOnly = (
    roomKind: "private" | "public" | "chamber",
    roomId: string
  ): boolean => {
    if (roomKind === "public") return true;
    if (roomKind === "chamber") {
      if (roomId === DEFAULT_CHAMBER_ROOM_ID) return chamberMemberCount > 20;
      const room = chamberRooms.find((r) => r.id === roomId);
      if (!room) return chamberMemberCount > 20;
      const unique = new Set<string>(
        [
          room.creatorUid,
          ...(room.adminUids ?? []),
          ...(room.participantUids ?? []),
        ].filter(Boolean)
      );
      return unique.size > 20;
    }
    const chat = privateChats.find((c) => c.id === roomId);
    return Boolean(chat && chat.kind === "group" && chat.participants.length > 20);
  };

  const resolveTargetUids = (
    roomKind: "private" | "public" | "chamber",
    roomId: string
  ): string[] => {
    if (!profile?.uid) return [];
    if (roomKind === "private") {
      const chat = privateChats.find((c) => c.id === roomId);
      if (!chat) return [];
      return Array.from(
        new Set(
          [
            ...(chat.participantUids ?? []),
            ...chat.participants.map((p) => p.uid),
          ].filter((u) => Boolean(u) && u !== profile.uid)
        )
      );
    }
    if (roomKind === "chamber") {
      if (roomId === DEFAULT_CHAMBER_ROOM_ID) {
        return memberDirectory
          .filter(
            (m) =>
              m.uid !== profile.uid &&
              (m.role === "founder" || m.role === "member")
          )
          .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)))
          .map((m) => m.uid);
      }
      const room = chamberRooms.find((r) => r.id === roomId);
      if (!room) return [];
      const uidSet = new Set<string>();
      if (room.creatorUid && room.creatorUid !== profile.uid) {
        uidSet.add(room.creatorUid);
      }
      for (const u of room.adminUids ?? []) {
        if (u && u !== profile.uid) uidSet.add(u);
      }
      for (const u of room.participantUids ?? []) {
        if (u && u !== profile.uid) uidSet.add(u);
      }
      for (const p of room.participants ?? []) {
        if (p.uid && p.uid !== profile.uid) uidSet.add(p.uid);
      }
      return Array.from(uidSet);
    }
    // Public topic room: prioritize topic creator + online directory members
    const uidSet = new Set<string>();
    const thread = threads.find((t) => t.id === roomId);
    if (thread?.creatorUid && thread.creatorUid !== profile.uid) {
      uidSet.add(thread.creatorUid);
    }
    const sortedMembers = [...memberDirectory].sort(
      (a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline))
    );
    for (const m of sortedMembers) {
      if (m.uid && m.uid !== profile.uid) uidSet.add(m.uid);
    }
    return Array.from(uidSet);
  };

  const upcomingScheduledCalls = useMemo(() => {
    const cutoff = Date.now() - 3_600_000;
    return scheduledCalls
      .filter((c) => c.endsAtMs >= cutoff)
      .sort((a, b) => a.startsAtMs - b.startsAtMs);
  }, [scheduledCalls]);

  const recordCallHistoryEntry = (entry: CallsWorkspaceHistoryItem) => {
    setCallHistory((prev) => {
      const next = [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 60);
      try {
        localStorage.setItem(CALL_HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const upsertScheduledCall = (entry: CallsWorkspaceScheduledItem) => {
    setScheduledCalls((prev) => {
      const next = [entry, ...prev.filter((c) => c.callId !== entry.callId)]
        .sort((a, b) => a.startsAtMs - b.startsAtMs)
        .slice(0, 40);
      try {
        localStorage.setItem(SCHEDULED_CALLS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const userChamberRooms = useMemo(() => {
    const uid = profile?.uid ?? "";
    return chamberRooms.filter((r) =>
      r.id === DEFAULT_CHAMBER_ROOM_ID ||
      r.creatorUid === uid ||
      (Array.isArray(r.participantUids) && r.participantUids.includes(uid))
    );
  }, [chamberRooms, profile?.uid]);

  const scheduleRoomOptions = useMemo<ScheduleCallRoomOption[]>(() => {
    const opts: ScheduleCallRoomOption[] = [];
    for (const c of privateChats) {
      opts.push({
        kind: "private",
        id: c.id,
        label: `Chat: ${c.title}`,
        roomTitle: c.title,
      });
    }
    for (const r of userChamberRooms) {
      opts.push({
        kind: "chamber",
        id: r.id,
        label: `Chamber: ${r.title}`,
        roomTitle: r.title,
      });
    }
    for (const t of threads) {
      opts.push({
        kind: "public",
        id: t.id,
        label: `Topic: ${t.title}`,
        roomTitle: t.title,
      });
    }
    return opts;
  }, [privateChats, userChamberRooms, threads]);

  // Modals
  const [callDialerOpen, setCallDialerOpen] = useState(false);
  const [callDialerMode, setCallDialerMode] = useState<"audio" | "video">("audio");
  const [scheduleCallModalOpen, setScheduleCallModalOpen] = useState(false);

  return (
    <div className="flex-1 flex flex-col bg-black text-white min-h-[calc(100dvh-4rem)]">
      <CallsWorkspacePanel
        callHistory={callHistory}
        scheduledCalls={upcomingScheduledCalls}
        selectedCallId={selectedCallId}
        onSelectCallId={setSelectedCallId}
        selectedScheduledId={selectedScheduledId}
        onSelectScheduledId={setSelectedScheduledId}
        onOpenNewCallPicker={() => {
          setCallDialerMode("audio");
          setCallDialerOpen(true);
        }}
        onOpenScheduleCall={() => {
          setScheduleCallModalOpen(true);
        }}
        onStartCall={(roomKind, roomId, mode, roomTitle) => {
          if (activeCall?.roomId === roomId) {
            onFocusActiveCall?.();
          } else {
            const voiceChatOnly = isRoomVoiceChatOnly(roomKind, roomId);
            const effMode = voiceChatOnly ? "audio" : mode;
            recordCallHistoryEntry({
              id: `call-${Date.now()}`,
              roomKind,
              roomId,
              roomTitle,
              mode: effMode,
              direction: "outgoing",
              statusLabel: voiceChatOnly
                ? "Voice chat"
                : effMode === "video"
                  ? "Video call"
                  : "Voice call",
              createdAtMs: Date.now(),
            });
            onStartCall({
              roomId,
              roomKind,
              roomTitle,
              mode: effMode,
              isLargeGroupVoiceChat: voiceChatOnly,
              targetUids: resolveTargetUids(roomKind, roomId),
            });
          }
        }}
        onOpenRoomChat={onOpenRoomChat}
        onClearHistory={() => {
          setCallHistory([]);
          setSelectedCallId(null);
          try {
            localStorage.setItem(CALL_HISTORY_STORAGE_KEY, "[]");
          } catch {}
        }}
        onBackToChats={onBack}
        isRoomVoiceChatOnly={isRoomVoiceChatOnly}
      />

      {/* New Call Picker Modal */}
      {callDialerOpen && profile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Start new call"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCallDialerOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[82vh] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Start New Call
                </h3>
                <p className="text-xs text-neutral-400">
                  Select a chat, group, or legal chamber.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCallDialerOpen(false)}
                aria-label="Close dialer"
                className="w-8 h-8 rounded-full hover:bg-neutral-800 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-neutral-900 flex items-center justify-between gap-2 bg-black">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Call Mode
              </span>
              <div className="inline-flex rounded-full border border-neutral-800 bg-neutral-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCallDialerMode("audio")}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    callDialerMode === "audio"
                      ? "bg-white text-black font-semibold"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  Voice
                </button>
                <button
                  type="button"
                  onClick={() => setCallDialerMode("video")}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    callDialerMode === "video"
                      ? "bg-white text-black font-semibold"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  Video
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {privateChats.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Private Chats &amp; Groups
                  </p>
                  <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-black">
                    {privateChats.map((chat) => {
                      const roomTitle = chat.title;
                      const isVoiceChatOnly =
                        chat.kind === "group" && chat.participants.length > 20;
                      const effMode = isVoiceChatOnly ? "audio" : callDialerMode;
                      return (
                        <div
                          key={chat.id}
                          className="px-3.5 py-3 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs font-medium text-white truncate">
                            {roomTitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCallDialerOpen(false);
                              recordCallHistoryEntry({
                                id: `call-${Date.now()}`,
                                roomKind: "private",
                                roomId: chat.id,
                                roomTitle,
                                mode: effMode,
                                direction: "outgoing",
                                statusLabel: isVoiceChatOnly
                                  ? "Voice chat"
                                  : effMode === "video"
                                    ? "Video call"
                                    : "Voice call",
                                createdAtMs: Date.now(),
                              });
                              onStartCall({
                                roomId: chat.id,
                                roomKind: "private",
                                roomTitle,
                                mode: effMode,
                                isLargeGroupVoiceChat: isVoiceChatOnly,
                                targetUids: resolveTargetUids("private", chat.id),
                              });
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            {isVoiceChatOnly ? (
                              <AudioLines className="w-3.5 h-3.5" />
                            ) : effMode === "video" ? (
                              <Video className="w-3.5 h-3.5" />
                            ) : (
                              <Phone className="w-3.5 h-3.5" />
                            )}
                            <span>{isVoiceChatOnly ? "Voice Chat" : "Call"}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {userChamberRooms.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Legal Chambers
                  </p>
                  <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-black">
                    {userChamberRooms.map((room) => {
                      const isVoiceChatOnly = isRoomVoiceChatOnly("chamber", room.id);
                      const effMode = isVoiceChatOnly ? "audio" : callDialerMode;
                      return (
                        <div
                          key={room.id}
                          className="px-3.5 py-3 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs font-medium text-white truncate">
                            {room.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCallDialerOpen(false);
                              recordCallHistoryEntry({
                                id: `call-${Date.now()}`,
                                roomKind: "chamber",
                                roomId: room.id,
                                roomTitle: room.title,
                                mode: effMode,
                                direction: "outgoing",
                                statusLabel: isVoiceChatOnly
                                  ? "Voice chat"
                                  : effMode === "video"
                                    ? "Video call"
                                    : "Voice call",
                                createdAtMs: Date.now(),
                              });
                              onStartCall({
                                roomId: room.id,
                                roomKind: "chamber",
                                roomTitle: room.title,
                                mode: effMode,
                                isLargeGroupVoiceChat: isVoiceChatOnly,
                                targetUids: resolveTargetUids("chamber", room.id),
                              });
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            {isVoiceChatOnly ? (
                              <AudioLines className="w-3.5 h-3.5" />
                            ) : effMode === "video" ? (
                              <Video className="w-3.5 h-3.5" />
                            ) : (
                              <Phone className="w-3.5 h-3.5" />
                            )}
                            <span>{isVoiceChatOnly ? "Voice Chat" : "Call"}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ScheduleCallModal
        open={Boolean(scheduleCallModalOpen && profile)}
        defaultOrganizerName={profile?.displayName}
        roomOptions={scheduleRoomOptions}
        isRoomVoiceChatOnly={isRoomVoiceChatOnly}
        submitLabel="Schedule Call"
        onClose={() => setScheduleCallModalOpen(false)}
        onSubmit={(payload) => {
          if (!profile) return;
          upsertScheduledCall({
            callId: `sched-call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...payload,
            organizerUid: profile.uid,
            organizerName: profile.displayName,
          });
        }}
      />
    </div>
  );
}
