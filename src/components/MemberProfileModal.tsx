import { useState } from "react";
import {
  ArrowLeft,
  Ban,
  Camera,
  Clock,
  Flag,
  Globe,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Settings,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import { AccountRole } from "../types/journal";
import { formatLastSeenLabel, isUserCurrentlyOnline } from "../utils/presence";
import { MemberAvatar } from "./MemberAvatar";

export interface InspectableMemberProfile {
  uid: string;
  displayName: string;
  lawLevel: string;
  country: string;
  role?: AccountRole;
  username?: string;
  roleTag?: string;
  avatarUrl?: string;
  isOnline?: boolean;
  lastSeenAtMs?: number;
  email?: string;
  joinedLabel?: string;
  studyMinutes?: number;
}

interface MemberProfileModalProps {
  member: InspectableMemberProfile | null;
  currentUid?: string | null;
  blockedUids?: string[];
  nowTick?: number;
  startingChat?: boolean;
  uploadingAvatar?: boolean;
  onClose: () => void;
  onMessagePrivately?: (member: InspectableMemberProfile) => void;
  onStartVoiceCall?: (member: InspectableMemberProfile) => void;
  onStartVideoCall?: (member: InspectableMemberProfile) => void;
  onChangeOwnAvatar?: () => void;
  onOpenAccountSettings?: () => void;
  onSaveSelfTags?: (username: string, roleTag: string) => void;
  onBlockUser?: (uid: string, displayName: string) => Promise<void>;
  onUnblockUser?: (uid: string, displayName: string) => Promise<void>;
  onReportUser?: (member: InspectableMemberProfile) => void;
}

export function MemberProfileModal({
  member,
  currentUid,
  blockedUids,
  nowTick = Date.now(),
  startingChat = false,
  uploadingAvatar = false,
  onClose,
  onMessagePrivately,
  onStartVoiceCall,
  onStartVideoCall,
  onChangeOwnAvatar,
  onOpenAccountSettings,
  onSaveSelfTags,
  onBlockUser,
  onUnblockUser,
  onReportUser,
}: MemberProfileModalProps) {
  const [blockPending, setBlockPending] = useState(false);
  const [editingTags, setEditingTags] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState("");
  const [roleTagDraft, setRoleTagDraft] = useState("");

  if (!member) return null;

  const isSelf = Boolean(currentUid && member.uid === currentUid);
  const isBlocked = Boolean(blockedUids?.includes(member.uid));
  const online = isSelf
    ? true
    : isUserCurrentlyOnline(member.isOnline, member.lastSeenAtMs, nowTick);
  const presenceLabel = isSelf
    ? "Online now (You)"
    : formatLastSeenLabel(member.isOnline, member.lastSeenAtMs, nowTick);

  const roleLabel =
    member.role === "founder"
      ? "Verified Founder"
      : member.role === "member"
        ? "TJR Member"
        : "Reader";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-profile-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Top Bar matching WhatsApp Contact Info */}
        <div className="px-4 py-3 bg-neutral-950 border-b border-neutral-900 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="p-1.5 -ml-1 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="font-display text-base font-semibold text-white truncate">
              {isSelf ? "Your profile" : "Contact info"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member profile"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Centered Avatar + Name + Subtitle Hero */}
          <div className="px-6 pt-6 pb-5 flex flex-col items-center text-center border-b border-neutral-900 bg-black/40">
            <div className="relative mb-3.5">
              <MemberAvatar
                name={member.displayName}
                avatarUrl={member.avatarUrl}
                sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                textSizeClass="text-2xl sm:text-3xl"
              />
              {online && (
                <span
                  title="Online now"
                  className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-white border-2 border-neutral-950"
                />
              )}
            </div>

            <h2
              id="member-profile-title"
              className="font-display text-xl font-bold text-white tracking-tight truncate max-w-full px-2"
            >
              {member.displayName}
              {isSelf ? " (You)" : ""}
            </h2>

            {(member.username || member.roleTag) && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1.5">
                {member.username && (
                  <span className="text-xs font-mono text-neutral-300">
                    @{member.username.replace(/^@/, "")}
                  </span>
                )}
                {member.roleTag && (
                  <span className="px-2 py-0.5 rounded-full border border-neutral-700 bg-neutral-900 text-[10px] font-mono uppercase tracking-wider text-white">
                    {member.roleTag}
                  </span>
                )}
              </div>
            )}

            <p className="text-xs text-neutral-400 mt-1">
              {roleLabel} ·{" "}
              <span className={online ? "text-neutral-200 font-medium" : "text-neutral-400"}>
                {presenceLabel}
              </span>
            </p>
            {isSelf && onSaveSelfTags && (
              <div className="mt-2.5 w-full max-w-xs">
                {!editingTags ? (
                  <button
                    type="button"
                    onClick={() => {
                      setUsernameDraft((member.username ?? "").replace(/^@/, ""));
                      setRoleTagDraft(member.roleTag ?? "");
                      setEditingTags(true);
                    }}
                    className="text-[11px] font-mono text-neutral-300 hover:text-white underline cursor-pointer"
                  >
                    Edit @handle &amp; Role Tag
                  </button>
                ) : (
                  <div className="p-3 rounded-xl border border-neutral-800 bg-black space-y-2 text-left mt-1">
                    <input
                      type="text"
                      value={usernameDraft}
                      onChange={(e) =>
                        setUsernameDraft(e.target.value.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 28))
                      }
                      placeholder="@username handle"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-white"
                    />
                    <input
                      type="text"
                      value={roleTagDraft}
                      onChange={(e) => setRoleTagDraft(e.target.value.slice(0, 36))}
                      placeholder="Member role tag (e.g. Moot Counsel)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTags(false)}
                        className="px-2.5 py-1 rounded text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveSelfTags(usernameDraft.trim(), roleTagDraft.trim());
                          setEditingTags(false);
                        }}
                        className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {isBlocked && (
              <p className="text-[11px] font-mono text-neutral-300 mt-1 inline-flex items-center gap-1">
                <Ban className="w-3 h-3" />
                <span>Blocked contact</span>
              </p>
            )}

            {/* 3 WhatsApp Rounded Action Tiles */}
            {!isSelf ? (
              <div className="grid grid-cols-3 gap-3 w-full max-w-xs mt-5">
                <button
                  type="button"
                  disabled={startingChat || isBlocked || !onMessagePrivately}
                  onClick={() => onMessagePrivately?.(member)}
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white disabled:opacity-40 cursor-pointer transition-colors"
                >
                  {startingChat ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <MessageSquare className="w-5 h-5" />
                  )}
                  <span className="text-[11px] font-medium text-neutral-200">
                    Message
                  </span>
                </button>

                <button
                  type="button"
                  disabled={startingChat || isBlocked || !(onStartVoiceCall || onMessagePrivately)}
                  onClick={() =>
                    onStartVoiceCall
                      ? onStartVoiceCall(member)
                      : onMessagePrivately?.(member)
                  }
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Phone className="w-5 h-5" />
                  <span className="text-[11px] font-medium text-neutral-200">
                    Voice
                  </span>
                </button>

                <button
                  type="button"
                  disabled={startingChat || isBlocked || !(onStartVideoCall || onMessagePrivately)}
                  onClick={() =>
                    onStartVideoCall
                      ? onStartVideoCall(member)
                      : onMessagePrivately?.(member)
                  }
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Video className="w-5 h-5" />
                  <span className="text-[11px] font-medium text-neutral-200">
                    Video
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-3 mt-5">
                {onChangeOwnAvatar && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={onChangeOwnAvatar}
                    className="min-h-[42px] px-4 rounded-2xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    <span>{uploadingAvatar ? "Saving..." : "Change Photo"}</span>
                  </button>
                )}
                {onOpenAccountSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAccountSettings();
                    }}
                    className="min-h-[42px] px-4 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-neutral-600 text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Settings</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* WhatsApp-Style Details List Rows */}
          <div className="divide-y divide-neutral-900 border-b border-neutral-900">
            <div className="px-5 py-3.5 flex items-center gap-4">
              <GraduationCap className="w-5 h-5 text-neutral-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-white break-words">
                  {member.lawLevel || "General Reader & Legal Enthusiast"}
                </p>
                <p className="text-xs text-neutral-400 mt-0.5">Reader Track</p>
              </div>
            </div>

            <div className="px-5 py-3.5 flex items-center gap-4">
              <Globe className="w-5 h-5 text-neutral-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  {member.country || "Worldwide"}
                </p>
                <p className="text-xs text-neutral-400 mt-0.5">Jurisdiction</p>
              </div>
            </div>

            {member.email && (
              <div className="px-5 py-3.5 flex items-center gap-4">
                <Mail className="w-5 h-5 text-neutral-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-mono text-white truncate">
                    {member.email}
                  </p>
                  <p className="text-xs text-neutral-400 mt-0.5">Email</p>
                </div>
              </div>
            )}

            {(member.joinedLabel || typeof member.studyMinutes === "number") && (
              <div className="px-5 py-3.5 flex items-center gap-4">
                <Clock className="w-5 h-5 text-neutral-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white tabular-nums">
                    {typeof member.studyMinutes === "number"
                      ? `${member.studyMinutes}m study logged`
                      : ""}
                    {typeof member.studyMinutes === "number" && member.joinedLabel
                      ? " · "
                      : ""}
                    {member.joinedLabel ? `Joined ${member.joinedLabel}` : ""}
                  </p>
                  <p className="text-xs text-neutral-400 mt-0.5">Activity on App</p>
                </div>
              </div>
            )}
          </div>

          {/* Encryption / Chamber Security Row */}
          <div className="px-5 py-3.5 flex items-start gap-4 border-b border-neutral-900">
            <Lock className="w-5 h-5 text-neutral-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Encryption</p>
              <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                Messages and calls are protected under The Juris Review verified chamber network.
              </p>
            </div>
          </div>

          {/* Safety Controls (Block & Report) */}
          {!isSelf && currentUid && (onBlockUser || onUnblockUser || onReportUser) && (
            <div className="divide-y divide-neutral-900">
              {(onBlockUser || onUnblockUser) && (
                <button
                  type="button"
                  disabled={blockPending}
                  onClick={async () => {
                    setBlockPending(true);
                    try {
                      if (isBlocked) {
                        await onUnblockUser?.(member.uid, member.displayName);
                      } else {
                        await onBlockUser?.(member.uid, member.displayName);
                      }
                    } finally {
                      setBlockPending(false);
                    }
                  }}
                  className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-neutral-900/70 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {blockPending ? (
                    <Loader2 className="w-5 h-5 text-neutral-300 animate-spin shrink-0" />
                  ) : isBlocked ? (
                    <UserCheck className="w-5 h-5 text-white shrink-0" />
                  ) : (
                    <Ban className="w-5 h-5 text-neutral-200 shrink-0" />
                  )}
                  <span className="text-sm font-medium text-neutral-100">
                    {isBlocked
                      ? `Unblock ${member.displayName}`
                      : `Block ${member.displayName}`}
                  </span>
                </button>
              )}
              {onReportUser && (
                <button
                  type="button"
                  onClick={() => onReportUser(member)}
                  className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-neutral-900/70 transition-colors cursor-pointer"
                >
                  <Flag className="w-5 h-5 text-neutral-200 shrink-0" />
                  <span className="text-sm font-medium text-neutral-100">
                    Report {member.displayName}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

