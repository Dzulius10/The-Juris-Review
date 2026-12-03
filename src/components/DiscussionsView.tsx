import { DragEvent, FormEvent, PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  AudioLines,
  Ban,
  BarChart3,
  Bell,
  BellOff,
  Bookmark,
  BookOpenText,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Crown,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Film,
  Flag,
  Folder,
  FolderPlus,
  Forward,
  Globe,
  GraduationCap,
  Grip,
  Hash,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MoreVertical,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Pin,
  PinOff,
  Play,
  Plus,
  QrCode,
  Reply,
  Scale,
  Scissors,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Square,
  Star,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Clock,
  Share2,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  addParticipantsToChamberRoom,
  addParticipantsToPrivateGroup,
  blockUser,
  createChamberRoom,
  createDiscussionThread,
  createOrOpenPrivateChat,
  DEFAULT_CHAMBER_ROOM_ID,
  deleteChamberMessage,
  deleteChamberRoom,
  deleteDiscussionMessage,
  deleteDiscussionThread,
  deletePrivateDiscussion,
  deletePrivateMessage,
  editRoomMessage,
  editRoomPoll,
  ensureDefaultChamberRoom,
  hideMessageForMe,
  leavePrivateGroup,
  markMessageViewOnceOpened,
  markRoomMessagesAsRead,
  removeParticipantFromChamberRoom,
  removeParticipantFromPrivateGroup,
  reportUser,
  sendChamberReply,
  sendDiscussionReply,
  sendPrivateReply,
  setPinnedRoomMessage,
  subscribeCallRoomPeers,
  subscribeChamberMessages,
  subscribeChamberRooms,
  subscribeDiscussionMessages,
  subscribeDiscussions,
  subscribeMemberDirectory,
  subscribePrivateDiscussions,
  subscribePrivateMessages,
  toggleMessageReaction,
  toggleMessageStar,
  toggleRoomAdmin,
  toggleRoomAdminsOnly,
  toggleRoomEditSettingsAdminsOnly,
  unblockUser,
  updateRoomAvatar,
  updateRoomDetails,
  updateUserPresence,
} from "../firebase";
import {
  ChamberDeskDiscussionPin,
  ChamberRoomThread,
  DiscussionAttachment,
  DiscussionAttachmentContactMeta,
  DiscussionAttachmentPollMeta,
  DiscussionCategory,
  DiscussionMessage,
  DiscussionPinnedMessage,
  DiscussionReplyPreview,
  DiscussionReplyStance,
  DiscussionSettings,
  DiscussionThread,
  JournalArticle,
  MemberDirectoryEntry,
  PrivateDiscussionParticipant,
  PrivateDiscussionThread,
  StudentProfile,
} from "../types/journal";
import { buildEssayAttachment, extractEssayLinkIds } from "../utils/articleText";
import { cropAvatarToDataUrl } from "../utils/avatarCrop";
import {
  extractDiscussionFileId,
  fetchDiscussionFileFromFirestore,
  getCachedDiscussionFileUrl,
  mirrorFileToFirestore,
} from "../utils/discussionFileStore";
import { downloadAttachment } from "../utils/downloadFile";
import { extractLegalCitations } from "../utils/legalCitations";
import { formatLastSeenLabel, isUserCurrentlyOnline } from "../utils/presence";
import { WhatsAppFormattedText } from "../utils/whatsappFormat";
import { ChamberMemberDesk } from "./ChamberMemberDesk";
import { CallPeerInfo } from "./DiscussionCallPanel";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";
import {
  ContactPickerModal,
  MessageInfoModal,
  PollCreatorModal,
  TimedMuteModal,
} from "./DiscussionModals";
import { EssayLinkPreviewCard } from "./EssayLinkPreviewCard";
import { MemberAvatar } from "./MemberAvatar";
import { InspectableMemberProfile, MemberProfileModal } from "./MemberProfileModal";
import { PollCard } from "./PollCard";
import { QrInviteModal } from "./QrInviteModal";
import { ReportTargetInfo, ReportUserModal } from "./ReportUserModal";
import {
  ScheduledMessageItem,
  ScheduledMessagesModal,
} from "./ScheduledMessagesModal";
import {
  ScheduleCallModal,
  ScheduleCallRoomOption,
} from "./ScheduleCallModal";
import { VoiceNotePlayer } from "./VoiceNotePlayer";
import {
  EditedMediaOutputItem,
  WhatsAppMediaEditorModal,
} from "./WhatsAppMediaEditorModal";

const QUICK_REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const EXTRA_REACTION_EMOJIS = ["⚖️", "🔥", "👏", "🎉", "💯", "🤔", "😭", "👀"];

export const STICKER_PACKS: Array<{
  id: string;
  label: string;
  stickers: Array<{ emoji: string; name: string }>;
}> = [
  {
    id: "legal",
    label: "Legal & Bar",
    stickers: [
      { emoji: "⚖️", name: "Scale of Justice" },
      { emoji: "🏛️", name: "Apex Court" },
      { emoji: "📜", name: "Constitution" },
      { emoji: "🎓", name: "Call to Bar" },
      { emoji: "💼", name: "Legal Brief" },
      { emoji: "✒️", name: "Fountain Pen" },
      { emoji: "📚", name: "Law Reports" },
      { emoji: "🧑‍⚖️", name: "Learned Judge" },
      { emoji: "📑", name: "Affidavit" },
      { emoji: "✍️", name: "Executed Deed" },
      { emoji: "🛡️", name: "Defense Counsel" },
      { emoji: "🔍", name: "Discovery" },
      { emoji: "🏆", name: "Favorable Verdict" },
      { emoji: "📂", name: "Case Docket" },
      { emoji: "⚡", name: "Urgent Motion" },
      { emoji: "🎯", name: "Locus Classicus" },
    ],
  },
  {
    id: "expressions",
    label: "Expressions",
    stickers: [
      { emoji: "👏", name: "Well Argued" },
      { emoji: "🤝", name: "Settled" },
      { emoji: "👍", name: "Objection Overruled" },
      { emoji: "💯", name: "Ratio Decidendi" },
      { emoji: "🔥", name: "Compelling" },
      { emoji: "🤔", name: "Deliberating" },
      { emoji: "🤐", name: "Sub Judice" },
      { emoji: "💡", name: "Precedent Found" },
      { emoji: "☕", name: "Chamber Recess" },
      { emoji: "🧠", name: "Jurisprudence" },
      { emoji: "❤️", name: "Concurring" },
      { emoji: "🚨", name: "Injunction" },
    ],
  },
];

function ResolvedDiscussionImage({
  att,
  className,
  fallbackUrl,
}: {
  att: DiscussionAttachment;
  className?: string;
  fallbackUrl?: string;
}) {
  const [srcUrl, setSrcUrl] = useState(
    () =>
      getCachedDiscussionFileUrl(att.url) ||
      getCachedDiscussionFileUrl(att.id) ||
      att.url ||
      fallbackUrl ||
      ""
  );
  const [unavailable, setUnavailable] = useState(false);
  const triedFallbackRef = useRef(false);

  useEffect(() => {
    triedFallbackRef.current = false;
    setUnavailable(false);
    setSrcUrl(
      getCachedDiscussionFileUrl(att.url) ||
        getCachedDiscussionFileUrl(att.id) ||
        att.url ||
        fallbackUrl ||
        ""
    );
  }, [att.id, att.url, fallbackUrl]);

  const handleError = async () => {
    if (triedFallbackRef.current) {
      if (fallbackUrl && srcUrl !== fallbackUrl) {
        setSrcUrl(fallbackUrl);
        return;
      }
      setUnavailable(true);
      return;
    }
    triedFallbackRef.current = true;
    const attemptFetch = async () => {
      try {
        const file = await fetchDiscussionFileFromFirestore(
          extractDiscussionFileId(att.url) ? att.url : att.id,
          att.mimeType
        );
        setSrcUrl(file.objectUrl);
        return true;
      } catch {
        if (att.id && extractDiscussionFileId(att.url) !== att.id) {
          try {
            const byId = await fetchDiscussionFileFromFirestore(att.id, att.mimeType);
            setSrcUrl(byId.objectUrl);
            return true;
          } catch {
            return false;
          }
        }
        return false;
      }
    };
    const ok = await attemptFetch();
    if (!ok) {
      await new Promise((r) => setTimeout(r, 700));
      const retryOk = await attemptFetch();
      if (!retryOk) {
        if (fallbackUrl && srcUrl !== fallbackUrl) {
          setSrcUrl(fallbackUrl);
          return;
        }
        setUnavailable(true);
      }
    }
  };

  if (unavailable) {
    return (
      <div className="px-4 py-6 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-2 text-xs text-neutral-400">
        <ImageIcon className="w-4 h-4 shrink-0" />
        <span className="truncate">{att.name}</span>
      </div>
    );
  }

  return (
    <img
      src={srcUrl}
      alt={att.name}
      referrerPolicy="no-referrer"
      onError={() => void handleError()}
      className={className}
    />
  );
}

function ResolvedDiscussionVideo({
  att,
  className,
  hideDownload = false,
}: {
  att: DiscussionAttachment;
  className?: string;
  hideDownload?: boolean;
}) {
  const [srcUrl, setSrcUrl] = useState(
    () =>
      getCachedDiscussionFileUrl(att.url) ||
      getCachedDiscussionFileUrl(att.id) ||
      att.url
  );
  const triedFallbackRef = useRef(false);

  useEffect(() => {
    triedFallbackRef.current = false;
    setSrcUrl(
      getCachedDiscussionFileUrl(att.url) ||
        getCachedDiscussionFileUrl(att.id) ||
        att.url
    );
  }, [att.id, att.url]);

  const handleError = async () => {
    if (triedFallbackRef.current) return;
    triedFallbackRef.current = true;
    const attemptFetch = async () => {
      try {
        const file = await fetchDiscussionFileFromFirestore(
          extractDiscussionFileId(att.url) ? att.url : att.id,
          att.mimeType
        );
        setSrcUrl(file.objectUrl);
        return true;
      } catch {
        if (att.id && extractDiscussionFileId(att.url) !== att.id) {
          try {
            const byId = await fetchDiscussionFileFromFirestore(att.id, att.mimeType);
            setSrcUrl(byId.objectUrl);
            return true;
          } catch {
            return false;
          }
        }
        return false;
      }
    };
    const ok = await attemptFetch();
    if (!ok) {
      await new Promise((r) => setTimeout(r, 800));
      await attemptFetch();
    }
  };

  return (
    <video
      src={srcUrl}
      controls
      controlsList={hideDownload ? "nodownload" : undefined}
      playsInline
      preload="metadata"
      onError={() => void handleError()}
      className={className}
    />
  );
}

export interface ActiveCallSession {
  roomId: string;
  roomKind: "public" | "private" | "chamber";
  roomTitle: string;
  mode: "audio" | "video";
  isLargeGroupVoiceChat?: boolean;
  targetUids?: string[];
}

interface DiscussionsViewProps {
  profile: StudentProfile | null;
  articles?: JournalArticle[];
  initialThreadId?: string | null;
  initialPrivateChatId?: string | null;
  jumpToRoom?: {
    kind: "public" | "private" | "chamber";
    id: string;
    nonce: number;
  } | null;
  activeCall?: ActiveCallSession | null;
  onStartCall?: (call: ActiveCallSession) => void;
  onFocusActiveCall?: () => void;
  onViewedRoomChange?: (roomId: string | null) => void;
  onOpenArticle?: (articleId: string, quoteSnippet?: string) => void;
  onBack: () => void;
  onOpenAuth: (mode: "login" | "signup") => void;
  onUpdateProfileAvatar?: (avatarUrl: string) => Promise<void>;
  onBlockedUidsChange?: (blockedUids: string[]) => void;
}

const DISCUSSION_SETTINGS_KEY = "tjr_discussion_settings_v1";

const DEFAULT_DISCUSSION_SETTINGS: DiscussionSettings = {
  enterToSend: true,
  messageSoundEnabled: true,
  compactDensity: false,
  showInlineMediaPreviews: true,
  showOnlineStatus: true,
  readReceiptsEnabled: true,
  chatWallpaper: "subtle-grid",
  mutedRoomIds: [],
  disappearingTimerByRoom: {},
  mediaVisibility: "all",
  customNotificationTone: "default",
  editInfoAdminOnlyByRoom: {},
  advancedPrivacyByRoom: {},
};

function readDiscussionSettings(): DiscussionSettings {
  try {
    const raw = localStorage.getItem(DISCUSSION_SETTINGS_KEY);
    if (!raw) return DEFAULT_DISCUSSION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DiscussionSettings>;
    return {
      enterToSend: parsed.enterToSend ?? true,
      messageSoundEnabled: parsed.messageSoundEnabled ?? true,
      compactDensity: parsed.compactDensity ?? false,
      showInlineMediaPreviews: parsed.showInlineMediaPreviews ?? true,
      showOnlineStatus: parsed.showOnlineStatus ?? true,
      readReceiptsEnabled: parsed.readReceiptsEnabled ?? true,
      chatWallpaper:
        parsed.chatWallpaper === "plain" ? "plain" : "subtle-grid",
      mutedRoomIds: Array.isArray(parsed.mutedRoomIds)
        ? parsed.mutedRoomIds.filter((x): x is string => typeof x === "string")
        : [],
      disappearingTimerByRoom:
        parsed.disappearingTimerByRoom && typeof parsed.disappearingTimerByRoom === "object"
          ? parsed.disappearingTimerByRoom
          : {},
      mediaVisibility: parsed.mediaVisibility === "compact" ? "compact" : "all",
      customNotificationTone: parsed.customNotificationTone || "default",
      editInfoAdminOnlyByRoom:
        parsed.editInfoAdminOnlyByRoom && typeof parsed.editInfoAdminOnlyByRoom === "object"
          ? parsed.editInfoAdminOnlyByRoom
          : {},
      advancedPrivacyByRoom:
        parsed.advancedPrivacyByRoom && typeof parsed.advancedPrivacyByRoom === "object"
          ? parsed.advancedPrivacyByRoom
          : {},
    };
  } catch {
    return DEFAULT_DISCUSSION_SETTINGS;
  }
}

type ActiveRoomSelection =
  | { kind: "public"; id: string }
  | { kind: "private"; id: string }
  | { kind: "chamber"; id: string };

type RailFilterMode = "all" | "unread";

interface CallHistoryEntry {
  id: string;
  roomKind: "private" | "public" | "chamber";
  roomId: string;
  roomTitle: string;
  mode: "audio" | "video";
  direction: "outgoing" | "incoming" | "missed";
  statusLabel: string;
  createdAtMs: number;
}

interface ScheduledCallEntry {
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

interface CustomStickerItem {
  id: string;
  name: string;
  kind: "image" | "emoji";
  url: string;
  mimeType: string;
  fallbackDataUrl?: string;
  size?: number;
  createdAtMs: number;
}

interface CachedRoomMsgEntry {
  id: string;
  senderName: string;
  replyToSenderName?: string;
  body: string;
  attNames: string;
  createdAtMs: number;
}

const ARCHIVED_CHATS_STORAGE_KEY = "tjr_archived_chats_v1";
const CALL_HISTORY_STORAGE_KEY = "tjr_call_history_v1";
const SCHEDULED_CALLS_STORAGE_KEY = "tjr_scheduled_calls_v1";
const CUSTOM_STICKERS_STORAGE_KEY = "tjr_custom_stickers_v1";
const ROOM_MSG_CACHE_STORAGE_KEY = "tjr_room_msg_cache_v1";
const CHAT_DRAFTS_STORAGE_KEY = "tjr_chat_drafts_v1";
const STARRED_FOLDERS_STORAGE_KEY = "tjr_starred_folders_v1";
const DEFAULT_STARRED_FOLDERS = ["Key Arguments", "To Research", "Essay Quotes"];

const CURATED_CASE_CITATIONS = [
  "Donoghue v. Stevenson [1932] AC 562",
  "Carlill v. Carbolic Smoke Ball Co [1893] 1 QB 256",
  "Salomon v. A Salomon & Co Ltd [1897] AC 22",
  "Rylands v. Fletcher (1868) LR 3 HL 330",
  "Madukolu v. Nkemdilim (1962) 2 SCNLR 341",
  "Ariori v. Elemo (1983) 1 SCNLR 1",
  "AG Bendel State v. AG Federation (1981) 10 SC 1",
  "Marbury v. Madison, 5 U.S. 137 (1803)",
];

const CURATED_STATUTE_PROVISIONS = [
  "Section 36 of the 1999 Constitution of the Federal Republic of Nigeria (Fair Hearing)",
  "Section 39 of the 1999 Constitution of the Federal Republic of Nigeria (Freedom of Expression)",
  "Section 84 of the Evidence Act 2011 (Admissibility of Electronic Evidence)",
  "Section 172 of the Companies Act 2006 (Duty to Promote Success of the Company)",
  "Section 305 of the Companies and Allied Matters Act 2020 (Directors' Duties)",
  "Section 6 of the Administration of Criminal Justice Act 2015",
  "Section 3 of the Human Rights Act 1998",
];

async function resolveAudioBlobDurationSeconds(blob: Blob): Promise<number | null> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const buf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    if (Number.isFinite(decoded.duration) && decoded.duration > 0.2) {
      return Math.max(1, Math.round(decoded.duration));
    }
    return null;
  } catch {
    return null;
  } finally {
    if (ctx) void ctx.close().catch(() => {});
  }
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer, startSample: number, endSample: number): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels || 1);
  const sampleRate = buffer.sampleRate;
  const frameCount = Math.max(1, endSample - startSample);
  const bytesPerSample = 2;
  const dataLength = frameCount * numChannels * bytesPerSample;
  const wavBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(wavBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < frameCount; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const channelData = buffer.getChannelData(ch);
      const raw = channelData[startSample + i] || 0;
      const clamped = Math.max(-1, Math.min(1, raw));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([wavBuffer], { type: "audio/wav" });
}

async function trimAudioBlobToWav(
  blob: Blob,
  startSec: number,
  endSec: number
): Promise<{ blob: Blob; durationSec: number; mimeType: string }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return {
      blob,
      durationSec: Math.max(1, Math.round(endSec - startSec)),
      mimeType: blob.type || "audio/webm",
    };
  }
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const arrayBuf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const totalDur = decoded.duration || endSec || 1;
    const safeStart = Math.max(0, Math.min(startSec, totalDur - 0.5));
    const safeEnd = Math.max(safeStart + 0.5, Math.min(endSec, totalDur));
    const startSample = Math.floor(safeStart * decoded.sampleRate);
    const endSample = Math.min(decoded.length, Math.ceil(safeEnd * decoded.sampleRate));
    const trimmedBlob = encodeWavFromAudioBuffer(decoded, startSample, endSample);
    return {
      blob: trimmedBlob,
      durationSec: Math.max(1, Math.round(safeEnd - safeStart)),
      mimeType: "audio/wav",
    };
  } catch {
    return {
      blob,
      durationSec: Math.max(1, Math.round(endSec - startSec)),
      mimeType: blob.type || "audio/webm",
    };
  } finally {
    if (ctx) void ctx.close().catch(() => {});
  }
}

function mimeToExtension(mime: string): string {
  const clean = mime.toLowerCase();
  if (clean === "image/webp") return ".webp";
  if (clean === "image/gif") return ".gif";
  if (clean === "image/jpeg" || clean === "image/jpg") return ".jpg";
  if (clean === "image/svg+xml") return ".svg";
  return ".png";
}

function fileToCompactDataUrl(blob: Blob, maxBytes = 180_000): Promise<string | undefined> {
  if (blob.size <= 0 || blob.size > maxBytes) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const val = typeof reader.result === "string" ? reader.result : undefined;
      resolve(val && val.startsWith("data:") ? val : undefined);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

async function inferStickerMimeAndType(file: File): Promise<string> {
  const rawType = (file.type || "").split(";")[0].trim().toLowerCase();
  if (rawType.startsWith("image/")) {
    return rawType === "image/jpg" ? "image/jpeg" : rawType;
  }
  const lowerName = (file.name || "").toLowerCase();
  if (lowerName.endsWith(".wastickers") || lowerName.endsWith(".zip")) {
    return "application/wastickers";
  }
  if (lowerName.endsWith(".webp")) return "image/webp";
  if (lowerName.endsWith(".gif")) return "image/gif";
  if (lowerName.endsWith(".png")) return "image/png";
  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) return "image/jpeg";
  if (lowerName.endsWith(".svg")) return "image/svg+xml";

  // Inspect file magic bytes for Android files selected without extension or MIME
  try {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (
      head.length >= 12 &&
      head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
      head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50
    ) {
      return "image/webp";
    }
    if (head.length >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
      return "image/png";
    }
    if (head.length >= 4 && head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38) {
      return "image/gif";
    }
    if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
      return "image/jpeg";
    }
    if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) {
      return "application/wastickers";
    }
  } catch {
    // ignore slice errors
  }
  return rawType || "application/octet-stream";
}

async function extractStickersFromWastickersZip(file: File): Promise<File[]> {
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);
    const extracted: File[] = [];

    let offset = 0;
    while (offset + 30 <= bytes.length && extracted.length < 30) {
      const sig = view.getUint32(offset, true);
      if (sig !== 0x04034b50) break;
      const flags = view.getUint16(offset + 6, true);
      const method = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const nameStart = offset + 30;
      const dataStart = nameStart + nameLen + extraLen;
      if ((flags & 0x08) !== 0 || compSize === 0 || dataStart + compSize > bytes.length) {
        break;
      }
      const entryName = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen));
      const compressed = bytes.subarray(dataStart, dataStart + compSize);
      offset = dataStart + compSize;

      const lower = entryName.toLowerCase();
      if (
        !lower.endsWith(".webp") &&
        !lower.endsWith(".png") &&
        !lower.endsWith(".gif") &&
        !lower.endsWith(".jpg") &&
        !lower.endsWith(".jpeg")
      ) {
        continue;
      }
      const mime = lower.endsWith(".webp")
        ? "image/webp"
        : lower.endsWith(".gif")
          ? "image/gif"
          : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
            ? "image/jpeg"
            : "image/png";

      let outBytes: Uint8Array<ArrayBufferLike> | null = null;
      if (method === 0) {
        outBytes = compressed;
      } else if (method === 8 && typeof DecompressionStream === "function") {
        try {
          const ds = new DecompressionStream("deflate-raw");
          const writer = ds.writable.getWriter();
          void writer.write(new Uint8Array(compressed));
          void writer.close();
          const decompressedBuf = await new Response(ds.readable).arrayBuffer();
          outBytes = new Uint8Array(decompressedBuf);
        } catch {
          outBytes = null;
        }
      }
      if (outBytes && outBytes.length > 0) {
        const cleanFileName = entryName.split("/").pop() || `sticker_${extracted.length + 1}${mimeToExtension(mime)}`;
        const copy = new Uint8Array(outBytes.length);
        copy.set(outBytes);
        extracted.push(new File([copy.buffer], cleanFileName, { type: mime }));
      }
    }
    return extracted;
  } catch {
    return [];
  }
}

async function resizeStickerImageToFile(file: File, resolvedMime: string): Promise<File> {
  const safeExt = mimeToExtension(resolvedMime);
  const rawBase = (file.name || "sticker").replace(/\.[^.]+$/, "") || "sticker";
  const normalizedName = `${rawBase}${safeExt}`;

  // Always preserve animated GIF & WhatsApp WebP (including animated WebP) directly when <= 1.8 MB
  if (
    resolvedMime === "image/gif" ||
    (resolvedMime === "image/webp" && file.size <= 1_800_000) ||
    file.size <= 220_000
  ) {
    if (file.type === resolvedMime && file.name.toLowerCase().endsWith(safeExt)) {
      return file;
    }
    return new File([file], normalizedName, { type: resolvedMime });
  }

  if (typeof document === "undefined" || typeof createImageBitmap !== "function") {
    return new File([file], normalizedName, { type: resolvedMime });
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(48, Math.round(bitmap.width * scale));
    const height = Math.max(48, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return new File([file], normalizedName, { type: resolvedMime });
    }
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const outMime = resolvedMime === "image/webp" ? "image/webp" : "image/png";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outMime, 0.92)
    );
    if (!blob) return new File([file], normalizedName, { type: resolvedMime });
    return new File([blob], `${rawBase}${mimeToExtension(outMime)}`, { type: outMime });
  } catch {
    return new File([file], normalizedName, { type: resolvedMime });
  }
}

const CREATABLE_CATEGORIES: DiscussionCategory[] = [
  "Nigerian Law & Bar",
  "Constitutional & Rights",
  "Case Law & Exam Prep",
  "Legal Tech & AI",
  "General Lounge",
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatChatDateDivider(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "Today";
  const date = new Date(ms);
  const now = new Date();
  const todayStr = now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (date.toDateString() === todayStr) return "Today";
  if (date.toDateString() === yest.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}


function getPrivatePeer(
  chat: PrivateDiscussionThread,
  myUid: string
): PrivateDiscussionParticipant | null {
  return (
    chat.participants.find((p) => p.uid !== myUid) ??
    chat.participants[0] ??
    null
  );
}

function formatDiscussionError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || "");
  if (!raw) return fallback;
  if (raw.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes("missing or insufficient permissions")) {
          return "Unable to sync this action right now. Refresh or re-open the chat and try again.";
        }
        return parsed.error;
      }
    } catch {
      // Ignore parse failure
    }
  }
  if (raw.toLowerCase().includes("missing or insufficient permissions")) {
    return "Unable to sync this action right now. Refresh or re-open the chat and try again.";
  }
  return raw;
}

export function DiscussionsView({
  profile,
  articles = [],
  initialThreadId,
  initialPrivateChatId,
  jumpToRoom,
  activeCall,
  onStartCall,
  onFocusActiveCall,
  onViewedRoomChange,
  onOpenArticle,
  onBack,
  onOpenAuth,
  onUpdateProfileAvatar,
  onBlockedUidsChange,
}: DiscussionsViewProps) {
  const articleLookupMap = useMemo(() => {
    const map: Record<string, JournalArticle> = {};
    for (const a of articles) {
      map[a.id] = a;
    }
    return map;
  }, [articles]);

  const [dismissedPreviewIds, setDismissedPreviewIds] = useState<string[]>([]);

  const [threads, setThreads] = useState<DiscussionThread[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [threadsError, setThreadsError] = useState<string | null>(null);

  const [privateChats, setPrivateChats] = useState<PrivateDiscussionThread[]>([]);
  const [loadingPrivate, setLoadingPrivate] = useState(true);
  const [privateError, setPrivateError] = useState<string | null>(null);

  const [chamberRooms, setChamberRooms] = useState<ChamberRoomThread[]>([]);
  const [loadingChamber, setLoadingChamber] = useState(false);
  const [chamberError, setChamberError] = useState<string | null>(null);

  const [memberDirectory, setMemberDirectory] = useState<MemberDirectoryEntry[]>([]);
  const [presenceNowTick, setPresenceNowTick] = useState<number>(() => Date.now());

  const [railSection] = useState<"chats" | "calls">("chats");
  const [railFilter, setRailFilter] = useState<RailFilterMode>("all");
  const [showArchivedRail, setShowArchivedRail] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const [activeRoom, setActiveRoom] = useState<ActiveRoomSelection | null>(() => {
    if (jumpToRoom) {
      return { kind: jumpToRoom.kind, id: jumpToRoom.id };
    }
    if (initialPrivateChatId) {
      return { kind: "private", id: initialPrivateChatId };
    }
    if (initialThreadId) {
      return { kind: "public", id: initialThreadId };
    }
    return null;
  });

  useEffect(() => {
    if (jumpToRoom) {
      setActiveRoom({ kind: jumpToRoom.kind, id: jumpToRoom.id });
    }
  }, [jumpToRoom]);

  useEffect(() => {
    if (initialPrivateChatId) {
      setActiveRoom({ kind: "private", id: initialPrivateChatId });
    }
  }, [initialPrivateChatId]);

  useEffect(() => {
    if (initialThreadId && !initialPrivateChatId) {
      setActiveRoom({ kind: "public", id: initialThreadId });
    }
  }, [initialThreadId, initialPrivateChatId]);

  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<
    DiscussionAttachment[]
  >([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<
    string | null
  >(null);
  const [lightboxImage, setLightboxImage] = useState<DiscussionAttachment | null>(
    null
  );
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // WhatsApp-style messaging features
  const [replyingTo, setReplyingTo] = useState<DiscussionMessage | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [deleteTargetMsgs, setDeleteTargetMsgs] = useState<DiscussionMessage[]>(
    []
  );
  const [forwardSourceMsg, setForwardSourceMsg] =
    useState<DiscussionMessage | null>(null);
  const [forwardingTargetKey, setForwardingTargetKey] = useState<string | null>(
    null
  );
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [chatSearchFilterMode, setChatSearchFilterMode] = useState<"filter" | "jump">("filter");
  const [chatMessageFilter, setChatMessageFilter] = useState<
    "all" | "links" | "docs" | "audio" | "media" | "starred"
  >("all");
  const [chatDateFilter, setChatDateFilter] = useState<
    "all" | "today" | "7d" | "30d" | "custom"
  >("all");
  const [chatCustomStartDate, setChatCustomStartDate] = useState("");
  const [chatCustomEndDate, setChatCustomEndDate] = useState("");
  const [chatSearchMatchIdx, setChatSearchMatchIdx] = useState(0);
  const [composerStance, setComposerStance] =
    useState<DiscussionReplyStance | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<{
    msgId: string;
    dx: number;
  } | null>(null);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [addMemberQuery, setAddMemberQuery] = useState("");
  const [addingMembers, setAddingMembers] = useState(false);
  const [leavingGroup, setLeavingGroup] = useState(false);
  const [confirmLeaveGroupTarget, setConfirmLeaveGroupTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [confirmBlockTarget, setConfirmBlockTarget] = useState<{
    uid: string;
    displayName: string;
  } | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTargetInfo | null>(null);
  const [revealedBlockedMsgIds, setRevealedBlockedMsgIds] = useState<string[]>([]);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);

  const [pinnedChatKeys, setPinnedChatKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("tjr_pinned_chats_v1");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [archivedChatKeys, setArchivedChatKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(ARCHIVED_CHATS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [favoriteChatKeys, setFavoriteChatKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("tjr_favorite_chats_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [markedUnreadKeys, setMarkedUnreadKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("tjr_marked_unread_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [mutedUntilByRoom, setMutedUntilByRoom] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem("tjr_muted_until_v1");
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [roomPinsMap, setRoomPinsMap] = useState<Record<string, DiscussionPinnedMessage[]>>(() => {
    try {
      const raw = localStorage.getItem("tjr_room_pins_v1");
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, DiscussionPinnedMessage[]>)
        : {};
    } catch {
      return {};
    }
  });
  const [activePinIndex, setActivePinIndex] = useState(0);
  const [selfTags, setSelfTags] = useState<{ username: string; roleTag: string }>(() => {
    try {
      const raw = localStorage.getItem("tjr_self_custom_tags_v1");
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        username: typeof parsed?.username === "string" ? parsed.username : "",
        roleTag: typeof parsed?.roleTag === "string" ? parsed.roleTag : "",
      };
    } catch {
      return { username: "", roleTag: "" };
    }
  });
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessageItem[]>(() => {
    try {
      const raw = localStorage.getItem("tjr_scheduled_msgs_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as ScheduledMessageItem[]) : [];
    } catch {
      return [];
    }
  });
  const [pollCreatorOpen, setPollCreatorOpen] = useState(false);
  const [editingPollTarget, setEditingPollTarget] = useState<{
    msgId: string;
    poll: DiscussionAttachmentPollMeta;
  } | null>(null);
  const [pinDurationTarget, setPinDurationTarget] =
    useState<DiscussionMessage | null>(null);
  const [sideChatOpen, setSideChatOpen] = useState(false);
  const [sideChatMemberUids, setSideChatMemberUids] = useState<string[]>([]);
  const [sideChatTitle, setSideChatTitle] = useState("");
  const [creatingSideChat, setCreatingSideChat] = useState(false);
  const [chatDrafts, setChatDrafts] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(CHAT_DRAFTS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  });
  const [starredFoldersState, setStarredFoldersState] = useState<{
    folders: string[];
    assignments: Record<string, string>;
  }>(() => {
    try {
      const raw = localStorage.getItem(STARRED_FOLDERS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      const folders = Array.isArray(parsed?.folders)
        ? (parsed.folders as string[]).filter((x) => typeof x === "string" && x.trim())
        : DEFAULT_STARRED_FOLDERS;
      const assignments =
        parsed?.assignments && typeof parsed.assignments === "object"
          ? (parsed.assignments as Record<string, string>)
          : {};
      return {
        folders: folders.length > 0 ? folders : DEFAULT_STARRED_FOLDERS,
        assignments,
      };
    } catch {
      return { folders: DEFAULT_STARRED_FOLDERS, assignments: {} };
    }
  });
  const [activeStarredFolder, setActiveStarredFolder] = useState<string>("all");
  const [starredFoldersModalOpen, setStarredFoldersModalOpen] = useState(false);
  const [newStarredFolderName, setNewStarredFolderName] = useState("");
  const draftRoomKeyRef = useRef<string | null>(null);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [scheduledMsgModalOpen, setScheduledMsgModalOpen] = useState(false);
  const [qrInviteOpen, setQrInviteOpen] = useState(false);
  const [muteModalRoom, setMuteModalRoom] = useState<{ roomId: string; title: string } | null>(null);
  const [msgInfoTarget, setMsgInfoTarget] = useState<{
    msg: DiscussionMessage;
    mode: "info" | "reactions";
  } | null>(null);
  const [lightboxMsgId, setLightboxMsgId] = useState<string | null>(null);
  const [shareHistoryOnAdd, setShareHistoryOnAdd] = useState(false);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [selectedScheduledId, setSelectedScheduledId] = useState<string | null>(null);
  const [clearingChat, setClearingChat] = useState(false);
  const [composerPlusOpen, setComposerPlusOpen] = useState(false);
  const [forwardSelectedTargets, setForwardSelectedTargets] = useState<ActiveRoomSelection[]>([]);
  const [callHistory, setCallHistory] = useState<CallHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(CALL_HISTORY_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as CallHistoryEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [mediaEditorState, setMediaEditorState] = useState<{
    open: boolean;
    files?: File[];
    editingAttachment?: DiscussionAttachment;
    initialCaption?: string;
  }>({ open: false });
  const [viewOnceModalTarget, setViewOnceModalTarget] = useState<{
    messageId: string;
    attachment?: DiscussionAttachment;
    textBody?: string;
    senderName: string;
  } | null>(null);
  const [callDialerOpen, setCallDialerOpen] = useState(false);
  const [callDialerMode, setCallDialerMode] = useState<"audio" | "video">("audio");
  const [scheduledCalls, setScheduledCalls] = useState<ScheduledCallEntry[]>(() => {
    try {
      const raw = localStorage.getItem(SCHEDULED_CALLS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as ScheduledCallEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [scheduleCallModalOpen, setScheduleCallModalOpen] = useState(false);
  const [scheduleCallInitialRoomKey, setScheduleCallInitialRoomKey] = useState<string | undefined>(undefined);

  const scheduleRoomOptions = useMemo<ScheduleCallRoomOption[]>(() => {
    const opts: ScheduleCallRoomOption[] = [];
    for (const c of privateChats) {
      opts.push({
        kind: "private",
        id: c.id,
        label: c.title,
        roomTitle: c.title,
      });
    }
    if (profile?.role === "founder" || profile?.role === "member") {
      for (const r of chamberRooms) {
        if (
          r.id === DEFAULT_CHAMBER_ROOM_ID ||
          r.creatorUid === profile.uid ||
          r.adminUids?.includes(profile.uid) ||
          r.participantUids?.includes(profile.uid)
        ) {
          opts.push({
            kind: "chamber",
            id: r.id,
            label: r.title,
            roomTitle: r.title,
          });
        }
      }
    }
    for (const t of threads) {
      opts.push({
        kind: "public",
        id: t.id,
        label: t.title,
        roomTitle: t.title,
      });
    }
    return opts;
  }, [privateChats, chamberRooms, profile?.role, threads]);

  const upsertScheduledCall = (entry: ScheduledCallEntry) => {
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
  const [roomMsgCache, setRoomMsgCache] = useState<
    Record<string, CachedRoomMsgEntry[]>
  >(() => {
    try {
      const raw = localStorage.getItem(ROOM_MSG_CACHE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, CachedRoomMsgEntry[]>)
        : {};
    } catch {
      return {};
    }
  });
  const [customStickers, setCustomStickers] = useState<CustomStickerItem[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_STICKERS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as CustomStickerItem[]) : [];
    } catch {
      return [];
    }
  });
  const [uploadingCustomSticker, setUploadingCustomSticker] = useState(false);
  const [customEmojiCreatorOpen, setCustomEmojiCreatorOpen] = useState(false);
  const [customStickerEmojiInput, setCustomStickerEmojiInput] = useState("");
  const [customStickerNameInput, setCustomStickerNameInput] = useState("");
  const [lastReadByRoom, setLastReadByRoom] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem("tjr_room_last_read_v1");
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [stickerDrawerOpen, setStickerDrawerOpen] = useState(false);
  const [activeStickerTab, setActiveStickerTab] = useState<string>("all");
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [selectionMoreOpen, setSelectionMoreOpen] = useState(false);
  const [moreReactionsOpen, setMoreReactionsOpen] = useState(false);
  const [roomActionTarget, setRoomActionTarget] = useState<{
    kind: "chamber" | "private" | "public";
    id: string;
    title: string;
    subtitle: string;
    chatKey: string;
    isPinned: boolean;
    isArchived: boolean;
    canDelete: boolean;
    matchedMsgId?: string;
  } | null>(null);
  const [confirmDeleteRoomTarget, setConfirmDeleteRoomTarget] = useState<{
    kind: "chamber" | "private" | "public";
    id: string;
    title: string;
  } | null>(null);
  const [confirmDeleteMsgs, setConfirmDeleteMsgs] = useState<{
    mode: "me" | "everyone";
    msgs: DiscussionMessage[];
  } | null>(null);
  const [deletingConfirm, setDeletingConfirm] = useState(false);
  const [deleteConfirmError, setDeleteConfirmError] = useState<string | null>(null);
  const railLongPressTimerRef = useRef<number | null>(null);
  const railLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const railLongPressTriggeredRef = useRef(false);

  const clearRailLongPressTimer = () => {
    if (railLongPressTimerRef.current !== null) {
      window.clearTimeout(railLongPressTimerRef.current);
      railLongPressTimerRef.current = null;
    }
    railLongPressStartRef.current = null;
  };

  useEffect(() => {
    return () => {
      clearRailLongPressTimer();
    };
  }, []);

  const startRailLongPress = (
    e: PointerEvent<HTMLDivElement>,
    target: {
      kind: "chamber" | "private" | "public";
      id: string;
      title: string;
      subtitle: string;
      chatKey: string;
      isPinned: boolean;
      isArchived: boolean;
      canDelete: boolean;
      matchedMsgId?: string;
    }
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    clearRailLongPressTimer();
    railLongPressTriggeredRef.current = false;
    railLongPressStartRef.current = { x: e.clientX, y: e.clientY };
    railLongPressTimerRef.current = window.setTimeout(() => {
      railLongPressTriggeredRef.current = true;
      setRoomActionTarget(target);
      try {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate(18);
        }
      } catch {
        // ignore vibration unsupported
      }
    }, 420);
  };

  const togglePinChatKey = (key: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPinnedChatKeys((prev) => {
      if (!prev.includes(key) && prev.length >= 3) {
        setChatError("You can pin up to 3 chats at once.");
        return prev;
      }
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem("tjr_pinned_chats_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleFavoriteChatKey = (key: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavoriteChatKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem("tjr_favorite_chats_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleMarkUnreadKey = (key: string) => {
    setMarkedUnreadKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem("tjr_marked_unread_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isRoomCurrentlyMuted = (roomId: string) => {
    if (discussionSettings.mutedRoomIds.includes(roomId)) return true;
    const until = mutedUntilByRoom[roomId];
    return typeof until === "number" && until > Date.now();
  };

  const toggleArchiveChatKey = (key: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setArchivedChatKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem(ARCHIVED_CHATS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const setDraftForRoomKey = (roomKey: string, text: string) => {
    setChatDrafts((prev) => {
      const clean = text.trim() ? text : "";
      if ((prev[roomKey] || "") === clean) return prev;
      const next = { ...prev };
      if (clean) {
        next[roomKey] = text;
      } else {
        delete next[roomKey];
      }
      try {
        localStorage.setItem(CHAT_DRAFTS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const assignStarredFolder = (msgKey: string, folder: string) => {
    setStarredFoldersState((prev) => {
      const nextAssignments = { ...prev.assignments };
      if (!folder || folder === "none") {
        delete nextAssignments[msgKey];
      } else {
        nextAssignments[msgKey] = folder;
      }
      const next = { ...prev, assignments: nextAssignments };
      try {
        localStorage.setItem(STARRED_FOLDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const createStarredFolder = (folderName: string) => {
    const clean = folderName.trim().slice(0, 32);
    if (!clean) return;
    setStarredFoldersState((prev) => {
      if (prev.folders.some((f) => f.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      const next = { ...prev, folders: [...prev.folders, clean] };
      try {
        localStorage.setItem(STARRED_FOLDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const recordCallHistoryEntry = (entry: CallHistoryEntry) => {
    setCallHistory((prev) => {
      const next = [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 60);
      try {
        localStorage.setItem(CALL_HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isRoomUnread = (
    kind: "private" | "public" | "chamber",
    id: string,
    updatedAtMs: number,
    replyCount: number
  ) => {
    if (activeRoom?.kind === kind && activeRoom?.id === id) return false;
    if (markedUnreadKeys.includes(`${kind}:${id}`)) return true;
    if (replyCount <= 0) return false;
    const seenAt = lastReadByRoom[`${kind}:${id}`] ?? 0;
    return updatedAtMs > seenAt + 1500;
  };

  // Live room call peer presence banner
  const [roomCallPeers, setRoomCallPeers] = useState<CallPeerInfo[]>([]);

  // Public Topic Creation modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] =
    useState<DiscussionCategory>("Nigerian Law & Bar");
  const [newBody, setNewBody] = useState("");
  const [creatingThread, setCreatingThread] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Private Chat Creation modal (No topic required)
  const [newPrivateOpen, setNewPrivateOpen] = useState(false);
  const [peerSearch, setPeerSearch] = useState("");
  const [selectedPeers, setSelectedPeers] = useState<MemberDirectoryEntry[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [startingPrivateChat, setStartingPrivateChat] = useState(false);
  const [privateModalError, setPrivateModalError] = useState<string | null>(null);

  // Exclusive Founders & Members Chamber creation modal
  const [newChamberOpen, setNewChamberOpen] = useState(false);
  const [newChamberTitle, setNewChamberTitle] = useState("");
  const [newChamberDesc, setNewChamberDesc] = useState("");
  const [chamberSelectedMembers, setChamberSelectedMembers] = useState<MemberDirectoryEntry[]>([]);
  const [chamberMemberSearch, setChamberMemberSearch] = useState("");
  const [creatingChamber, setCreatingChamber] = useState(false);
  const [chamberModalError, setChamberModalError] = useState<string | null>(null);

  // Chamber Member Desk & Participant Management
  const [chamberDeskOpen, setChamberDeskOpen] = useState(false);
  const [addChamberMemberOpen, setAddChamberMemberOpen] = useState(false);
  const [addChamberMemberSearch, setAddChamberMemberSearch] = useState("");
  const [addingChamberMembers, setAddingChamberMembers] = useState(false);
  const [selectedMembersToAdd, setSelectedMembersToAdd] = useState<MemberDirectoryEntry[]>([]);
  const [removingChamberUid, setRemovingChamberUid] = useState<string | null>(null);

  // Discussion Settings modal & avatar quick-upload
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [discussionSettings, setDiscussionSettings] = useState<DiscussionSettings>(() =>
    readDiscussionSettings()
  );
  const [roomTitleDraft, setRoomTitleDraft] = useState("");
  const [roomDescDraft, setRoomDescDraft] = useState("");
  const [savingRoomTitle, setSavingRoomTitle] = useState(false);
  const [togglingAdminsOnly, setTogglingAdminsOnly] = useState(false);
  const [togglingEditSettings, setTogglingEditSettings] = useState(false);
  const [updatingAdminUid, setUpdatingAdminUid] = useState<string | null>(null);
  const [confirmRemoveMemberTarget, setConfirmRemoveMemberTarget] = useState<{
    chatId: string;
    uid: string;
    displayName: string;
  } | null>(null);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [uploadingQuickAvatar, setUploadingQuickAvatar] = useState(false);
  const [uploadingGroupAvatar, setUploadingGroupAvatar] = useState(false);
  const [inspectedMember, setInspectedMember] =
    useState<InspectableMemberProfile | null>(null);
  const [infoModalTab, setInfoModalTab] = useState<
    "overview" | "members" | "media" | "settings"
  >("members");
  const [memberFilterQuery, setMemberFilterQuery] = useState("");
  const [isEditingSubject, setIsEditingSubject] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [mediaTabFilter, setMediaTabFilter] = useState<"all" | "media" | "docs" | "links">("all");
  const [infoStorageOpen, setInfoStorageOpen] = useState(false);
  const [infoEncryptionOpen, setInfoEncryptionOpen] = useState(false);
  const [infoDisappearingOpen, setInfoDisappearingOpen] = useState(false);
  const [infoMoreMenuOpen, setInfoMoreMenuOpen] = useState(false);

  const seenRoomKeysRef = useRef<Set<string>>(new Set());
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const swipeStateRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
    dx: number;
    active: boolean;
  } | null>(null);
  const replyComposerRef = useRef<HTMLDivElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const fileUploadInputRef = useRef<HTMLInputElement>(null);
  const quickAvatarInputRef = useRef<HTMLInputElement>(null);
  const groupAvatarInputRef = useRef<HTMLInputElement>(null);
  const customStickerInputRef = useRef<HTMLInputElement>(null);
  const pendingScrollMsgRef = useRef<string | null>(null);

  // WhatsApp-style voice note recorder & pre-send review/edit state
  const [voiceState, setVoiceState] = useState<
    "idle" | "starting" | "recording" | "paused" | "review" | "uploading"
  >("idle");
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(24).fill(18));
  const [voiceReviewDraft, setVoiceReviewDraft] = useState<{
    blob: Blob;
    objectUrl: string;
    mimeType: string;
    durationSec: number;
    waveform: number[];
    viewOnce: boolean;
    trimStartSec: number;
    trimEndSec: number;
  } | null>(null);
  const [voiceReviewPlaying, setVoiceReviewPlaying] = useState(false);
  const [voiceReviewCurrentSec, setVoiceReviewCurrentSec] = useState(0);
  const [voiceTrimOpen, setVoiceTrimOpen] = useState(false);
  const [voiceTrimming, setVoiceTrimming] = useState(false);
  const voiceReviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceSamplesRef = useRef<number[]>([]);
  const voiceActionRef = useRef<"send" | "attach" | "review" | "cancel">("send");
  const voiceStartingRef = useRef<boolean>(false);
  const voiceSessionIdRef = useRef<number>(0);
  const voiceStartedMsRef = useRef<number>(0);
  const voiceAccumulatedMsRef = useRef<number>(0);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceCtxRef = useRef<AudioContext | null>(null);
  const voiceAnalyserRef = useRef<AnalyserNode | null>(null);
  const voiceRafRef = useRef<number | null>(null);

  // Keep contentEditable composer synced when replyText is cleared or updated externally (quote / draft)
  useEffect(() => {
    const el = replyComposerRef.current;
    if (!el) return;
    const domText = (el.innerText || "").replace(/\u00a0/g, " ").replace(/\n$/, "");
    if (domText !== replyText) {
      el.innerText = replyText;
      if (!replyText && el.innerHTML !== "") {
        el.innerHTML = "";
      }
    }
  }, [replyText]);

  const canAccessChamber = Boolean(
    profile && (profile.role === "founder" || profile.role === "member")
  );

  // Periodically refresh local presence tick so "Last seen Xm ago" & "Online" stay accurate
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceNowTick(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  // Subscribe to public topics, private rooms, exclusive Chamber (if permitted), and live member directory
  useEffect(() => {
    if (!profile?.uid) {
      setThreads([]);
      setPrivateChats([]);
      setChamberRooms([]);
      setMemberDirectory([]);
      setLoadingThreads(false);
      setLoadingPrivate(false);
      setLoadingChamber(false);
      setActiveRoom(null);
      return;
    }

    setLoadingThreads(true);
    setThreadsError(null);
    const unsubPublic = subscribeDiscussions(
      (list) => {
        setThreads(list);
        setLoadingThreads(false);
      },
      (err) => {
        setThreadsError(err.message || "Unable to load discussions.");
        setLoadingThreads(false);
      }
    );

    setLoadingPrivate(true);
    setPrivateError(null);
    const unsubPrivate = subscribePrivateDiscussions(
      profile.uid,
      (chats) => {
        setPrivateChats(chats);
        setLoadingPrivate(false);
      },
      (err) => {
        setPrivateError(err.message || "Unable to load private chats.");
        setLoadingPrivate(false);
      }
    );

    const unsubDirectory = subscribeMemberDirectory(
      (members) => setMemberDirectory(members),
      () => {
        // Non-fatal; fallback initials remain available
      }
    );

    let unsubChamber: (() => void) | null = null;
    if (profile.role === "founder" || profile.role === "member") {
      setLoadingChamber(true);
      setChamberError(null);
      void ensureDefaultChamberRoom(profile);
      unsubChamber = subscribeChamberRooms(
        (rooms) => {
          setChamberRooms(rooms);
          setLoadingChamber(false);
        },
        (err) => {
          setChamberError(err.message || "Unable to load private chamber.");
          setLoadingChamber(false);
        }
      );
    } else {
      setChamberRooms([]);
      setLoadingChamber(false);
      setChamberError(null);
    }

    return () => {
      unsubPublic();
      unsubPrivate();
      unsubDirectory();
      if (unsubChamber) unsubChamber();
    };
  }, [profile?.uid, profile?.role]);

  // Fast uid -> MemberDirectoryEntry lookup so every chat bubble & header shows live avatars
  const memberMap = useMemo(() => {
    const map: Record<string, MemberDirectoryEntry> = {};
    for (const m of memberDirectory) {
      map[m.uid] = m;
    }
    return map;
  }, [memberDirectory]);

  const isUserInChamberRoom = (room: ChamberRoomThread): boolean => {
    if (room.id === DEFAULT_CHAMBER_ROOM_ID) return true;
    if (!profile?.uid) return false;
    return (
      room.creatorUid === profile.uid ||
      Boolean(room.adminUids?.includes(profile.uid)) ||
      Boolean(room.participantUids?.includes(profile.uid))
    );
  };

  const visibleChamberRooms = useMemo(() => {
    if (!canAccessChamber) return [];
    return chamberRooms.filter(isUserInChamberRoom);
  }, [canAccessChamber, chamberRooms, profile?.uid]);

  const activeThread = useMemo(() => {
    if (activeRoom?.kind !== "public") return null;
    return threads.find((t) => t.id === activeRoom.id) ?? null;
  }, [threads, activeRoom]);

  const activePrivateChat = useMemo(() => {
    if (activeRoom?.kind !== "private") return null;
    return privateChats.find((c) => c.id === activeRoom.id) ?? null;
  }, [privateChats, activeRoom]);

  const activeChamberRoom = useMemo(() => {
    if (!canAccessChamber || activeRoom?.kind !== "chamber") return null;
    return visibleChamberRooms.find((r) => r.id === activeRoom.id) ?? null;
  }, [canAccessChamber, visibleChamberRooms, activeRoom]);

  const chamberParticipantsList = useMemo<MemberDirectoryEntry[]>(() => {
    if (!activeChamberRoom) return [];
    if (activeChamberRoom.id === DEFAULT_CHAMBER_ROOM_ID) {
      return memberDirectory.filter(
        (m) => m.role === "founder" || m.role === "member"
      );
    }
    const uidSet = new Set<string>();
    if (activeChamberRoom.creatorUid) uidSet.add(activeChamberRoom.creatorUid);
    for (const u of activeChamberRoom.adminUids ?? []) {
      if (u) uidSet.add(u);
    }
    for (const u of activeChamberRoom.participantUids ?? []) {
      if (u) uidSet.add(u);
    }
    for (const p of activeChamberRoom.participants ?? []) {
      if (p.uid) uidSet.add(p.uid);
    }
    const participantMap = new Map(
      (activeChamberRoom.participants ?? []).map((p) => [p.uid, p])
    );
    const list: MemberDirectoryEntry[] = [];
    for (const uid of uidSet) {
      const live = memberMap[uid];
      if (live) {
        list.push(live);
      } else {
        const snap = participantMap.get(uid);
        list.push({
          uid,
          displayName: snap?.displayName || (uid === activeChamberRoom.creatorUid ? activeChamberRoom.creatorName : "Chamber Member"),
          lawLevel: snap?.track || "LL.B.",
          country: snap?.country || "Worldwide",
          role: "member",
          avatarUrl: snap?.avatarUrl,
          updatedAtMs: activeChamberRoom.updatedAtMs,
        });
      }
    }
    return list;
  }, [activeChamberRoom, memberDirectory, memberMap]);

  const isFounderUser = (uid: string): boolean => {
    if (!uid) return false;
    if (profile && uid === profile.uid) {
      return profile.role === "founder";
    }
    return memberMap[uid]?.role === "founder";
  };

  const isUserAdminInActiveRoom = (uid: string): boolean => {
    if (!uid) return false;
    if (isFounderUser(uid)) return true; // Founders are automatic admins everywhere
    if (activePrivateChat) {
      if (activePrivateChat.kind !== "group") return false;
      return (
        activePrivateChat.creatorUid === uid ||
        Boolean(activePrivateChat.adminUids?.includes(uid))
      );
    }
    if (activeChamberRoom) {
      return (
        activeChamberRoom.creatorUid === uid ||
        Boolean(activeChamberRoom.adminUids?.includes(uid))
      );
    }
    if (activeThread) {
      return activeThread.creatorUid === uid;
    }
    return false;
  };

  const isCurrentUserAdmin = Boolean(profile && isUserAdminInActiveRoom(profile.uid));
  const activeAdminsOnly = Boolean(
    activePrivateChat?.adminsOnly ||
      activeChamberRoom?.adminsOnly ||
      activeThread?.adminsOnly
  );
  const activeEditSettingsAdminsOnly = activePrivateChat
    ? activePrivateChat.editSettingsAdminsOnly !== false
    : activeChamberRoom
      ? activeChamberRoom.editSettingsAdminsOnly !== false
      : activeThread
        ? activeThread.editSettingsAdminsOnly !== false
        : true;
  const canCurrentUserSend = !activeAdminsOnly || isCurrentUserAdmin;
  const canCurrentUserEditGroupInfo =
    isCurrentUserAdmin || !activeEditSettingsAdminsOnly;

  // Reset Chamber selection if user does not have Member or Founder role
  useEffect(() => {
    if (!canAccessChamber && activeRoom?.kind === "chamber") {
      setActiveRoom(null);
    }
  }, [canAccessChamber, activeRoom?.kind]);

  // Record seen room IDs so newly created chats stay open until snapshot syncs, while deleted rooms close cleanly
  useEffect(() => {
    for (const t of threads) seenRoomKeysRef.current.add(`public:${t.id}`);
    for (const c of privateChats) seenRoomKeysRef.current.add(`private:${c.id}`);
    for (const r of visibleChamberRooms) seenRoomKeysRef.current.add(`chamber:${r.id}`);
  }, [threads, privateChats, visibleChamberRooms]);

  useEffect(() => {
    if (!profile?.uid || !activeRoom) return;
    const key = `${activeRoom.kind}:${activeRoom.id}`;
    if (!seenRoomKeysRef.current.has(key)) return;
    if (activeRoom.kind === "public" && !loadingThreads) {
      if (!threads.some((t) => t.id === activeRoom.id)) {
        setActiveRoom(null);
      }
    } else if (activeRoom.kind === "private" && !loadingPrivate) {
      if (!privateChats.some((c) => c.id === activeRoom.id)) {
        setActiveRoom(null);
      }
    } else if (activeRoom.kind === "chamber" && !loadingChamber) {
      if (!visibleChamberRooms.some((r) => r.id === activeRoom.id)) {
        setActiveRoom(null);
      }
    }
  }, [
    profile?.uid,
    activeRoom,
    threads,
    privateChats,
    visibleChamberRooms,
    loadingThreads,
    loadingPrivate,
    loadingChamber,
  ]);

  const activeRoomId = activeRoom?.id ?? null;
  const activeRoomKind = activeRoom?.kind ?? null;

  useEffect(() => {
    onViewedRoomChange?.(activeRoomId);
  }, [activeRoomId, onViewedRoomChange]);

  // Subscribe to real-time messages for the active public, private, or chamber chat
  useEffect(() => {
    if (!profile?.uid || !activeRoomId || !activeRoomKind) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }
    if (activeRoomKind === "chamber" && !canAccessChamber) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    setLoadingMessages(true);
    setChatError(null);

    const handleRoomSubError = (err: Error, fallback: string) => {
      const msg = (err.message || "").toLowerCase();
      if (
        msg.includes("permission-denied") ||
        msg.includes("missing or insufficient permissions")
      ) {
        setChatError(null);
        setLoadingMessages(false);
        setActiveRoom((cur) => (cur?.id === activeRoomId ? null : cur));
        return;
      }
      setChatError(err.message || fallback);
      setLoadingMessages(false);
    };

    const unsubscribe =
      activeRoomKind === "private"
        ? subscribePrivateMessages(
            activeRoomId,
            (items) => {
              setMessages(items);
              setLoadingMessages(false);
            },
            (err) => handleRoomSubError(err, "Unable to load private messages.")
          )
        : activeRoomKind === "chamber"
          ? subscribeChamberMessages(
              activeRoomId,
              (items) => {
                setMessages(items);
                setLoadingMessages(false);
              },
              (err) => handleRoomSubError(err, "Unable to load chamber messages.")
            )
          : subscribeDiscussionMessages(
              activeRoomId,
              (items) => {
                setMessages(items);
                setLoadingMessages(false);
              },
              (err) => handleRoomSubError(err, "Unable to load messages.")
            );

    return () => unsubscribe();
  }, [profile?.uid, activeRoomId, activeRoomKind, canAccessChamber]);

  // WhatsApp-style real-time read receipts, local message search cache & jump-to-match
  useEffect(() => {
    if (!profile?.uid || !activeRoomId || !activeRoomKind) return;
    const key = `${activeRoomKind}:${activeRoomId}`;
    const now = Date.now();
    setLastReadByRoom((prev) => {
      if ((prev[key] ?? 0) >= now - 1000) return prev;
      const next = { ...prev, [key]: now };
      try {
        localStorage.setItem("tjr_room_last_read_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
    setMarkedUnreadKeys((prev) => {
      if (!prev.includes(key)) return prev;
      const next = prev.filter((k) => k !== key);
      try {
        localStorage.setItem("tjr_marked_unread_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
    if (messages.length === 0) return;

    const cacheEntries: CachedRoomMsgEntry[] = messages
      .filter((m) => !m.hiddenForUids?.includes(profile.uid))
      .slice(-60)
      .map((m) => ({
        id: m.id,
        senderName: memberMap[m.senderUid]?.displayName || m.senderName,
        ...(m.replyTo?.senderName
          ? { replyToSenderName: m.replyTo.senderName }
          : {}),
        body: m.viewOnce ? "" : m.body.slice(0, 320),
        attNames: (m.attachments || [])
          .map((a) => a.name)
          .filter(Boolean)
          .join(" ")
          .slice(0, 180),
        createdAtMs: m.createdAtMs,
      }));
    setRoomMsgCache((prev) => {
      const next: Record<string, CachedRoomMsgEntry[]> = {
        ...prev,
        [key]: cacheEntries,
      };
      const keys = Object.keys(next);
      if (keys.length > 50) {
        delete next[keys[0]];
      }
      try {
        localStorage.setItem(ROOM_MSG_CACHE_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

    if (pendingScrollMsgRef.current) {
      const targetId = pendingScrollMsgRef.current;
      if (messages.some((m) => m.id === targetId)) {
        pendingScrollMsgRef.current = null;
        setTimeout(() => {
          const el = messageRowRefs.current[targetId];
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            setHighlightedMsgId(targetId);
            setTimeout(() => {
              setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
            }, 2200);
          }
        }, 120);
      }
    }

    const unreadIds = messages
      .filter(
        (m) =>
          m.senderUid !== profile.uid &&
          (!m.readBy || !m.readBy.includes(profile.uid))
      )
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      void markRoomMessagesAsRead({
        kind: activeRoomKind,
        roomId: activeRoomId,
        messageIds: unreadIds,
        uid: profile.uid,
      });
    }

    // Sync any incoming scheduled call invites in the active conversation to Calls -> Upcoming
    for (const m of messages) {
      for (const att of m.attachments || []) {
        if (att.kind === "call" && att.scheduledCallMeta) {
          const sc = att.scheduledCallMeta;
          setScheduledCalls((prev) => {
            if (prev.some((x) => x.callId === sc.callId)) return prev;
            const entry: ScheduledCallEntry = {
              callId: sc.callId,
              roomKind: activeRoomKind,
              roomId: activeRoomId,
              roomTitle:
                privateChats.find((c) => c.id === activeRoomId)?.title ||
                chamberRooms.find((r) => r.id === activeRoomId)?.title ||
                threads.find((t) => t.id === activeRoomId)?.title ||
                sc.title,
              title: sc.title,
              ...(sc.description ? { description: sc.description } : {}),
              mode: sc.mode,
              startsAtMs: sc.startsAtMs,
              endsAtMs: sc.endsAtMs,
              dateLabel: sc.dateLabel,
              timeRangeLabel: sc.timeRangeLabel,
              organizerUid: sc.organizerUid,
              organizerName: sc.organizerName,
            };
            const next = [entry, ...prev]
              .sort((a, b) => a.startsAtMs - b.startsAtMs)
              .slice(0, 40);
            try {
              localStorage.setItem(SCHEDULED_CALLS_STORAGE_KEY, JSON.stringify(next));
            } catch {}
            return next;
          });
        }
      }
    }
  }, [messages, profile?.uid, activeRoomId, activeRoomKind, memberMap, privateChats, chamberRooms, threads]);

  // Reset transient per-room composer state, restore saved draft & watch live call peers for the selected room
  useEffect(() => {
    const rKey =
      activeRoomKind && activeRoomId ? `${activeRoomKind}:${activeRoomId}` : null;
    draftRoomKeyRef.current = rKey;
    const restoredDraft = rKey ? chatDrafts[rKey] || "" : "";
    setReplyText(restoredDraft);
    if (replyComposerRef.current) {
      replyComposerRef.current.innerText = restoredDraft;
    }
    setComposerStance(null);
    setPendingAttachments([]);
    setRoomCallPeers([]);
    setReplyingTo(null);
    setEditingMsgId(null);
    setEditingText("");
    setDeleteTargetMsgs([]);
    setChatSearchOpen(false);
    setChatSearchQuery("");
    setChatMessageFilter("all");
    setChatDateFilter("all");
    setChatCustomStartDate("");
    setChatCustomEndDate("");
    setActiveStarredFolder("all");
    setChatSearchMatchIdx(0);
    setAddMembersOpen(false);
    setAddMemberQuery("");
    setSideChatOpen(false);
    setSideChatMemberUids([]);
    setSideChatTitle("");
    setStickerDrawerOpen(false);
    setChatMenuOpen(false);
    setSelectedMsgIds([]);
    setSelectionMoreOpen(false);
    setMoreReactionsOpen(false);
    if (voiceReviewAudioRef.current) {
      try {
        voiceReviewAudioRef.current.pause();
      } catch {
        // ignore
      }
    }
    setVoiceReviewDraft((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return null;
    });
    setVoiceReviewPlaying(false);
    setVoiceReviewCurrentSec(0);
    setVoiceTrimOpen(false);
    if (
      voiceStartingRef.current ||
      mediaRecorderRef.current ||
      mediaStreamRef.current
    ) {
      voiceActionRef.current = "cancel";
      voiceSessionIdRef.current += 1;
      voiceStartingRef.current = false;
      const activeRec = mediaRecorderRef.current;
      if (activeRec && activeRec.state !== "inactive") {
        try {
          activeRec.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceRecorder();
      setVoiceState("idle");
      setVoiceSeconds(0);
    } else if (voiceState === "review") {
      setVoiceState("idle");
      setVoiceSeconds(0);
    }
    if (!profile?.uid || !activeRoomId) {
      setRoomCallPeers([]);
      return;
    }

    let active = true;
    const unsubPeers = subscribeCallRoomPeers(
      activeRoomId,
      (peers) => {
        if (!active) return;
        setRoomCallPeers(
          peers.map((p) => ({
            peerId: p.peerId,
            uid: p.uid,
            displayName: p.displayName,
            track: p.track,
            country: p.country,
            mode: p.mode,
            muted: p.muted,
            videoOff: p.videoOff,
            p2pPeers: p.p2pPeers,
          }))
        );
      },
      (err) => {
        console.warn("Room call peers listener error:", err.message);
        if (active) setRoomCallPeers([]);
      }
    );

    return () => {
      active = false;
      unsubPeers();
    };
  }, [profile?.uid, activeRoomId, activeRoomKind]);

  // Auto-save unsent message draft per room
  useEffect(() => {
    if (!activeRoomKind || !activeRoomId) return;
    const rKey = `${activeRoomKind}:${activeRoomId}`;
    if (draftRoomKeyRef.current !== rKey) return;
    setDraftForRoomKey(rKey, replyText);
  }, [replyText, activeRoomKind, activeRoomId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeRoomId]);

  const cleanupVoiceRecorder = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceRafRef.current !== null) {
      cancelAnimationFrame(voiceRafRef.current);
      voiceRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (voiceCtxRef.current) {
      void voiceCtxRef.current.close().catch(() => {});
      voiceCtxRef.current = null;
    }
    voiceAnalyserRef.current = null;
    mediaRecorderRef.current = null;
    voiceStartingRef.current = false;
  };

  useEffect(() => {
    return () => {
      voiceActionRef.current = "cancel";
      voiceSessionIdRef.current += 1;
      const activeRec = mediaRecorderRef.current;
      if (activeRec && activeRec.state !== "inactive") {
        try {
          activeRec.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceRecorder();
    };
  }, []);

  type UnifiedRailItem =
    | {
        kind: "private";
        id: string;
        updatedAtMs: number;
        isArchived: boolean;
        matchedSnippet?: string;
        matchedMsgId?: string;
        chat: PrivateDiscussionThread;
      }
    | {
        kind: "public";
        id: string;
        updatedAtMs: number;
        isArchived: boolean;
        matchedSnippet?: string;
        matchedMsgId?: string;
        thread: DiscussionThread;
      }
    | {
        kind: "chamber";
        id: string;
        updatedAtMs: number;
        isArchived: boolean;
        matchedSnippet?: string;
        matchedMsgId?: string;
        room: ChamberRoomThread;
      };

  const archivedChatsCount = useMemo(() => {
    let count = 0;
    if (canAccessChamber) {
      for (const room of visibleChamberRooms) {
        if (archivedChatKeys.includes(`chamber:${room.id}`)) count += 1;
      }
    }
    for (const chat of privateChats) {
      if (archivedChatKeys.includes(`private:${chat.id}`)) count += 1;
    }
    for (const thread of threads) {
      if (archivedChatKeys.includes(`public:${thread.id}`)) count += 1;
    }
    return count;
  }, [canAccessChamber, visibleChamberRooms, privateChats, threads, archivedChatKeys]);

  const findCachedMessageMatch = (
    key: string,
    q: string
  ): { snippet: string; msgId: string } | null => {
    if (!q) return null;
    const cached = roomMsgCache[key];
    if (!cached || cached.length === 0) return null;
    for (let i = cached.length - 1; i >= 0; i -= 1) {
      const m = cached[i];
      if (
        m.body.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.attNames.toLowerCase().includes(q)
      ) {
        const text = m.body || m.attNames;
        return {
          snippet: `${m.senderName.split(/\s+/)[0]}: ${text}`,
          msgId: m.id,
        };
      }
    }
    return null;
  };

  const unifiedRailItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isSearching = Boolean(q);
    const list: UnifiedRailItem[] = [];

    if (canAccessChamber) {
      for (const room of visibleChamberRooms) {
        const key = `chamber:${room.id}`;
        const isArchived = archivedChatKeys.includes(key);
        const directMatch =
          !q ||
          room.title.toLowerCase().includes(q) ||
          room.description.toLowerCase().includes(q) ||
          room.lastMessagePreview.toLowerCase().includes(q);
        const msgMatch = !directMatch ? findCachedMessageMatch(key, q) : null;
        if (directMatch || msgMatch) {
          list.push({
            kind: "chamber",
            id: room.id,
            updatedAtMs: room.updatedAtMs,
            isArchived,
            matchedSnippet: msgMatch?.snippet,
            matchedMsgId: msgMatch?.msgId,
            room,
          });
        }
      }
    }

    for (const chat of privateChats) {
      const key = `private:${chat.id}`;
      const isArchived = archivedChatKeys.includes(key);
      const peer = profile ? getPrivatePeer(chat, profile.uid) : null;
      const livePeer = peer ? memberMap[peer.uid] : undefined;
      const displayTitle =
        chat.kind === "dm" && peer
          ? livePeer?.displayName || peer.displayName
          : chat.title;
      const participantText = chat.participants
        .map((p) => {
          const live = memberMap[p.uid];
          return `${live?.displayName || p.displayName} ${live?.lawLevel || p.track} ${live?.country || p.country}`.toLowerCase();
        })
        .join(" ");
      const directMatch =
        !q ||
        displayTitle.toLowerCase().includes(q) ||
        chat.lastMessagePreview.toLowerCase().includes(q) ||
        participantText.includes(q);
      const msgMatch = !directMatch ? findCachedMessageMatch(key, q) : null;
      if (directMatch || msgMatch) {
        list.push({
          kind: "private",
          id: chat.id,
          updatedAtMs: chat.updatedAtMs,
          isArchived,
          matchedSnippet: msgMatch?.snippet,
          matchedMsgId: msgMatch?.msgId,
          chat,
        });
      }
    }

    for (const thread of threads) {
      const key = `public:${thread.id}`;
      const isArchived = archivedChatKeys.includes(key);
      const creatorLive = memberMap[thread.creatorUid];
      const directMatch =
        !q ||
        thread.title.toLowerCase().includes(q) ||
        thread.body.toLowerCase().includes(q) ||
        (creatorLive?.displayName || thread.creatorName)
          .toLowerCase()
          .includes(q) ||
        (creatorLive?.lawLevel || thread.creatorTrack)
          .toLowerCase()
          .includes(q) ||
        (creatorLive?.country || thread.creatorCountry)
          .toLowerCase()
          .includes(q) ||
        thread.lastMessagePreview.toLowerCase().includes(q);
      const msgMatch = !directMatch ? findCachedMessageMatch(key, q) : null;
      if (directMatch || msgMatch) {
        list.push({
          kind: "public",
          id: thread.id,
          updatedAtMs: thread.updatedAtMs,
          isArchived,
          matchedSnippet: msgMatch?.snippet,
          matchedMsgId: msgMatch?.msgId,
          thread,
        });
      }
    }

    const filtered = list.filter((item) => {
      if (showArchivedRail) {
        return item.isArchived;
      }
      if (!isSearching && item.isArchived) {
        return false;
      }
      if (railFilter === "unread") {
        const count =
          item.kind === "chamber"
            ? item.room.replyCount
            : item.kind === "private"
              ? item.chat.replyCount
              : item.thread.replyCount;
        return isRoomUnread(item.kind, item.id, item.updatedAtMs, count);
      }
      return true;
    });

    return filtered.sort((a, b) => {
      const keyA = `${a.kind}:${a.id}`;
      const keyB = `${b.kind}:${b.id}`;
      if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1;
      const aPinned = pinnedChatKeys.includes(keyA);
      const bPinned = pinnedChatKeys.includes(keyB);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return b.updatedAtMs - a.updatedAtMs;
    });
  }, [
    canAccessChamber,
    visibleChamberRooms,
    privateChats,
    threads,
    railFilter,
    showArchivedRail,
    searchQuery,
    profile,
    memberMap,
    pinnedChatKeys,
    archivedChatKeys,
    roomMsgCache,
    lastReadByRoom,
    markedUnreadKeys,
    activeRoom,
  ]);

  const availablePeers = useMemo(() => {
    if (!profile) return [];
    const q = peerSearch.trim().toLowerCase();
    return memberDirectory.filter((m) => {
      if (m.uid === profile.uid) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.lawLevel.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });
  }, [memberDirectory, peerSearch, profile]);

  const buildReplyPreview = (
    msg: DiscussionMessage
  ): DiscussionReplyPreview => {
    const firstAtt = msg.attachments?.[0];
    const attachmentSummary = firstAtt
      ? firstAtt.kind === "audio"
        ? "Voice note"
        : firstAtt.kind === "image"
          ? "Photo"
          : firstAtt.kind === "video"
            ? "Video"
            : firstAtt.kind === "essay"
              ? `Essay: ${firstAtt.name}`
              : firstAtt.kind === "quote"
                ? `Quote: ${firstAtt.name}`
                : firstAtt.name
      : undefined;
    return {
      id: msg.id,
      senderName: memberMap[msg.senderUid]?.displayName || msg.senderName,
      body: msg.body || attachmentSummary || "Attachment",
      ...(attachmentSummary ? { attachmentSummary } : {}),
    };
  };

  const sendMessageToActiveRoom = async (input: {
    body: string;
    attachments?: DiscussionAttachment[];
    replyTo?: DiscussionReplyPreview;
    forwarded?: boolean;
    viewOnce?: boolean;
    stance?: DiscussionReplyStance;
    targetRoom?: ActiveRoomSelection;
  }) => {
    const dest = input.targetRoom || activeRoom;
    if (!profile || !dest) return;
    if (dest.kind === "private") {
      await sendPrivateReply({
        chatId: dest.id,
        sender: profile,
        body: input.body,
        attachments: input.attachments,
        replyTo: input.replyTo,
        forwarded: input.forwarded,
        viewOnce: input.viewOnce,
      });
    } else if (dest.kind === "chamber") {
      await sendChamberReply({
        roomId: dest.id,
        sender: profile,
        body: input.body,
        attachments: input.attachments,
        replyTo: input.replyTo,
        forwarded: input.forwarded,
        viewOnce: input.viewOnce,
      });
    } else {
      await sendDiscussionReply({
        discussionId: dest.id,
        sender: profile,
        body: input.body,
        attachments: input.attachments,
        replyTo: input.replyTo,
        forwarded: input.forwarded,
        viewOnce: input.viewOnce,
        stance: input.stance,
      });
    }
  };

  const handleSendSticker = async (
    stickerUrlOrEmoji: string,
    stickerName: string,
    mimeType = "image/svg+xml",
    size = 0
  ) => {
    if (!profile || !activeRoom) return;
    if (!canCurrentUserSend) {
      setChatError("Only admins can send messages in this group.");
      return;
    }
    setStickerDrawerOpen(false);
    const isMediaUrl =
      stickerUrlOrEmoji.startsWith("/") ||
      stickerUrlOrEmoji.startsWith("http") ||
      stickerUrlOrEmoji.startsWith("data:");
    try {
      await sendMessageToActiveRoom({
        body: isMediaUrl ? "" : stickerUrlOrEmoji,
        attachments: [
          {
            id:
              extractDiscussionFileId(stickerUrlOrEmoji) ||
              `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: stickerName,
            mimeType,
            size: Math.max(0, Math.round(size || 0)),
            kind: "sticker",
            url: stickerUrlOrEmoji,
          },
        ],
      });
    } catch (err) {
      setChatError(formatDiscussionError(err, "Could not send sticker."));
    }
  };

  const uploadSingleStickerToLibrary = async (
    rawFile: File,
    opts?: { autoSendInChat?: boolean }
  ): Promise<CustomStickerItem | null> => {
    if (!profile) return null;
    const resolvedMime = await inferStickerMimeAndType(rawFile);
    if (!resolvedMime.startsWith("image/")) {
      throw new Error(
        `"${rawFile.name || "file"}" is not a supported sticker image (use PNG, WebP, JPG, GIF, or .wastickers).`
      );
    }
    if (rawFile.size > 10 * 1024 * 1024) {
      throw new Error(`"${rawFile.name}" exceeds 10 MB.`);
    }

    const processed = await resizeStickerImageToFile(rawFile, resolvedMime);
    const uploadMime =
      (processed.type && processed.type.startsWith("image/") ? processed.type : resolvedMime) ||
      "image/webp";

    const res = await fetch("/api/discussions/upload", {
      method: "POST",
      headers: {
        "Content-Type": uploadMime,
        "X-File-Name": encodeURIComponent(processed.name),
      },
      body: processed,
    });
    const data = (await res.json().catch(() => ({}))) as Partial<DiscussionAttachment> & {
      error?: string;
    };
    if (!res.ok || !data.url) {
      throw new Error(data.error || "Could not upload sticker.");
    }

    const canonicalFileId =
      extractDiscussionFileId(data.url) || data.id || `stk-${Date.now()}`;
    const cleanMime = data.mimeType || uploadMime;
    const cleanLabel =
      rawFile.name.replace(/\.[^.]+$/, "").slice(0, 28) || "WhatsApp Sticker";
    const fallbackDataUrl = await fileToCompactDataUrl(processed);

    await mirrorFileToFirestore({
      fileId: canonicalFileId,
      uploaderUid: profile.uid,
      blob: processed,
      name: cleanLabel,
      mimeType: cleanMime,
    }).catch(() => {});

    const newItem: CustomStickerItem = {
      id: canonicalFileId,
      name: cleanLabel,
      kind: "image",
      url: data.url,
      mimeType: cleanMime,
      fallbackDataUrl,
      size: data.size ?? processed.size,
      createdAtMs: Date.now(),
    };

    setCustomStickers((prev) => {
      const deduped = prev.filter((item) => item.id !== newItem.id);
      const next = [newItem, ...deduped].slice(0, 80);
      try {
        localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // If localStorage quota is tight with data URLs, strip fallbackDataUrl and retry
        try {
          const compact = next.map(({ fallbackDataUrl: _drop, ...rest }) => rest);
          localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(compact));
        } catch {}
      }
      return next;
    });

    if (opts?.autoSendInChat && activeRoom) {
      await handleSendSticker(newItem.url, newItem.name, newItem.mimeType, newItem.size || 0);
    }

    return newItem;
  };

  const handleUploadCustomStickers = async (inputFiles: FileList | File[] | null) => {
    if (!profile || !inputFiles || inputFiles.length === 0) return;
    setUploadingCustomSticker(true);
    setChatError(null);
    try {
      const candidateFiles: File[] = [];
      for (const f of Array.from(inputFiles)) {
        const mime = await inferStickerMimeAndType(f);
        if (mime === "application/wastickers") {
          const packFiles = await extractStickersFromWastickersZip(f);
          if (packFiles.length === 0) {
            throw new Error(`Could not extract stickers from "${f.name}". Select the .webp or .png sticker images instead.`);
          }
          candidateFiles.push(...packFiles);
        } else {
          candidateFiles.push(f);
        }
      }

      for (const stickerFile of candidateFiles.slice(0, 15)) {
        await uploadSingleStickerToLibrary(stickerFile);
      }
      setActiveStickerTab("mine");
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to save custom sticker."));
    } finally {
      setUploadingCustomSticker(false);
    }
  };

  const handleSaveChatStickerToMine = (att: DiscussionAttachment) => {
    if (!att.url) return;
    const isMediaUrl =
      att.url.startsWith("/") || att.url.startsWith("http") || att.url.startsWith("data:");
    const newItem: CustomStickerItem = {
      id: att.id || `stk-${Date.now()}`,
      name: att.name || "Saved Sticker",
      kind: isMediaUrl ? "image" : "emoji",
      url: att.url,
      mimeType: att.mimeType || "image/webp",
      size: att.size || 0,
      createdAtMs: Date.now(),
    };
    setCustomStickers((prev) => {
      if (prev.some((s) => s.url === newItem.url || s.id === newItem.id)) {
        return prev;
      }
      const next = [newItem, ...prev].slice(0, 80);
      try {
        localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleKeyboardInsertedFiles = async (rawFiles: File[]) => {
    if (!profile || !activeRoom || rawFiles.length === 0) return;
    const imageFiles: File[] = [];
    for (const f of rawFiles) {
      const mime = await inferStickerMimeAndType(f);
      if (mime.startsWith("image/")) {
        imageFiles.push(f);
      }
    }
    if (imageFiles.length === 0) {
      void handleUploadFiles(rawFiles);
      return;
    }

    setUploadingCustomSticker(true);
    setChatError(null);
    try {
      // Single keyboard sticker/GIF when composer has no typed text -> send immediately just like WhatsApp!
      if (imageFiles.length === 1 && !replyText.trim()) {
        await uploadSingleStickerToLibrary(imageFiles[0], { autoSendInChat: true });
      } else {
        await handleUploadFiles(imageFiles);
      }
    } catch (err) {
      setChatError(formatDiscussionError(err, "Could not insert keyboard sticker."));
    } finally {
      setUploadingCustomSticker(false);
    }
  };

  const extractAndConsumeEmbeddedComposerImages = async (el: HTMLDivElement) => {
    const imgs = Array.from(el.querySelectorAll("img"));
    if (imgs.length === 0) return;

    const extractedFiles: File[] = [];
    const directExternalUrls: Array<{ url: string; alt: string }> = [];

    for (const img of imgs) {
      const src = img.getAttribute("src") || img.src || "";
      const alt = img.getAttribute("alt") || "Keyboard Sticker";
      img.remove();
      if (!src) continue;
      try {
        const resp = await fetch(src);
        const blob = await resp.blob();
        if (blob.size > 0 && (blob.type.startsWith("image/") || src.startsWith("data:image/"))) {
          const mime = blob.type.startsWith("image/") ? blob.type : "image/webp";
          extractedFiles.push(
            new File([blob], `keyboard-sticker${mimeToExtension(mime)}`, { type: mime })
          );
          continue;
        }
      } catch {
        // External CDN sticker/GIF URL blocked from fetch by CORS — send directly as remote sticker URL
      }
      if (src.startsWith("https://")) {
        directExternalUrls.push({ url: src, alt });
      }
    }

    const remainingText = (el.innerText || "").replace(/\u00a0/g, " ").replace(/\n$/, "");
    if (!remainingText && el.innerHTML !== "") {
      el.innerHTML = "";
    }
    setReplyText(remainingText);

    if (extractedFiles.length > 0) {
      await handleKeyboardInsertedFiles(extractedFiles);
    } else if (directExternalUrls.length > 0 && activeRoom && profile) {
      for (const extItem of directExternalUrls.slice(0, 2)) {
        const lower = extItem.url.toLowerCase();
        const mime = lower.includes(".webp")
          ? "image/webp"
          : lower.includes(".gif")
            ? "image/gif"
            : "image/png";
        await handleSendSticker(extItem.url, extItem.alt || "Keyboard Sticker", mime, 0);
      }
    }
  };

  const handleSaveCustomEmojiSticker = (e: FormEvent) => {
    e.preventDefault();
    const glyph = customStickerEmojiInput.trim().slice(0, 12);
    if (!glyph) return;
    const label = customStickerNameInput.trim().slice(0, 24) || "My Sticker";
    const newItem: CustomStickerItem = {
      id: `stk-custom-${Date.now()}`,
      name: label,
      kind: "emoji",
      url: glyph,
      mimeType: "image/svg+xml",
      createdAtMs: Date.now(),
    };
    setCustomStickers((prev) => {
      const next = [newItem, ...prev].slice(0, 60);
      try {
        localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    setCustomStickerEmojiInput("");
    setCustomStickerNameInput("");
    setCustomEmojiCreatorOpen(false);
    setActiveStickerTab("mine");
  };

  const handleDeleteCustomSticker = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCustomStickers((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const getRingTargetUidsForChamberRoom = (room: ChamberRoomThread): string[] => {
    if (!profile) return [];
    if (room.id === DEFAULT_CHAMBER_ROOM_ID) {
      return memberDirectory
        .filter(
          (m) =>
            m.uid !== profile.uid &&
            (m.role === "founder" || m.role === "member")
        )
        .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)))
        .map((m) => m.uid);
    }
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
  };

  const getRingTargetUidsForActiveRoom = (): string[] => {
    if (!profile || !activeRoom) return [];
    if (activeRoom.kind === "private" && activePrivateChat) {
      return Array.from(
        new Set(
          [
            ...(activePrivateChat.participantUids ?? []),
            ...activePrivateChat.participants.map((p) => p.uid),
          ].filter((u) => Boolean(u) && u !== profile.uid)
        )
      );
    }
    if (activeRoom.kind === "chamber") {
      if (activeChamberRoom && activeChamberRoom.id !== DEFAULT_CHAMBER_ROOM_ID) {
        return getRingTargetUidsForChamberRoom(activeChamberRoom);
      }
      return memberDirectory
        .filter(
          (m) =>
            m.uid !== profile.uid &&
            (m.role === "founder" || m.role === "member")
        )
        .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)))
        .map((m) => m.uid);
    }
    // Public topic room: notify creator, active recent posters, and online directory members
    const uidSet = new Set<string>();
    if (activeThread?.creatorUid && activeThread.creatorUid !== profile.uid) {
      uidSet.add(activeThread.creatorUid);
    }
    for (let i = messages.length - 1; i >= 0; i--) {
      const senderUid = messages[i]?.senderUid;
      if (senderUid && senderUid !== profile.uid) {
        uidSet.add(senderUid);
      }
    }
    const sortedMembers = [...memberDirectory].sort(
      (a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline))
    );
    for (const m of sortedMembers) {
      if (m.uid && m.uid !== profile.uid) uidSet.add(m.uid);
    }
    return Array.from(uidSet);
  };

  const launchCallAndPostLog = (
    mode: "audio" | "video",
    isLargeGroupVoiceChat: boolean,
    titleOverride?: string
  ) => {
    if (!profile || !activeRoom) return;
    const resolvedTitle = titleOverride || activeRoom.id;
    const targetUids = getRingTargetUidsForActiveRoom();
    recordCallHistoryEntry({
      id: `call-${Date.now()}`,
      roomKind: activeRoom.kind,
      roomId: activeRoom.id,
      roomTitle: resolvedTitle,
      mode,
      direction: "outgoing",
      statusLabel: isLargeGroupVoiceChat
        ? "Voice chat started"
        : mode === "video"
          ? "Video call"
          : "Voice call",
      createdAtMs: Date.now(),
    });
    onStartCall?.({
      roomId: activeRoom.id,
      roomKind: activeRoom.kind,
      roomTitle: resolvedTitle,
      mode,
      isLargeGroupVoiceChat,
      targetUids,
    });
    if (roomCallPeers.length === 0) {
      const callLabel = isLargeGroupVoiceChat
        ? "Voice chat"
        : mode === "video"
          ? "Video call"
          : "Voice call";
      void sendMessageToActiveRoom({
        body: "",
        attachments: [
          {
            id: `call-${Date.now()}`,
            name: callLabel,
            mimeType: mode === "video" ? "call/video" : "call/audio",
            size: 0,
            kind: "call",
            url: `call://${activeRoom.id}`,
          },
        ],
      }).catch(() => {});
    }
  };

  const openMemberProfile = (fallback: {
    uid: string;
    displayName: string;
    track?: string;
    country?: string;
    avatarUrl?: string;
    role?: "reader" | "member" | "founder";
  }) => {
    if (profile && fallback.uid === profile.uid) {
      const liveSelf = memberMap[profile.uid];
      setInspectedMember({
        uid: profile.uid,
        displayName: profile.displayName,
        email: profile.email,
        lawLevel: profile.lawLevel,
        country: profile.country || "Worldwide",
        role: profile.role,
        username: selfTags.username || undefined,
        roleTag: selfTags.roleTag || undefined,
        avatarUrl: liveSelf?.avatarUrl || profile.avatarUrl || fallback.avatarUrl,
        isOnline: true,
        lastSeenAtMs: Date.now(),
      });
      return;
    }
    const live = memberMap[fallback.uid];
    const allowPresence = discussionSettings.showOnlineStatus !== false;
    setInspectedMember({
      uid: fallback.uid,
      displayName: live?.displayName || fallback.displayName,
      lawLevel: live?.lawLevel || fallback.track || "Reader",
      country: live?.country || fallback.country || "Worldwide",
      role: live?.role || fallback.role || "reader",
      avatarUrl: live?.avatarUrl || fallback.avatarUrl,
      isOnline: allowPresence ? live?.isOnline : false,
      lastSeenAtMs: allowPresence ? live?.lastSeenAtMs : undefined,
    });
  };

  const handleOpenDirectChatWithUser = async (target: {
    uid: string;
    displayName: string;
    track: string;
    country: string;
    avatarUrl?: string;
  }) => {
    if (!profile || target.uid === profile.uid) return;
    setPrivateModalError(null);
    setChatError(null);
    setStartingPrivateChat(true);
    try {
      const livePeer = memberMap[target.uid];
      const chatId = await createOrOpenPrivateChat({
        creator: profile,
        recipients: [
          {
            uid: target.uid,
            displayName: livePeer?.displayName || target.displayName,
            track: livePeer?.lawLevel || target.track,
            country: livePeer?.country || target.country,
            avatarUrl: livePeer?.avatarUrl || target.avatarUrl,
          },
        ],
      });
      setNewPrivateOpen(false);
      setSelectedPeers([]);
      setGroupTitle("");
      setPeerSearch("");
      setActiveRoom({ kind: "private", id: chatId });
    } catch (err) {
      const msg = formatDiscussionError(err, "Could not open private chat.");
      setPrivateModalError(msg);
      setChatError(msg);
    } finally {
      setStartingPrivateChat(false);
    }
  };

  const handleCreatePrivateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || selectedPeers.length === 0) return;
    setPrivateModalError(null);
    setStartingPrivateChat(true);
    try {
      const chatId = await createOrOpenPrivateChat({
        creator: profile,
        recipients: selectedPeers.map((m) => ({
          uid: m.uid,
          displayName: m.displayName,
          track: m.lawLevel,
          country: m.country,
          avatarUrl: m.avatarUrl,
        })),
        title: selectedPeers.length > 1 ? groupTitle.trim() : undefined,
      });
      setNewPrivateOpen(false);
      setSelectedPeers([]);
      setGroupTitle("");
      setPeerSearch("");
      setActiveRoom({ kind: "private", id: chatId });
    } catch (err) {
      setPrivateModalError(
        formatDiscussionError(err, "Could not create private chat.")
      );
    } finally {
      setStartingPrivateChat(false);
    }
  };

  const handleCreateThread = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (newTitle.trim().length < 3) {
      setCreateError("Please enter a discussion title (at least 3 characters).");
      return;
    }
    if (!newBody.trim()) {
      setCreateError("Please enter an opening question or topic note.");
      return;
    }

    setCreatingThread(true);
    setCreateError(null);
    try {
      const createdId = await createDiscussionThread({
        creator: profile,
        title: newTitle.trim(),
        body: newBody.trim(),
        category: newCategory,
      });
      setNewTitle("");
      setNewBody("");
      setCreateOpen(false);
      setActiveRoom({ kind: "public", id: createdId });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Could not create discussion."
      );
    } finally {
      setCreatingThread(false);
    }
  };

  const handleCreateChamberRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !canAccessChamber) return;
    if (newChamberTitle.trim().length < 2) {
      setChamberModalError("Enter a Chamber room name (at least 2 characters).");
      return;
    }
    setCreatingChamber(true);
    setChamberModalError(null);
    try {
      const initialParticipants: PrivateDiscussionParticipant[] = chamberSelectedMembers.map((m) => ({
        uid: m.uid,
        displayName: m.displayName,
        track: m.lawLevel,
        country: m.country,
        avatarUrl: m.avatarUrl,
      }));
      const room = await createChamberRoom({
        creator: profile,
        title: newChamberTitle.trim(),
        description: newChamberDesc.trim() || undefined,
        initialParticipants,
      });
      setNewChamberTitle("");
      setNewChamberDesc("");
      setChamberSelectedMembers([]);
      setChamberMemberSearch("");
      setNewChamberOpen(false);
      setActiveRoom({ kind: "chamber", id: room.id });
    } catch (err) {
      setChamberModalError(
        err instanceof Error ? err.message : "Could not create Chamber room."
      );
    } finally {
      setCreatingChamber(false);
    }
  };

  const handleSaveMessageToMemberDesk = (targetMsg: DiscussionMessage) => {
    if (!profile?.uid || !activeRoom) return;
    const chamberId = activeRoom.id;
    const key = `tjr_desk_${chamberId}_${profile.uid}`;
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw
        ? JSON.parse(raw)
        : {
            chamberId,
            pinnedDiscussions: [],
            notes: [],
            referencedArticles: [],
            updatedAtMs: Date.now(),
          };
      const existingPins: ChamberDeskDiscussionPin[] = Array.isArray(
        parsed.pinnedDiscussions
      )
        ? parsed.pinnedDiscussions
        : [];
      if (existingPins.some((p) => p.messageId === targetMsg.id)) {
        setModerationNotice("Already saved to your Chamber Member Desk.");
        return;
      }
      const newPin: ChamberDeskDiscussionPin = {
        id: `cpin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        messageId: targetMsg.id,
        senderUid: targetMsg.senderUid,
        senderName: targetMsg.senderName,
        senderTrack: targetMsg.senderTrack,
        body: targetMsg.body || "",
        hasAttachment: Boolean(targetMsg.attachments && targetMsg.attachments.length > 0),
        attachmentName: targetMsg.attachments?.[0]?.name,
        createdAtMs: targetMsg.createdAtMs,
        createdAtLabel: targetMsg.createdAtLabel,
        pinnedAtMs: Date.now(),
      };
      parsed.pinnedDiscussions = [newPin, ...existingPins];
      parsed.updatedAtMs = Date.now();
      localStorage.setItem(key, JSON.stringify(parsed));
      setModerationNotice("Saved to your Chamber Member Desk.");
    } catch (err) {
      console.warn("Failed to pin message to desk:", err);
    }
  };

  const handleAddParticipantsToChamber = async () => {
    if (!activeChamberRoom || selectedMembersToAdd.length === 0 || addingChamberMembers) return;
    setAddingChamberMembers(true);
    setSettingsNotice(null);
    try {
      const membersToAdd: PrivateDiscussionParticipant[] = selectedMembersToAdd.map((m) => ({
        uid: m.uid,
        displayName: m.displayName,
        track: m.lawLevel,
        country: m.country,
        avatarUrl: m.avatarUrl,
      }));
      await addParticipantsToChamberRoom({
        roomId: activeChamberRoom.id,
        membersToAdd,
      });
      setChamberRooms((prev) =>
        prev.map((r) => {
          if (r.id !== activeChamberRoom.id) return r;
          const existing = r.participants ?? [];
          const existingUids = new Set(r.participantUids ?? existing.map((p) => p.uid));
          const added = membersToAdd.filter((m) => !existingUids.has(m.uid));
          const nextParticipants = [...existing, ...added];
          return {
            ...r,
            participants: nextParticipants,
            participantUids: nextParticipants.map((p) => p.uid),
          };
        })
      );
      setSelectedMembersToAdd([]);
      setAddChamberMemberSearch("");
      setAddChamberMemberOpen(false);
      setSettingsNotice(`Added ${membersToAdd.length} member${membersToAdd.length > 1 ? "s" : ""} to this chamber.`);
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Failed to add members to chamber.")
      );
    } finally {
      setAddingChamberMembers(false);
    }
  };

  const handleRemoveParticipantFromChamber = async (targetUid: string) => {
    if (!activeChamberRoom || removingChamberUid) return;
    setRemovingChamberUid(targetUid);
    setSettingsNotice(null);
    try {
      await removeParticipantFromChamberRoom({
        roomId: activeChamberRoom.id,
        targetUid,
      });
      setChamberRooms((prev) =>
        prev.map((r) => {
          if (r.id !== activeChamberRoom.id) return r;
          const nextParticipants = (r.participants ?? []).filter(
            (p) => p.uid !== targetUid
          );
          return {
            ...r,
            participants: nextParticipants,
            participantUids: (r.participantUids ?? []).filter((u) => u !== targetUid),
            adminUids: (r.adminUids ?? []).filter((u) => u !== targetUid),
          };
        })
      );
      setSettingsNotice("Member removed from chamber.");
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Failed to remove member from chamber.")
      );
    } finally {
      setRemovingChamberUid(null);
    }
  };

  const uploadSingleFileToAttachment = async (
    file: File,
    opts?: { viewOnce?: boolean }
  ): Promise<DiscussionAttachment> => {
    if (file.size > 32 * 1024 * 1024) {
      throw new Error(`"${file.name}" exceeds the 32 MB file limit.`);
    }
    const res = await fetch("/api/discussions/upload", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-File-Name": encodeURIComponent(file.name),
      },
      body: file,
    });
    const data = (await res.json().catch(() => ({}))) as Partial<
      DiscussionAttachment
    > & { error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || `Failed to upload ${file.name}.`);
    }
    const canonicalFileId =
      extractDiscussionFileId(data.url) || data.id || `att-${Date.now()}`;
    const cleanMime = data.mimeType || file.type || "application/octet-stream";
    const cleanName = data.name || file.name;
    if (profile?.uid) {
      await mirrorFileToFirestore({
        fileId: canonicalFileId,
        uploaderUid: profile.uid,
        blob: file,
        name: cleanName,
        mimeType: cleanMime,
      }).catch(() => {});
    }
    const att: DiscussionAttachment = {
      id: canonicalFileId,
      name: cleanName,
      mimeType: cleanMime,
      size: data.size ?? file.size,
      kind: data.kind || "file",
      url: data.url,
      ...(opts?.viewOnce ? { viewOnce: true } : {}),
    };
    return att;
  };

  const handleUploadFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0 || !activeRoom) return;
    const remainingSlots = Math.max(0, 4 - pendingAttachments.length);
    if (remainingSlots === 0) {
      setChatError("You can attach up to 4 pictures, videos, or files per reply.");
      return;
    }
    const picked = Array.from(files).slice(0, remainingSlots);
    setChatError(null);
    setMediaEditorState({
      open: true,
      files: picked,
      initialCaption: replyText,
    });
  };

  const handleEditedMediaComplete = async (
    items: EditedMediaOutputItem[],
    caption: string,
    mode: "send" | "queue"
  ) => {
    if (!profile || !activeRoom || items.length === 0) return;
    setUploadingFiles(true);
    setChatError(null);
    try {
      const resolvedAttachments: DiscussionAttachment[] = [];
      for (const item of items) {
        if (item.file) {
          const uploaded = await uploadSingleFileToAttachment(item.file, {
            viewOnce: item.viewOnce,
          });
          resolvedAttachments.push(uploaded);
        } else if (item.existingAttachment) {
          resolvedAttachments.push({
            ...item.existingAttachment,
            name: item.name,
            viewOnce: item.viewOnce ? true : undefined,
          });
        }
      }

      if (mode === "queue") {
        if (mediaEditorState.editingAttachment) {
          const editedId = mediaEditorState.editingAttachment.id;
          setPendingAttachments((prev) =>
            prev
              .map((att) =>
                att.id === editedId ? resolvedAttachments[0] || att : att
              )
              .concat(resolvedAttachments.slice(1))
              .slice(0, 4)
          );
        } else {
          setPendingAttachments((prev) =>
            [...prev, ...resolvedAttachments].slice(0, 4)
          );
        }
        setReplyText(caption);
        setMediaEditorState({ open: false });
      } else {
        const replySnapshot = replyingTo ? buildReplyPreview(replyingTo) : undefined;
        const editedId = mediaEditorState.editingAttachment?.id;
        const basePending = editedId
          ? pendingAttachments.filter((a) => a.id !== editedId)
          : pendingAttachments;
        const stanceSnapshot =
          activeRoom.kind === "public" ? composerStance || undefined : undefined;
        await sendMessageToActiveRoom({
          body: caption.trim(),
          attachments: [...basePending, ...resolvedAttachments].slice(0, 4),
          replyTo: replySnapshot,
          stance: stanceSnapshot,
        });
        setReplyText("");
        if (replyComposerRef.current) replyComposerRef.current.innerText = "";
        setDraftForRoomKey(`${activeRoom.kind}:${activeRoom.id}`, "");
        setPendingAttachments([]);
        setDismissedPreviewIds([]);
        setReplyingTo(null);
        setComposerStance(null);
        setMediaEditorState({ open: false });
      }
    } catch (err) {
      setChatError(
        formatDiscussionError(err, "Could not prepare edited attachment.")
      );
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleDropAttachment = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer?.files?.length) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCurrentUserSend) {
      setChatError("Only admins can send messages in this group.");
      return;
    }
    if (
      !profile ||
      !activeRoom ||
      (!replyText.trim() && pendingAttachments.length === 0) ||
      sendingReply ||
      uploadingFiles
    ) {
      return;
    }

    const cleanBody = replyText.trim();
    const stanceSnapshot =
      activeRoom.kind === "public" ? composerStance || undefined : undefined;
    const attachmentsSnapshot = [...pendingAttachments];
    const replySnapshot = replyingTo ? buildReplyPreview(replyingTo) : undefined;
    setSendingReply(true);
    setChatError(null);
    setReplyText("");
    if (replyComposerRef.current) replyComposerRef.current.innerText = "";
    setDraftForRoomKey(`${activeRoom.kind}:${activeRoom.id}`, "");
    setPendingAttachments([]);
    setDismissedPreviewIds([]);
    setReplyingTo(null);
    setComposerStance(null);

    try {
      await sendMessageToActiveRoom({
        body: cleanBody,
        attachments: attachmentsSnapshot,
        replyTo: replySnapshot,
        stance: stanceSnapshot,
      });
    } catch (err) {
      setReplyText(cleanBody);
      setPendingAttachments(pendingAttachments);
      if (stanceSnapshot) setComposerStance(stanceSnapshot);
      setChatError(formatDiscussionError(err, "Could not send message."));
    } finally {
      setSendingReply(false);
    }
  };

  const compressWaveform = (samples: number[], targetCount = 28): number[] => {
    if (!samples || samples.length === 0) {
      return Array.from({ length: targetCount }, (_, i) =>
        Math.round(24 + ((Math.sin(i * 0.9) + 1) * 0.5) * 48)
      );
    }
    const result: number[] = [];
    for (let i = 0; i < targetCount; i += 1) {
      const start = Math.floor((i / targetCount) * samples.length);
      const end = Math.max(
        start + 1,
        Math.floor(((i + 1) / targetCount) * samples.length)
      );
      let maxVal = 16;
      for (let j = start; j < end && j < samples.length; j += 1) {
        if (samples[j] > maxVal) maxVal = samples[j];
      }
      result.push(Math.max(16, Math.min(100, Math.round(maxVal))));
    }
    return result;
  };

  const startVoiceLevelMeter = (stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      voiceCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      voiceAnalyserRef.current = analyser;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let frameCount = 0;

      const sampleFrame = () => {
        if (!voiceAnalyserRef.current) return;
        voiceAnalyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i += 1) sum += dataArray[i];
        const avg = sum / Math.max(1, dataArray.length);
        const pct = Math.max(16, Math.min(100, Math.round((avg / 140) * 100)));
        frameCount += 1;
        if (frameCount % 3 === 0) {
          voiceSamplesRef.current.push(pct);
          setLiveBars((prev) => [...prev.slice(1), pct]);
        }
        voiceRafRef.current = requestAnimationFrame(sampleFrame);
      };
      voiceRafRef.current = requestAnimationFrame(sampleFrame);
    } catch {
      // Visual meter fallback remains static if AudioContext is restricted
    }
  };

  const startVoiceNoteRecording = async () => {
    if (!canCurrentUserSend) {
      setChatError("Only admins can send voice notes in this group.");
      return;
    }
    if (
      !profile ||
      !activeRoom ||
      voiceState !== "idle" ||
      voiceStartingRef.current ||
      mediaRecorderRef.current
    ) {
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setChatError("Voice recording is not supported in this browser.");
      return;
    }

    voiceStartingRef.current = true;
    const sessionId = ++voiceSessionIdRef.current;
    setChatError(null);
    setVoiceState("starting");
    setVoiceSeconds(0);
    setLiveBars(Array(24).fill(18));

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sessionId !== voiceSessionIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;

      const probeAudio = typeof Audio !== "undefined" ? new Audio() : null;
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/ogg",
      ];
      const chosenMime =
        preferredTypes.find(
          (mime) =>
            MediaRecorder.isTypeSupported(mime) &&
            (!probeAudio || probeAudio.canPlayType(mime) !== "")
        ) ||
        preferredTypes.find((mime) => MediaRecorder.isTypeSupported(mime)) ||
        "";

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      const sessionChunks: Blob[] = [];
      voiceSamplesRef.current = [];
      voiceAccumulatedMsRef.current = 0;
      voiceStartedMsRef.current = Date.now();
      voiceActionRef.current = "send";

      recorder.ondataavailable = (ev) => {
        if (sessionId !== voiceSessionIdRef.current) return;
        if (ev.data && ev.data.size > 0) {
          sessionChunks.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (sessionId !== voiceSessionIdRef.current) {
          cleanupVoiceRecorder();
          return;
        }
        const finalElapsedSec = Math.max(
          1,
          Math.round(
            (voiceAccumulatedMsRef.current +
              (voiceStartedMsRef.current > 0
                ? Date.now() - voiceStartedMsRef.current
                : 0)) /
              1000
          )
        );
        const action = voiceActionRef.current;
        const rawMime = recorder.mimeType || chosenMime || "audio/webm";
        const baseMime = rawMime.split(";")[0].trim() || "audio/webm";
        const chunks = [...sessionChunks];
        const waveform = compressWaveform(voiceSamplesRef.current, 28);
        cleanupVoiceRecorder();

        if (action === "cancel") {
          setVoiceState("idle");
          setVoiceSeconds(0);
          return;
        }

        if (chunks.length === 0) {
          setVoiceState("idle");
          setVoiceSeconds(0);
          setChatError("No audio was captured. Tap Mic, speak briefly, then send.");
          return;
        }

        const ext = baseMime.includes("ogg")
          ? "oga"
          : baseMime.includes("mp4")
            ? "m4a"
            : "weba";
        const fileName = `voice-note-${Date.now()}.${ext}`;
        const blob = new Blob(chunks, { type: baseMime });

        if (blob.size === 0) {
          setVoiceState("idle");
          setVoiceSeconds(0);
          setChatError("Recorded voice note was empty. Please try again.");
          return;
        }

        if (action === "review") {
          const objectUrl = URL.createObjectURL(blob);
          setVoiceReviewDraft((prev) => {
            if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
            return {
              blob,
              objectUrl,
              mimeType: baseMime,
              durationSec: finalElapsedSec,
              waveform,
              viewOnce: false,
              trimStartSec: 0,
              trimEndSec: finalElapsedSec,
            };
          });
          setVoiceReviewPlaying(false);
          setVoiceReviewCurrentSec(0);
          setVoiceTrimOpen(false);
          setVoiceState("review");
          void resolveAudioBlobDurationSeconds(blob).then((decodedDur) => {
            if (!decodedDur) return;
            setVoiceReviewDraft((prev) => {
              if (!prev || prev.objectUrl !== objectUrl) return prev;
              const wasUntrimmed = prev.trimEndSec === prev.durationSec;
              return {
                ...prev,
                durationSec: decodedDur,
                trimEndSec: wasUntrimmed
                  ? decodedDur
                  : Math.min(prev.trimEndSec, decodedDur),
              };
            });
          });
          return;
        }

        await uploadAndDispatchVoiceBlob({
          blob,
          mimeType: baseMime,
          durationSec: finalElapsedSec,
          waveform,
          viewOnce: false,
          mode: action === "attach" ? "attach" : "send",
        });
      };

      mediaRecorderRef.current = recorder;
      voiceStartingRef.current = false;
      recorder.start(250);
      setVoiceState("recording");
      startVoiceLevelMeter(stream);

      voiceTimerRef.current = setInterval(() => {
        const ms =
          voiceAccumulatedMsRef.current +
          (voiceStartedMsRef.current > 0
            ? Date.now() - voiceStartedMsRef.current
            : 0);
        setVoiceSeconds(Math.floor(ms / 1000));
      }, 250);
    } catch (err) {
      cleanupVoiceRecorder();
      setVoiceState("idle");
      setChatError(
        err instanceof Error
          ? err.message
          : "Microphone access was denied for voice note recording."
      );
    }
  };

  const uploadAndDispatchVoiceBlob = async (opts: {
    blob: Blob;
    mimeType: string;
    durationSec: number;
    waveform: number[];
    viewOnce: boolean;
    mode: "send" | "attach";
  }) => {
    if (!profile || !activeRoom) return;
    setVoiceState("uploading");
    const ext = opts.mimeType.includes("wav")
      ? "wav"
      : opts.mimeType.includes("ogg")
        ? "oga"
        : opts.mimeType.includes("mp4")
          ? "m4a"
          : "weba";
    const fileName = `voice-note-${Date.now()}.${ext}`;
    try {
      let uploadedUrl = "";
      let uploadedId = "";
      let uploadedMime = opts.mimeType;
      let uploadedName = fileName;
      let uploadedSize = opts.blob.size;

      try {
        const uploadRes = await fetch("/api/discussions/upload", {
          method: "POST",
          headers: {
            "Content-Type": opts.mimeType,
            "X-File-Name": encodeURIComponent(fileName),
          },
          body: opts.blob,
        });
        const data = (await uploadRes.json().catch(() => ({}))) as Partial<
          DiscussionAttachment
        > & { error?: string };
        if (uploadRes.ok && data.url) {
          uploadedUrl = data.url;
          uploadedId = data.id || "";
          uploadedMime = data.mimeType || opts.mimeType;
          uploadedName = data.name || fileName;
          uploadedSize = data.size ?? opts.blob.size;
        }
      } catch {
        // Fall through cleanly to Firestore mirror
      }

      const fallbackFileId = `vn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const canonicalVoiceId =
        (uploadedUrl ? extractDiscussionFileId(uploadedUrl) : "") ||
        uploadedId ||
        fallbackFileId;

      const mirrored = profile?.uid
        ? await mirrorFileToFirestore({
            fileId: canonicalVoiceId,
            uploaderUid: profile.uid,
            blob: opts.blob,
            name: uploadedName,
            mimeType: uploadedMime,
          }).catch(() => false)
        : false;

      if (!uploadedUrl) {
        if (!mirrored) {
          throw new Error("Could not upload voice note. Please check your connection.");
        }
        uploadedUrl = `/api/discussions/files/${canonicalVoiceId}.${ext}`;
      }

      const voiceAttachment: DiscussionAttachment = {
        id: canonicalVoiceId,
        name: uploadedName,
        mimeType: uploadedMime,
        size: uploadedSize,
        kind: "audio",
        url: uploadedUrl,
        durationSec: opts.durationSec,
        waveform: opts.waveform,
        ...(opts.viewOnce ? { viewOnce: true } : {}),
      };

      if (opts.mode === "attach") {
        setPendingAttachments((prev) =>
          [...prev, voiceAttachment].slice(0, 4)
        );
      } else {
        const replySnapshot = replyingTo
          ? buildReplyPreview(replyingTo)
          : undefined;
        const stanceSnapshot =
          activeRoom.kind === "public" ? composerStance || undefined : undefined;
        await sendMessageToActiveRoom({
          body: replyText.trim(),
          attachments: [...pendingAttachments, voiceAttachment].slice(0, 4),
          replyTo: replySnapshot,
          viewOnce: opts.viewOnce || undefined,
          stance: stanceSnapshot,
        });
        setReplyText("");
        if (replyComposerRef.current) replyComposerRef.current.innerText = "";
        setDraftForRoomKey(`${activeRoom.kind}:${activeRoom.id}`, "");
        setPendingAttachments([]);
        setReplyingTo(null);
        setComposerStance(null);
      }
      setVoiceReviewDraft((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return null;
      });
      setVoiceReviewPlaying(false);
      setVoiceReviewCurrentSec(0);
      setVoiceTrimOpen(false);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Could not send voice note."
      );
    } finally {
      setVoiceState("idle");
      setVoiceSeconds(0);
    }
  };

  const discardVoiceReviewDraft = () => {
    if (voiceReviewAudioRef.current) {
      voiceReviewAudioRef.current.pause();
    }
    setVoiceReviewDraft((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return null;
    });
    setVoiceReviewPlaying(false);
    setVoiceReviewCurrentSec(0);
    setVoiceTrimOpen(false);
    setVoiceState("idle");
    setVoiceSeconds(0);
  };

  const togglePlayVoiceReview = async () => {
    const audio = voiceReviewAudioRef.current;
    if (!audio || !voiceReviewDraft) return;
    if (voiceReviewPlaying || !audio.paused) {
      audio.pause();
      setVoiceReviewPlaying(false);
      return;
    }
    try {
      if (
        audio.ended ||
        audio.currentTime < voiceReviewDraft.trimStartSec ||
        audio.currentTime >= voiceReviewDraft.trimEndSec
      ) {
        audio.currentTime = voiceReviewDraft.trimStartSec;
      }
      await audio.play();
      setVoiceReviewPlaying(true);
    } catch {
      setVoiceReviewPlaying(false);
      setChatError("Could not play voice preview. Tap Play again.");
    }
  };

  const handleApplyVoiceTrim = async () => {
    if (!voiceReviewDraft || voiceTrimming) return;
    setVoiceTrimming(true);
    try {
      const trimmed = await trimAudioBlobToWav(
        voiceReviewDraft.blob,
        voiceReviewDraft.trimStartSec,
        voiceReviewDraft.trimEndSec
      );
      const nextUrl = URL.createObjectURL(trimmed.blob);
      setVoiceReviewDraft((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        if (!prev) return null;
        return {
          ...prev,
          blob: trimmed.blob,
          objectUrl: nextUrl,
          mimeType: trimmed.mimeType,
          durationSec: trimmed.durationSec,
          trimStartSec: 0,
          trimEndSec: trimmed.durationSec,
        };
      });
      setVoiceReviewPlaying(false);
      setVoiceReviewCurrentSec(0);
      setVoiceTrimOpen(false);
    } finally {
      setVoiceTrimming(false);
    }
  };

  const togglePauseVoiceNote = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (voiceState === "recording" && typeof rec.pause === "function") {
      rec.pause();
      if (voiceStartedMsRef.current > 0) {
        voiceAccumulatedMsRef.current += Date.now() - voiceStartedMsRef.current;
        voiceStartedMsRef.current = 0;
      }
      setVoiceState("paused");
    } else if (voiceState === "paused" && typeof rec.resume === "function") {
      rec.resume();
      voiceStartedMsRef.current = Date.now();
      setVoiceState("recording");
    }
  };

  const finishVoiceNote = (action: "send" | "attach" | "review" | "cancel") => {
    voiceActionRef.current = action;
    if (action === "cancel") {
      if (voiceState === "review") {
        discardVoiceReviewDraft();
        return;
      }
      if (voiceState === "starting") {
        voiceSessionIdRef.current += 1;
        cleanupVoiceRecorder();
        setVoiceState("idle");
        setVoiceSeconds(0);
        return;
      }
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      if (rec.state === "recording" && typeof rec.requestData === "function") {
        try {
          rec.requestData();
        } catch {
          // Ignore requestData errors on browsers that don't support flushing mid-stream
        }
      }
      rec.stop();
    } else {
      cleanupVoiceRecorder();
      setVoiceState("idle");
      setVoiceSeconds(0);
    }
  };

  const handleDeleteRoomByTarget = async (target: {
    kind: "chamber" | "private" | "public";
    id: string;
  }) => {
    if (target.kind === "private") {
      await deletePrivateDiscussion(target.id);
    } else if (target.kind === "chamber") {
      await deleteChamberRoom(target.id);
    } else {
      await deleteDiscussionThread(target.id);
    }
    setActiveRoom((prev) =>
      prev && prev.kind === target.kind && prev.id === target.id ? null : prev
    );
  };

  const requestDeleteCurrentRoom = () => {
    if (!activeRoom || !activeHeaderInfo || !activeHeaderInfo.canDelete) return;
    setDeleteConfirmError(null);
    setConfirmDeleteRoomTarget({
      kind: activeRoom.kind,
      id: activeRoom.id,
      title: activeHeaderInfo.title,
    });
  };

  const clearSelection = () => {
    setSelectedMsgIds([]);
    setSelectionMoreOpen(false);
    setMoreReactionsOpen(false);
  };

  const toggleMessageSelection = (msgId: string) => {
    setSelectionMoreOpen(false);
    setMoreReactionsOpen(false);
    setSelectedMsgIds((prev) =>
      prev.includes(msgId) ? prev.filter((id) => id !== msgId) : [...prev, msgId]
    );
  };

  const isMessageEditable = (msg: DiscussionMessage): boolean => {
    if (!profile || msg.senderUid !== profile.uid) return false;
    if (msg.viewOnce || msg.attachments?.some((a) => a.viewOnce)) return false;
    if (msg.attachments?.some((a) => a.kind === "call" || a.kind === "poll")) {
      return false;
    }
    const isPureSticker =
      Boolean(msg.attachments?.some((a) => a.kind === "sticker")) &&
      (!msg.body || msg.body === msg.attachments?.[0]?.url);
    return !isPureSticker;
  };

  const canDeleteMessageForEveryone = (m: DiscussionMessage): boolean => {
    if (!profile || !activeHeaderInfo) return false;
    if (m.senderUid === profile.uid) return true;
    if (activeHeaderInfo.isDm) return true;
    const senderRole = memberMap[m.senderUid]?.role;
    // Group Admins, Chamber Admins, and Founders (auto-admin) can delete non-founders' messages
    return isCurrentUserAdmin && senderRole !== "founder";
  };

  const handleDeleteMessagesForEveryone = async (msgIds: string[]) => {
    if (!activeRoom || msgIds.length === 0) return;
    setChatError(null);
    await Promise.all(
      msgIds.map((msgId) =>
        activeRoom.kind === "private"
          ? deletePrivateMessage(activeRoom.id, msgId)
          : activeRoom.kind === "chamber"
            ? deleteChamberMessage(activeRoom.id, msgId)
            : deleteDiscussionMessage(activeRoom.id, msgId)
      )
    );
    setDeleteTargetMsgs([]);
    clearSelection();
  };

  const handleDeleteMessagesForMe = async (msgIds: string[]) => {
    if (!activeRoom || !profile?.uid || msgIds.length === 0) return;
    setChatError(null);
    try {
      await Promise.all(
        msgIds.map((messageId) =>
          hideMessageForMe({
            kind: activeRoom.kind,
            roomId: activeRoom.id,
            messageId,
            uid: profile.uid,
          })
        )
      );
      setDeleteTargetMsgs([]);
      clearSelection();
    } catch (err) {
      setChatError(
        formatDiscussionError(err, "Unable to hide message from your view.")
      );
    }
  };

  const handleCopyMessages = async (msgsToCopy: DiscussionMessage[]) => {
    const copyable = msgsToCopy.filter(
      (msg) => !msg.viewOnce && !msg.attachments?.some((a) => a.viewOnce)
    );
    if (copyable.length === 0) {
      setChatError("View-once messages cannot be copied.");
      return;
    }
    const text = copyable
      .map(
        (msg) =>
          msg.body.trim() ||
          msg.attachments?.map((a) => a.name).join(", ") ||
          ""
      )
      .filter(Boolean)
      .join("\n");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      const firstId = copyable[0]?.id;
      if (firstId) {
        setCopiedMsgId(firstId);
        setTimeout(() => {
          setCopiedMsgId((cur) => (cur === firstId ? null : cur));
        }, 1800);
      }
      clearSelection();
    } catch {
      setChatError("Unable to copy text to clipboard.");
    }
  };

  const handleStartEditMessage = (msg: DiscussionMessage) => {
    clearSelection();
    setReplyingTo(null);
    setStickerDrawerOpen(false);
    setEditingMsgId(msg.id);
    setEditingText(msg.body);
    window.setTimeout(() => {
      const el = editInputRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 30);
  };

  const handleSaveEditedMessage = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeRoom || !editingMsgId || savingEdit) return;
    const clean = editingText.trim();
    if (!clean) {
      setChatError("Edited message cannot be empty.");
      return;
    }
    setSavingEdit(true);
    setChatError(null);
    const targetMsgId = editingMsgId;
    try {
      await editRoomMessage({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        messageId: targetMsgId,
        body: clean,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetMsgId
            ? {
                ...m,
                body: clean,
                edited: true,
                editedAtLabel: new Date().toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                }),
              }
            : m
        )
      );
      setEditingMsgId(null);
      setEditingText("");
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to edit message."));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleReaction = async (msgId: string, emoji: string) => {
    if (!activeRoom || !profile?.uid) return;
    clearSelection();
    try {
      await toggleMessageReaction({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        messageId: msgId,
        uid: profile.uid,
        emoji,
      });
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to update reaction."));
    }
  };

  const handleToggleStar = async (msgIds: string[]) => {
    if (!activeRoom || !profile?.uid || msgIds.length === 0) return;
    clearSelection();
    try {
      await Promise.all(
        msgIds.map((messageId) =>
          toggleMessageStar({
            kind: activeRoom.kind,
            roomId: activeRoom.id,
            messageId,
            uid: profile.uid,
          })
        )
      );
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to star message."));
    }
  };

  const handleVotePoll = async (
    msgId: string,
    optionIndex: number,
    exclusive: boolean
  ) => {
    if (!activeRoom || !profile?.uid) return;
    try {
      await toggleMessageReaction({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        messageId: msgId,
        uid: profile.uid,
        emoji: `__poll_${optionIndex}`,
        exclusivePoll: exclusive,
      });
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to record poll vote."));
    }
  };

  const handleSendPoll = async (pollMeta: DiscussionAttachmentPollMeta) => {
    if (!profile || !activeRoom) return;
    if (!canCurrentUserSend) {
      setChatError("Only admins can send messages in this group.");
      return;
    }
    try {
      await sendMessageToActiveRoom({
        body: "",
        attachments: [
          {
            id: pollMeta.id,
            name: pollMeta.question,
            mimeType: "application/vnd.tjr.poll+json",
            size: 0,
            kind: "poll",
            url: `poll://${pollMeta.id}`,
            pollMeta,
          },
        ],
      });
    } catch (err) {
      setChatError(formatDiscussionError(err, "Could not send poll."));
    }
  };

  const handleSendContactCard = async (contactMeta: DiscussionAttachmentContactMeta) => {
    if (!profile || !activeRoom) return;
    if (!canCurrentUserSend) {
      setChatError("Only admins can send messages in this group.");
      return;
    }
    try {
      await sendMessageToActiveRoom({
        body: "",
        attachments: [
          {
            id: `contact-${contactMeta.uid}-${Date.now()}`,
            name: contactMeta.displayName,
            mimeType: "text/vcard",
            size: 0,
            kind: "contact",
            url: `contact://${contactMeta.uid}`,
            contactMeta,
          },
        ],
      });
    } catch (err) {
      setChatError(formatDiscussionError(err, "Could not share contact card."));
    }
  };

  const handleClearActiveChat = async (target?: ActiveRoomSelection) => {
    const dest = target || activeRoom;
    if (!dest || !profile?.uid || clearingChat) return;
    setClearingChat(true);
    try {
      const targetIds =
        dest.kind === activeRoom?.kind && dest.id === activeRoom?.id
          ? messages.filter((m) => !m.hiddenForUids?.includes(profile.uid)).map((m) => m.id)
          : [];
      if (targetIds.length > 0) {
        await Promise.all(
          targetIds.map((messageId) =>
            hideMessageForMe({
              kind: dest.kind,
              roomId: dest.id,
              messageId,
              uid: profile.uid,
            })
          )
        );
      }
      setRoomMsgCache((prev) => {
        const next = { ...prev };
        delete next[`${dest.kind}:${dest.id}`];
        try {
          localStorage.setItem(ROOM_MSG_CACHE_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      setModerationNotice("Chat messages cleared from your view.");
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to clear chat right now."));
    } finally {
      setClearingChat(false);
    }
  };

  const handlePinMessage = async (
    msg: DiscussionMessage | null,
    durationChoice: "24h" | "7d" | "30d" | "permanent" = "7d"
  ) => {
    if (!activeRoom) return;
    if (!canCurrentUserSend) {
      setChatError("Only admins can pin or unpin messages when Admins Only is enabled.");
      return;
    }
    const rKey = `${activeRoom.kind}:${activeRoom.id}`;
    const durationMsMap: Record<"24h" | "7d" | "30d", number> = {
      "24h": 86_400_000,
      "7d": 7 * 86_400_000,
      "30d": 30 * 86_400_000,
    };
    const expiresAtMs =
      durationChoice === "permanent"
        ? null
        : Date.now() + durationMsMap[durationChoice];
    try {
      const pinnedPayload: DiscussionPinnedMessage | null = msg
        ? {
            id: msg.id,
            senderName: memberMap[msg.senderUid]?.displayName || msg.senderName,
            preview:
              msg.body.trim() ||
              msg.attachments?.[0]?.name ||
              "Pinned attachment",
            durationLabel: durationChoice,
            expiresAtMs,
          }
        : null;
      await setPinnedRoomMessage({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        pinnedMessage: pinnedPayload,
      });
      setRoomPinsMap((prev) => {
        const existing = prev[rKey] || (activePinnedMessage ? [activePinnedMessage] : []);
        let nextList: DiscussionPinnedMessage[];
        if (!pinnedPayload) {
          const targetId = activePinnedMessages[activePinIndex]?.id;
          nextList = targetId ? existing.filter((p) => p.id !== targetId) : [];
        } else {
          const deduped = existing.filter((p) => p.id !== pinnedPayload.id);
          nextList = [pinnedPayload, ...deduped].slice(0, 3);
        }
        const nextMap = { ...prev, [rKey]: nextList };
        try {
          localStorage.setItem("tjr_room_pins_v1", JSON.stringify(nextMap));
        } catch {}
        return nextMap;
      });
      setActivePinIndex(0);
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to update pinned message."));
    }
  };

  const handleForwardToRoom = async (target: ActiveRoomSelection) => {
    if (!forwardSourceMsg || !profile) return;
    const key = `${target.kind}:${target.id}`;
    setForwardingTargetKey(key);
    setChatError(null);
    try {
      await sendMessageToActiveRoom({
        body: forwardSourceMsg.body,
        attachments: forwardSourceMsg.attachments,
        forwarded: true,
        targetRoom: target,
      });
      setForwardSourceMsg(null);
      setForwardSelectedTargets([]);
      setActiveRoom(target);
    } catch (err) {
      setChatError(formatDiscussionError(err, "Could not forward message."));
    } finally {
      setForwardingTargetKey(null);
    }
  };

  const handleForwardToMultipleRooms = async () => {
    if (!forwardSourceMsg || !profile || forwardSelectedTargets.length === 0) return;
    setForwardingTargetKey("multi");
    setChatError(null);
    try {
      for (const target of forwardSelectedTargets) {
        await sendMessageToActiveRoom({
          body: forwardSourceMsg.body,
          attachments: forwardSourceMsg.attachments,
          forwarded: true,
          targetRoom: target,
        });
      }
      const count = forwardSelectedTargets.length;
      const last = forwardSelectedTargets[forwardSelectedTargets.length - 1];
      setForwardSourceMsg(null);
      setForwardSelectedTargets([]);
      setActiveRoom(last);
      setModerationNotice(
        `Forwarded message to ${count} conversation${count === 1 ? "" : "s"}.`
      );
    } catch (err) {
      setChatError(formatDiscussionError(err, "Could not forward message."));
    } finally {
      setForwardingTargetKey(null);
    }
  };

  const handleAddMemberToGroup = async (member: MemberDirectoryEntry) => {
    if (!activePrivateChat || addingMembers) return;
    setAddingMembers(true);
    setSettingsNotice(null);
    try {
      await addParticipantsToPrivateGroup({
        chatId: activePrivateChat.id,
        membersToAdd: [
          {
            uid: member.uid,
            displayName: member.displayName,
            track: member.lawLevel,
            country: member.country,
            avatarUrl: member.avatarUrl,
          },
        ],
      });
      if (shareHistoryOnAdd && profile) {
        const recent = messages
          .filter(
            (m) =>
              !m.hiddenForUids?.includes(profile.uid) &&
              !m.viewOnce &&
              !m.attachments?.some((a) => a.viewOnce) &&
              (m.body.trim() || m.attachments?.length)
          )
          .slice(-20);
        const summaryLines = recent.map((m) => {
          const text = m.body.trim() || `[${m.attachments?.[0]?.name || "Attachment"}]`;
          return `> ${m.senderName}: ${text.slice(0, 120)}`;
        });
        const historyMsg =
          summaryLines.length > 0
            ? `*Shared recent history for ${member.displayName} (last ${recent.length} messages):*\n${summaryLines.join("\n")}`
            : `*${member.displayName}* joined the group.`;
        await sendMessageToActiveRoom({ body: historyMsg }).catch(() => {});
      }
      setSettingsNotice(`${member.displayName} added to the group.`);
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Could not add member to group.")
      );
    } finally {
      setAddingMembers(false);
    }
  };

  const advancedPrivacyEnabled = Boolean(
    activeRoom && discussionSettings.advancedPrivacyByRoom?.[activeRoom.id]
  );

  const handleSaveEditedPoll = async (pollMeta: DiscussionAttachmentPollMeta) => {
    if (!activeRoom || !editingPollTarget) return;
    const targetMsgId = editingPollTarget.msgId;
    try {
      await editRoomPoll({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        messageId: targetMsgId,
        pollMeta,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetMsgId
            ? {
                ...m,
                edited: true,
                attachments: (m.attachments || []).map((a) =>
                  a.kind === "poll"
                    ? { ...a, name: pollMeta.question, pollMeta }
                    : a
                ),
              }
            : m
        )
      );
      setEditingPollTarget(null);
    } catch (err) {
      setChatError(formatDiscussionError(err, "Unable to update poll."));
    }
  };

  const handleShareChamberHistoryWithMember = async (member: MemberDirectoryEntry) => {
    if (!profile || !activeChamberRoom || member.uid === profile.uid) return;
    setSettingsNotice(null);
    try {
      const recent = messages
        .filter(
          (m) =>
            !m.hiddenForUids?.includes(profile.uid) &&
            !m.viewOnce &&
            !m.attachments?.some((a) => a.viewOnce) &&
            (m.body.trim() || m.attachments?.length)
        )
        .slice(-20);
      const summaryLines = recent.map((m) => {
        const text =
          m.body.trim() || `[${m.attachments?.[0]?.name || "Attachment"}]`;
        return `> ${m.senderName}: ${text.slice(0, 120)}`;
      });
      const historyBody =
        summaryLines.length > 0
          ? `*Shared context from ${activeChamberRoom.title} (last ${recent.length} messages):*\n${summaryLines.join("\n")}`
          : `Sharing access context from *${activeChamberRoom.title}* (no recent messages yet).`;
      const chatId = await createOrOpenPrivateChat({
        creator: profile,
        recipients: [
          {
            uid: member.uid,
            displayName: member.displayName,
            track: member.lawLevel,
            country: member.country,
            avatarUrl: member.avatarUrl,
          },
        ],
      });
      await sendPrivateReply({
        chatId,
        sender: profile,
        body: historyBody,
      });
      setSettingsNotice(
        `Shared last ${recent.length} messages from ${activeChamberRoom.title} with ${member.displayName} via DM.`
      );
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Could not share chamber context right now.")
      );
    }
  };

  const handleStartSideChatFromChamber = async () => {
    if (!profile || !activeChamberRoom || sideChatMemberUids.length === 0 || creatingSideChat) {
      return;
    }
    const recipients = memberDirectory.filter((m) =>
      sideChatMemberUids.includes(m.uid)
    );
    if (recipients.length === 0) return;
    setCreatingSideChat(true);
    setSettingsNotice(null);
    try {
      const chatId = await createOrOpenPrivateChat({
        creator: profile,
        recipients: recipients.map((m) => ({
          uid: m.uid,
          displayName: m.displayName,
          track: m.lawLevel,
          country: m.country,
          avatarUrl: m.avatarUrl,
        })),
        title:
          recipients.length > 1
            ? sideChatTitle.trim() || `${activeChamberRoom.title} · Side Chat`
            : undefined,
      });
      setSideChatOpen(false);
      setSideChatMemberUids([]);
      setSideChatTitle("");
      setSettingsOpen(false);
      setActiveRoom({ kind: "private", id: chatId });
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Could not start side chat right now.")
      );
    } finally {
      setCreatingSideChat(false);
    }
  };

  const handleExportChat = () => {
    if (!activeRoom || !activeHeaderInfo || !profile) return;
    if (advancedPrivacyEnabled) {
      setSettingsNotice("Advanced Chat Privacy is enabled — chat export is disabled.");
      return;
    }
    const lines = messages
      .filter(
        (m) =>
          !m.hiddenForUids?.includes(profile.uid) &&
          !m.viewOnce &&
          !m.attachments?.some((a) => a.viewOnce)
      )
      .map((m) => {
        const sender = memberMap[m.senderUid]?.displayName || m.senderName;
        const body =
          m.body.trim() ||
          (m.attachments || []).map((a) => `[${a.kind}: ${a.name}]`).join(" ");
        return `[${m.createdAtLabel}] ${sender}: ${body}`;
      });
    const header = `The Juris Review — ${activeHeaderInfo.title}\nExported ${new Date().toLocaleString()}\n${"-".repeat(48)}\n`;
    const blob = new Blob([header + (lines.join("\n") || "(No exportable messages)")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeHeaderInfo.title.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 48) || "chat"}-export.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setSettingsNotice("Exported chat transcript (.txt).");
  };

  const blockedUids = profile?.blockedUids ?? [];

  const handleLeavePrivateGroup = async (targetChatId?: string) => {
    const chatId = targetChatId ?? activePrivateChat?.id;
    if (!chatId || !profile?.uid || leavingGroup) return;
    setLeavingGroup(true);
    setSettingsNotice(null);
    try {
      await leavePrivateGroup({
        chatId,
        uid: profile.uid,
      });
      setSettingsOpen(false);
      if (activeRoom?.kind === "private" && activeRoom.id === chatId) {
        setActiveRoom(null);
      }
    } catch (err) {
      const msg = formatDiscussionError(err, "Could not leave group right now.");
      setSettingsNotice(msg);
      throw new Error(msg);
    } finally {
      setLeavingGroup(false);
    }
  };

  const handleConfirmBlockUser = async (targetUid: string, displayName: string) => {
    if (!profile?.uid) return;
    const next = await blockUser(profile.uid, targetUid);
    onBlockedUidsChange?.(next);
    setModerationNotice(
      `Blocked ${displayName}. Their DMs are disabled and messages in shared rooms are hidden.`
    );
  };

  const handleUnblockUserDirect = async (targetUid: string, displayName: string) => {
    if (!profile?.uid) return;
    const next = await unblockUser(profile.uid, targetUid);
    onBlockedUidsChange?.(next);
    setModerationNotice(`Unblocked ${displayName}.`);
  };

  const handleSubmitReport = async (payload: {
    targetUid: string;
    targetName: string;
    reason: import("../types/journal").ReportReason;
    details: string;
    alsoBlock: boolean;
    contextRoomId?: string;
    contextMessageId?: string;
  }) => {
    if (!profile) throw new Error("Sign in to submit a report.");
    const res = await reportUser({
      reporter: profile,
      targetUid: payload.targetUid,
      targetName: payload.targetName,
      reason: payload.reason,
      details: payload.details,
      contextRoomId: payload.contextRoomId,
      contextMessageId: payload.contextMessageId,
    });
    if (payload.alsoBlock && !blockedUids.includes(payload.targetUid)) {
      const next = await blockUser(profile.uid, payload.targetUid);
      onBlockedUidsChange?.(next);
    }
    setModerationNotice(
      res.triggeredSuspension
        ? `Report recorded for ${payload.targetName}. Because they received over 5 reports this week, their account has been restricted for 8 hours.`
        : `Thank you. Your confidential report for ${payload.targetName} has been submitted.`
    );
  };

  const scrollToMessage = (targetId: string) => {
    const el = messageRowRefs.current[targetId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(targetId);
      setTimeout(() => {
        setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
      }, 1800);
    }
  };

  const handleDownloadAttachment = async (
    att: Pick<DiscussionAttachment, "id" | "url" | "name">
  ) => {
    if (downloadingAttachmentId === att.id) return;
    setDownloadingAttachmentId(att.id);
    setChatError(null);
    try {
      await downloadAttachment(att.url, att.name, att.id);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : `Unable to download ${att.name}.`
      );
    } finally {
      setDownloadingAttachmentId((prev) => (prev === att.id ? null : prev));
    }
  };

  // Compute header info for active room (Private Chat, Members/Founders Chamber, or Public Topic)
  const activeHeaderInfo = useMemo(() => {
    if (!profile) return null;
    if (activePrivateChat) {
      const isDm = activePrivateChat.kind === "dm";
      const peer = getPrivatePeer(activePrivateChat, profile.uid);
      const livePeer = peer ? memberMap[peer.uid] : undefined;
      const allowPresence = discussionSettings.showOnlineStatus !== false;
      const isPeerOnline =
        isDm && peer && allowPresence
          ? isUserCurrentlyOnline(
              livePeer?.isOnline,
              livePeer?.lastSeenAtMs,
              presenceNowTick
            )
          : false;
      const peerPresence =
        isDm && peer
          ? allowPresence
            ? formatLastSeenLabel(
                livePeer?.isOnline,
                livePeer?.lastSeenAtMs,
                presenceNowTick
              )
            : "Private Chat"
          : "";
      const onlineGroupPeers =
        !isDm && allowPresence
          ? activePrivateChat.participants.filter(
              (p) =>
                p.uid !== profile.uid &&
                isUserCurrentlyOnline(
                  memberMap[p.uid]?.isOnline,
                  memberMap[p.uid]?.lastSeenAtMs,
                  presenceNowTick
                )
            ).length
          : 0;
      const peerTrack = livePeer?.lawLevel || peer?.track || "";

      return {
        kind: "private" as const,
        isDm,
        isPeerOnline,
        subjectUid: isDm && peer ? peer.uid : undefined,
        subjectTrack: peerTrack,
        subjectCountry: livePeer?.country || peer?.country,
        subjectRole: livePeer?.role,
        title:
          isDm && peer
            ? livePeer?.displayName || peer.displayName
            : activePrivateChat.title,
        subtitle:
          isDm && peer
            ? `${peerPresence}${peerTrack ? ` · ${peerTrack}` : ""}`
            : `${activePrivateChat.participants.length} participants${
                onlineGroupPeers > 0 ? ` · ${onlineGroupPeers} online` : ""
              }${activePrivateChat.adminsOnly ? " · Admins Only" : " · Private Group"}`,
        avatarUrl:
          isDm && peer
            ? livePeer?.avatarUrl || peer.avatarUrl
            : activePrivateChat.avatarUrl,
        canDelete: isDm || isCurrentUserAdmin,
        isCreator: isCurrentUserAdmin,
      };
    }
    if (activeChamberRoom) {
      const isStandingChamber = activeChamberRoom.id === DEFAULT_CHAMBER_ROOM_ID;
      const memberCount = chamberParticipantsList.length;
      return {
        kind: "chamber" as const,
        isDm: false,
        isPeerOnline: false,
        subjectUid: undefined,
        subjectTrack: undefined,
        subjectCountry: undefined,
        subjectRole: undefined,
        title: activeChamberRoom.title,
        subtitle: activeChamberRoom.adminsOnly
          ? `${isStandingChamber ? "Standing Chamber" : `${memberCount} ${memberCount === 1 ? "member" : "members"}`} · Admins Only Broadcast`
          : isStandingChamber
            ? "Members & Founders Exclusive Chamber · Hidden from Readers"
            : `${memberCount} ${memberCount === 1 ? "member" : "members"} · Private Chamber`,
        avatarUrl: activeChamberRoom.avatarUrl,
        canDelete:
          activeChamberRoom.id !== DEFAULT_CHAMBER_ROOM_ID && isCurrentUserAdmin,
        isCreator: isCurrentUserAdmin,
      };
    }
    if (activeThread) {
      const creatorLive = memberMap[activeThread.creatorUid];
      return {
        kind: "public" as const,
        isDm: false,
        isPeerOnline: false,
        subjectUid: activeThread.creatorUid,
        subjectTrack: creatorLive?.lawLevel || activeThread.creatorTrack,
        subjectCountry: creatorLive?.country || activeThread.creatorCountry,
        subjectRole: creatorLive?.role,
        title: activeThread.title,
        subtitle: `${activeThread.category}${
          activeThread.adminsOnly ? " · Admins Only" : ""
        }`,
        avatarUrl: creatorLive?.avatarUrl,
        canDelete: activeThread.creatorUid === profile.uid || profile.role === "founder",
        isCreator: isCurrentUserAdmin,
      };
    }
    return null;
  }, [
    profile,
    activePrivateChat,
    activeChamberRoom,
    chamberParticipantsList.length,
    activeThread,
    memberMap,
    presenceNowTick,
    isCurrentUserAdmin,
    discussionSettings.showOnlineStatus,
  ]);

  const chamberEligibleCount = useMemo(
    () =>
      memberDirectory.filter(
        (m) => m.role === "founder" || m.role === "member"
      ).length,
    [memberDirectory]
  );

  const isTargetRoomVoiceChatOnly = (
    kind: "private" | "public" | "chamber",
    id: string
  ): boolean => {
    if (kind === "public") return true;
    if (kind === "chamber") {
      if (id === DEFAULT_CHAMBER_ROOM_ID) return chamberEligibleCount > 20;
      const room = visibleChamberRooms.find((r) => r.id === id);
      const count = room?.participantUids?.length ?? room?.participants?.length ?? 1;
      return count > 20;
    }
    const chat = privateChats.find((c) => c.id === id);
    return Boolean(chat && chat.kind === "group" && chat.participants.length > 20);
  };

  const isVoiceChatOnlyRoom = useMemo(() => {
    if (!activeRoom) return false;
    if (activeRoom.kind === "public") return true;
    if (activeRoom.kind === "chamber") {
      if (activeRoom.id === DEFAULT_CHAMBER_ROOM_ID) {
        return chamberEligibleCount > 20;
      }
      return chamberParticipantsList.length > 20;
    }
    return Boolean(
      activePrivateChat &&
        activePrivateChat.kind === "group" &&
        activePrivateChat.participants.length > 20
    );
  }, [
    activeRoom,
    activePrivateChat,
    chamberEligibleCount,
    chamberParticipantsList.length,
  ]);

  const activePinnedMessage =
    activePrivateChat?.pinnedMessage ??
    activeChamberRoom?.pinnedMessage ??
    activeThread?.pinnedMessage ??
    null;

  const activePinnedMessages = useMemo(() => {
    if (!activeRoom) return [];
    const now = Date.now();
    const isPinActive = (p: DiscussionPinnedMessage) =>
      p.expiresAtMs == null || p.expiresAtMs > now;
    const rKey = `${activeRoom.kind}:${activeRoom.id}`;
    const stored = (roomPinsMap[rKey] || []).filter(isPinActive);
    if (
      activePinnedMessage &&
      isPinActive(activePinnedMessage) &&
      !stored.some((p) => p.id === activePinnedMessage.id)
    ) {
      return [activePinnedMessage, ...stored].slice(0, 3);
    }
    if (stored.length > 0) return stored.slice(0, 3);
    return activePinnedMessage && isPinActive(activePinnedMessage)
      ? [activePinnedMessage]
      : [];
  }, [activeRoom, roomPinsMap, activePinnedMessage]);

  const roomMediaAttachments = useMemo(() => {
    const list: Array<{
      attachment: DiscussionAttachment;
      messageId: string;
      createdAtLabel: string;
      senderName: string;
    }> = [];
    for (const msg of messages) {
      if (profile?.uid && msg.hiddenForUids?.includes(profile.uid)) continue;
      if (Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          if (att.viewOnce) continue;
          list.push({
            attachment: att,
            messageId: msg.id,
            createdAtLabel: msg.createdAtLabel,
            senderName: memberMap[msg.senderUid]?.displayName || msg.senderName,
          });
        }
      }
    }
    return list;
  }, [messages, profile?.uid, memberMap]);

  const roomExtractedLinks = useMemo(() => {
    const list: Array<{
      id: string;
      url: string;
      domain: string;
      messageId: string;
      createdAtLabel: string;
      senderName: string;
      snippet: string;
    }> = [];
    const seen = new Set<string>();
    const urlRegex = /https?:\/\/[^\s<>"')]+/gi;
    for (const msg of messages) {
      if (profile?.uid && msg.hiddenForUids?.includes(profile.uid)) continue;
      if (!msg.body) continue;
      const matches = msg.body.match(urlRegex);
      if (!matches) continue;
      for (const rawUrl of matches) {
        const cleanUrl = rawUrl.replace(/[.,;!?]+$/, "");
        const key = `${msg.id}::${cleanUrl}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let domain = cleanUrl;
        try {
          domain = new URL(cleanUrl).hostname.replace(/^www\./, "");
        } catch {
          // keep fallback
        }
        list.push({
          id: key,
          url: cleanUrl,
          domain,
          messageId: msg.id,
          createdAtLabel: msg.createdAtLabel,
          senderName: memberMap[msg.senderUid]?.displayName || msg.senderName,
          snippet: msg.body.slice(0, 120),
        });
      }
    }
    return list;
  }, [messages, profile?.uid, memberMap]);

  const roomStorageStats = useMemo(() => {
    let textBytes = 0;
    let visualBytes = 0;
    let docAudioBytes = 0;
    let visualCount = 0;
    let docAudioCount = 0;
    for (const msg of messages) {
      if (profile?.uid && msg.hiddenForUids?.includes(profile.uid)) continue;
      textBytes += (msg.body?.length || 0) * 2 + 120;
      if (Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          const attSize = att.size && att.size > 0 ? att.size : 4096;
          if (att.kind === "image" || att.kind === "video") {
            visualBytes += attSize;
            visualCount += 1;
          } else {
            docAudioBytes += attSize;
            docAudioCount += 1;
          }
        }
      }
    }
    return {
      totalBytes: textBytes + visualBytes + docAudioBytes,
      textBytes,
      visualBytes,
      docAudioBytes,
      visualCount,
      docAudioCount,
      messageCount: messages.length,
    };
  }, [messages, profile?.uid]);

  const keptMessagesCount = useMemo(() => {
    if (!profile?.uid) return 0;
    return messages.filter(
      (msg) =>
        !msg.hiddenForUids?.includes(profile.uid) &&
        Boolean(msg.starredByUids?.includes(profile.uid))
    ).length;
  }, [messages, profile?.uid]);

  const commonPrivateGroups = useMemo(() => {
    const peerUid = activeHeaderInfo?.isDm ? activeHeaderInfo.subjectUid : undefined;
    if (!peerUid) return [];
    return privateChats.filter(
      (chat) => chat.kind === "group" && chat.participantUids.includes(peerUid)
    );
  }, [privateChats, activeHeaderInfo]);

  const chamberVerificationCode = useMemo(() => {
    const seed = `${activeRoom?.kind || "room"}:${activeRoom?.id || "tjr"}:${activeHeaderInfo?.subjectUid || activeHeaderInfo?.title || ""}`;
    const groups: string[] = [];
    let h = 2166136261;
    for (let g = 0; g < 6; g++) {
      for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i) + g * 31;
        h = Math.imul(h, 16777619) >>> 0;
      }
      groups.push(String(h % 100000).padStart(5, "0"));
    }
    return groups.join(" ");
  }, [activeRoom?.kind, activeRoom?.id, activeHeaderInfo?.subjectUid, activeHeaderInfo?.title]);

  const messageMatchesSearch = (m: DiscussionMessage, q: string): boolean => {
    const sender = (memberMap[m.senderUid]?.displayName || m.senderName).toLowerCase();
    const attNames = (m.attachments || [])
      .map((a) => `${a.name} ${a.essayMeta?.title ?? ""}`.toLowerCase())
      .join(" ");
    return (
      m.body.toLowerCase().includes(q) ||
      sender.includes(q) ||
      attNames.includes(q)
    );
  };

  const baseVisibleMessages = useMemo(() => {
    if (!profile) return [];
    const now = Date.now();
    const todayStr = new Date(now).toDateString();
    const customStartMs = chatCustomStartDate
      ? new Date(`${chatCustomStartDate}T00:00:00`).getTime()
      : null;
    const customEndMs = chatCustomEndDate
      ? new Date(`${chatCustomEndDate}T23:59:59.999`).getTime()
      : null;

    return messages.filter((msg) => {
      if (msg.hiddenForUids?.includes(profile.uid)) return false;

      if (chatDateFilter === "today") {
        if (new Date(msg.createdAtMs).toDateString() !== todayStr) return false;
      } else if (chatDateFilter === "7d") {
        if (msg.createdAtMs < now - 7 * 86_400_000) return false;
      } else if (chatDateFilter === "30d") {
        if (msg.createdAtMs < now - 30 * 86_400_000) return false;
      } else if (chatDateFilter === "custom") {
        if (customStartMs && Number.isFinite(customStartMs) && msg.createdAtMs < customStartMs) {
          return false;
        }
        if (customEndMs && Number.isFinite(customEndMs) && msg.createdAtMs > customEndMs) {
          return false;
        }
      }

      if (chatMessageFilter === "starred") {
        if (!msg.starredByUids?.includes(profile.uid)) return false;
        if (activeStarredFolder !== "all" && activeRoom) {
          const msgKey = `${activeRoom.kind}:${activeRoom.id}:${msg.id}`;
          if (starredFoldersState.assignments[msgKey] !== activeStarredFolder) {
            return false;
          }
        }
        return true;
      }
      if (chatMessageFilter === "links") {
        const hasEssayAtt = Boolean(
          msg.attachments?.some((a) => a.kind === "essay" || a.kind === "quote")
        );
        const hasUrlOrEssayLink =
          /https?:\/\/[^\s<>"')]+/i.test(msg.body || "") ||
          extractEssayLinkIds(msg.body || "").length > 0;
        return hasEssayAtt || hasUrlOrEssayLink;
      }
      if (chatMessageFilter === "docs") {
        return Boolean(msg.attachments?.some((a) => a.kind === "file"));
      }
      if (chatMessageFilter === "audio") {
        return Boolean(msg.attachments?.some((a) => a.kind === "audio"));
      }
      if (chatMessageFilter === "media") {
        return Boolean(msg.attachments && msg.attachments.length > 0);
      }
      return true;
    });
  }, [
    messages,
    profile,
    chatMessageFilter,
    chatDateFilter,
    chatCustomStartDate,
    chatCustomEndDate,
    activeStarredFolder,
    activeRoom,
    starredFoldersState.assignments,
  ]);

  const visibleMessages = useMemo(() => {
    const q = chatSearchOpen ? chatSearchQuery.trim().toLowerCase() : "";
    if (!q || chatSearchFilterMode !== "filter") {
      return baseVisibleMessages;
    }
    return baseVisibleMessages.filter((m) => messageMatchesSearch(m, q));
  }, [baseVisibleMessages, chatSearchOpen, chatSearchQuery, chatSearchFilterMode, memberMap]);

  const selectedMessages = useMemo(
    () => visibleMessages.filter((m) => selectedMsgIds.includes(m.id)),
    [visibleMessages, selectedMsgIds]
  );
  const singleSelectedMsg =
    selectedMessages.length === 1 ? selectedMessages[0] : null;
  const editingMsgTarget = useMemo(
    () =>
      editingMsgId
        ? visibleMessages.find((m) => m.id === editingMsgId) || null
        : null,
    [visibleMessages, editingMsgId]
  );

  const chatSearchMatchIds = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return baseVisibleMessages
      .filter((m) => messageMatchesSearch(m, q))
      .map((m) => m.id);
  }, [baseVisibleMessages, chatSearchQuery, memberMap]);

  const slashCommandSuggestions = useMemo(() => {
    const cmdMatch = replyText.match(/(?:^|\s)\/(essay|case|statute)(?:\s+(.*))?$/i);
    if (cmdMatch) {
      const cmd = cmdMatch[1].toLowerCase() as "essay" | "case" | "statute";
      const q = (cmdMatch[2] || "").trim().toLowerCase();
      if (cmd === "essay") {
        return articles
          .filter(
            (a) =>
              !q ||
              a.title.toLowerCase().includes(q) ||
              a.author.toLowerCase().includes(q) ||
              String(a.subject).toLowerCase().includes(q)
          )
          .slice(0, 6)
          .map((a) => ({
            id: `essay-${a.id}`,
            kind: "essay" as const,
            label: a.title,
            sublabel: `${a.author} · ${a.readTimeMinutes} min`,
            article: a,
            insertText: "",
          }));
      }
      if (cmd === "case") {
        const fromArticles = articles.flatMap((a) => [
          ...a.footnotes.map((fn) => fn.citation),
          ...a.sections.flatMap((s) =>
            s.paragraphs.flatMap((p) =>
              extractLegalCitations(p)
                .filter((c) => c.type === "case")
                .map((c) => c.title)
            )
          ),
        ]);
        const allCases = Array.from(
          new Set([...CURATED_CASE_CITATIONS, ...fromArticles])
        );
        return allCases
          .filter((c) => !q || c.toLowerCase().includes(q))
          .slice(0, 6)
          .map((c, idx) => ({
            id: `case-${idx}-${c.slice(0, 20)}`,
            kind: "case" as const,
            label: c,
            sublabel: "Case Citation",
            article: undefined,
            insertText: `_${c}_`,
          }));
      }
      const fromStatutes = articles.flatMap((a) =>
        a.sections.flatMap((s) =>
          s.paragraphs.flatMap((p) =>
            extractLegalCitations(p)
              .filter((c) => c.type === "statute")
              .map((c) => c.title)
          )
        )
      );
      const allStatutes = Array.from(
        new Set([...CURATED_STATUTE_PROVISIONS, ...fromStatutes])
      );
      return allStatutes
        .filter((s) => !q || s.toLowerCase().includes(q))
        .slice(0, 6)
        .map((s, idx) => ({
          id: `statute-${idx}-${s.slice(0, 20)}`,
          kind: "statute" as const,
          label: s,
          sublabel: "Statutory Provision",
          article: undefined,
          insertText: `> *Statutory Authority:* ${s}`,
        }));
    }

    const prefixMatch = replyText.match(/(?:^|\s)\/([a-zA-Z]*)$/);
    if (!prefixMatch) return [];
    const pq = prefixMatch[1].toLowerCase();
    const starters = [
      {
        id: "cmd-essay",
        kind: "command" as const,
        label: "/essay",
        sublabel: "Search & insert an Essay Card",
        article: undefined,
        insertText: "/essay ",
      },
      {
        id: "cmd-case",
        kind: "command" as const,
        label: "/case",
        sublabel: "Insert a formatted Case Citation",
        article: undefined,
        insertText: "/case ",
      },
      {
        id: "cmd-statute",
        kind: "command" as const,
        label: "/statute",
        sublabel: "Insert a Statutory Provision",
        article: undefined,
        insertText: "/statute ",
      },
    ];
    return starters.filter(
      (s) => !pq || s.label.slice(1).startsWith(pq)
    );
  }, [replyText, articles]);

  const hasRoomOpen = Boolean(activeHeaderInfo);
  const canSendComposer =
    Boolean(replyText.trim()) || pendingAttachments.length > 0;

  const updateDiscussionSettings = (patch: Partial<DiscussionSettings>) => {
    setDiscussionSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(DISCUSSION_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota failure
      }
      return next;
    });
  };


  const handleApplyTimedMute = (roomId: string, durationMs: number | null) => {
    if (durationMs === null) {
      updateDiscussionSettings({
        mutedRoomIds: discussionSettings.mutedRoomIds.filter((id) => id !== roomId),
      });
      setMutedUntilByRoom((prev) => {
        const next = { ...prev };
        delete next[roomId];
        try {
          localStorage.setItem("tjr_muted_until_v1", JSON.stringify(next));
        } catch {}
        return next;
      });
      return;
    }
    if (durationMs === Number.MAX_SAFE_INTEGER) {
      if (!discussionSettings.mutedRoomIds.includes(roomId)) {
        updateDiscussionSettings({
          mutedRoomIds: [...discussionSettings.mutedRoomIds, roomId],
        });
      }
      return;
    }
    const until = Date.now() + durationMs;
    setMutedUntilByRoom((prev) => {
      const next = { ...prev, [roomId]: until };
      try {
        localStorage.setItem("tjr_muted_until_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (!profile || scheduledMessages.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const due = scheduledMessages.filter((item) => item.sendAtMs <= now);
      if (due.length === 0) return;
      setScheduledMessages((prev) => {
        const remaining = prev.filter((item) => item.sendAtMs > now);
        try {
          localStorage.setItem("tjr_scheduled_msgs_v1", JSON.stringify(remaining));
        } catch {}
        return remaining;
      });
      for (const item of due) {
        void sendMessageToActiveRoom({
          body: item.body,
          targetRoom: { kind: item.roomKind, id: item.roomId },
        }).catch(() => {});
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [profile, scheduledMessages]);

  const openDiscussionSettingsModal = (
    initialTab?: "overview" | "members" | "media" | "settings"
  ) => {
    setSettingsNotice(null);
    setRoomTitleDraft(activeHeaderInfo?.title ?? "");
    setRoomDescDraft(
      activePrivateChat?.description ??
        activeChamberRoom?.description ??
        activeThread?.body ??
        ""
    );
    setInfoModalTab(
      initialTab ??
        (activeHeaderInfo?.isDm
          ? "overview"
          : activeRoom
            ? "members"
            : "settings")
    );
    setMemberFilterQuery("");
    setIsEditingSubject(false);
    setIsEditingDescription(false);
    setDescExpanded(false);
    setInfoStorageOpen(false);
    setInfoEncryptionOpen(false);
    setInfoDisappearingOpen(false);
    setInfoMoreMenuOpen(false);
    setAddChamberMemberOpen(false);
    setAddChamberMemberSearch("");
    setSelectedMembersToAdd([]);
    setSettingsOpen(true);
  };

  const handleRenameCurrentRoom = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!activeRoom || !roomTitleDraft.trim() || !canCurrentUserEditGroupInfo) return;
    setSavingRoomTitle(true);
    setSettingsNotice(null);
    try {
      await updateRoomDetails({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        title: roomTitleDraft.trim(),
        description:
          activeRoom.kind === "private" && activePrivateChat?.kind !== "group"
            ? undefined
            : roomDescDraft.trim(),
      });
      if (activeRoom.kind === "private") {
        setPrivateChats((prev) =>
          prev.map((c) =>
            c.id === activeRoom.id
              ? { ...c, title: roomTitleDraft.trim(), description: roomDescDraft.trim() }
              : c
          )
        );
      } else if (activeRoom.kind === "chamber") {
        setChamberRooms((prev) =>
          prev.map((r) =>
            r.id === activeRoom.id
              ? { ...r, title: roomTitleDraft.trim(), description: roomDescDraft.trim() }
              : r
          )
        );
      } else if (activeRoom.kind === "public") {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeRoom.id
              ? { ...t, title: roomTitleDraft.trim(), body: roomDescDraft.trim() }
              : t
          )
        );
      }
      setIsEditingSubject(false);
      setIsEditingDescription(false);
      setSettingsNotice("Group details updated.");
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Could not update room details.")
      );
    } finally {
      setSavingRoomTitle(false);
    }
  };

  const handleToggleAdminsOnly = async () => {
    if (!activeRoom || !isCurrentUserAdmin || togglingAdminsOnly) return;
    setTogglingAdminsOnly(true);
    setSettingsNotice(null);
    const nextVal = !activeAdminsOnly;
    try {
      await toggleRoomAdminsOnly({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        adminsOnly: nextVal,
      });
      setSettingsNotice(
        nextVal
          ? "Only Group Admins & Founders can send messages now."
          : "All members can send messages again."
      );
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Unable to change send-message permissions.")
      );
    } finally {
      setTogglingAdminsOnly(false);
    }
  };

  const handleToggleEditSettingsAdminsOnly = async () => {
    if (!activeRoom || !isCurrentUserAdmin || togglingEditSettings) return;
    setTogglingEditSettings(true);
    setSettingsNotice(null);
    const nextVal = !activeEditSettingsAdminsOnly;
    try {
      await toggleRoomEditSettingsAdminsOnly({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        editSettingsAdminsOnly: nextVal,
      });
      if (activeRoom.kind === "private") {
        setPrivateChats((prev) =>
          prev.map((c) =>
            c.id === activeRoom.id ? { ...c, editSettingsAdminsOnly: nextVal } : c
          )
        );
      } else if (activeRoom.kind === "chamber") {
        setChamberRooms((prev) =>
          prev.map((r) =>
            r.id === activeRoom.id ? { ...r, editSettingsAdminsOnly: nextVal } : r
          )
        );
      } else if (activeRoom.kind === "public") {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeRoom.id ? { ...t, editSettingsAdminsOnly: nextVal } : t
          )
        );
      }
      setSettingsNotice(
        nextVal
          ? "Only Group Admins & Founders can edit group settings now."
          : "All members can now edit group name, photo, and description."
      );
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Unable to change edit-group permissions.")
      );
    } finally {
      setTogglingEditSettings(false);
    }
  };

  const handleToggleAdminStatus = async (
    targetUid: string,
    targetName: string,
    makeAdmin: boolean
  ) => {
    if (
      !activeRoom ||
      (activeRoom.kind !== "private" && activeRoom.kind !== "chamber") ||
      !isCurrentUserAdmin ||
      updatingAdminUid
    ) {
      return;
    }
    setUpdatingAdminUid(targetUid);
    setSettingsNotice(null);
    try {
      await toggleRoomAdmin({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        targetUid,
        makeAdmin,
      });
      setSettingsNotice(
        makeAdmin
          ? `${targetName} is now a Group Admin.`
          : `${targetName} was dismissed as Group Admin.`
      );
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Could not update admin privileges.")
      );
    } finally {
      setUpdatingAdminUid(null);
    }
  };

  const handleConfirmRemoveGroupMember = async () => {
    if (!confirmRemoveMemberTarget) return;
    setDeletingConfirm(true);
    setDeleteConfirmError(null);
    try {
      await removeParticipantFromPrivateGroup({
        chatId: confirmRemoveMemberTarget.chatId,
        targetUid: confirmRemoveMemberTarget.uid,
      });
      setSettingsNotice(
        `${confirmRemoveMemberTarget.displayName} was removed from the group.`
      );
      setConfirmRemoveMemberTarget(null);
    } catch (err) {
      setDeleteConfirmError(
        formatDiscussionError(err, "Could not remove member from group.")
      );
    } finally {
      setDeletingConfirm(false);
    }
  };

  const handleQuickAvatarUpload = async (file: File) => {
    if (!onUpdateProfileAvatar) return;
    if (!file.type.startsWith("image/")) {
      setSettingsNotice("Please choose a PNG, JPG, or WebP picture.");
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      setSettingsNotice("Profile photo must be under 16 MB.");
      return;
    }
    setUploadingQuickAvatar(true);
    setSettingsNotice(null);
    try {
      const avatarDataUrl = await cropAvatarToDataUrl(file);
      await onUpdateProfileAvatar(avatarDataUrl);
      setInspectedMember((prev) =>
        prev && profile && prev.uid === profile.uid
          ? { ...prev, avatarUrl: avatarDataUrl }
          : prev
      );
      setSettingsNotice("Profile photo saved and visible across the entire app.");
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Unable to update profile photo.")
      );
    } finally {
      setUploadingQuickAvatar(false);
    }
  };

  const handleUploadGroupAvatar = async (file: File) => {
    if (!activeRoom || (activeRoom.kind !== "private" && activeRoom.kind !== "chamber") || !canCurrentUserEditGroupInfo) return;
    if (!file.type.startsWith("image/")) {
      setSettingsNotice("Please choose a PNG, JPG, or WebP picture.");
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      setSettingsNotice("Group photo must be under 16 MB.");
      return;
    }
    setUploadingGroupAvatar(true);
    setSettingsNotice(null);
    try {
      const avatarDataUrl = await cropAvatarToDataUrl(file);
      await updateRoomAvatar({
        kind: activeRoom.kind,
        roomId: activeRoom.id,
        avatarUrl: avatarDataUrl,
      });
      if (activeRoom.kind === "private") {
        setPrivateChats((prev) =>
          prev.map((c) => (c.id === activeRoom.id ? { ...c, avatarUrl: avatarDataUrl } : c))
        );
      } else if (activeRoom.kind === "chamber") {
        setChamberRooms((prev) =>
          prev.map((r) => (r.id === activeRoom.id ? { ...r, avatarUrl: avatarDataUrl } : r))
        );
      }
      setSettingsNotice("Group profile picture updated.");
    } catch (err) {
      setSettingsNotice(
        formatDiscussionError(err, "Unable to update group picture.")
      );
    } finally {
      setUploadingGroupAvatar(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 bg-black text-white flex flex-col overflow-hidden">
      {/* Subtle Top Strip (desktop breadcrumb; on mobile integrated directly into unified header) */}
      <div
        className={`${
          profile ? "hidden lg:block " : ""
        }border-b border-neutral-800 bg-neutral-950 shrink-0 print:hidden`}
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-11 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 min-h-[32px] rounded-full border border-neutral-800 bg-neutral-900 text-xs font-medium text-white hover:border-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Front Page</span>
            </button>
            <span className="hidden sm:inline text-neutral-800">|</span>
            <span className="hidden sm:inline text-[11px] font-mono tracking-[0.14em] uppercase text-neutral-400 truncate">
              THE JURIS REVIEW · PEER DISCUSSIONS &amp; PRIVATE CHATS
            </span>
          </div>

          {profile && (
            <div className="flex items-center gap-2 shrink-0">
              {canAccessChamber && (
                <button
                  type="button"
                  onClick={() => {
                    setChamberModalError(null);
                    setNewChamberOpen(true);
                  }}
                  title="New Members & Founders Chamber Group"
                  className="px-3 min-h-[32px] text-xs font-medium rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Chamber Group</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPrivateModalError(null);
                  setSelectedPeers([]);
                  setGroupTitle("");
                  setNewPrivateOpen(true);
                }}
                className="px-3.5 min-h-[32px] text-xs font-semibold rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
                <span>Private Chat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setCreateOpen(true);
                }}
                className="px-3.5 min-h-[32px] text-xs font-semibold rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>New Topic</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {!profile ? (
        <main className="flex-1 max-w-2xl mx-auto px-4 py-12 w-full">
          <section className="bg-neutral-950 border border-neutral-800 rounded-2xl p-8 sm:p-10 text-center space-y-6">
            <div className="w-14 h-14 rounded-2xl border border-neutral-700 bg-neutral-900 flex items-center justify-center mx-auto text-white">
              <Users className="w-6 h-6" />
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-neutral-400">
                MEMBERS-ONLY SEMINAR &amp; MESSAGING COMMONS
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white text-balance">
                Legal Commons &amp; Private Discussions
              </h1>
              <p className="text-sm text-neutral-300 leading-relaxed max-w-lg mx-auto">
                Sign in or create a free account to read essays, message peers
                privately, join topic rooms, send voice notes, and connect live
                via chat, audio, or video.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth("signup")}
                className="px-5 min-h-[44px] text-sm font-semibold rounded-full bg-white text-black inline-flex items-center gap-2 cursor-pointer hover:bg-neutral-200 whitespace-nowrap shrink-0 transition-colors"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Create Free Account</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("login")}
                className="px-5 min-h-[44px] text-sm font-medium rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Log In</span>
              </button>
            </div>
          </section>
        </main>
      ) : (
        /* Editorial Monochrome Split Frame */
        <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto lg:px-4 lg:py-3 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row border-0 lg:border lg:border-neutral-800 lg:rounded-2xl overflow-hidden bg-black shadow-2xl">
            {/* LEFT CHATS RAIL */}
            <aside
              className={`w-full lg:w-[370px] xl:w-[400px] shrink-0 bg-neutral-950 border-r border-neutral-800 flex flex-col min-h-0 h-full ${
                hasRoomOpen
                  ? "hidden lg:flex"
                  : "flex flex-1 lg:flex-initial"
              }`}
            >
              {/* Unified WhatsApp-Style Chats Header */}
              <div className="px-3 sm:px-4 py-2.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
                <input
                  ref={quickAvatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleQuickAvatarUpload(f);
                    e.target.value = "";
                  }}
                />
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label="Back to Front Page"
                    title="Front Page"
                    className="lg:hidden p-1.5 -ml-1 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0 transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        openMemberProfile({
                          uid: profile.uid,
                          displayName: profile.displayName,
                          track: profile.lawLevel,
                          country: profile.country,
                          role: profile.role,
                          avatarUrl:
                            memberMap[profile.uid]?.avatarUrl || profile.avatarUrl,
                        })
                      }
                      title="View your profile info"
                      aria-label="View your profile info"
                      className="rounded-full cursor-pointer hover:opacity-85 transition-opacity block"
                    >
                      <MemberAvatar
                        name={profile.displayName}
                        avatarUrl={memberMap[profile.uid]?.avatarUrl || profile.avatarUrl}
                        size="sm"
                      />
                    </button>
                    {onUpdateProfileAvatar && (
                      <button
                        type="button"
                        onClick={() => quickAvatarInputRef.current?.click()}
                        title="Change profile photo"
                        aria-label="Change profile photo"
                        className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white text-black border border-black flex items-center justify-center shadow cursor-pointer hover:scale-105 transition-transform"
                      >
                        <Camera className="w-2 h-2" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openMemberProfile({
                        uid: profile.uid,
                        displayName: profile.displayName,
                        track: profile.lawLevel,
                        country: profile.country,
                        role: profile.role,
                        avatarUrl:
                          memberMap[profile.uid]?.avatarUrl || profile.avatarUrl,
                      })
                    }
                    className="min-w-0 text-left cursor-pointer hover:opacity-85 transition-opacity"
                  >
                    <p className="text-sm font-semibold text-white truncate">
                      Discussions
                    </p>
                    <p className="text-[11px] text-neutral-400 truncate">
                      {profile.displayName}
                    </p>
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canAccessChamber && (
                    <button
                      type="button"
                      onClick={() => {
                        setChamberModalError(null);
                        setNewChamberOpen(true);
                      }}
                      title="New Members & Founders Chamber group"
                      aria-label="New Members & Founders Chamber group"
                      className="w-8 h-8 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPrivateModalError(null);
                      setSelectedPeers([]);
                      setGroupTitle("");
                      setNewPrivateOpen(true);
                    }}
                    title="New private chat or group"
                    aria-label="New private chat or group"
                    className="w-8 h-8 rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateError(null);
                      setCreateOpen(true);
                    }}
                    title="New public discussion topic"
                    aria-label="New public discussion topic"
                    className="w-8 h-8 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setStarredFoldersModalOpen(true)}
                    title="Starred messages & folders"
                    aria-label="Starred messages and folders"
                    className="w-8 h-8 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Star className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openDiscussionSettingsModal()}
                    title="Discussion settings"
                    aria-label="Discussion settings"
                    className="w-8 h-8 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </div>

               {/* Search & Single-Row Scrollable Filter Chips */}
               <div className="px-3 py-2.5 space-y-2 border-b border-neutral-800 shrink-0">
                <div className="relative">
                  {searchFocused || searchQuery.trim() ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSearchFocused(false);
                      }}
                      aria-label="Exit search"
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  ) : (
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  )}
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search active & archived chats, text, or contacts..."
                    aria-label="Search active and archived chats, messages, and contacts"
                    className="w-full pl-10 pr-8 min-h-[36px] text-xs sm:text-sm bg-neutral-900 border border-neutral-800 focus:border-white rounded-full text-white placeholder:text-neutral-500 focus:outline-none transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-neutral-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Clean All & Unread Filter Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRailFilter("all");
                      setShowArchivedRail(false);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      railFilter === "all" && !showArchivedRail
                        ? "bg-white text-black font-semibold"
                        : "bg-neutral-900 text-neutral-300 border border-neutral-800 hover:border-neutral-600 hover:text-white"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRailFilter("unread");
                      setShowArchivedRail(false);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      railFilter === "unread" && !showArchivedRail
                        ? "bg-white text-black font-semibold"
                        : "bg-neutral-900 text-neutral-300 border border-neutral-800 hover:border-neutral-600 hover:text-white"
                    }`}
                  >
                    Unread
                  </button>
                </div>
              </div>

              {(threadsError || privateError || chamberError) && (
                <div
                  role="alert"
                  className="mx-3 mt-2 p-3 text-xs border border-neutral-700 rounded-xl bg-neutral-900 text-neutral-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-white" />
                  <span>{privateError || chamberError || threadsError}</span>
                </div>
              )}

              {/* Chat Rows */}
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-900">
                {!searchQuery.trim() && !showArchivedRail && archivedChatsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowArchivedRail(true)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 bg-neutral-950 hover:bg-neutral-900 text-left cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-3 text-xs font-semibold text-neutral-200">
                      <Archive className="w-4 h-4 text-neutral-400" />
                      <span>Archived</span>
                    </span>
                    <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                      {archivedChatsCount}
                    </span>
                  </button>
                )}

                {showArchivedRail && (
                  <div className="px-4 py-2 bg-neutral-900/70 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white inline-flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archived Chats ({archivedChatsCount})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowArchivedRail(false)}
                      className="text-[11px] text-neutral-300 hover:text-white underline cursor-pointer"
                    >
                      Back to All
                    </button>
                  </div>
                )}

                {loadingThreads && loadingPrivate ? (
                  <div className="py-16 flex items-center justify-center gap-2 text-xs text-neutral-400">
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Loading chats &amp; discussions...</span>
                  </div>
                ) : unifiedRailItems.length === 0 ? (
                  <div className="m-4 p-7 border border-dashed border-neutral-800 rounded-2xl text-center space-y-3">
                    <p className="text-sm font-medium text-white">
                      {showArchivedRail
                        ? "No archived chats yet"
                        : "No chats match your view"}
                    </p>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {showArchivedRail
                        ? "Archive any chat from its options menu or row action to tuck it away here. Search still finds archived chats anytime."
                        : "Start a private 1:1 or group chat with fellow readers and peers (no topic required), or open a public topic."}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPrivateModalError(null);
                          setNewPrivateOpen(true);
                        }}
                        className="px-3.5 min-h-[36px] text-xs font-semibold rounded-full bg-white text-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-neutral-200"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Private Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCreateError(null);
                          setCreateOpen(true);
                        }}
                        className="px-3.5 min-h-[36px] text-xs font-medium rounded-full border border-neutral-700 text-white inline-flex items-center gap-1.5 cursor-pointer hover:border-white"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Topic</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  unifiedRailItems.map((item) => {
                    const isSelected =
                      activeRoom?.kind === item.kind && activeRoom.id === item.id;
                    const chatKey = `${item.kind}:${item.id}`;
                    const isPinnedChat = pinnedChatKeys.includes(chatKey);

                    if (item.kind === "chamber") {
                      const room = item.room;
                      const canDeleteRoom =
                        room.id !== DEFAULT_CHAMBER_ROOM_ID &&
                        (room.creatorUid === profile.uid ||
                          profile.role === "founder");
                      const actionPayload = {
                        kind: "chamber" as const,
                        id: room.id,
                        title: room.title,
                        subtitle: "Members & Founders Chamber",
                        chatKey,
                        isPinned: isPinnedChat,
                        isArchived: item.isArchived,
                        canDelete: canDeleteRoom,
                        matchedMsgId: item.matchedMsgId,
                      };
                      return (
                        <div
                          key={`ch-${room.id}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            if (railLongPressTriggeredRef.current) {
                              railLongPressTriggeredRef.current = false;
                              return;
                            }
                            if (item.matchedMsgId) {
                              pendingScrollMsgRef.current = item.matchedMsgId;
                            }
                            setActiveRoom({ kind: "chamber", id: room.id });
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setRoomActionTarget(actionPayload);
                          }}
                          onPointerDown={(e) => startRailLongPress(e, actionPayload)}
                          onPointerMove={(e) => {
                            if (!railLongPressStartRef.current) return;
                            const dist = Math.hypot(
                              e.clientX - railLongPressStartRef.current.x,
                              e.clientY - railLongPressStartRef.current.y
                            );
                            if (dist > 8) clearRailLongPressTimer();
                          }}
                          onPointerUp={clearRailLongPressTimer}
                          onPointerLeave={clearRailLongPressTimer}
                          onPointerCancel={clearRailLongPressTimer}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (item.matchedMsgId) {
                                pendingScrollMsgRef.current = item.matchedMsgId;
                              }
                              setActiveRoom({ kind: "chamber", id: room.id });
                            }
                          }}
                          className={`group w-full text-left px-3.5 py-3 flex items-center gap-3 cursor-pointer select-none transition-colors ${
                            isSelected
                              ? "bg-neutral-800"
                              : "hover:bg-neutral-900"
                          }`}
                        >
                          {room.avatarUrl ? (
                            <MemberAvatar
                              name={room.title}
                              avatarUrl={room.avatarUrl}
                              size="lg"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                              <ShieldCheck className="w-5 h-5" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-semibold text-white truncate">
                                {room.title}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-neutral-400 shrink-0">
                                {room.updatedAtLabel}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs text-neutral-400 truncate">
                                {!item.matchedSnippet && chatDrafts[chatKey]?.trim() ? (
                                  <>
                                    <span className="text-white font-semibold">Draft: </span>
                                    {chatDrafts[chatKey].trim()}
                                  </>
                                ) : (
                                  item.matchedSnippet ||
                                  room.lastMessagePreview ||
                                  room.description
                                )}
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.isArchived && (
                                  <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase text-neutral-300">
                                    Archived
                                  </span>
                                )}
                                {isPinnedChat && (
                                  <span
                                    title="Pinned chat"
                                    className="text-white inline-flex items-center"
                                  >
                                    <Pin className="w-3 h-3 fill-white" />
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase text-neutral-200">
                                  Chamber
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    if (item.kind === "private") {
                      const chat = item.chat;
                      const peer = getPrivatePeer(chat, profile.uid);
                      const livePeer = peer ? memberMap[peer.uid] : undefined;
                      const isDm = chat.kind === "dm";
                      const title =
                        isDm && peer
                          ? livePeer?.displayName || peer.displayName
                          : chat.title;
                      const avatarUrl =
                        isDm && peer
                          ? livePeer?.avatarUrl || peer.avatarUrl
                          : chat.avatarUrl;
                      const isOnline =
                        isDm && peer
                          ? isUserCurrentlyOnline(
                              livePeer?.isOnline,
                              livePeer?.lastSeenAtMs,
                              presenceNowTick
                            )
                          : false;
                      const presenceText =
                        isDm && peer
                          ? formatLastSeenLabel(
                              livePeer?.isOnline,
                              livePeer?.lastSeenAtMs,
                              presenceNowTick
                            )
                          : `${chat.participants.length} members`;
                      const draftText =
                        !item.matchedSnippet && chatDrafts[chatKey]?.trim()
                          ? chatDrafts[chatKey].trim()
                          : "";
                      const preview =
                        item.matchedSnippet ||
                        draftText ||
                        chat.lastMessagePreview ||
                        (isDm
                          ? "Tap to send a private message or voice note"
                          : `${chat.participants.length} members in private group`);
                      const canDeletePrivate =
                        chat.creatorUid === profile.uid ||
                        profile.role === "founder";
                      const actionPayload = {
                        kind: "private" as const,
                        id: chat.id,
                        title,
                        subtitle: isDm
                          ? "Private Direct Message"
                          : `Private Group · ${chat.participants.length} members`,
                        chatKey,
                        isPinned: isPinnedChat,
                        isArchived: item.isArchived,
                        canDelete: canDeletePrivate,
                        matchedMsgId: item.matchedMsgId,
                      };

                      return (
                        <div
                          key={`priv-${chat.id}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            if (railLongPressTriggeredRef.current) {
                              railLongPressTriggeredRef.current = false;
                              return;
                            }
                            if (item.matchedMsgId) {
                              pendingScrollMsgRef.current = item.matchedMsgId;
                            }
                            setActiveRoom({ kind: "private", id: chat.id });
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setRoomActionTarget(actionPayload);
                          }}
                          onPointerDown={(e) => startRailLongPress(e, actionPayload)}
                          onPointerMove={(e) => {
                            if (!railLongPressStartRef.current) return;
                            const dist = Math.hypot(
                              e.clientX - railLongPressStartRef.current.x,
                              e.clientY - railLongPressStartRef.current.y
                            );
                            if (dist > 8) clearRailLongPressTimer();
                          }}
                          onPointerUp={clearRailLongPressTimer}
                          onPointerLeave={clearRailLongPressTimer}
                          onPointerCancel={clearRailLongPressTimer}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (item.matchedMsgId) {
                                pendingScrollMsgRef.current = item.matchedMsgId;
                              }
                              setActiveRoom({ kind: "private", id: chat.id });
                            }
                          }}
                          className={`group w-full text-left px-3.5 py-3 flex items-center gap-3 cursor-pointer select-none transition-colors ${
                            isSelected
                              ? "bg-neutral-800"
                              : "hover:bg-neutral-900"
                          }`}
                        >
                          <div className="relative shrink-0">
                            {isDm && peer ? (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openMemberProfile({
                                    uid: peer.uid,
                                    displayName: title,
                                    track: livePeer?.lawLevel || peer.track,
                                    country: livePeer?.country || peer.country,
                                    role: livePeer?.role,
                                    avatarUrl,
                                  });
                                }}
                                title={`View ${title}'s info`}
                                aria-label={`View ${title}'s info`}
                                className="rounded-full cursor-pointer hover:opacity-85 transition-opacity block"
                              >
                                <MemberAvatar
                                  name={title}
                                  avatarUrl={avatarUrl}
                                  size="lg"
                                />
                              </button>
                            ) : avatarUrl ? (
                              <MemberAvatar
                                name={title}
                                avatarUrl={avatarUrl}
                                size="lg"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-full bg-neutral-900 border border-neutral-700 text-white flex items-center justify-center shrink-0">
                                <Users className="w-5 h-5" />
                              </div>
                            )}
                            {isDm && isOnline && (
                              <span
                                title="Online now"
                                className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-white border-2 border-neutral-950 pointer-events-none"
                              />
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-semibold text-white truncate">
                                {title}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-neutral-400 shrink-0">
                                {chat.updatedAtLabel}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs text-neutral-400 truncate inline-flex items-center gap-1 min-w-0">
                                {draftText ? (
                                  <span className="truncate">
                                    <span className="text-white font-semibold">Draft: </span>
                                    {draftText}
                                  </span>
                                ) : (
                                  <>
                                    {chat.lastMessagePreview && (
                                      <CheckCheck className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                                    )}
                                    <span className="truncate">{preview}</span>
                                  </>
                                )}
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.isArchived && (
                                  <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase text-neutral-300">
                                    Archived
                                  </span>
                                )}
                                {isPinnedChat && (
                                  <span
                                    title="Pinned chat"
                                    className="text-white inline-flex items-center"
                                  >
                                    <Pin className="w-3 h-3 fill-white" />
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-mono ${
                                    isOnline ? "text-white font-semibold" : "text-neutral-400"
                                  }`}
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  {isDm ? presenceText : `${chat.participants.length}`}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const thread = item.thread;
                    const creatorLive = memberMap[thread.creatorUid];
                    const canDeleteThread =
                      thread.creatorUid === profile.uid ||
                      profile.role === "founder";
                    const actionPayload = {
                      kind: "public" as const,
                      id: thread.id,
                      title: thread.title,
                      subtitle: `Public Discussion · ${thread.category}`,
                      chatKey,
                      isPinned: isPinnedChat,
                      isArchived: item.isArchived,
                      canDelete: canDeleteThread,
                      matchedMsgId: item.matchedMsgId,
                    };
                    return (
                      <div
                        key={`pub-${thread.id}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (railLongPressTriggeredRef.current) {
                            railLongPressTriggeredRef.current = false;
                            return;
                          }
                          if (item.matchedMsgId) {
                            pendingScrollMsgRef.current = item.matchedMsgId;
                          }
                          setActiveRoom({ kind: "public", id: thread.id });
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setRoomActionTarget(actionPayload);
                        }}
                        onPointerDown={(e) => startRailLongPress(e, actionPayload)}
                        onPointerMove={(e) => {
                          if (!railLongPressStartRef.current) return;
                          const dist = Math.hypot(
                            e.clientX - railLongPressStartRef.current.x,
                            e.clientY - railLongPressStartRef.current.y
                          );
                          if (dist > 8) clearRailLongPressTimer();
                        }}
                        onPointerUp={clearRailLongPressTimer}
                        onPointerLeave={clearRailLongPressTimer}
                        onPointerCancel={clearRailLongPressTimer}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            if (item.matchedMsgId) {
                              pendingScrollMsgRef.current = item.matchedMsgId;
                            }
                            setActiveRoom({ kind: "public", id: thread.id });
                          }
                        }}
                        className={`group w-full text-left px-3.5 py-3 flex items-center gap-3 cursor-pointer select-none transition-colors ${
                          isSelected
                            ? "bg-neutral-800"
                            : "hover:bg-neutral-900"
                        }`}
                      >
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              openMemberProfile({
                                uid: thread.creatorUid,
                                displayName: thread.creatorName,
                                track: thread.creatorTrack,
                                country: thread.creatorCountry,
                                avatarUrl: creatorLive?.avatarUrl,
                              });
                            }}
                            title={`View ${thread.creatorName}'s info`}
                            aria-label={`View ${thread.creatorName}'s info`}
                            className="rounded-full cursor-pointer hover:opacity-85 transition-opacity block"
                          >
                            <MemberAvatar
                              name={thread.creatorName}
                              avatarUrl={creatorLive?.avatarUrl}
                              size="lg"
                            />
                          </button>
                          <span
                            className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-neutral-950 border border-neutral-700 text-neutral-300 flex items-center justify-center pointer-events-none"
                            title={thread.category}
                          >
                            <Hash className="w-2.5 h-2.5" />
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-white truncate">
                              {thread.title}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-neutral-400 shrink-0">
                              {thread.updatedAtLabel}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-neutral-400 truncate">
                              {!item.matchedSnippet && chatDrafts[chatKey]?.trim() ? (
                                <>
                                  <span className="text-white font-semibold">Draft: </span>
                                  {chatDrafts[chatKey].trim()}
                                </>
                              ) : (
                                item.matchedSnippet ||
                                thread.lastMessagePreview ||
                                thread.body
                              )}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {item.isArchived && (
                                <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase text-neutral-300">
                                  Archived
                                </span>
                              )}
                              {isPinnedChat && (
                                <span
                                  title="Pinned chat"
                                  className="text-white inline-flex items-center"
                                >
                                  <Pin className="w-3 h-3 fill-white" />
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            <section
              className={`flex-1 flex flex-col bg-black h-full min-h-0 overflow-hidden relative ${
                hasRoomOpen ? "flex" : "hidden lg:flex"
              }`}
            >
              {!activeRoom || !activeHeaderInfo ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-5 bg-black">
                  <div className="w-16 h-16 rounded-full border border-neutral-800 bg-neutral-950 flex items-center justify-center text-white">
                    <MessageSquare className="w-7 h-7" />
                  </div>
                  <div className="space-y-2 max-w-md">
                    <h2 className="font-display text-2xl font-semibold text-white">
                      The Juris Review Commons
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                      Select a conversation on the left to chat with peers via
                      text, voice notes, pictures, files, polls, or live audio &amp;
                      video calls. Private discussions work without a topic; public
                      seminars open around a legal topic.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPrivateModalError(null);
                        setNewPrivateOpen(true);
                      }}
                      className="px-4 min-h-[40px] rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                      <span>Start Private Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateError(null);
                        setCreateOpen(true);
                      }}
                      className="px-4 min-h-[40px] rounded-full border border-neutral-700 bg-neutral-950 text-white text-xs font-medium hover:border-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Start Public Topic</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Sticky WhatsApp-Style Top Chat Header (switches into Contextual Selection Bar on Long-Press) */}
                  {selectedMessages.length > 0 ? (
                    <header className="sticky top-0 z-30 px-3 sm:px-4 py-2.5 bg-neutral-900 border-b border-neutral-700 flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={clearSelection}
                          aria-label="Cancel selection"
                          title="Clear selection"
                          className="p-2 -ml-1 rounded-full text-neutral-200 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>
                        <span className="text-base font-semibold text-white tabular-nums">
                          {selectedMessages.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 relative">
                        {singleSelectedMsg && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingTo(singleSelectedMsg);
                              clearSelection();
                              replyComposerRef.current?.focus();
                            }}
                            aria-label="Reply"
                            title="Reply"
                            className="w-9 h-9 rounded-full text-neutral-200 hover:bg-neutral-800 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Reply className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleStar(selectedMessages.map((m) => m.id))
                          }
                          aria-label="Star selected"
                          title="Star"
                          className="w-9 h-9 rounded-full text-neutral-200 hover:bg-neutral-800 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              selectedMessages.every((m) =>
                                m.starredByUids?.includes(profile.uid)
                              )
                                ? "fill-white text-white"
                                : ""
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTargetMsgs(selectedMessages);
                          }}
                          aria-label="Delete selected"
                          title="Delete"
                          className="w-9 h-9 rounded-full text-neutral-200 hover:bg-neutral-800 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        {singleSelectedMsg && canCurrentUserSend && (
                          <button
                            type="button"
                            onClick={() => {
                              const isPinned =
                                activePinnedMessage?.id === singleSelectedMsg.id;
                              if (isPinned) {
                                void handlePinMessage(null);
                              } else {
                                setPinDurationTarget(singleSelectedMsg);
                              }
                              clearSelection();
                            }}
                            aria-label={
                              activePinnedMessage?.id === singleSelectedMsg.id
                                ? "Unpin message"
                                : "Pin message"
                            }
                            title={
                              activePinnedMessage?.id === singleSelectedMsg.id
                                ? "Unpin"
                                : "Pin"
                            }
                            className="w-9 h-9 rounded-full text-neutral-200 hover:bg-neutral-800 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            {activePinnedMessage?.id === singleSelectedMsg.id ? (
                              <PinOff className="w-4 h-4 text-white" />
                            ) : (
                              <Pin className="w-4 h-4" />
                            )}
                          </button>
                        )}

                        {singleSelectedMsg &&
                          !singleSelectedMsg.viewOnce &&
                          !singleSelectedMsg.attachments?.some((a) => a.viewOnce) && (
                            <button
                              type="button"
                              onClick={() => {
                                setForwardSourceMsg(singleSelectedMsg);
                                clearSelection();
                              }}
                              aria-label="Forward"
                              title="Forward"
                              className="w-9 h-9 rounded-full text-neutral-200 hover:bg-neutral-800 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Forward className="w-4 h-4" />
                            </button>
                          )}

                        {activeRoom?.kind === "chamber" && singleSelectedMsg && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSaveMessageToMemberDesk(singleSelectedMsg);
                              clearSelection();
                            }}
                            aria-label="Pin to Member Desk"
                            title="Pin to Member Desk"
                            className="w-9 h-9 rounded-full text-neutral-200 hover:bg-neutral-800 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Bookmark className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setSelectionMoreOpen((o) => !o)}
                          aria-label="More message actions"
                          aria-expanded={selectionMoreOpen}
                          title="More options"
                          className={`w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                            selectionMoreOpen
                              ? "bg-white text-black"
                              : "text-neutral-200 hover:bg-neutral-800 hover:text-white"
                          }`}
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {selectionMoreOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-20"
                              onClick={() => setSelectionMoreOpen(false)}
                              aria-hidden="true"
                            />
                            <div
                              role="menu"
                              className="absolute right-0 top-11 z-30 w-48 rounded-2xl bg-neutral-900 border border-neutral-700 shadow-2xl py-1.5 text-xs text-white"
                            >
                                {singleSelectedMsg &&
                                  isMessageEditable(singleSelectedMsg) && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() =>
                                        handleStartEditMessage(singleSelectedMsg)
                                      }
                                      className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer font-medium"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-neutral-300" />
                                      <span>Edit</span>
                                    </button>
                                  )}
                              {!selectedMessages.some(
                                (m) =>
                                  m.viewOnce ||
                                  m.attachments?.some((a) => a.viewOnce)
                              ) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void handleCopyMessages(selectedMessages)}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>Copy</span>
                                </button>
                              )}
                              {activeRoom?.kind === "chamber" && singleSelectedMsg && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    handleSaveMessageToMemberDesk(singleSelectedMsg);
                                    clearSelection();
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer text-white font-medium"
                                >
                                  <Bookmark className="w-3.5 h-3.5 text-neutral-300" />
                                  <span>Pin to Member Desk</span>
                                </button>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSelectionMoreOpen(false);
                                  setDeleteTargetMsgs(selectedMessages);
                                }}
                                className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer text-white font-medium"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-neutral-300" />
                                <span>
                                  {selectedMessages.length === 1
                                    ? "Delete Message"
                                    : `Delete ${selectedMessages.length} Messages`}
                                </span>
                              </button>
                              {singleSelectedMsg && singleSelectedMsg.senderUid !== profile.uid && (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      const targetMsg = singleSelectedMsg;
                                      const name =
                                        memberMap[targetMsg.senderUid]?.displayName ||
                                        targetMsg.senderName;
                                      clearSelection();
                                      setReportTarget({
                                        uid: targetMsg.senderUid,
                                        displayName: name,
                                        contextRoomId: activeRoom?.id,
                                        contextMessageId: targetMsg.id,
                                      });
                                    }}
                                    className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer border-t border-neutral-800 mt-1 pt-2.5 text-neutral-200"
                                  >
                                    <Flag className="w-3.5 h-3.5 text-neutral-400" />
                                    <span className="truncate">
                                      Report{" "}
                                      {memberMap[singleSelectedMsg.senderUid]?.displayName ||
                                        singleSelectedMsg.senderName}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      const uid = singleSelectedMsg.senderUid;
                                      const name =
                                        memberMap[uid]?.displayName ||
                                        singleSelectedMsg.senderName;
                                      clearSelection();
                                      if (blockedUids.includes(uid)) {
                                        void handleUnblockUserDirect(uid, name);
                                      } else {
                                        setDeleteConfirmError(null);
                                        setConfirmBlockTarget({ uid, displayName: name });
                                      }
                                    }}
                                    className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer text-neutral-200"
                                  >
                                    {blockedUids.includes(singleSelectedMsg.senderUid) ? (
                                      <UserCheck className="w-3.5 h-3.5 text-neutral-400" />
                                    ) : (
                                      <Ban className="w-3.5 h-3.5 text-neutral-400" />
                                    )}
                                    <span className="truncate">
                                      {blockedUids.includes(singleSelectedMsg.senderUid)
                                        ? `Unblock ${
                                            memberMap[singleSelectedMsg.senderUid]?.displayName ||
                                            singleSelectedMsg.senderName
                                          }`
                                        : `Block ${
                                            memberMap[singleSelectedMsg.senderUid]?.displayName ||
                                            singleSelectedMsg.senderName
                                          }`}
                                    </span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={clearSelection}
                                className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer border-t border-neutral-800 mt-1 pt-2.5 text-neutral-300"
                              >
                                <X className="w-3.5 h-3.5 text-neutral-400" />
                                <span>Clear selection</span>
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </header>
                  ) : (
                  <header className="sticky top-0 z-20 px-3 sm:px-4 py-2.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setActiveRoom(null)}
                        aria-label="Back to chats list"
                        className="lg:hidden p-2 -ml-1 rounded-full text-neutral-200 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>

                      {activeHeaderInfo.kind === "chamber" ? (
                        <button
                          type="button"
                          onClick={() => openDiscussionSettingsModal()}
                          title="Chamber Info & Settings"
                          aria-label="Chamber Info & Settings"
                          className="shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
                        >
                          {activeHeaderInfo.avatarUrl ? (
                            <MemberAvatar
                              name={activeHeaderInfo.title}
                              avatarUrl={activeHeaderInfo.avatarUrl}
                              size="md"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                              <ShieldCheck className="w-4 h-4" />
                            </div>
                          )}
                        </button>
                      ) : activeHeaderInfo.kind === "private" &&
                        !activeHeaderInfo.isDm ? (
                        <button
                          type="button"
                          onClick={() => openDiscussionSettingsModal()}
                          title="Group Info & Settings"
                          aria-label="Group Info & Settings"
                          className="shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
                        >
                          {activeHeaderInfo.avatarUrl ? (
                            <MemberAvatar
                              name={activeHeaderInfo.title}
                              avatarUrl={activeHeaderInfo.avatarUrl}
                              size="md"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-neutral-900 border border-neutral-700 text-white flex items-center justify-center shrink-0">
                              <Users className="w-4 h-4" />
                            </div>
                          )}
                        </button>
                      ) : (
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => openDiscussionSettingsModal()}
                            title={
                              activeHeaderInfo.isDm
                                ? `View ${activeHeaderInfo.title}'s contact info`
                                : "View room info"
                            }
                            aria-label={
                              activeHeaderInfo.isDm
                                ? `View ${activeHeaderInfo.title}'s contact info`
                                : "View room info"
                            }
                            className="rounded-full cursor-pointer hover:opacity-85 transition-opacity block"
                          >
                            <MemberAvatar
                              name={activeHeaderInfo.title}
                              avatarUrl={activeHeaderInfo.avatarUrl}
                              size="md"
                            />
                          </button>
                          {activeHeaderInfo.isPeerOnline && (
                            <span
                              title="Online now"
                              className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-white border-2 border-neutral-950 pointer-events-none"
                            />
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => openDiscussionSettingsModal()}
                        className="min-w-0 text-left group/hdr block cursor-pointer"
                        title={
                          activeHeaderInfo.isDm
                            ? "View contact info"
                            : "View group info & settings"
                        }
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {activeHeaderInfo.kind === "private" && (
                            <Lock className="w-3 h-3 text-neutral-300 shrink-0" />
                          )}
                          {activeHeaderInfo.kind === "chamber" && (
                            <ShieldCheck className="w-3 h-3 text-white shrink-0" />
                          )}
                          <h1 className="text-sm sm:text-[15px] font-semibold text-white group-hover/hdr:underline truncate">
                            {activeHeaderInfo.title}
                          </h1>
                        </div>
                        <p className="text-[11px] text-neutral-300 truncate">
                          {roomCallPeers.length > 0 ? (
                            <span className="text-white font-semibold">
                              {roomCallPeers.length} in live call ·{" "}
                            </span>
                          ) : null}
                          <span
                            className={
                              activeHeaderInfo.isPeerOnline
                                ? "text-white font-medium"
                                : "text-neutral-400"
                            }
                          >
                            {activeHeaderInfo.subtitle}
                          </span>
                        </p>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative">
                      {isVoiceChatOnlyRoom ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (activeCall?.roomId === activeRoom.id) {
                              onFocusActiveCall?.();
                            } else {
                              launchCallAndPostLog(
                                "audio",
                                true,
                                activeHeaderInfo.title
                              );
                            }
                          }}
                          aria-label="Voice Chat"
                          title={
                            activeCall?.roomId === activeRoom.id
                              ? "Return to active voice chat"
                              : "Voice Chat"
                          }
                          className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                            activeCall?.roomId === activeRoom.id
                              ? "bg-white text-black"
                              : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                          }`}
                        >
                          <AudioLines className="w-4 h-4" />
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (activeCall?.roomId === activeRoom.id) {
                                onFocusActiveCall?.();
                              } else {
                                launchCallAndPostLog(
                                  "video",
                                  false,
                                  activeHeaderInfo.title
                                );
                              }
                            }}
                            aria-label="Video Call"
                            title={
                              activeCall?.roomId === activeRoom.id
                                ? "Return to active call"
                                : "Video Call"
                            }
                            className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                              activeCall?.roomId === activeRoom.id &&
                              activeCall.mode === "video"
                                ? "bg-white text-black"
                                : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                            }`}
                          >
                            <Video className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (activeCall?.roomId === activeRoom.id) {
                                onFocusActiveCall?.();
                              } else {
                                launchCallAndPostLog(
                                  "audio",
                                  false,
                                  activeHeaderInfo.title
                                );
                              }
                            }}
                            aria-label="Voice Call"
                            title={
                              activeCall?.roomId === activeRoom.id
                                ? "Return to active call"
                                : "Voice Call"
                            }
                            className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                              activeCall?.roomId === activeRoom.id &&
                              activeCall.mode === "audio"
                                ? "bg-white text-black"
                                : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                            }`}
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      {activeRoom?.kind === "chamber" && (
                        <button
                          type="button"
                          onClick={() => setChamberDeskOpen(true)}
                          aria-label="Open Member Desk"
                          title="Member Desk (Saved Quotes, Notes & Authorities)"
                          className="min-h-[34px] px-2.5 sm:px-3 rounded-full border border-neutral-700 bg-neutral-900/90 text-neutral-200 hover:text-white hover:border-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                        >
                          <Bookmark className="w-3.5 h-3.5 text-white" />
                          <span className="sm:hidden">Desk</span>
                          <span className="hidden sm:inline">Member Desk</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setChatSearchOpen((o) => !o);
                          setChatSearchMatchIdx(0);
                        }}
                        aria-label={chatSearchOpen ? "Close room search" : "Search messages in room"}
                        title="Search messages"
                        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                          chatSearchOpen
                            ? "bg-white text-black"
                            : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                        }`}
                      >
                        <Search className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setChatMenuOpen((o) => !o)}
                        aria-label="Chat options"
                        aria-expanded={chatMenuOpen}
                        title="More options"
                        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                          chatMenuOpen
                            ? "bg-white text-black"
                            : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                        }`}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {chatMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() => setChatMenuOpen(false)}
                            aria-hidden="true"
                          />
                          <div
                            role="menu"
                            className="absolute right-0 top-11 z-30 w-56 rounded-2xl bg-neutral-900 border border-neutral-800 shadow-2xl py-1.5 text-xs text-white"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setPrivateModalError(null);
                                setSelectedPeers([]);
                                setGroupTitle("");
                                setNewPrivateOpen(true);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5 text-neutral-400" />
                              <span>New group</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                openDiscussionSettingsModal();
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-neutral-400" />
                              <span>
                                {activeHeaderInfo.isDm
                                  ? "View contact"
                                  : activeHeaderInfo.kind === "private"
                                    ? "Group info"
                                    : "Room info"}
                              </span>
                            </button>
                            {activeRoom?.kind === "chamber" && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setChamberDeskOpen(true);
                                }}
                                className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                              >
                                <Bookmark className="w-3.5 h-3.5 text-neutral-400" />
                                <span>Member Desk</span>
                              </button>
                            )}
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setScheduleCallInitialRoomKey(
                                  `${activeRoom.kind}:${activeRoom.id}`
                                );
                                setScheduleCallModalOpen(true);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Schedule call</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setChatSearchOpen(true);
                                setChatSearchMatchIdx(0);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Search className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Search</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                openDiscussionSettingsModal("media");
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Media, links and docs</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setChatSearchOpen(true);
                                setChatMessageFilter("starred");
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Starred messages</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                const key = `${activeRoom.kind}:${activeRoom.id}`;
                                togglePinChatKey(key);
                                setChatMenuOpen(false);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              {pinnedChatKeys.includes(
                                `${activeRoom.kind}:${activeRoom.id}`
                              ) ? (
                                <>
                                  <PinOff className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>Unpin chat</span>
                                </>
                              ) : (
                                <>
                                  <Pin className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>Pin chat</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                const key = `${activeRoom.kind}:${activeRoom.id}`;
                                toggleArchiveChatKey(key);
                                setChatMenuOpen(false);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              {archivedChatKeys.includes(
                                `${activeRoom.kind}:${activeRoom.id}`
                              ) ? (
                                <>
                                  <ArchiveRestore className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>Unarchive chat</span>
                                </>
                              ) : (
                                <>
                                  <Archive className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>Archive chat</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                const key = `${activeRoom.kind}:${activeRoom.id}`;
                                toggleFavoriteChatKey(key);
                                setChatMenuOpen(false);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${
                                  favoriteChatKeys.includes(
                                    `${activeRoom.kind}:${activeRoom.id}`
                                  )
                                    ? "fill-white text-white"
                                    : "text-neutral-400"
                                }`}
                              />
                              <span>
                                {favoriteChatKeys.includes(
                                  `${activeRoom.kind}:${activeRoom.id}`
                                )
                                  ? "Remove from favorites"
                                  : "Add to favorites"}
                              </span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                const key = `${activeRoom.kind}:${activeRoom.id}`;
                                toggleMarkUnreadKey(key);
                                setChatMenuOpen(false);
                                setActiveRoom(null);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Mark as unread</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setMuteModalRoom({
                                  roomId: activeRoom.id,
                                  title: activeHeaderInfo.title,
                                });
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <BellOff className="w-3.5 h-3.5 text-neutral-400" />
                              <span>
                                {isRoomCurrentlyMuted(activeRoom.id)
                                  ? "Muted · Change duration"
                                  : "Mute notifications"}
                              </span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={clearingChat}
                              onClick={() => {
                                setChatMenuOpen(false);
                                void handleClearActiveChat();
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Clear chat</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setChatMenuOpen(false);
                                openDiscussionSettingsModal();
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Settings className="w-3.5 h-3.5 text-neutral-400" />
                              <span>Chat theme &amp; settings</span>
                            </button>
                            {activeHeaderInfo.isDm && activeHeaderInfo.subjectUid && (
                              <>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setChatMenuOpen(false);
                                    setReportTarget({
                                      uid: activeHeaderInfo.subjectUid!,
                                      displayName: activeHeaderInfo.title,
                                      contextRoomId: activeRoom.id,
                                    });
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 text-neutral-200 cursor-pointer border-t border-neutral-800 mt-1 pt-2.5"
                                >
                                  <Flag className="w-3.5 h-3.5 text-neutral-400" />
                                  <span className="truncate">Report {activeHeaderInfo.title}</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setChatMenuOpen(false);
                                    const uid = activeHeaderInfo.subjectUid!;
                                    if (blockedUids.includes(uid)) {
                                      void handleUnblockUserDirect(uid, activeHeaderInfo.title);
                                    } else {
                                      setDeleteConfirmError(null);
                                      setConfirmBlockTarget({
                                        uid,
                                        displayName: activeHeaderInfo.title,
                                      });
                                    }
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 text-neutral-200 cursor-pointer"
                                >
                                  {blockedUids.includes(activeHeaderInfo.subjectUid) ? (
                                    <UserCheck className="w-3.5 h-3.5 text-neutral-400" />
                                  ) : (
                                    <Ban className="w-3.5 h-3.5 text-neutral-400" />
                                  )}
                                  <span className="truncate">
                                    {blockedUids.includes(activeHeaderInfo.subjectUid)
                                      ? `Unblock ${activeHeaderInfo.title}`
                                      : `Block ${activeHeaderInfo.title}`}
                                  </span>
                                </button>
                              </>
                            )}
                            {activePrivateChat && !activeHeaderInfo.isDm && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setChatMenuOpen(false);
                                    setDeleteConfirmError(null);
                                    setConfirmLeaveGroupTarget({
                                      id: activePrivateChat.id,
                                      title: activePrivateChat.title,
                                    });
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 text-neutral-300 cursor-pointer border-t border-neutral-800 mt-1 pt-2.5"
                                >
                                  <LogOut className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>Leave group</span>
                                </button>
                              )}
                            {activeHeaderInfo.canDelete && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  requestDeleteCurrentRoom();
                                }}
                                className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 text-neutral-300 cursor-pointer border-t border-neutral-800 mt-1 pt-2.5"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-neutral-400" />
                                <span>
                                  {activeHeaderInfo.kind === "private"
                                    ? "Delete chat"
                                    : activeHeaderInfo.kind === "chamber"
                                      ? "Delete room"
                                      : "Delete topic"}
                                </span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </header>
                  )}

                  {moderationNotice && (
                    <div
                      role="status"
                      className="px-4 py-2.5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3 text-xs text-white shrink-0"
                    >
                      <span className="truncate">{moderationNotice}</span>
                      <button
                        type="button"
                        onClick={() => setModerationNotice(null)}
                        aria-label="Dismiss safety notice"
                        className="p-1 rounded-lg text-neutral-400 hover:text-white cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* In-Chat Search & Starred/Media/Date Filter Bar */}
                  {(chatSearchOpen ||
                    chatMessageFilter !== "all" ||
                    chatDateFilter !== "all") && (
                    <div className="px-4 py-2.5 bg-neutral-950 border-b border-neutral-800 space-y-2 text-xs shrink-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                          <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          <input
                            type="text"
                            value={chatSearchQuery}
                            onChange={(e) => {
                              setChatSearchQuery(e.target.value);
                              setChatSearchMatchIdx(0);
                            }}
                            autoFocus
                            placeholder="Filter messages by keyword, sender, or filename..."
                            className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-600"
                          />
                          {chatSearchQuery.trim() && (
                            <div className="flex items-center gap-1 shrink-0 font-mono text-[11px] text-neutral-300">
                              <button
                                type="button"
                                onClick={() =>
                                  setChatSearchFilterMode((m) =>
                                    m === "filter" ? "jump" : "filter"
                                  )
                                }
                                title="Switch between filtering matching messages and jumping in context"
                                className="px-2 py-1 rounded border border-neutral-700 bg-neutral-900 text-white hover:border-white text-[10px] font-mono uppercase cursor-pointer"
                              >
                                {chatSearchFilterMode === "filter" ? "Filtered" : "Jump"}
                              </button>
                              <span className="tabular-nums px-1">
                                {chatSearchFilterMode === "filter"
                                  ? `${chatSearchMatchIds.length} match${chatSearchMatchIds.length === 1 ? "" : "es"}`
                                  : chatSearchMatchIds.length > 0
                                    ? `${Math.min(chatSearchMatchIdx + 1, chatSearchMatchIds.length)}/${chatSearchMatchIds.length}`
                                    : "0/0"}
                              </span>
                              {chatSearchFilterMode === "jump" && (
                                <>
                                  <button
                                    type="button"
                                    disabled={chatSearchMatchIds.length === 0}
                                    onClick={() => {
                                      if (chatSearchMatchIds.length === 0) return;
                                      const next =
                                        (chatSearchMatchIdx - 1 + chatSearchMatchIds.length) %
                                        chatSearchMatchIds.length;
                                      setChatSearchMatchIdx(next);
                                      scrollToMessage(chatSearchMatchIds[next]);
                                    }}
                                    aria-label="Previous search match"
                                    className="p-1 rounded border border-neutral-800 hover:border-neutral-600 text-neutral-300 hover:text-white disabled:opacity-40 cursor-pointer"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={chatSearchMatchIds.length === 0}
                                    onClick={() => {
                                      if (chatSearchMatchIds.length === 0) return;
                                      const next =
                                        (chatSearchMatchIdx + 1) % chatSearchMatchIds.length;
                                      setChatSearchMatchIdx(next);
                                      scrollToMessage(chatSearchMatchIds[next]);
                                    }}
                                    aria-label="Next search match"
                                    className="p-1 rounded border border-neutral-800 hover:border-neutral-600 text-neutral-300 hover:text-white disabled:opacity-40 cursor-pointer"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 max-w-full">
                          {(
                            [
                              { id: "all" as const, label: "All" },
                              { id: "links" as const, label: "Links/Essays" },
                              { id: "docs" as const, label: "Docs" },
                              { id: "audio" as const, label: "Audio" },
                              { id: "media" as const, label: "Media & Files" },
                              { id: "starred" as const, label: "Starred" },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setChatMessageFilter(f.id);
                                setChatSearchMatchIdx(0);
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                                chatMessageFilter === f.id
                                  ? "bg-white text-black border-white font-semibold"
                                  : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-600"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setChatSearchOpen(false);
                              setChatSearchQuery("");
                              setChatMessageFilter("all");
                              setChatDateFilter("all");
                              setChatCustomStartDate("");
                              setChatCustomEndDate("");
                              setActiveStarredFolder("all");
                              setChatSearchMatchIdx(0);
                            }}
                            aria-label="Close message search"
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Date Range Filter Row */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-neutral-500 font-mono uppercase text-[10px] mr-1">
                          Date:
                        </span>
                        {(
                          [
                            { id: "all" as const, label: "Any time" },
                            { id: "today" as const, label: "Today" },
                            { id: "7d" as const, label: "Last 7d" },
                            { id: "30d" as const, label: "Last 30d" },
                            { id: "custom" as const, label: "Custom" },
                          ] as const
                        ).map((df) => (
                          <button
                            key={df.id}
                            type="button"
                            onClick={() => {
                              setChatDateFilter(df.id);
                              setChatSearchMatchIdx(0);
                            }}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                              chatDateFilter === df.id
                                ? "bg-white text-black border-white font-semibold"
                                : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-600"
                            }`}
                          >
                            {df.label}
                          </button>
                        ))}
                        {chatDateFilter === "custom" && (
                          <div className="flex items-center gap-1.5 ml-1">
                            <input
                              type="date"
                              value={chatCustomStartDate}
                              onChange={(e) => setChatCustomStartDate(e.target.value)}
                              aria-label="Start date"
                              className="px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-700 text-[10px] text-white focus:outline-none focus:border-white"
                            />
                            <span className="text-neutral-500">to</span>
                            <input
                              type="date"
                              value={chatCustomEndDate}
                              onChange={(e) => setChatCustomEndDate(e.target.value)}
                              aria-label="End date"
                              className="px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-700 text-[10px] text-white focus:outline-none focus:border-white"
                            />
                          </div>
                        )}
                      </div>

                      {/* Starred Folders Filter Strip */}
                      {chatMessageFilter === "starred" && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 border-t border-neutral-900">
                          <span className="text-neutral-500 font-mono uppercase text-[10px] mr-1 inline-flex items-center gap-1">
                            <Folder className="w-3 h-3" />
                            <span>Folder:</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveStarredFolder("all")}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer ${
                              activeStarredFolder === "all"
                                ? "bg-white text-black border-white font-semibold"
                                : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-600"
                            }`}
                          >
                            All Starred
                          </button>
                          {starredFoldersState.folders.map((folder) => (
                            <button
                              key={folder}
                              type="button"
                              onClick={() => setActiveStarredFolder(folder)}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer ${
                                activeStarredFolder === folder
                                  ? "bg-white text-black border-white font-semibold"
                                  : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-600"
                              }`}
                            >
                              {folder}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setStarredFoldersModalOpen(true)}
                            className="px-2 py-0.5 rounded-md border border-dashed border-neutral-700 hover:border-white text-[10px] text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FolderPlus className="w-3 h-3" />
                            <span>Manage Folders</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Opening Brief for Public Discussion Topics or Chamber Description */}
                  {activeThread && activeThread.body.trim() && (
                    <div className="px-4 py-2.5 bg-neutral-950/95 border-b border-neutral-800 text-xs shrink-0">
                      <p className="text-neutral-300 leading-relaxed whitespace-pre-wrap">
                        {activeThread.body}
                      </p>
                    </div>
                  )}

                  {activeChamberRoom && (
                    <div className="px-4 py-2 bg-neutral-950 border-b border-neutral-800 text-[11px] text-neutral-400 flex items-center justify-between gap-2 shrink-0">
                      <span className="truncate">{activeChamberRoom.description}</span>
                      <span className="font-mono uppercase text-[10px] text-neutral-300 shrink-0">
                        Verified Access
                      </span>
                    </div>
                  )}

                  {/* Up-to-3 Pinned Messages Banner */}
                  {activePinnedMessages.length > 0 && (() => {
                    const safeIdx = Math.min(activePinIndex, activePinnedMessages.length - 1);
                    const shownPin = activePinnedMessages[safeIdx];
                    return (
                      <div className="px-4 py-2 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-3 text-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            scrollToMessage(shownPin.id);
                            if (activePinnedMessages.length > 1) {
                              setActivePinIndex((i) => (i + 1) % activePinnedMessages.length);
                            }
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:opacity-85 transition-opacity"
                        >
                          <Pin className="w-3.5 h-3.5 text-white shrink-0" />
                          <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-white">
                              Pinned
                              {activePinnedMessages.length > 1
                                ? ` (${safeIdx + 1}/${activePinnedMessages.length})`
                                : ""}{" "}
                              · {shownPin.senderName}:{" "}
                            </span>
                            <span className="text-neutral-300 truncate">
                              {shownPin.preview}
                            </span>
                            {shownPin.durationLabel && (
                              <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase text-neutral-300 shrink-0">
                                {shownPin.durationLabel === "permanent"
                                  ? "Permanent"
                                  : shownPin.durationLabel}
                              </span>
                            )}
                          </div>
                        </button>
                        {canCurrentUserSend && (
                          <button
                            type="button"
                            onClick={() => void handlePinMessage(null)}
                            aria-label="Unpin message"
                            title="Unpin message"
                            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 shrink-0 cursor-pointer"
                          >
                            <PinOff className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Active Call Join Banner */}
                  {roomCallPeers.length > 0 && activeCall?.roomId !== activeRoom.id && (
                    <div className="px-4 py-2.5 bg-neutral-950 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                      {roomCallPeers.some((p) => p.uid === profile.uid) ? (
                        <span className="font-medium text-neutral-200 inline-flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-white shrink-0" />
                          <span>
                            Your account is active in this call on another device.
                          </span>
                        </span>
                      ) : (
                        <>
                          <span className="font-medium text-white inline-flex items-center gap-2">
                            {isVoiceChatOnlyRoom ? (
                              <AudioLines className="w-3.5 h-3.5 text-white shrink-0" />
                            ) : (
                              <Phone className="w-3.5 h-3.5 text-white shrink-0" />
                            )}
                            <span>
                              Ongoing {isVoiceChatOnlyRoom ? "Voice Chat" : "call"} with{" "}
                              {roomCallPeers.map((p) => p.displayName).join(", ")}
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onStartCall?.({
                                  roomId: activeRoom.id,
                                  roomKind: activeRoom.kind,
                                  roomTitle: activeHeaderInfo.title,
                                  mode: "audio",
                                  isLargeGroupVoiceChat: isVoiceChatOnlyRoom,
                                })
                              }
                              className="px-3 py-1 rounded-full border border-neutral-700 text-[11px] font-medium text-white hover:border-white cursor-pointer"
                            >
                              {isVoiceChatOnlyRoom ? "Join Voice Chat" : "Join Voice"}
                            </button>
                            {!isVoiceChatOnlyRoom && (
                              <button
                                type="button"
                                onClick={() =>
                                  onStartCall?.({
                                    roomId: activeRoom.id,
                                    roomKind: activeRoom.kind,
                                    roomTitle: activeHeaderInfo.title,
                                    mode: "video",
                                    isLargeGroupVoiceChat: false,
                                  })
                                }
                                className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 cursor-pointer"
                              >
                                Join Video
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Messages Stream */}
                  <div
                    ref={messagesScrollRef}
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      const distFromBottom =
                        el.scrollHeight - el.scrollTop - el.clientHeight;
                      setShowScrollBottom(distFromBottom > 240);
                    }}
                    className={`flex-1 overflow-y-auto px-3 sm:px-6 lg:px-10 py-4 relative bg-black ${
                      discussionSettings.chatWallpaper !== "plain"
                        ? "bg-[radial-gradient(#262626_1px,transparent_1px)] [background-size:18px_18px]"
                        : ""
                    } ${
                      discussionSettings.compactDensity ? "space-y-1.5" : "space-y-2.5"
                    }`}
                  >
                    {loadingMessages ? (
                      <div className="py-14 flex items-center justify-center gap-2 text-xs text-neutral-400">
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>Loading messages...</span>
                      </div>
                    ) : visibleMessages.length === 0 ? (
                      <div className="my-8 max-w-sm mx-auto p-5 rounded-xl bg-neutral-950 border border-neutral-800 text-center space-y-2">
                        <p className="text-xs font-medium text-white">
                          {chatSearchOpen && chatSearchQuery.trim()
                            ? `No messages match “${chatSearchQuery.trim()}”`
                            : messages.length > 0
                              ? chatMessageFilter === "starred"
                                ? "No starred messages match this view"
                                : chatMessageFilter === "links"
                                  ? "No essay links or URLs match this filter"
                                  : chatMessageFilter === "docs"
                                    ? "No documents match this filter"
                                    : chatMessageFilter === "audio"
                                      ? "No voice notes match this filter"
                                      : chatDateFilter !== "all"
                                        ? "No messages in this date range"
                                        : "No media or file attachments yet"
                              : activeHeaderInfo.kind === "chamber"
                                ? "Members & Founders Private Chamber"
                                : activeHeaderInfo.kind === "private"
                                  ? "Private Discussion Room (No topic required)"
                                  : "Open Legal Commons"}
                        </p>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                          {chatSearchOpen && chatSearchQuery.trim()
                            ? "Try another keyword or clear your search filter."
                            : messages.length > 0
                              ? "Switch back to All messages or reset date filters to view the full conversation."
                              : "Send a message, voice note, picture, or case document to begin this conversation."}
                        </p>
                        {chatSearchOpen && chatSearchQuery.trim() ? (
                          <button
                            type="button"
                            onClick={() => {
                              setChatSearchQuery("");
                              setChatSearchMatchIdx(0);
                            }}
                            className="px-3 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold cursor-pointer hover:bg-neutral-200"
                          >
                            Clear Search
                          </button>
                        ) : messages.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setChatMessageFilter("all");
                              setChatDateFilter("all");
                              setChatCustomStartDate("");
                              setChatCustomEndDate("");
                              setActiveStarredFolder("all");
                            }}
                            className="px-3 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold cursor-pointer hover:bg-neutral-200"
                          >
                            Show All Messages
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      visibleMessages.map((msg, idx) => {
                        const isOwn = msg.senderUid === profile.uid;
                        const isSenderBlocked =
                          !isOwn &&
                          blockedUids.includes(msg.senderUid) &&
                          !revealedBlockedMsgIds.includes(msg.id);
                        if (isSenderBlocked) {
                          return (
                            <div
                              key={msg.id}
                              className="flex items-center justify-center py-1"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedBlockedMsgIds((prev) => [...prev, msg.id])
                                }
                                className="px-3 py-1.5 rounded-full bg-neutral-950 border border-neutral-800 hover:border-neutral-600 text-[11px] text-neutral-400 hover:text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Ban className="w-3 h-3 shrink-0" />
                                <span>Hidden message from blocked contact · Tap to view</span>
                              </button>
                            </div>
                          );
                        }
                        const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                        const showDateDivider =
                          !prevMsg ||
                          new Date(msg.createdAtMs).toDateString() !==
                            new Date(prevMsg.createdAtMs).toDateString();
                        const isStickerOnly =
                          Boolean(msg.attachments?.some((a) => a.kind === "sticker")) &&
                          (!msg.body || msg.body === msg.attachments?.[0]?.url);
                        const hasPollAttachment = Boolean(
                          msg.attachments?.some((a) => a.kind === "poll")
                        );
                        const isReadByOther = Boolean(
                          msg.readBy?.some((uid) => uid !== profile.uid)
                        );
                        const isDelivered = Boolean(
                          msg.readBy && msg.readBy.length > 0
                        );
                        const isStarred = Boolean(
                          msg.starredByUids?.includes(profile.uid)
                        );
                        const isPinnedThis = activePinnedMessage?.id === msg.id;
                        const isSelectedMsg = selectedMsgIds.includes(msg.id);
                        const isSingleSelected = singleSelectedMsg?.id === msg.id;
                        const activeSearchMatchId =
                          chatSearchMatchIds.length > 0
                            ? chatSearchMatchIds[
                                Math.min(
                                  chatSearchMatchIdx,
                                  chatSearchMatchIds.length - 1
                                )
                              ]
                            : null;
                        const isHighlighted =
                          highlightedMsgId === msg.id ||
                          activeSearchMatchId === msg.id;
                        const rowDragDx =
                          swipeOffset?.msgId === msg.id ? swipeOffset.dx : 0;
                        const senderLive = memberMap[msg.senderUid];
                        const showSenderHeader =
                          !isOwn &&
                          (activeRoom.kind === "public" ||
                            activeRoom.kind === "chamber" ||
                            Boolean(
                              activePrivateChat && activePrivateChat.kind === "group"
                            ));

                        const reactionEntries = Object.entries(
                          msg.reactions || {}
                        ).filter(([key, uids]) => !key.startsWith("__poll_") && uids.length > 0);

                        const clearLongPressTimer = () => {
                          if (longPressTimerRef.current !== null) {
                            window.clearTimeout(longPressTimerRef.current);
                            longPressTimerRef.current = null;
                          }
                        };

                        const handleSwipeStart = (
                          e: PointerEvent<HTMLDivElement>
                        ) => {
                          if (e.button && e.button !== 0) return;
                          const target = e.target as HTMLElement | null;
                          if (
                            target?.closest(
                              "button, input, textarea, a, video, audio"
                            )
                          ) {
                            return;
                          }
                          longPressTriggeredRef.current = false;
                          clearLongPressTimer();
                          longPressTimerRef.current = window.setTimeout(() => {
                            longPressTimerRef.current = null;
                            longPressTriggeredRef.current = true;
                            swipeStateRef.current = null;
                            setSwipeOffset(null);
                            setSelectionMoreOpen(false);
                            setMoreReactionsOpen(false);
                            setSelectedMsgIds((prev) =>
                              prev.includes(msg.id) ? prev : [...prev, msg.id]
                            );
                            if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                              navigator.vibrate(18);
                            }
                          }, 420);

                          if (selectedMsgIds.length > 0) return;
                          swipeStateRef.current = {
                            msgId: msg.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            dx: 0,
                            active: false,
                          };
                        };

                        const handleSwipeMove = (
                          e: PointerEvent<HTMLDivElement>
                        ) => {
                          const st = swipeStateRef.current;
                          if (st && st.msgId === msg.id) {
                            const absDx = Math.abs(e.clientX - st.startX);
                            const dy = Math.abs(e.clientY - st.startY);
                            if (absDx > 8 || dy > 8) {
                              clearLongPressTimer();
                            }
                            const dx = e.clientX - st.startX;
                            if (!st.active) {
                              if (dx > 12 && dx > dy * 1.2) {
                                st.active = true;
                              } else if (dy > 14 || dx < -12) {
                                swipeStateRef.current = null;
                                setSwipeOffset(null);
                                return;
                              }
                            }
                            if (st.active) {
                              const clamped = Math.min(64, Math.max(0, dx));
                              st.dx = clamped;
                              setSwipeOffset({
                                msgId: msg.id,
                                dx: clamped,
                              });
                            }
                          } else {
                            clearLongPressTimer();
                          }
                        };

                        const handleSwipeEnd = () => {
                          clearLongPressTimer();
                          const st = swipeStateRef.current;
                          if (
                            st &&
                            st.msgId === msg.id &&
                            st.dx > 40 &&
                            selectedMsgIds.length === 0
                          ) {
                            setReplyingTo(msg);
                            replyComposerRef.current?.focus();
                          }
                          swipeStateRef.current = null;
                          setSwipeOffset((cur) =>
                            cur?.msgId === msg.id ? null : cur
                          );
                        };

                        return (
                          <div key={msg.id} className="space-y-2">
                            {showDateDivider && (
                              <div className="flex justify-center py-1">
                                <span className="px-3 py-1 rounded-full bg-neutral-900/95 border border-neutral-800 text-[11px] font-medium text-neutral-300 shadow-sm">
                                  {formatChatDateDivider(msg.createdAtMs)}
                                </span>
                              </div>
                            )}
                            <div
                              ref={(el) => {
                                messageRowRefs.current[msg.id] = el;
                              }}
                              onPointerDown={handleSwipeStart}
                              onPointerMove={handleSwipeMove}
                              onPointerUp={handleSwipeEnd}
                              onPointerCancel={handleSwipeEnd}
                              onContextMenu={(e) => {
                                const target = e.target as HTMLElement | null;
                                if (target?.closest("a, input, textarea")) return;
                                e.preventDefault();
                                setSelectionMoreOpen(false);
                                setMoreReactionsOpen(false);
                                setSelectedMsgIds([msg.id]);
                              }}
                              className={`relative flex items-end gap-2 touch-pan-y select-text rounded-2xl transition-colors ${
                                isOwn ? "justify-end" : "justify-start"
                              } ${
                                isSelectedMsg
                                  ? "bg-white/10 ring-1 ring-white/25 px-1.5 py-1 -mx-1.5"
                                  : isHighlighted
                                    ? "ring-2 ring-white/80 bg-neutral-900/60 p-1"
                                    : ""
                              }`}
                            >
                            {rowDragDx > 6 && (
                              <div className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-neutral-900 border border-neutral-700 text-white flex items-center justify-center pointer-events-none">
                                <Reply className="w-3.5 h-3.5" />
                              </div>
                            )}

                            {showSenderHeader && (
                              <button
                                type="button"
                                onClick={() =>
                                  openMemberProfile({
                                    uid: msg.senderUid,
                                    displayName: msg.senderName,
                                    track: msg.senderTrack,
                                    country: msg.senderCountry,
                                    avatarUrl: senderLive?.avatarUrl,
                                  })
                                }
                                title={`View ${msg.senderName}'s profile`}
                                className="shrink-0 mb-0.5 cursor-pointer hover:opacity-85 transition-opacity"
                              >
                                <MemberAvatar
                                  name={senderLive?.displayName || msg.senderName}
                                  avatarUrl={senderLive?.avatarUrl}
                                  size="sm"
                                />
                              </button>
                            )}

                            <div
                              style={
                                rowDragDx > 0
                                  ? { transform: `translateX(${rowDragDx}px)` }
                                  : undefined
                              }
                              onClick={(e) => {
                                const target = e.target as HTMLElement | null;
                                if (target?.closest("button, a, input, textarea, video, audio")) return;
                                if (longPressTriggeredRef.current) {
                                  longPressTriggeredRef.current = false;
                                  return;
                                }
                                if (selectedMsgIds.length > 0) {
                                  toggleMessageSelection(msg.id);
                                }
                              }}
                              className={`group relative rounded-2xl px-3.5 py-2 shadow-sm space-y-1 transition-transform duration-75 ${
                                isStickerOnly
                                  ? "bg-transparent border border-transparent text-white max-w-[85%]"
                                  : hasPollAttachment
                                    ? "bg-neutral-950 border border-neutral-600 text-white max-w-[94%] sm:max-w-[78%]"
                                    : isOwn
                                      ? "bg-neutral-800 border border-neutral-600 text-white rounded-tr-xs max-w-[90%] sm:max-w-[74%]"
                                      : "bg-neutral-950 border border-neutral-800 text-neutral-100 rounded-tl-xs max-w-[88%] sm:max-w-[72%]"
                              }`}
                            >
                              {isSingleSelected && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`mb-1.5 flex flex-col gap-1.5 w-fit max-w-full rounded-2xl bg-neutral-900 border border-neutral-700 px-2 py-1.5 shadow-2xl z-20 ${
                                    isOwn ? "ml-auto" : ""
                                  }`}
                                >
                                  <div className="flex items-center gap-1">
                                    {QUICK_REACTION_EMOJIS.map((emoji) => {
                                      const reacted = Boolean(
                                        msg.reactions?.[emoji]?.includes(profile.uid)
                                      );
                                      return (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() =>
                                            void handleToggleReaction(msg.id, emoji)
                                          }
                                          className={`w-8 h-8 rounded-full text-lg inline-flex items-center justify-center cursor-pointer transition-transform active:scale-90 ${
                                            reacted
                                              ? "bg-white/20 ring-1 ring-white"
                                              : "hover:bg-neutral-800"
                                          }`}
                                        >
                                          {emoji}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      onClick={() => setMoreReactionsOpen((o) => !o)}
                                      aria-label="More reactions"
                                      title="More reactions"
                                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                                        moreReactionsOpen
                                          ? "bg-white text-black"
                                          : "bg-neutral-800 text-neutral-300 hover:text-white"
                                      }`}
                                    >
                                      <Plus className="w-4 h-4" />
                                    </button>
                                  </div>
                                  {moreReactionsOpen && (
                                    <div className="space-y-1.5 pt-1 border-t border-neutral-800 max-w-[260px]">
                                      <div className="flex flex-wrap items-center gap-1">
                                        {EXTRA_REACTION_EMOJIS.map((emoji) => (
                                          <button
                                            key={emoji}
                                            type="button"
                                            onClick={() =>
                                              void handleToggleReaction(msg.id, emoji)
                                            }
                                            className="w-8 h-8 rounded-full hover:bg-neutral-800 text-base inline-flex items-center justify-center cursor-pointer"
                                          >
                                            {emoji}
                                          </button>
                                        ))}
                                      </div>
                                      <div className="flex items-center gap-1 pt-1 border-t border-neutral-800/70 overflow-x-auto no-scrollbar">
                                        <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-500 px-1 shrink-0">
                                          Stickers
                                        </span>
                                        {(customStickers.filter((s) => s.kind === "emoji").length > 0
                                          ? customStickers
                                              .filter((s) => s.kind === "emoji")
                                              .slice(0, 6)
                                              .map((s) => s.url)
                                          : ["⚖️", "🏛️", "📜", "👨‍⚖️", "🎓"]
                                        ).map((stkEmoji) => (
                                          <button
                                            key={`stk-rx-${stkEmoji}`}
                                            type="button"
                                            onClick={() =>
                                              void handleToggleReaction(
                                                msg.id,
                                                `stk:${stkEmoji}`
                                              )
                                            }
                                            className="w-7 h-7 rounded-full hover:bg-neutral-800 text-sm inline-flex items-center justify-center cursor-pointer shrink-0"
                                            title="React with sticker"
                                          >
                                            {stkEmoji}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleMessageSelection(msg.id);
                                }}
                                aria-label="Select message"
                                title="Message options"
                                className={`hidden sm:flex absolute top-1.5 right-1.5 w-6 h-6 rounded-full items-center justify-center transition-opacity cursor-pointer z-10 ${
                                  isSelectedMsg
                                    ? "bg-white text-black opacity-100"
                                    : "bg-black/45 text-neutral-300 hover:text-white opacity-0 group-hover:opacity-100 focus:opacity-100"
                                }`}
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>

                              {msg.forwarded && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-neutral-400 italic">
                                  <Forward className="w-2.5 h-2.5" />
                                  <span>Forwarded</span>
                                </div>
                              )}

                              {showSenderHeader && (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs pr-5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openMemberProfile({
                                        uid: msg.senderUid,
                                        displayName: msg.senderName,
                                        track: msg.senderTrack,
                                        country: msg.senderCountry,
                                        avatarUrl: senderLive?.avatarUrl,
                                      })
                                    }
                                    className="font-semibold text-white hover:underline truncate cursor-pointer"
                                  >
                                    {senderLive?.displayName || msg.senderName}
                                  </button>
                                  {isFounderUser(msg.senderUid) ? (
                                    <span
                                      title="Chamber Founder · Automatic Moderator"
                                      className="px-1.5 py-0.5 rounded bg-white text-black text-[9px] font-bold uppercase tracking-wider inline-flex items-center gap-1 shrink-0 shadow-xs"
                                    >
                                      <Crown className="w-2.5 h-2.5 fill-black" />
                                      <span>Founder</span>
                                    </span>
                                  ) : isUserAdminInActiveRoom(msg.senderUid) && activeRoom?.kind !== "public" ? (
                                    <span
                                      title="Group Admin · Moderator Capabilities"
                                      className="px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-100 border border-neutral-600 text-[9px] font-semibold tracking-wide inline-flex items-center gap-1 shrink-0"
                                    >
                                      <ShieldCheck className="w-2.5 h-2.5 text-white" />
                                      <span>Admin</span>
                                    </span>
                                  ) : null}
                                  <span className="text-[10px] text-neutral-400 truncate">
                                    · {senderLive?.lawLevel || msg.senderTrack}
                                  </span>
                                  {activeRoom.kind === "public" && msg.stance && (
                                    <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase tracking-wider text-neutral-200 shrink-0">
                                      {msg.stance}
                                    </span>
                                  )}
                                </div>
                              )}

                              {!showSenderHeader && activeRoom.kind === "public" && msg.stance && (
                                <div className="flex items-center justify-end pr-4">
                                  <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] font-mono uppercase tracking-wider text-neutral-200">
                                    {msg.stance}
                                  </span>
                                </div>
                              )}

                              {msg.replyTo && (
                                <button
                                  type="button"
                                  onClick={() => scrollToMessage(msg.replyTo!.id)}
                                  className="w-full text-left pl-2.5 pr-2 py-1.5 rounded-lg bg-black/40 border-l-2 border-white/70 hover:bg-black/60 transition-colors cursor-pointer"
                                >
                                  <p className="text-[11px] font-semibold text-white truncate">
                                    {msg.replyTo.senderName}
                                  </p>
                                  <p className="text-[11px] text-neutral-300 truncate">
                                    {msg.replyTo.body}
                                  </p>
                                </button>
                              )}

                              {msg.body && !isStickerOnly && (
                                <div className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words pr-4">
                                  <WhatsAppFormattedText
                                    text={msg.body}
                                    highlightQuery={chatSearchOpen ? chatSearchQuery : undefined}
                                    onOpenEssayLink={(articleId, quoteSnippet) =>
                                      onOpenArticle?.(articleId, quoteSnippet)
                                    }
                                  />
                                </div>
                              )}

                              {(() => {
                                const attachedEssayIds = new Set(
                                  (msg.attachments || [])
                                    .filter((a) => a.kind === "essay" || a.kind === "quote")
                                    .map((a) => a.essayMeta?.articleId)
                                    .filter((id): id is string => Boolean(id))
                                );
                                const urlEssayIds = msg.body
                                  ? extractEssayLinkIds(msg.body).filter(
                                      (id) =>
                                        Boolean(articleLookupMap[id]) &&
                                        !attachedEssayIds.has(id)
                                    )
                                  : [];
                                const hasRenderedAttachments =
                                  Array.isArray(msg.attachments) &&
                                  msg.attachments.length > 0;
                                if (!hasRenderedAttachments && urlEssayIds.length === 0) {
                                  return null;
                                }
                                return (
                                  <div className="pt-0.5 space-y-2">
                                    {hasRenderedAttachments &&
                                      msg.attachments!.map((att) =>
                                        att.kind === "poll" && att.pollMeta ? (
                                          <PollCard
                                            key={att.id}
                                            poll={att.pollMeta}
                                            reactions={msg.reactions}
                                            currentUid={profile.uid}
                                            isMine={isOwn}
                                            onVote={(optIdx, exclusive) =>
                                              void handleVotePoll(msg.id, optIdx, exclusive)
                                            }
                                            onInspectVoters={() =>
                                              setMsgInfoTarget({ msg, mode: "info" })
                                            }
                                            onEditPoll={
                                              isOwn &&
                                              Date.now() - msg.createdAtMs <= 15 * 60_000
                                                ? () =>
                                                    setEditingPollTarget({
                                                      msgId: msg.id,
                                                      poll: att.pollMeta!,
                                                    })
                                                : undefined
                                            }
                                          />
                                        ) : att.kind === "contact" && att.contactMeta ? (
                                          <div
                                            key={att.id}
                                            className={`w-full min-w-[220px] max-w-[300px] rounded-2xl border overflow-hidden ${
                                              isOwn
                                                ? "bg-neutral-900/95 border-neutral-700"
                                                : "bg-black/70 border-neutral-800"
                                            }`}
                                          >
                                            <div className="px-3.5 py-3 flex items-center gap-3">
                                              <MemberAvatar
                                                name={att.contactMeta.displayName}
                                                avatarUrl={att.contactMeta.avatarUrl}
                                                size="md"
                                              />
                                              <div className="min-w-0 flex-1">
                                                <p className="text-sm font-semibold text-white truncate">
                                                  {att.contactMeta.displayName}
                                                </p>
                                                <p className="text-[11px] text-neutral-400 truncate">
                                                  {att.contactMeta.track}
                                                  {att.contactMeta.country
                                                    ? ` · ${att.contactMeta.country}`
                                                    : ""}
                                                </p>
                                              </div>
                                            </div>
                                            {att.contactMeta.uid !== profile.uid && (
                                              <div className="border-t border-neutral-800">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    void handleOpenDirectChatWithUser({
                                                      uid: att.contactMeta!.uid,
                                                      displayName: att.contactMeta!.displayName,
                                                      track: att.contactMeta!.track,
                                                      country:
                                                        att.contactMeta!.country || "Worldwide",
                                                      avatarUrl: att.contactMeta!.avatarUrl,
                                                    })
                                                  }
                                                  className="w-full py-2 text-center text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                                                >
                                                  Message
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        ) : att.kind === "essay" || att.kind === "quote" ? (
                                          <EssayLinkPreviewCard
                                            key={att.id}
                                            meta={att.essayMeta}
                                            article={
                                              att.essayMeta?.articleId
                                                ? articleLookupMap[att.essayMeta.articleId]
                                                : undefined
                                            }
                                            isOwnBubble={isOwn}
                                            onOpenArticle={(articleId, quoteSnippet) =>
                                              onOpenArticle?.(articleId, quoteSnippet)
                                            }
                                          />
                                        ) : att.kind === "call" && att.scheduledCallMeta ? (
                                          <div
                                            key={att.id}
                                            className={`w-full min-w-[235px] max-w-[300px] rounded-2xl border overflow-hidden ${
                                              isOwn
                                                ? "bg-neutral-900/95 border-neutral-700"
                                                : "bg-black/70 border-neutral-800"
                                            }`}
                                          >
                                            <div className="px-3.5 py-3 flex items-start gap-3">
                                              <span className="w-10 h-10 rounded-full bg-neutral-800 border border-neutral-700 text-white flex items-center justify-center shrink-0 mt-0.5">
                                                <Calendar className="w-4 h-4" />
                                              </span>
                                              <div className="min-w-0 flex-1 space-y-0.5">
                                                <p className="text-sm font-semibold text-white truncate">
                                                  {att.scheduledCallMeta.title}
                                                </p>
                                                <p className="text-[11px] text-neutral-300 truncate">
                                                  {att.scheduledCallMeta.dateLabel} ·{" "}
                                                  {att.scheduledCallMeta.timeRangeLabel}
                                                </p>
                                                <p className="text-[11px] text-neutral-400 truncate">
                                                  {att.scheduledCallMeta.mode === "video"
                                                    ? "TJR video call"
                                                    : "TJR voice call"}
                                                </p>
                                              </div>
                                            </div>
                                            <div className="border-t border-neutral-800">
                                              <button
                                                type="button"
                                                 onClick={() => {
                                                   if (activeCall?.roomId === activeRoom.id) {
                                                     onFocusActiveCall?.();
                                                   } else {
                                                     const voiceOnly = isVoiceChatOnlyRoom;
                                                     onStartCall?.({
                                                       roomId: activeRoom.id,
                                                       roomKind: activeRoom.kind,
                                                       roomTitle:
                                                         att.scheduledCallMeta?.title ||
                                                         activeHeaderInfo.title,
                                                       mode: voiceOnly
                                                         ? "audio"
                                                         : att.scheduledCallMeta?.mode || "video",
                                                       isLargeGroupVoiceChat: voiceOnly,
                                                       targetUids: getRingTargetUidsForActiveRoom(),
                                                     });
                                                   }
                                                 }}
                                                 className="w-full py-2.5 text-center text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                                               >
                                                 {isVoiceChatOnlyRoom ? "Join voice chat" : "Join call"}
                                               </button>
                                             </div>
                                           </div>
                                         ) : att.kind === "call" ? (
                                           <button
                                             key={att.id}
                                             type="button"
                                             onClick={() => {
                                               if (activeCall?.roomId === activeRoom.id) {
                                                 onFocusActiveCall?.();
                                               } else {
                                                 const voiceOnly = isVoiceChatOnlyRoom;
                                                 onStartCall?.({
                                                   roomId: activeRoom.id,
                                                   roomKind: activeRoom.kind,
                                                   roomTitle: activeHeaderInfo.title,
                                                   mode: voiceOnly
                                                     ? "audio"
                                                     : att.mimeType === "call/video"
                                                       ? "video"
                                                       : "audio",
                                                   isLargeGroupVoiceChat: voiceOnly,
                                                   targetUids: getRingTargetUidsForActiveRoom(),
                                                 });
                                               }
                                             }}
                                             className={`w-full min-w-[205px] max-w-[280px] flex items-center gap-3 px-3 py-2.5 rounded-2xl border transition-colors cursor-pointer text-left ${
                                               isOwn
                                                 ? "bg-neutral-900/90 border-neutral-700 hover:border-white"
                                                 : "bg-black/55 border-neutral-800 hover:border-white/50"
                                             }`}
                                           >
                                             <span
                                               className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                                                 att.name.toLowerCase().includes("missed")
                                                   ? "bg-red-500/15 border border-red-500/30 text-red-400"
                                                   : "bg-neutral-800 border border-neutral-700 text-white"
                                               }`}
                                             >
                                               {isVoiceChatOnlyRoom ? (
                                                 <AudioLines className="w-4 h-4" />
                                               ) : att.mimeType === "call/video" ? (
                                                 <Video className="w-4 h-4" />
                                               ) : att.name.toLowerCase().includes("missed") ? (
                                                 <PhoneMissed className="w-4 h-4" />
                                               ) : isOwn ? (
                                                 <PhoneOutgoing className="w-4 h-4" />
                                               ) : (
                                                 <PhoneIncoming className="w-4 h-4" />
                                               )}
                                             </span>
                                            <div className="min-w-0 flex-1">
                                              <p className="text-xs font-semibold text-white truncate">
                                                {att.name}
                                              </p>
                                              <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                                                {att.name.toLowerCase().includes("missed")
                                                  ? "Tap to call back"
                                                  : "Tap to join or call back"}
                                              </p>
                                            </div>
                                          </button>
                                        ) : att.viewOnce &&
                                          (att.kind === "image" ||
                                            att.kind === "video" ||
                                            att.kind === "audio") ? (
                                          (() => {
                                            const viewedByMe = Boolean(
                                              profile?.uid &&
                                                msg.viewedOnceByUids?.includes(profile.uid)
                                            );
                                            const openedByRecipient = Boolean(
                                              isOwn &&
                                                msg.viewedOnceByUids?.some(
                                                  (uid) => uid !== msg.senderUid
                                                )
                                            );
                                            const labelKind =
                                              att.kind === "image"
                                                ? "Photo"
                                                : att.kind === "video"
                                                  ? "Video"
                                                  : "Voice message";
                                            const locked = isOwn || viewedByMe;
                                            return (
                                              <button
                                                key={att.id}
                                                type="button"
                                                disabled={locked}
                                                onClick={() => {
                                                  if (locked || !profile?.uid) return;
                                                  setViewOnceModalTarget({
                                                    messageId: msg.id,
                                                    attachment: att,
                                                    senderName:
                                                      memberMap[msg.senderUid]?.displayName ||
                                                      msg.senderName,
                                                  });
                                                  void markMessageViewOnceOpened({
                                                    kind: activeRoom.kind,
                                                    roomId: activeRoom.id,
                                                    messageId: msg.id,
                                                    uid: profile.uid,
                                                  }).catch(() => {});
                                                }}
                                                className={`w-full min-w-[180px] max-w-[260px] flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border text-left transition-colors ${
                                                  locked
                                                    ? "bg-black/30 border-neutral-800 text-neutral-400 cursor-default"
                                                    : "bg-neutral-900 border-white/30 hover:border-white text-white cursor-pointer"
                                                }`}
                                              >
                                                <span
                                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                                                    locked
                                                      ? "border border-neutral-700 text-neutral-400"
                                                      : "border border-dashed border-white text-white"
                                                  }`}
                                                >
                                                  {viewedByMe || openedByRecipient ? (
                                                    <EyeOff className="w-3.5 h-3.5" />
                                                  ) : (
                                                    "1"
                                                  )}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                  <p className="text-xs font-semibold truncate">
                                                    {viewedByMe
                                                      ? "Opened"
                                                      : labelKind}
                                                  </p>
                                                  <p className="text-[10px] opacity-70 truncate">
                                                    {isOwn
                                                      ? openedByRecipient
                                                        ? "Opened by recipient"
                                                        : "View once · Sent"
                                                      : viewedByMe
                                                        ? "View-once expired"
                                                        : "Tap to view once"}
                                                  </p>
                                                </div>
                                              </button>
                                            );
                                          })()
                                        ) : att.kind === "sticker" ? (
                                          <div
                                            key={att.id}
                                            title={att.name}
                                            className="relative group/stk flex flex-col items-center justify-center py-1 select-none"
                                          >
                                            {att.url.startsWith("/") ||
                                            att.url.startsWith("http") ||
                                            att.url.startsWith("data:") ? (
                                              <>
                                                <ResolvedDiscussionImage
                                                  att={att}
                                                  fallbackUrl={
                                                    customStickers.find(
                                                      (s) => s.id === att.id || s.url === att.url
                                                    )?.fallbackDataUrl
                                                  }
                                                  className="w-28 h-28 sm:w-36 sm:h-36 object-contain drop-shadow-md rounded-xl"
                                                />
                                                {!customStickers.some(
                                                  (s) => s.url === att.url || s.id === att.id
                                                ) && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleSaveChatStickerToMine(att)}
                                                    title="Save to My Stickers"
                                                    className="mt-1 px-2 py-0.5 rounded-full bg-neutral-900/90 border border-neutral-700 hover:border-white text-[10px] text-neutral-200 inline-flex items-center gap-1 cursor-pointer opacity-80 sm:opacity-0 sm:group-hover/stk:opacity-100 focus:opacity-100 transition-opacity"
                                                  >
                                                    <Plus className="w-2.5 h-2.5" />
                                                    <span>Save Sticker</span>
                                                  </button>
                                                )}
                                              </>
                                            ) : (
                                              <>
                                                <span
                                                  className="text-6xl leading-none drop-shadow-md"
                                                  role="img"
                                                  aria-label={att.name}
                                                >
                                                  {att.url}
                                                </span>
                                                <span className="mt-1 px-2 py-0.5 rounded-full bg-neutral-900/90 border border-neutral-800 text-[10px] text-neutral-300">
                                                  {att.name}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        ) : att.kind === "audio" ? (
                                          <VoiceNotePlayer
                                            key={att.id}
                                            attachment={att}
                                            isOwn={isOwn}
                                            hideDownload={advancedPrivacyEnabled}
                                          />
                                        ) : att.kind === "image" &&
                                          discussionSettings.showInlineMediaPreviews ? (
                                          <button
                                            key={att.id}
                                            type="button"
                                            onClick={() => {
                                              setLightboxMsgId(msg.id);
                                              setLightboxImage(att);
                                            }}
                                            className="block cursor-zoom-in rounded-xl overflow-hidden bg-black/40 border border-white/10 hover:border-white/30 transition-colors"
                                          >
                                            <ResolvedDiscussionImage
                                              att={att}
                                              className="max-h-64 max-w-full object-contain"
                                            />
                                          </button>
                                        ) : att.kind === "video" ? (
                                          <ResolvedDiscussionVideo
                                            key={att.id}
                                            att={att}
                                            hideDownload={advancedPrivacyEnabled}
                                            className="w-full max-w-md max-h-72 rounded-xl bg-black border border-white/10"
                                          />
                                        ) : att.url &&
                                          (att.url.startsWith("/") ||
                                            att.url.startsWith("http") ||
                                            att.url.startsWith("data:") ||
                                            att.url.startsWith("blob:")) ? (
                                          <button
                                            key={att.id}
                                            type="button"
                                            onClick={() => {
                                              if (advancedPrivacyEnabled) {
                                                setChatError(
                                                  "Advanced Chat Privacy is enabled — file downloads are blocked."
                                                );
                                                return;
                                              }
                                              void handleDownloadAttachment(att);
                                            }}
                                            disabled={
                                              downloadingAttachmentId === att.id ||
                                              advancedPrivacyEnabled
                                            }
                                            aria-label={`Download ${att.name}`}
                                            title={
                                              advancedPrivacyEnabled
                                                ? "Downloads blocked by Advanced Chat Privacy"
                                                : `Download ${att.name}`
                                            }
                                            className="w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-xl bg-black/25 hover:bg-black/40 border border-white/10 hover:border-white/30 transition-colors max-w-sm cursor-pointer disabled:opacity-60"
                                          >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                              <FileText className="w-4 h-4 shrink-0 text-white" />
                                              <div className="min-w-0">
                                                <p className="text-xs font-medium text-white truncate">
                                                  {att.name}
                                                </p>
                                                {att.size > 0 && (
                                                  <p className="text-[10px] font-mono tabular-nums text-white/65">
                                                    {formatFileSize(att.size)}
                                                  </p>
                                                )}
                                              </div>
                                            </div>
                                            {advancedPrivacyEnabled ? (
                                              <Lock className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                                            ) : downloadingAttachmentId === att.id ? (
                                              <Loader2 className="w-3.5 h-3.5 shrink-0 text-white animate-spin" />
                                            ) : (
                                              <Download className="w-3.5 h-3.5 shrink-0 text-white/80" />
                                            )}
                                          </button>
                                        ) : null
                                      )}

                                    {urlEssayIds.map((essayId) => (
                                      <EssayLinkPreviewCard
                                        key={`url-essay-${msg.id}-${essayId}`}
                                        article={articleLookupMap[essayId]}
                                        isOwnBubble={isOwn}
                                        onOpenArticle={(id, quoteSnippet) =>
                                          onOpenArticle?.(id, quoteSnippet)
                                        }
                                      />
                                    ))}
                                  </div>
                                );
                              })()}

                              {reactionEntries.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  {reactionEntries.map(([emoji, uids]) => {
                                    const reactedByMe = uids.includes(profile.uid);
                                    const shownEmoji = emoji.startsWith("stk:")
                                      ? emoji.slice(4)
                                      : emoji;
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() =>
                                          void handleToggleReaction(msg.id, emoji)
                                        }
                                        className={`px-2 py-0.5 rounded-full border text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                          reactedByMe
                                            ? "bg-white text-black border-white font-semibold"
                                            : "bg-neutral-900 border-neutral-700 text-neutral-200 hover:border-neutral-500"
                                        }`}
                                      >
                                        <span>{shownEmoji}</span>
                                        <span className="tabular-nums">{uids.length}</span>
                                      </button>
                                    );
                                  })}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMsgInfoTarget({ msg, mode: "reactions" })
                                    }
                                    title="View who reacted"
                                    className="px-1.5 py-0.5 rounded-full text-[10px] text-neutral-400 hover:text-white cursor-pointer"
                                  >
                                    Who
                                  </button>
                                </div>
                              )}


                              <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums flex-wrap">
                                {isStarred && activeRoom && (
                                  <select
                                    value={
                                      starredFoldersState.assignments[
                                        `${activeRoom.kind}:${activeRoom.id}:${msg.id}`
                                      ] || "none"
                                    }
                                    onChange={(e) =>
                                      assignStarredFolder(
                                        `${activeRoom.kind}:${activeRoom.id}:${msg.id}`,
                                        e.target.value
                                      )
                                    }
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label="Assign starred message folder"
                                    className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[9px] text-neutral-200 focus:outline-none focus:border-white cursor-pointer"
                                  >
                                    <option value="none">Folder: None</option>
                                    {starredFoldersState.folders.map((folder) => (
                                      <option key={folder} value={folder}>
                                        {folder}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <div className="flex items-center gap-1.5 ml-auto">
                                  {isStarred && (
                                    <Star className="w-2.5 h-2.5 fill-white text-white" />
                                  )}
                                  {msg.edited && (
                                    <span className="italic text-neutral-400">
                                      edited
                                    </span>
                                  )}
                                  <span
                                    className={
                                      isOwn
                                        ? "text-neutral-300"
                                        : "text-neutral-400"
                                    }
                                  >
                                    {msg.createdAtLabel}
                                  </span>
                                  {isOwn &&
                                    discussionSettings.readReceiptsEnabled !== false &&
                                    (isReadByOther ? (
                                      <CheckCheck
                                        className="w-3.5 h-3.5 text-sky-400"
                                        aria-label="Read"
                                      />
                                    ) : isDelivered ? (
                                      <CheckCheck
                                        className="w-3.5 h-3.5 text-neutral-400"
                                        aria-label="Delivered"
                                      />
                                    ) : (
                                      <Check
                                        className="w-3.5 h-3.5 text-neutral-400"
                                        aria-label="Sent"
                                      />
                                    ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                        );
                      })
                    )}

                    <div ref={messagesEndRef} />
                  </div>

                  {showScrollBottom && (
                    <button
                      type="button"
                      onClick={() =>
                        messagesEndRef.current?.scrollIntoView({
                          behavior: "smooth",
                        })
                      }
                      aria-label="Scroll to latest messages"
                      className="absolute right-5 bottom-20 z-10 w-10 h-10 rounded-full bg-neutral-900 border border-neutral-700 text-neutral-200 hover:text-white shadow-lg flex items-center justify-center cursor-pointer"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </button>
                  )}

                  {chatError && (
                    <div
                      role="alert"
                      className="mx-3 mb-1.5 px-3 py-2 text-xs border border-neutral-700 rounded-xl bg-neutral-900 text-neutral-200 flex items-center justify-between gap-2.5 shrink-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertCircle className="w-4 h-4 shrink-0 text-white" />
                        <span className="truncate">{chatError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setChatError(null)}
                        aria-label="Dismiss error"
                        className="p-1 rounded-full text-neutral-400 hover:text-white cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {editingMsgTarget && (
                    <form
                      onSubmit={(ev) => void handleSaveEditedMessage(ev)}
                      className="px-3 sm:px-4 py-2.5 border-t border-neutral-800 bg-neutral-950 space-y-2 shrink-0"
                    >
                      <div className="flex items-center justify-between gap-2 pl-3 pr-2 py-2 rounded-xl bg-neutral-900 border border-neutral-700 border-l-2 border-l-white text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-white inline-flex items-center gap-1.5">
                            <Pencil className="w-3 h-3" />
                            <span>Editing message</span>
                          </p>
                          <p className="text-neutral-400 truncate">
                            {editingMsgTarget.body}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(null);
                            setEditingText("");
                          }}
                          aria-label="Cancel editing"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-end gap-2">
                        <textarea
                          ref={editInputRef}
                          rows={2}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void handleSaveEditedMessage();
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              setEditingMsgId(null);
                              setEditingText("");
                            }
                          }}
                          placeholder="Edit your message..."
                          disabled={savingEdit}
                          className="flex-1 min-w-0 px-3.5 py-2 rounded-2xl bg-neutral-900 border border-neutral-700 focus:border-white text-sm sm:text-[15px] text-white placeholder:text-neutral-500 focus:outline-none resize-none max-h-28"
                        />
                        <button
                          type="submit"
                          disabled={savingEdit || !editingText.trim()}
                          aria-label="Save edited message"
                          title="Save edit"
                          className="w-11 h-11 rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          {savingEdit ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-5 h-5" />
                          )}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Bottom Composer Bar or Blocked Contact / Admins-Only Lock Notice */}
                  {activeHeaderInfo.isDm &&
                  activeHeaderInfo.subjectUid &&
                  blockedUids.includes(activeHeaderInfo.subjectUid) &&
                  !editingMsgTarget ? (
                    <div className="px-4 py-3.5 border-t border-neutral-800 bg-neutral-950 flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleUnblockUserDirect(
                            activeHeaderInfo.subjectUid!,
                            activeHeaderInfo.title
                          )
                        }
                        className="px-4 py-2 rounded-full border border-neutral-700 bg-neutral-900 hover:border-white text-xs text-neutral-200 hover:text-white inline-flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Ban className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          You blocked <strong className="text-white">{activeHeaderInfo.title}</strong>. Tap to unblock.
                        </span>
                      </button>
                    </div>
                  ) : !canCurrentUserSend && !editingMsgTarget ? (
                    <div className="px-4 py-3.5 border-t border-neutral-800 bg-neutral-950 flex items-center justify-center gap-2.5 text-xs text-neutral-400 shrink-0">
                      <Lock className="w-4 h-4 text-neutral-300 shrink-0" />
                      <span>
                        Only <strong className="text-white font-semibold">Group Admins</strong> and{" "}
                        <strong className="text-white font-semibold">Founders</strong> can send
                        messages in this conversation.
                      </span>
                    </div>
                  ) : (
                  <form
                    onSubmit={handleSendReply}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={handleDropAttachment}
                    className={`${
                      editingMsgTarget ? "hidden" : "block"
                    } px-2.5 sm:px-4 py-2.5 border-t border-neutral-800 space-y-2 shrink-0 transition-colors ${
                      isDraggingFile ? "bg-neutral-900" : "bg-neutral-950"
                    }`}
                  >
                    <input
                      ref={fileUploadInputRef}
                      type="file"
                      multiple
                      accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md,.csv,.ppt,.pptx,.xls,.xlsx,.rtf,.zip"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />

                    {replyingTo && (
                      <div className="flex items-center justify-between gap-2 pl-3 pr-2 py-2 rounded-xl bg-neutral-900 border border-neutral-700 border-l-2 border-l-white text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">
                            Replying to{" "}
                            {memberMap[replyingTo.senderUid]?.displayName ||
                              replyingTo.senderName}
                          </p>
                          <p className="text-neutral-400 truncate">
                            {replyingTo.body ||
                              replyingTo.attachments?.[0]?.name ||
                              "Attachment"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingTo(null)}
                          aria-label="Cancel reply"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {(() => {
                      const detectedIds = replyText.trim()
                        ? extractEssayLinkIds(replyText).filter(
                            (id) =>
                              Boolean(articleLookupMap[id]) &&
                              !dismissedPreviewIds.includes(id)
                          )
                        : [];
                      if (detectedIds.length === 0) return null;
                      return (
                        <div className="space-y-1.5">
                          {detectedIds.slice(0, 2).map((essayId) => (
                            <EssayLinkPreviewCard
                              key={`composer-preview-${essayId}`}
                              article={articleLookupMap[essayId]}
                              compact
                              onOpenArticle={(id, quote) =>
                                onOpenArticle?.(id, quote)
                              }
                              onDismiss={() =>
                                setDismissedPreviewIds((prev) =>
                                  prev.includes(essayId) ? prev : [...prev, essayId]
                                )
                              }
                            />
                          ))}
                        </div>
                      );
                    })()}

                    {pendingAttachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {pendingAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="relative flex items-center gap-2 pr-8 pl-2.5 py-1.5 rounded-xl border border-neutral-700 hover:border-white/60 bg-neutral-900 text-xs max-w-[235px] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (att.kind === "image" || att.kind === "video" || att.kind === "file") {
                                  setMediaEditorState({
                                    open: true,
                                    editingAttachment: att,
                                    initialCaption: replyText,
                                  });
                                }
                              }}
                              title={
                                att.kind === "audio"
                                  ? "Voice note"
                                  : "Tap to edit or set View-Once"
                              }
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              {att.kind === "image" ? (
                                <img
                                  src={att.url}
                                  alt={att.name}
                                  className="w-8 h-8 rounded-md object-cover shrink-0"
                                />
                              ) : att.kind === "audio" ? (
                                <AudioLines className="w-4 h-4 shrink-0 text-white" />
                              ) : att.kind === "video" ? (
                                <Film className="w-4 h-4 shrink-0 text-white" />
                              ) : (
                                <FileText className="w-4 h-4 shrink-0 text-white" />
                              )}
                              <div className="min-w-0">
                                <p className="truncate font-medium text-white text-[11px] flex items-center gap-1">
                                  <span className="truncate">
                                    {att.kind === "audio"
                                      ? `Voice note (${Math.floor((att.durationSec || 0) / 60)}:${String((att.durationSec || 0) % 60).padStart(2, "0")})`
                                      : att.name}
                                  </span>
                                  {att.viewOnce && (
                                    <span className="px-1 rounded-full bg-white text-black text-[9px] font-bold shrink-0">
                                      1
                                    </span>
                                  )}
                                </p>
                                <p className="text-[10px] font-mono tabular-nums text-neutral-400">
                                  {formatFileSize(att.size)} · Edit
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAttachments((prev) =>
                                  prev.filter((item) => item.id !== att.id)
                                )
                              }
                              aria-label={`Remove ${att.name}`}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-neutral-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {uploadingFiles && (
                      <div className="text-xs text-neutral-300 inline-flex items-center gap-2 px-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                        <span>Uploading media/file attachment...</span>
                      </div>
                    )}

                    {voiceState === "review" && voiceReviewDraft ? (
                      /* WhatsApp-Style Pre-Send Voice Note Review, Trim & View-Once Panel */
                      <div className="rounded-3xl bg-neutral-900 border border-neutral-800 px-3.5 py-3 space-y-3">
                        <audio
                          ref={voiceReviewAudioRef}
                          src={voiceReviewDraft.objectUrl}
                          preload="metadata"
                          playsInline
                          className="hidden"
                          onLoadedMetadata={(e) => {
                            const dur = e.currentTarget.duration;
                            if (Number.isFinite(dur) && dur > 0.2) {
                              const cleanDur = Math.max(1, Math.round(dur));
                              setVoiceReviewDraft((prev) => {
                                if (!prev) return null;
                                const wasUntrimmed = prev.trimEndSec === prev.durationSec;
                                return {
                                  ...prev,
                                  durationSec: cleanDur,
                                  trimEndSec: wasUntrimmed
                                    ? cleanDur
                                    : Math.min(prev.trimEndSec, cleanDur),
                                };
                              });
                            }
                          }}
                          onTimeUpdate={(e) => {
                            const audio = e.currentTarget;
                            setVoiceReviewCurrentSec(audio.currentTime || 0);
                            if (
                              voiceReviewDraft.trimEndSec > 0 &&
                              audio.currentTime >= voiceReviewDraft.trimEndSec
                            ) {
                              audio.pause();
                              try {
                                audio.currentTime = voiceReviewDraft.trimStartSec;
                              } catch {
                                // ignore
                              }
                              setVoiceReviewPlaying(false);
                            }
                          }}
                          onEnded={() => {
                            setVoiceReviewPlaying(false);
                            setVoiceReviewCurrentSec(voiceReviewDraft.trimStartSec);
                            if (voiceReviewAudioRef.current) {
                              try {
                                voiceReviewAudioRef.current.currentTime =
                                  voiceReviewDraft.trimStartSec;
                              } catch {
                                // ignore
                              }
                            }
                          }}
                          onPause={() => setVoiceReviewPlaying(false)}
                          onPlay={() => setVoiceReviewPlaying(true)}
                          onError={() => {
                            setVoiceReviewPlaying(false);
                          }}
                        />

                        {/* Row 1: Duration + Scrubbable Waveform + Scissors Trim + View-Once (1) Toggle */}
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-semibold text-white tabular-nums w-10 shrink-0">
                            {`${Math.floor((voiceReviewPlaying ? voiceReviewCurrentSec : voiceReviewDraft.durationSec) / 60)}:${String(Math.floor(voiceReviewPlaying ? voiceReviewCurrentSec : voiceReviewDraft.durationSec) % 60).padStart(2, "0")}`}
                          </span>

                          <div className="flex-1 h-8 flex items-center gap-[3px] min-w-[70px]">
                            {voiceReviewDraft.waveform.map((val, idx) => {
                              const pct =
                                (idx + 0.5) / voiceReviewDraft.waveform.length;
                              const barTime = pct * voiceReviewDraft.durationSec;
                              const active = barTime <= voiceReviewCurrentSec;
                              const insideTrim =
                                barTime >= voiceReviewDraft.trimStartSec &&
                                barTime <= voiceReviewDraft.trimEndSec;
                              return (
                                <button
                                  key={`review-bar-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    const audio = voiceReviewAudioRef.current;
                                    setVoiceReviewCurrentSec(barTime);
                                    if (audio && audio.readyState >= 1) {
                                      try {
                                        audio.currentTime = barTime;
                                      } catch {
                                        // ignore seek failure on unready buffer
                                      }
                                    }
                                  }}
                                  className="flex-1 h-full flex items-center justify-center cursor-pointer"
                                >
                                  <span
                                    className={`w-full rounded-full transition-colors ${
                                      active
                                        ? "bg-white"
                                        : insideTrim
                                          ? "bg-neutral-500"
                                          : "bg-neutral-800"
                                    }`}
                                    style={{
                                      height: `${Math.max(18, Math.min(100, val))}%`,
                                    }}
                                  />
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => setVoiceTrimOpen((v) => !v)}
                            title="Trim voice note"
                            aria-label="Trim voice note"
                            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                              voiceTrimOpen
                                ? "bg-white text-black"
                                : "text-neutral-300 hover:text-white hover:bg-neutral-800"
                            }`}
                          >
                            <Scissors className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setVoiceReviewDraft((prev) =>
                                prev ? { ...prev, viewOnce: !prev.viewOnce } : prev
                              )
                            }
                            aria-pressed={voiceReviewDraft.viewOnce}
                            aria-label={
                              voiceReviewDraft.viewOnce
                                ? "Disable view once voice note"
                                : "Set voice note to view once"
                            }
                            title={
                              voiceReviewDraft.viewOnce
                                ? "View once enabled"
                                : "View once (1)"
                            }
                            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-all ${
                              voiceReviewDraft.viewOnce
                                ? "bg-white text-black font-bold ring-2 ring-white/40"
                                : "border border-dashed border-neutral-500 text-neutral-200 hover:border-white"
                            }`}
                          >
                            <span className="text-xs font-mono font-bold leading-none">
                              1
                            </span>
                          </button>
                        </div>

                        {voiceTrimOpen && (
                          <div className="p-2.5 rounded-2xl bg-black/70 border border-neutral-800 space-y-2 text-xs">
                            <div className="flex items-center justify-between text-[11px] text-neutral-300 font-mono">
                              <span>Start: {voiceReviewDraft.trimStartSec.toFixed(1)}s</span>
                              <span>End: {voiceReviewDraft.trimEndSec.toFixed(1)}s</span>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <input
                                type="range"
                                min={0}
                                max={Math.max(0.5, voiceReviewDraft.durationSec - 0.5)}
                                step={0.5}
                                value={voiceReviewDraft.trimStartSec}
                                onChange={(e) => {
                                  const nextStart = parseFloat(e.target.value);
                                  setVoiceReviewDraft((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          trimStartSec: Math.min(
                                            nextStart,
                                            Math.max(0, prev.trimEndSec - 0.5)
                                          ),
                                        }
                                      : prev
                                  );
                                }}
                                className="accent-white"
                              />
                              <input
                                type="range"
                                min={0.5}
                                max={Math.max(1, voiceReviewDraft.durationSec)}
                                step={0.5}
                                value={voiceReviewDraft.trimEndSec}
                                onChange={(e) => {
                                  const nextEnd = parseFloat(e.target.value);
                                  setVoiceReviewDraft((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          trimEndSec: Math.max(
                                            nextEnd,
                                            prev.trimStartSec + 0.5
                                          ),
                                        }
                                      : prev
                                  );
                                }}
                                className="accent-white"
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={voiceTrimming}
                                onClick={() => void handleApplyVoiceTrim()}
                                className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
                              >
                                {voiceTrimming ? "Trimming..." : "Apply Trim"}
                              </button>
                            </div>
                          </div>
                        )}

                        {voiceReviewDraft.viewOnce && (
                          <p className="text-[11px] text-neutral-300 text-center">
                            Voice note set to view once — recipient can listen 1 time.
                          </p>
                        )}

                        {/* Row 2: Discard Trash · Centered Play/Pause Pill · Circular Send */}
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={discardVoiceReviewDraft}
                            aria-label="Discard voice note"
                            className="w-10 h-10 rounded-full bg-red-500/15 text-red-400 hover:bg-red-500/25 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={togglePlayVoiceReview}
                            className="flex-1 max-w-[200px] h-10 px-5 rounded-full bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                          >
                            {voiceReviewPlaying ? (
                              <>
                                <Pause className="w-4 h-4 fill-current" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-4 h-4 fill-current" />
                                <span>Play</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void uploadAndDispatchVoiceBlob({
                                blob: voiceReviewDraft.blob,
                                mimeType: voiceReviewDraft.mimeType,
                                durationSec: voiceReviewDraft.durationSec,
                                waveform: voiceReviewDraft.waveform,
                                viewOnce: voiceReviewDraft.viewOnce,
                                mode: "send",
                              })
                            }
                            aria-label="Send voice note"
                            className="w-10 h-10 rounded-full bg-white text-black hover:bg-neutral-200 flex items-center justify-center cursor-pointer shrink-0 transition-transform active:scale-95"
                          >
                            <Send className="w-4 h-4 ml-0.5" />
                          </button>
                        </div>
                      </div>
                    ) : voiceState !== "idle" ? (
                      <div className="rounded-full bg-neutral-900 border border-neutral-800 px-2.5 py-1.5 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => finishVoiceNote("cancel")}
                          disabled={voiceState === "uploading"}
                          aria-label="Discard voice note"
                          title="Discard voice note"
                          className="w-9 h-9 rounded-full bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              voiceState === "recording"
                                ? "bg-red-500"
                                : voiceState === "paused"
                                  ? "bg-amber-400"
                                  : "bg-white"
                            }`}
                          />
                          <span className="font-mono text-xs font-semibold text-white tabular-nums">
                            {voiceState === "starting"
                              ? "Mic…"
                              : `${Math.floor(voiceSeconds / 60)}:${String(voiceSeconds % 60).padStart(2, "0")}`}
                          </span>
                        </div>

                        <div
                          className="flex-1 h-7 flex items-center gap-[3px] min-w-[60px] overflow-hidden"
                          aria-hidden="true"
                        >
                          {liveBars.map((val, idx) => (
                            <span
                              key={`live-bar-${idx}`}
                              className="flex-1 rounded-full bg-white transition-all duration-100"
                              style={{
                                height: `${Math.max(16, Math.min(100, val))}%`,
                              }}
                            />
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {voiceState !== "uploading" && voiceState !== "starting" && (
                            <>
                              <button
                                type="button"
                                onClick={togglePauseVoiceNote}
                                aria-label={
                                  voiceState === "paused"
                                    ? "Resume recording"
                                    : "Pause recording"
                                }
                                title={voiceState === "paused" ? "Resume" : "Pause"}
                                className="w-9 h-9 rounded-full bg-neutral-800 text-white inline-flex items-center justify-center cursor-pointer"
                              >
                                {voiceState === "paused" ? (
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                ) : (
                                  <Pause className="w-4 h-4 fill-current" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => finishVoiceNote("review")}
                                aria-label="Review, trim, or set view-once before sending"
                                title="Review & Edit before sending"
                                className="w-9 h-9 rounded-full bg-neutral-800 text-white hover:bg-neutral-700 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Square className="w-3.5 h-3.5 fill-current" />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => finishVoiceNote("send")}
                            disabled={
                              voiceState === "uploading" || voiceState === "starting"
                            }
                            aria-label="Send voice note"
                            title="Send voice note"
                            className="w-10 h-10 rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            {voiceState === "uploading" || voiceState === "starting" ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Send className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {stickerDrawerOpen && (
                          <div className="rounded-2xl bg-neutral-900 border border-neutral-800 p-3 space-y-2.5 shadow-xl">
                            <input
                              ref={customStickerInputRef}
                              type="file"
                              multiple
                              accept="image/*,.webp,.png,.jpg,.jpeg,.gif,.wastickers"
                              className="hidden"
                              onChange={(e) => {
                                if (e.target.files?.length) {
                                  void handleUploadCustomStickers(e.target.files);
                                }
                                e.target.value = "";
                              }}
                            />

                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setActiveStickerTab("all")}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                    activeStickerTab === "all"
                                      ? "bg-white text-black font-semibold"
                                      : "bg-neutral-800 text-neutral-300 hover:text-white"
                                  }`}
                                >
                                  All
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveStickerTab("mine")}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                                    activeStickerTab === "mine"
                                      ? "bg-white text-black font-semibold"
                                      : "bg-neutral-800 text-neutral-300 hover:text-white"
                                  }`}
                                >
                                  My Stickers ({customStickers.length})
                                </button>
                                {STICKER_PACKS.map((pack) => (
                                  <button
                                    key={pack.id}
                                    type="button"
                                    onClick={() => setActiveStickerTab(pack.id)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                      activeStickerTab === pack.id
                                        ? "bg-white text-black font-semibold"
                                        : "bg-neutral-800 text-neutral-300 hover:text-white"
                                    }`}
                                  >
                                    {pack.label}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => customStickerInputRef.current?.click()}
                                  disabled={uploadingCustomSticker}
                                  title="Upload WhatsApp stickers (.webp, .wastickers, PNG, GIF)"
                                  className="px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {uploadingCustomSticker ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Plus className="w-3 h-3" />
                                  )}
                                  <span>Add Image</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCustomEmojiCreatorOpen((v) => !v)}
                                  title="Create custom emoji or badge sticker"
                                  className="px-2 py-1 rounded-full border border-neutral-700 text-neutral-200 hover:border-white text-[11px] cursor-pointer whitespace-nowrap"
                                >
                                  + Text
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setStickerDrawerOpen(false)}
                                  aria-label="Close sticker drawer"
                                  className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {customEmojiCreatorOpen && (
                              <form
                                onSubmit={handleSaveCustomEmojiSticker}
                                className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-black border border-neutral-800"
                              >
                                <input
                                  type="text"
                                  value={customStickerEmojiInput}
                                  onChange={(e) => setCustomStickerEmojiInput(e.target.value)}
                                  placeholder="Emoji or short badge (e.g. ⚖️ or OBJECTION!)"
                                  maxLength={12}
                                  className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                                />
                                <input
                                  type="text"
                                  value={customStickerNameInput}
                                  onChange={(e) => setCustomStickerNameInput(e.target.value)}
                                  placeholder="Label"
                                  maxLength={24}
                                  className="w-28 px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                                />
                                <button
                                  type="submit"
                                  disabled={!customStickerEmojiInput.trim()}
                                  className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
                                >
                                  Save
                                </button>
                              </form>
                            )}

                            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-52 overflow-y-auto pr-1">
                              {(activeStickerTab === "all" || activeStickerTab === "mine") &&
                                customStickers.map((stk) => (
                                  <div
                                    key={stk.id}
                                    className="relative group flex flex-col items-center justify-center gap-1 p-2 rounded-xl bg-neutral-950/90 hover:bg-neutral-800 border border-neutral-700 hover:border-white transition-all"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleSendSticker(
                                          stk.url,
                                          stk.name,
                                          stk.mimeType,
                                          stk.size || 0
                                        )
                                      }
                                      title={`Send ${stk.name}`}
                                      className="w-full flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95"
                                    >
                                      {stk.kind === "image" ? (
                                        <ResolvedDiscussionImage
                                          att={{
                                            id: stk.id,
                                            name: stk.name,
                                            mimeType: stk.mimeType,
                                            size: stk.size || 0,
                                            kind: "sticker",
                                            url: stk.url,
                                          }}
                                          fallbackUrl={stk.fallbackDataUrl}
                                          className="w-12 h-12 object-contain"
                                        />
                                      ) : (
                                        <span className="text-2xl leading-none font-bold text-white break-all text-center">
                                          {stk.url}
                                        </span>
                                      )}
                                      <span className="text-[10px] text-neutral-300 truncate w-full text-center">
                                        {stk.name}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteCustomSticker(stk.id, e)}
                                      aria-label={`Remove ${stk.name}`}
                                      title="Delete custom sticker"
                                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white hover:border-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                ))}

                              {activeStickerTab === "mine" && customStickers.length === 0 && (
                                <button
                                  type="button"
                                  onClick={() => customStickerInputRef.current?.click()}
                                  className="col-span-4 sm:col-span-6 py-6 rounded-xl border border-dashed border-neutral-700 hover:border-white text-center space-y-1.5 cursor-pointer transition-colors"
                                >
                                  <Upload className="w-5 h-5 text-neutral-300 mx-auto" />
                                  <p className="text-xs font-medium text-white">
                                    Tap to upload WhatsApp or custom image stickers
                                  </p>
                                  <p className="text-[11px] text-neutral-400">
                                    Supports .webp, .wastickers packs, PNG, JPG, animated GIF — or send right from your phone keyboard!
                                  </p>
                                </button>
                              )}

                              {activeStickerTab !== "mine" &&
                                STICKER_PACKS.filter(
                                  (p) =>
                                    activeStickerTab === "all" ||
                                    p.id === activeStickerTab
                                )
                                  .flatMap((p) => p.stickers)
                                  .map((stk) => (
                                    <button
                                      key={`${stk.name}-${stk.emoji}`}
                                      type="button"
                                      onClick={() =>
                                        void handleSendSticker(stk.emoji, stk.name)
                                      }
                                      title={stk.name}
                                      className="flex flex-col items-center justify-center gap-1 p-2 rounded-xl bg-neutral-950/70 hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-600 cursor-pointer transition-transform active:scale-95"
                                    >
                                      <span className="text-3xl leading-none">
                                        {stk.emoji}
                                      </span>
                                      <span className="text-[10px] text-neutral-300 truncate w-full text-center">
                                        {stk.name}
                                      </span>
                                    </button>
                                  ))}
                            </div>
                          </div>
                        )}

                        {/* Slash Commands (/essay, /case, /statute) Autocomplete Bar */}
                        {slashCommandSuggestions.length > 0 && (
                          <div className="mb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {slashCommandSuggestions.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (item.kind === "command") {
                                    const next = replyText.replace(
                                      /(?:^|\s)\/[a-zA-Z]*$/,
                                      (m) =>
                                        m.startsWith(" ")
                                          ? ` ${item.insertText}`
                                          : item.insertText
                                    );
                                    setReplyText(next);
                                    if (replyComposerRef.current) {
                                      replyComposerRef.current.innerText = next;
                                    }
                                  } else if (item.kind === "essay" && item.article) {
                                    const essayAtt = buildEssayAttachment(item.article);
                                    setPendingAttachments((prev) =>
                                      prev.some(
                                        (a) =>
                                          a.essayMeta?.articleId === item.article?.id
                                      )
                                        ? prev
                                        : [...prev, essayAtt].slice(0, 4)
                                    );
                                    const next = replyText
                                      .replace(/(?:^|\s)\/essay(?:\s+.*)?$/i, "")
                                      .trimStart();
                                    setReplyText(next);
                                    if (replyComposerRef.current) {
                                      replyComposerRef.current.innerText = next;
                                    }
                                  } else {
                                    const next = replyText.replace(
                                      /(?:^|\s)\/(?:case|statute)(?:\s+.*)?$/i,
                                      (m) =>
                                        m.startsWith(" ")
                                          ? ` ${item.insertText} `
                                          : `${item.insertText} `
                                    );
                                    setReplyText(next);
                                    if (replyComposerRef.current) {
                                      replyComposerRef.current.innerText = next;
                                    }
                                  }
                                  replyComposerRef.current?.focus();
                                }}
                                className="px-2.5 py-1 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-white text-left shrink-0 cursor-pointer max-w-[240px]"
                              >
                                <p className="text-[11px] font-semibold text-white truncate">
                                  {item.label}
                                </p>
                                <p className="text-[10px] text-neutral-400 truncate">
                                  {item.sublabel}
                                </p>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Public Topic Debate Stance Selector */}
                        {activeRoom.kind === "public" && (
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                              <span className="text-[10px] font-mono uppercase text-neutral-500 shrink-0">
                                Stance:
                              </span>
                              {(
                                [
                                  { id: "perspective" as const, label: "Perspective" },
                                  { id: "counterpoint" as const, label: "Counterpoint" },
                                  { id: "question" as const, label: "Question" },
                                ] as const
                              ).map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    setComposerStance((cur) =>
                                      cur === st.id ? null : st.id
                                    )
                                  }
                                  className={`px-2.5 py-0.5 rounded-full border text-[10px] font-medium cursor-pointer transition-colors shrink-0 ${
                                    composerStance === st.id
                                      ? "bg-white text-black border-white font-semibold"
                                      : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-600"
                                  }`}
                                >
                                  {st.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* @Mention & @everyone Autocomplete Bar */}
                        {(() => {
                          const mentionMatch = replyText.match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
                          if (!mentionMatch || activeHeaderInfo?.isDm) return null;
                          const q = mentionMatch[1].toLowerCase();
                          const pool: Array<{ handle: string; label: string }> = [
                            { handle: "everyone", label: "Everyone in this room" },
                            ...(activePrivateChat?.participants ?? memberDirectory.slice(0, 20))
                              .filter((p) => p.uid !== profile.uid)
                              .map((p) => ({
                                handle: p.displayName.replace(/\s+/g, ""),
                                label: p.displayName,
                              })),
                          ].filter(
                            (m) =>
                              !q ||
                              m.handle.toLowerCase().includes(q) ||
                              m.label.toLowerCase().includes(q)
                          );
                          if (pool.length === 0) return null;
                          return (
                            <div className="mb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                              {pool.slice(0, 8).map((item) => (
                                <button
                                  key={`m-${item.handle}`}
                                  type="button"
                                  onClick={() => {
                                    const replaced = replyText.replace(
                                      /@([a-zA-Z0-9_.-]*)$/,
                                      `@${item.handle} `
                                    );
                                    setReplyText(replaced);
                                    replyComposerRef.current?.focus();
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-700 hover:border-white text-[11px] text-white shrink-0 cursor-pointer"
                                >
                                  <span className="font-semibold">@{item.handle}</span>
                                  {item.label !== item.handle && (
                                    <span className="text-neutral-400 ml-1">· {item.label}</span>
                                  )}
                                </button>
                              ))}
                            </div>
                          );
                        })()}

                        <div className="flex items-end gap-2 relative">
                          {composerPlusOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setComposerPlusOpen(false)}
                                aria-hidden="true"
                              />
                              <div className="absolute right-14 bottom-14 z-30 w-48 rounded-2xl bg-neutral-900 border border-neutral-700 shadow-2xl py-1.5 text-xs text-white">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerPlusOpen(false);
                                    setPollCreatorOpen(true);
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                                >
                                  <BarChart3 className="w-3.5 h-3.5 text-neutral-300" />
                                  <span>Create Poll</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerPlusOpen(false);
                                    setContactPickerOpen(true);
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5 text-neutral-300" />
                                  <span>Share Contact</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerPlusOpen(false);
                                    setScheduledMsgModalOpen(true);
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                                >
                                  <CalendarClock className="w-3.5 h-3.5 text-neutral-300" />
                                  <span>Schedule Message</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerPlusOpen(false);
                                    setScheduleCallInitialRoomKey(
                                      `${activeRoom.kind}:${activeRoom.id}`
                                    );
                                    setScheduleCallModalOpen(true);
                                  }}
                                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                                >
                                  <Calendar className="w-3.5 h-3.5 text-neutral-300" />
                                  <span>Schedule Call</span>
                                </button>
                              </div>
                            </>
                          )}
                          <label htmlFor="discussion-reply-input" className="sr-only">
                            Message
                          </label>
                          <div className="flex-1 min-w-0 rounded-3xl bg-neutral-900 border border-neutral-800 focus-within:border-neutral-600 px-2 py-1 flex items-end gap-1">
                            <button
                              type="button"
                              onClick={() => setStickerDrawerOpen((o) => !o)}
                              aria-label="Open stickers"
                              aria-expanded={stickerDrawerOpen}
                              title="Stickers (Built-in & WhatsApp)"
                              className={`w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                                stickerDrawerOpen
                                  ? "bg-white text-black"
                                  : "text-neutral-300 hover:text-white hover:bg-neutral-800"
                              }`}
                            >
                              <Smile className="w-5 h-5" />
                            </button>

                            <div className="relative flex-1 min-w-0">
                              {!replyText && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute left-1 top-1.5 text-sm sm:text-[15px] text-neutral-500 select-none"
                                >
                                  Message
                                </span>
                              )}
                              <div
                                ref={replyComposerRef}
                                id="discussion-reply-input"
                                role="textbox"
                                aria-multiline="true"
                                aria-label="Message or insert keyboard sticker"
                                contentEditable={!sendingReply}
                                suppressContentEditableWarning
                                enterKeyHint={discussionSettings.enterToSend ? "send" : "enter"}
                                onBeforeInput={(e) => {
                                  const nativeEv = e.nativeEvent as unknown as {
                                    dataTransfer?: DataTransfer | null;
                                  };
                                  const dt = nativeEv?.dataTransfer;
                                  if (dt?.files && dt.files.length > 0) {
                                    e.preventDefault();
                                    void handleKeyboardInsertedFiles(Array.from(dt.files));
                                  }
                                }}
                                onPaste={(e) => {
                                  const clipFiles: File[] = [];
                                  if (e.clipboardData?.files?.length) {
                                    clipFiles.push(...Array.from(e.clipboardData.files));
                                  } else if (e.clipboardData?.items?.length) {
                                    for (const item of Array.from(e.clipboardData.items)) {
                                      if (item.kind === "file") {
                                        const f = item.getAsFile();
                                        if (f) clipFiles.push(f);
                                      }
                                    }
                                  }
                                  if (clipFiles.length > 0) {
                                    e.preventDefault();
                                    void handleKeyboardInsertedFiles(clipFiles);
                                    return;
                                  }
                                  const html = e.clipboardData?.getData("text/html") || "";
                                  if (html.includes("<img")) {
                                    window.setTimeout(() => {
                                      if (replyComposerRef.current) {
                                        void extractAndConsumeEmbeddedComposerImages(
                                          replyComposerRef.current
                                        );
                                      }
                                    }, 0);
                                    return;
                                  }
                                  const plain = e.clipboardData?.getData("text/plain");
                                  if (typeof plain === "string") {
                                    e.preventDefault();
                                    document.execCommand("insertText", false, plain);
                                  }
                                }}
                                onInput={(e) => {
                                  const el = e.currentTarget;
                                  if (el.querySelector("img")) {
                                    void extractAndConsumeEmbeddedComposerImages(el);
                                    return;
                                  }
                                  const clean = (el.innerText || "")
                                    .replace(/\u00a0/g, " ")
                                    .replace(/\n$/, "");
                                  if (!clean && el.innerHTML !== "") {
                                    el.innerHTML = "";
                                  }
                                  setReplyText(clean);
                                }}
                                onKeyDown={(e) => {
                                  if (
                                    discussionSettings.enterToSend &&
                                    e.key === "Enter" &&
                                    !e.shiftKey
                                  ) {
                                    e.preventDefault();
                                    void handleSendReply(e);
                                  }
                                }}
                                className="w-full min-h-[34px] max-h-32 py-1.5 px-1 text-sm sm:text-[15px] bg-transparent border-0 text-white focus:outline-none overflow-y-auto whitespace-pre-wrap break-words"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => setComposerPlusOpen((o) => !o)}
                              aria-label="Poll, contact, or schedule send"
                              title="Poll, contact, or schedule send"
                              className={`w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                                composerPlusOpen
                                  ? "bg-white text-black"
                                  : "text-neutral-300 hover:text-white hover:bg-neutral-800"
                              }`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => fileUploadInputRef.current?.click()}
                              disabled={
                                sendingReply ||
                                uploadingFiles ||
                                pendingAttachments.length >= 4
                              }
                              aria-label="Attach picture, video, audio, or document"
                              title="Attach picture, video, or file"
                              className="w-9 h-9 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 inline-flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0 transition-colors"
                            >
                              <Paperclip className="w-4 h-4" />
                            </button>
                          </div>

                          {canSendComposer ? (
                            <button
                              type="submit"
                              disabled={sendingReply || uploadingFiles}
                              aria-label="Send message"
                              title="Send"
                              className="w-11 h-11 rounded-full bg-white text-black hover:bg-neutral-200 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer shrink-0 transition-transform active:scale-95"
                            >
                              {sendingReply ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Send className="w-5 h-5 ml-0.5" />
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void startVoiceNoteRecording()}
                              disabled={sendingReply || uploadingFiles}
                              aria-label="Record voice note"
                              title="Record voice note"
                              className="w-11 h-11 rounded-full bg-white text-black hover:bg-neutral-200 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer shrink-0 transition-transform active:scale-95"
                            >
                              <Mic className="w-5 h-5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </form>
                  )}
                </>
              )}
            </section>
          </div>
        </main>
      )}

      {/* Start New Private Chat / Group Modal (No Topic Needed) */}
      {newPrivateOpen && profile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="private-chat-modal-title"
        >
          <div className="w-full max-w-lg bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <h2
                  id="private-chat-modal-title"
                  className="font-display text-lg font-semibold text-white"
                >
                  New Private Discussion
                </h2>
                <p className="text-[11px] text-neutral-400">
                  No topic needed — message 1 peer directly or select 2+ peers for
                  a private group.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewPrivateOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreatePrivateGroup}
              className="flex-1 flex flex-col min-h-0 p-4 space-y-3"
            >
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={peerSearch}
                  onChange={(e) => setPeerSearch(e.target.value)}
                  placeholder="Search readers, members, or founders..."
                  className="w-full pl-9 pr-3 min-h-[40px] text-xs sm:text-sm bg-neutral-900 border border-neutral-800 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              {selectedPeers.length > 0 && (
                <div className="space-y-2 p-2.5 rounded-xl bg-neutral-900 border border-neutral-800">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedPeers.map((peer) => (
                      <span
                        key={peer.uid}
                        className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full bg-white text-black text-xs font-medium"
                      >
                        <MemberAvatar
                          name={peer.displayName}
                          avatarUrl={peer.avatarUrl}
                          size="xs"
                        />
                        <span>{peer.displayName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPeers((prev) =>
                              prev.filter((p) => p.uid !== peer.uid)
                            )
                          }
                          aria-label={`Remove ${peer.displayName}`}
                          className="hover:opacity-70 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  {selectedPeers.length > 1 && (
                    <input
                      type="text"
                      value={groupTitle}
                      onChange={(e) => setGroupTitle(e.target.value)}
                      maxLength={120}
                      placeholder="Group name (optional — no topic required)..."
                      className="w-full px-3 min-h-[36px] text-xs bg-black border border-neutral-700 rounded-lg text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                    />
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto divide-y divide-neutral-800 border border-neutral-800 rounded-xl bg-black">
                {availablePeers.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-1">
                    <Users className="w-5 h-5 mx-auto text-neutral-500" />
                    <p className="text-xs font-medium text-neutral-300">
                      {memberDirectory.length <= 1
                        ? "No other members signed up yet."
                        : "No matching peers found."}
                    </p>
                  </div>
                ) : (
                  availablePeers.map((peer) => {
                    const checked = selectedPeers.some((p) => p.uid === peer.uid);
                    const isOnline = isUserCurrentlyOnline(
                      peer.isOnline,
                      peer.lastSeenAtMs,
                      presenceNowTick
                    );
                    const presenceLabel = formatLastSeenLabel(
                      peer.isOnline,
                      peer.lastSeenAtMs,
                      presenceNowTick
                    );
                    return (
                      <div
                        key={peer.uid}
                        className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-900/70 transition-colors"
                      >
                        <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedPeers((prev) =>
                                  prev.length >= 19 ? prev : [...prev, peer]
                                );
                              } else {
                                setSelectedPeers((prev) =>
                                  prev.filter((p) => p.uid !== peer.uid)
                                );
                              }
                            }}
                            className="accent-white w-4 h-4 rounded shrink-0 cursor-pointer"
                          />
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                openMemberProfile({
                                  uid: peer.uid,
                                  displayName: peer.displayName,
                                  track: peer.lawLevel,
                                  country: peer.country,
                                  role: peer.role,
                                  avatarUrl: peer.avatarUrl,
                                });
                              }}
                              title={`View ${peer.displayName}'s info`}
                              className="rounded-full cursor-pointer hover:opacity-85 block"
                            >
                              <MemberAvatar
                                name={peer.displayName}
                                avatarUrl={peer.avatarUrl}
                                size="md"
                              />
                            </button>
                            {isOnline && (
                              <span
                                title="Online now"
                                className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-white border-2 border-black pointer-events-none"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-medium text-white truncate">
                                {peer.displayName}
                              </p>
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-300 shrink-0">
                                {peer.role}
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-400 truncate">
                              <span
                                className={
                                  isOnline
                                    ? "text-white font-medium"
                                    : "text-neutral-400"
                                }
                              >
                                {presenceLabel}
                              </span>{" "}
                              · {peer.lawLevel} · {peer.country}
                            </p>
                          </div>
                        </label>

                        <button
                          type="button"
                          disabled={startingPrivateChat}
                          onClick={() =>
                            void handleOpenDirectChatWithUser({
                              uid: peer.uid,
                              displayName: peer.displayName,
                              track: peer.lawLevel,
                              country: peer.country,
                              avatarUrl: peer.avatarUrl,
                            })
                          }
                          className="px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-700 hover:bg-white hover:text-black hover:border-white text-white text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
                        >
                          Message
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {privateModalError && (
                <p
                  role="alert"
                  className="text-xs text-white border border-neutral-700 bg-neutral-900 rounded-xl px-3 py-2"
                >
                  {privateModalError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNewPrivateOpen(false)}
                  className="px-4 min-h-[38px] text-xs font-medium text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={startingPrivateChat || selectedPeers.length === 0}
                  className="px-4 min-h-[38px] text-xs font-semibold rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {startingPrivateChat && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {selectedPeers.length > 1
                      ? `Create Group (${selectedPeers.length + 1})`
                      : "Start Private Chat"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Exclusive Members & Founders Chamber Group Modal */}
      {newChamberOpen && canAccessChamber && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chamber-modal-title"
        >
          <div className="w-full max-w-lg bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <h2
                  id="chamber-modal-title"
                  className="font-display text-xl font-semibold text-white inline-flex items-center gap-2"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>New Chamber Group</span>
                </h2>
                <p className="text-[11px] text-neutral-400">
                  Shared privately among verified Members &amp; Founders only. Never
                  visible to general reader accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewChamberOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateChamberRoom} className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="chamber-title"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Chamber Group Name
                </label>
                <input
                  id="chamber-title"
                  type="text"
                  value={newChamberTitle}
                  onChange={(e) => setNewChamberTitle(e.target.value)}
                  placeholder="e.g. Editorial Board · Autumn Volume"
                  maxLength={120}
                  className="w-full px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="chamber-desc"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Purpose (Optional)
                </label>
                <textarea
                  id="chamber-desc"
                  rows={2}
                  value={newChamberDesc}
                  onChange={(e) => setNewChamberDesc(e.target.value)}
                  placeholder="Optional note for confirmed Members & Founders..."
                  maxLength={400}
                  className="w-full px-3.5 py-2.5 text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              {/* Member Selection for Custom Chamber */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-neutral-300">
                    Add Members to Chamber ({chamberSelectedMembers.length} selected)
                  </label>
                  <span className="text-[10px] font-mono text-neutral-400">
                    Creator picks participants
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 leading-normal">
                  Select which verified Members &amp; Founders to add to this room. Members are not automatically added unless chosen by the creator.
                </p>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={chamberMemberSearch}
                    onChange={(e) => setChamberMemberSearch(e.target.value)}
                    placeholder="Search confirmed members & founders…"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                  />
                </div>

                <div className="max-h-44 overflow-y-auto divide-y divide-neutral-900 rounded-xl border border-neutral-800 bg-black/60 p-1">
                  {memberDirectory
                    .filter(
                      (m) =>
                        (m.role === "founder" || m.role === "member") &&
                        m.uid !== profile?.uid
                    )
                    .filter((m) => {
                      if (!chamberMemberSearch.trim()) return true;
                      const q = chamberMemberSearch.trim().toLowerCase();
                      return (
                        m.displayName.toLowerCase().includes(q) ||
                        m.lawLevel.toLowerCase().includes(q) ||
                        (m.country ?? "").toLowerCase().includes(q)
                      );
                    })
                    .map((m) => {
                      const isSelected = chamberSelectedMembers.some(
                        (p) => p.uid === m.uid
                      );
                      return (
                        <label
                          key={m.uid}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-neutral-900/60 cursor-pointer rounded-lg transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setChamberSelectedMembers((prev) => [...prev, m]);
                                } else {
                                  setChamberSelectedMembers((prev) =>
                                    prev.filter((p) => p.uid !== m.uid)
                                  );
                                }
                              }}
                              className="accent-white w-4 h-4 rounded shrink-0 cursor-pointer"
                            />
                            <MemberAvatar
                              name={m.displayName}
                              avatarUrl={m.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-white font-medium truncate">
                                {m.displayName}
                              </p>
                              <p className="text-[10px] text-neutral-400 truncate">
                                {m.role === "founder" ? "Founder · " : ""}
                                {m.lawLevel} {m.country ? `· ${m.country}` : ""}
                              </p>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="text-[10px] font-mono text-white font-semibold">
                              Added
                            </span>
                          )}
                        </label>
                      );
                    })}
                </div>
              </div>

              {chamberModalError && (
                <p
                  role="alert"
                  className="text-xs text-white font-medium border border-neutral-700 bg-neutral-900 rounded-xl px-3 py-2"
                >
                  {chamberModalError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNewChamberOpen(false)}
                  className="px-4 min-h-[42px] text-xs font-medium text-neutral-400 hover:text-white rounded-xl cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingChamber}
                  className="px-5 min-h-[44px] text-xs font-semibold rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  {creatingChamber && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Open Chamber Group</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Start Public Discussion Modal (Topic Required) */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-discussion-title"
        >
          <div className="w-full max-w-lg bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <h2
                  id="create-discussion-title"
                  className="font-display text-xl font-semibold text-white"
                >
                  Start a New Public Topic
                </h2>
                <p className="text-[11px] text-neutral-400">
                  Public seminar threads require a desk, topic title, and opening
                  question.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateThread} className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="disc-category"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Topic Desk
                </label>
                <select
                  id="disc-category"
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as DiscussionCategory)
                  }
                  className="w-full px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white focus:outline-none focus:border-white"
                >
                  {CREATABLE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="disc-title"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Discussion Title
                </label>
                <input
                  id="disc-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Locus standi in Nigerian public interest litigation"
                  maxLength={180}
                  className="w-full px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="disc-body"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Opening Question or Context
                </label>
                <textarea
                  id="disc-body"
                  rows={4}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Frame the issue, statute, or case prompt you want classmates and legal scholars to weigh in on..."
                  maxLength={4000}
                  className="w-full px-3.5 py-2.5 text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              {createError && (
                <p
                  role="alert"
                  className="text-xs text-white font-medium border border-neutral-700 bg-neutral-900 rounded-xl px-3 py-2"
                >
                  {createError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 min-h-[42px] text-xs font-medium text-neutral-400 hover:text-white rounded-xl cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingThread}
                  className="px-5 min-h-[44px] text-xs font-semibold rounded-full bg-white text-black hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  {creatingThread && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Publish Topic</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Picture Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.name}
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-3xl w-full bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="w-4 h-4 shrink-0 text-neutral-400" />
                <span className="text-xs font-medium text-white truncate">
                  {lightboxImage.name}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {lightboxMsgId && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = lightboxMsgId;
                      setLightboxImage(null);
                      setLightboxMsgId(null);
                      scrollToMessage(targetId);
                    }}
                    className="px-3 h-8 rounded-full border border-neutral-700 text-xs font-medium text-white hover:border-white hover:bg-neutral-800 cursor-pointer transition-colors"
                  >
                    Show in chat
                  </button>
                )}
                {!advancedPrivacyEnabled && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadAttachment(lightboxImage)}
                    disabled={downloadingAttachmentId === lightboxImage.id}
                    aria-label={`Download ${lightboxImage.name}`}
                    title="Download image"
                    className="w-8 h-8 rounded-full border border-neutral-700 text-white inline-flex items-center justify-center hover:border-white hover:bg-neutral-800 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {downloadingAttachmentId === lightboxImage.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLightboxImage(null);
                    setLightboxMsgId(null);
                  }}
                  aria-label="Close picture preview"
                  className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 sm:p-6 flex items-center justify-center bg-black">
              <ResolvedDiscussionImage
                att={lightboxImage}
                className="max-h-[75vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Pre-Send Media Editor Modal (Draw, Text, Emoji Stickers, Crop, Rotate, HD, Caption, View-Once) */}
      <WhatsAppMediaEditorModal
        open={mediaEditorState.open}
        initialFiles={mediaEditorState.files}
        initialAttachment={mediaEditorState.editingAttachment}
        initialCaption={mediaEditorState.initialCaption ?? replyText}
        roomTitle={activeHeaderInfo?.title || "Discussion Room"}
        submitting={uploadingFiles || sendingReply}
        onClose={() => setMediaEditorState({ open: false })}
        onQueueOnly={(items, caption) =>
          handleEditedMediaComplete(items, caption, "queue")
        }
        onSend={(items, caption) =>
          handleEditedMediaComplete(items, caption, "send")
        }
      />

      {/* View-Once Single-View Secure Modal */}
      {viewOnceModalTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="View once attachment"
        >
          <div className="w-full max-w-2xl bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full border border-dashed border-white text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {viewOnceModalTarget.senderName}
                  </p>
                  <p className="text-[10px] text-neutral-400">
                    View once · Cannot be saved or reopened after closing
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewOnceModalTarget(null)}
                aria-label="Close view once"
                className="p-2 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 bg-black flex items-center justify-center">
              {viewOnceModalTarget.attachment?.kind === "image" ? (
                <ResolvedDiscussionImage
                  att={viewOnceModalTarget.attachment}
                  className="max-h-[75vh] w-auto object-contain rounded-xl select-none"
                />
              ) : viewOnceModalTarget.attachment?.kind === "video" ? (
                <ResolvedDiscussionVideo
                  att={viewOnceModalTarget.attachment}
                  hideDownload
                  className="w-full max-w-xl max-h-[70vh] rounded-xl bg-black"
                />
              ) : viewOnceModalTarget.attachment ? (
                <div className="w-full max-w-md py-4">
                  <VoiceNotePlayer
                    attachment={viewOnceModalTarget.attachment}
                    hideDownload
                    onPlaybackEnded={() => setViewOnceModalTarget(null)}
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Quick Call Dialer Modal (from Calls Tab) */}
      {callDialerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Start Voice or Video Call"
          onClick={() => setCallDialerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[82vh]"
          >
            <div className="px-4 py-3 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-white" />
                <h2 className="text-sm font-semibold text-white">Start a Call</h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCallDialerMode("audio")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                    callDialerMode === "audio"
                      ? "bg-white text-black font-semibold"
                      : "bg-neutral-800 text-neutral-300"
                  }`}
                >
                  Voice
                </button>
                <button
                  type="button"
                  onClick={() => setCallDialerMode("video")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                    callDialerMode === "video"
                      ? "bg-white text-black font-semibold"
                      : "bg-neutral-800 text-neutral-300"
                  }`}
                >
                  Video
                </button>
                <button
                  type="button"
                  onClick={() => setCallDialerOpen(false)}
                  aria-label="Close call dialer"
                  className="p-1.5 rounded-full text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-neutral-900">
              {privateChats.map((chat) => {
                const peer = profile ? getPrivatePeer(chat, profile.uid) : null;
                const title =
                  chat.kind === "dm" && peer
                    ? memberMap[peer.uid]?.displayName || peer.displayName
                    : chat.title;
                const voiceOnly =
                  chat.kind === "group" && chat.participants.length > 20;
                const effMode = voiceOnly ? "audio" : callDialerMode;
                return (
                  <button
                    key={`dial-priv-${chat.id}`}
                    type="button"
                    onClick={() => {
                      setCallDialerOpen(false);
                      setActiveRoom({ kind: "private", id: chat.id });
                      recordCallHistoryEntry({
                        id: `call-${Date.now()}`,
                        roomKind: "private",
                        roomId: chat.id,
                        roomTitle: title,
                        mode: effMode,
                        direction: "outgoing",
                        statusLabel: voiceOnly
                          ? "Voice chat"
                          : effMode === "video"
                            ? "Video call"
                            : "Voice call",
                        createdAtMs: Date.now(),
                      });
                      onStartCall?.({
                        roomId: chat.id,
                        roomKind: "private",
                        roomTitle: title,
                        mode: effMode,
                        isLargeGroupVoiceChat: voiceOnly,
                        targetUids: Array.from(
                          new Set(
                            [
                              ...(chat.participantUids ?? []),
                              ...chat.participants.map((p) => p.uid),
                            ].filter((u) => Boolean(u) && u !== profile?.uid)
                          )
                        ),
                      });
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-900 text-left cursor-pointer"
                  >
                    <span className="text-sm text-white truncate">{title}</span>
                    <span className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      {voiceOnly ? (
                        <AudioLines className="w-4 h-4" />
                      ) : effMode === "video" ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                );
              })}
              {visibleChamberRooms.map((room) => {
                const voiceOnly =
                  room.id === DEFAULT_CHAMBER_ROOM_ID
                    ? chamberEligibleCount > 20
                    : (room.participantUids?.length ?? room.participants?.length ?? 1) > 20;
                const effMode = voiceOnly ? "audio" : callDialerMode;
                return (
                  <button
                    key={`dial-ch-${room.id}`}
                    type="button"
                    onClick={() => {
                      setCallDialerOpen(false);
                      setActiveRoom({ kind: "chamber", id: room.id });
                      recordCallHistoryEntry({
                        id: `call-${Date.now()}`,
                        roomKind: "chamber",
                        roomId: room.id,
                        roomTitle: room.title,
                        mode: effMode,
                        direction: "outgoing",
                        statusLabel: voiceOnly
                          ? "Voice chat"
                          : effMode === "video"
                            ? "Video call"
                            : "Voice call",
                        createdAtMs: Date.now(),
                      });
                      onStartCall?.({
                        roomId: room.id,
                        roomKind: "chamber",
                        roomTitle: room.title,
                        mode: effMode,
                        isLargeGroupVoiceChat: voiceOnly,
                        targetUids: getRingTargetUidsForChamberRoom(room),
                      });
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-900 text-left cursor-pointer"
                  >
                    <span className="text-sm text-white truncate">{room.title}</span>
                    <span className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      {voiceOnly ? (
                        <AudioLines className="w-4 h-4" />
                      ) : effMode === "video" ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <ScheduleCallModal
        open={Boolean(scheduleCallModalOpen && profile)}
        defaultOrganizerName={profile?.displayName}
        roomOptions={scheduleRoomOptions}
        initialRoomKey={scheduleCallInitialRoomKey}
        isRoomVoiceChatOnly={isTargetRoomVoiceChatOnly}
        submitLabel="Schedule & Send"
        onClose={() => setScheduleCallModalOpen(false)}
        onSubmit={async (payload) => {
          if (!profile) return;
          const callId = `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const scheduledMeta = {
            callId,
            title: payload.title,
            ...(payload.description ? { description: payload.description } : {}),
            mode: payload.mode,
            startsAtMs: payload.startsAtMs,
            endsAtMs: payload.endsAtMs,
            dateLabel: payload.dateLabel,
            timeRangeLabel: payload.timeRangeLabel,
            organizerUid: profile.uid,
            organizerName: profile.displayName || "Member",
          };
          const attachment: DiscussionAttachment = {
            id: `call-${callId}`,
            name: payload.title,
            mimeType:
              payload.mode === "video"
                ? "call/scheduled-video"
                : "call/scheduled-audio",
            size: 0,
            kind: "call",
            url: `call://scheduled/${callId}`,
            scheduledCallMeta: scheduledMeta,
          };
          upsertScheduledCall({
            ...scheduledMeta,
            roomKind: payload.roomKind,
            roomId: payload.roomId,
            roomTitle: payload.roomTitle,
          });
          await sendMessageToActiveRoom({
            targetRoom: { kind: payload.roomKind, id: payload.roomId },
            body: "",
            attachments: [attachment],
          });
          setActiveRoom({ kind: payload.roomKind, id: payload.roomId });
        }}
      />
      {/* WhatsApp-Style Contact Info, Group Info & Discussion Settings Modal */}
      {settingsOpen && profile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discussion-settings-title"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Top Bar with Back Arrow, Context Title, and ⋮ Overflow Menu */}
            <div className="px-4 py-3 bg-neutral-950 border-b border-neutral-900 flex items-center justify-between gap-3 shrink-0 relative">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (activeHeaderInfo?.isDm && infoModalTab !== "overview") {
                      setInfoModalTab("overview");
                    } else {
                      setSettingsOpen(false);
                    }
                  }}
                  aria-label={
                    activeHeaderInfo?.isDm && infoModalTab !== "overview"
                      ? "Back to contact info"
                      : "Back to chat"
                  }
                  className="p-1.5 -ml-1 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2
                  id="discussion-settings-title"
                  className="font-display text-base sm:text-lg font-semibold text-white truncate"
                >
                  {activeHeaderInfo?.isDm
                    ? infoModalTab === "media"
                      ? "Media, links, and docs"
                      : infoModalTab === "settings"
                        ? "Chat preferences"
                        : "Contact info"
                    : activeHeaderInfo?.kind === "private"
                      ? "Group info"
                      : activeHeaderInfo?.kind === "chamber"
                        ? "Chamber info"
                        : activeHeaderInfo
                          ? "Topic info"
                          : "Discussion settings"}
                </h2>
              </div>
              <div className="flex items-center gap-1 shrink-0 relative">
                {activeRoom && activeHeaderInfo && (
                  <button
                    type="button"
                    onClick={() => setInfoMoreMenuOpen((p) => !p)}
                    aria-label="More info actions"
                    aria-expanded={infoMoreMenuOpen}
                    className="p-1.5 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>

                {infoMoreMenuOpen && activeRoom && activeHeaderInfo && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setInfoMoreMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 top-10 z-30 w-52 rounded-2xl bg-neutral-900 border border-neutral-800 shadow-2xl py-1.5 text-xs text-white"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={async () => {
                          setInfoMoreMenuOpen(false);
                          try {
                            await navigator.clipboard.writeText(
                              activeHeaderInfo.isDm
                                ? `${activeHeaderInfo.title}${activeHeaderInfo.subjectTrack ? ` · ${activeHeaderInfo.subjectTrack}` : ""} (The Juris Review)`
                                : `${activeHeaderInfo.title} · The Juris Review Chamber`
                            );
                            setSettingsNotice("Copied contact/room details to clipboard.");
                          } catch {
                            // ignore
                          }
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 text-neutral-400" />
                        <span>{activeHeaderInfo.isDm ? "Share contact" : "Share room link"}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setInfoMoreMenuOpen(false);
                          setInfoModalTab("media");
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-neutral-400" />
                        <span>Media, links, and docs</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setInfoMoreMenuOpen(false);
                          setInfoModalTab("settings");
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-neutral-400" />
                        <span>Chat preferences</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setInfoMoreMenuOpen(false);
                          setSettingsOpen(false);
                          setChatSearchOpen(true);
                          setChatMessageFilter("starred");
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-neutral-800 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5 text-neutral-400" />
                        <span>Kept messages</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <input
                ref={groupAvatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadGroupAvatar(f);
                  e.target.value = "";
                }}
              />

              {/* Hero Profile / Contact / Group Header */}
              {activeRoom &&
                activeHeaderInfo &&
                (!activeHeaderInfo.isDm || infoModalTab === "overview") && (
                  <div className="px-5 pt-6 pb-5 flex flex-col items-center text-center border-b border-neutral-900 bg-black/40">
                    <div className="relative mb-3.5 group/av">
                      <MemberAvatar
                        name={activeHeaderInfo.title}
                        avatarUrl={activeHeaderInfo.avatarUrl}
                        size="lg"
                        sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                        textSizeClass="text-2xl sm:text-3xl"
                      />
                      {activeHeaderInfo.isDm && activeHeaderInfo.isPeerOnline && (
                        <span
                          title="Online now"
                          className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-white border-2 border-neutral-950"
                        />
                      )}
                      {!activeHeaderInfo.isDm && canCurrentUserEditGroupInfo && (
                        <button
                          type="button"
                          disabled={uploadingGroupAvatar}
                          onClick={() => groupAvatarInputRef.current?.click()}
                          title="Change group profile photo"
                          aria-label="Change group profile photo"
                          className="absolute bottom-0 right-0 p-2.5 rounded-full bg-white text-black border-2 border-black shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                          {uploadingGroupAvatar ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Camera className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Subject / Display Name */}
                    {isEditingSubject && !activeHeaderInfo.isDm ? (
                      <form
                        onSubmit={(e) => void handleRenameCurrentRoom(e)}
                        className="w-full max-w-sm space-y-2 mb-2"
                      >
                        <input
                          type="text"
                          value={roomTitleDraft}
                          onChange={(e) => setRoomTitleDraft(e.target.value)}
                          maxLength={160}
                          autoFocus
                          className="w-full px-3 py-1.5 text-sm bg-neutral-900 border border-white rounded-xl text-white text-center focus:outline-none"
                        />
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRoomTitleDraft(activeHeaderInfo.title);
                              setIsEditingSubject(false);
                            }}
                            className="px-3 py-1 text-xs text-neutral-400 hover:text-white rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingRoomTitle || !roomTitleDraft.trim()}
                            className="px-4 py-1 text-xs font-semibold rounded-lg bg-white text-black hover:opacity-90 disabled:opacity-40 cursor-pointer"
                          >
                            {savingRoomTitle ? "Saving..." : "Save"}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-center gap-1.5 max-w-md mx-auto">
                        <h3 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
                          {activeHeaderInfo.title}
                        </h3>
                        {!activeHeaderInfo.isDm && canCurrentUserEditGroupInfo && (
                          <button
                            type="button"
                            onClick={() => {
                              setRoomTitleDraft(activeHeaderInfo.title);
                              setIsEditingSubject(true);
                            }}
                            title="Edit group name"
                            aria-label="Edit group name"
                            className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-neutral-400 mt-1">
                      {activeHeaderInfo.isDm
                        ? `${activeHeaderInfo.subtitle}${activeHeaderInfo.subjectCountry ? ` · ${activeHeaderInfo.subjectCountry}` : ""}`
                        : activeHeaderInfo.kind === "private" && activePrivateChat
                          ? `Group · ${activePrivateChat.participants.length} members`
                          : activeHeaderInfo.kind === "chamber"
                            ? "Chamber Room · Verified Members & Founders"
                            : "Public Topic Channel"}
                    </p>

                    {/* Group Description (Groups / Chambers only) */}
                    {!activeHeaderInfo.isDm && (
                      <div className="mt-2.5 max-w-sm w-full">
                        {isEditingDescription ? (
                          <form
                            onSubmit={(e) => void handleRenameCurrentRoom(e)}
                            className="space-y-2"
                          >
                            <textarea
                              rows={3}
                              value={roomDescDraft}
                              onChange={(e) => setRoomDescDraft(e.target.value)}
                              maxLength={500}
                              placeholder="Add group description, reading focus, or chamber agenda..."
                              className="w-full px-3 py-2 text-xs bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white resize-none"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setRoomDescDraft(
                                    activePrivateChat?.description ??
                                      activeChamberRoom?.description ??
                                      ""
                                  );
                                  setIsEditingDescription(false);
                                }}
                                className="px-3 py-1 text-xs text-neutral-400 hover:text-white rounded-lg cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={savingRoomTitle}
                                className="px-4 py-1 text-xs font-semibold rounded-lg bg-white text-black hover:opacity-90 disabled:opacity-40 cursor-pointer"
                              >
                                {savingRoomTitle ? "Saving..." : "Save"}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div>
                            {roomDescDraft ? (
                              <div className="group/desc inline-block text-center">
                                <p
                                  className={`text-xs text-neutral-300 leading-relaxed whitespace-pre-wrap ${
                                    descExpanded ? "" : "line-clamp-2"
                                  }`}
                                >
                                  {roomDescDraft}
                                </p>
                                <div className="flex items-center justify-center gap-2 mt-1">
                                  {roomDescDraft.length > 90 && (
                                    <button
                                      type="button"
                                      onClick={() => setDescExpanded((p) => !p)}
                                      className="text-[11px] font-semibold text-neutral-200 hover:text-white hover:underline cursor-pointer"
                                    >
                                      {descExpanded ? "Read less" : "Read more"}
                                    </button>
                                  )}
                                  {canCurrentUserEditGroupInfo && (
                                    <button
                                      type="button"
                                      onClick={() => setIsEditingDescription(true)}
                                      title="Edit description"
                                      aria-label="Edit description"
                                      className="text-[11px] text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : canCurrentUserEditGroupInfo ? (
                              <button
                                type="button"
                                onClick={() => setIsEditingDescription(true)}
                                className="text-xs text-neutral-400 hover:text-white hover:underline cursor-pointer py-1 inline-flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add group description</span>
                              </button>
                            ) : null}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3 WhatsApp Action Tiles: Voice · Video · Search (DM) OR Voice chat · Share · Search (Group) */}
                    {activeHeaderInfo.isDm ? (
                      <div className="grid grid-cols-3 gap-3 w-full max-w-xs mt-5">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            launchCallAndPostLog("audio", false, activeHeaderInfo.title);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Phone className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Voice
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            launchCallAndPostLog("video", false, activeHeaderInfo.title);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Video className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Video
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            setChatSearchOpen(true);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Search className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Search
                          </span>
                        </button>
                      </div>
                    ) : isVoiceChatOnlyRoom ? (
                      <div className="grid grid-cols-3 gap-3 w-full max-w-xs mt-5">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            launchCallAndPostLog("audio", true, activeHeaderInfo.title);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <AudioLines className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Voice chat
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setQrInviteOpen(true)}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <QrCode className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Invite QR
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            setChatSearchOpen(true);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Search className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Search
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 w-full max-w-sm mt-5">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            launchCallAndPostLog("audio", false, activeHeaderInfo.title);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Phone className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Voice
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            launchCallAndPostLog("video", false, activeHeaderInfo.title);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Video className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Video
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setQrInviteOpen(true)}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <QrCode className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Invite QR
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            setChatSearchOpen(true);
                          }}
                          className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-600 text-white cursor-pointer transition-colors"
                        >
                          <Search className="w-5 h-5" />
                          <span className="text-[11px] font-medium text-neutral-200">
                            Search
                          </span>
                        </button>
                      </div>
                    )}

                    {/* WhatsApp-style Media, links, and docs quick-entry card */}
                    <button
                      type="button"
                      onClick={() => setInfoModalTab("media")}
                      className="mt-5 w-full p-3.5 rounded-xl bg-neutral-900/70 border border-neutral-800 hover:border-neutral-600 transition-colors text-left space-y-2.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-neutral-200">
                          Media, links, and docs
                        </span>
                        <span className="font-mono text-[11px] text-neutral-400 inline-flex items-center gap-1">
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      {roomMediaAttachments.filter(
                        (i) =>
                          i.attachment.kind === "image" ||
                          i.attachment.kind === "video" ||
                          i.attachment.kind === "file"
                      ).length > 0 && (
                        <div className="grid grid-cols-4 gap-1.5">
                          {roomMediaAttachments
                            .filter(
                              (i) =>
                                i.attachment.kind === "image" ||
                                i.attachment.kind === "video" ||
                                i.attachment.kind === "file"
                            )
                            .slice(0, 4)
                            .map(({ attachment: att, messageId }) => (
                              <div
                                key={`hero-thumb-${messageId}-${att.id}`}
                                className="aspect-square rounded-lg overflow-hidden bg-black border border-neutral-800 flex items-center justify-center"
                              >
                                {att.kind === "image" ? (
                                  <ResolvedDiscussionImage
                                    att={att}
                                    className="w-full h-full object-cover"
                                  />
                                ) : att.kind === "video" ? (
                                  <Film className="w-4 h-4 text-neutral-400" />
                                ) : (
                                  <FileText className="w-4 h-4 text-neutral-400" />
                                )}
                              </div>
                            ))}
                        </div>
                      )}
                    </button>
                  </div>
                )}

              {/* 1:1 PRIVATE DISCUSSION (DM) CONTACT INFO ROWS — Matching WhatsApp Screenshot */}
              {activeRoom && activeHeaderInfo?.isDm && infoModalTab === "overview" && (
                <div className="divide-y divide-neutral-900">
                  {/* Primary Settings Section: Manage storage, Notifications, Media visibility, Kept messages */}
                  <div className="divide-y divide-neutral-900">
                    {/* Manage storage */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setInfoStorageOpen((p) => !p)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <Folder className="w-5 h-5 text-neutral-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                              Manage storage
                            </p>
                            <p className="text-xs text-neutral-400 tabular-nums mt-0.5">
                              {formatFileSize(roomStorageStats.totalBytes)}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${
                            infoStorageOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {infoStorageOpen && (
                        <div className="px-5 pb-4 pt-1 bg-black/50 space-y-2.5 text-xs">
                          <div className="grid grid-cols-3 gap-2">
                            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                              <p className="text-[10px] font-mono uppercase text-neutral-400">
                                Messages
                              </p>
                              <p className="text-white font-semibold tabular-nums mt-0.5">
                                {formatFileSize(roomStorageStats.textBytes)}
                              </p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                              <p className="text-[10px] font-mono uppercase text-neutral-400">
                                Media
                              </p>
                              <p className="text-white font-semibold tabular-nums mt-0.5">
                                {formatFileSize(roomStorageStats.visualBytes)}
                              </p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                              <p className="text-[10px] font-mono uppercase text-neutral-400">
                                Docs
                              </p>
                              <p className="text-white font-semibold tabular-nums mt-0.5">
                                {formatFileSize(roomStorageStats.docAudioBytes)}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInfoModalTab("media")}
                              className="px-3 py-1.5 rounded-full bg-white text-black font-semibold text-[11px] hover:bg-neutral-200 cursor-pointer"
                            >
                              Browse Media &amp; Docs
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Notifications */}
                    <button
                      type="button"
                      onClick={() =>
                        setMuteModalRoom({
                          roomId: activeRoom.id,
                          title: activeHeaderInfo.title,
                        })
                      }
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        {isRoomCurrentlyMuted(activeRoom.id) ? (
                          <BellOff className="w-5 h-5 text-neutral-400 shrink-0" />
                        ) : (
                          <Bell className="w-5 h-5 text-neutral-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Notifications
                          </p>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            {isRoomCurrentlyMuted(activeRoom.id)
                              ? "Muted"
                              : "On"}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                        {isRoomCurrentlyMuted(activeRoom.id)
                          ? "Change"
                          : "Mute"}
                      </span>
                    </button>

                    {/* Media visibility */}
                    <button
                      type="button"
                      onClick={() =>
                        updateDiscussionSettings({
                          showInlineMediaPreviews:
                            discussionSettings.showInlineMediaPreviews === false,
                        })
                      }
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <ImageIcon className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Media visibility
                          </p>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            {discussionSettings.showInlineMediaPreviews !== false
                              ? "On"
                              : "Off"}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                        {discussionSettings.showInlineMediaPreviews !== false
                          ? "Inline"
                          : "Compact"}
                      </span>
                    </button>

                    {/* Kept messages */}
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        setChatSearchOpen(true);
                        setChatMessageFilter("starred");
                      }}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <Bookmark className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Kept messages
                          </p>
                          <p className="text-xs text-neutral-400 tabular-nums mt-0.5">
                            {keptMessagesCount > 0 ? `${keptMessagesCount} kept` : "None"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                    </button>
                  </div>

                  {/* Security & Privacy Section: Encryption + Disappearing messages */}
                  <div className="divide-y divide-neutral-900">
                    <div>
                      <button
                        type="button"
                        onClick={() => setInfoEncryptionOpen((p) => !p)}
                        className="w-full px-5 py-3.5 flex items-start gap-4 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <Lock className="w-5 h-5 text-neutral-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white">
                            Encryption
                          </p>
                          <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                            Messages and calls are protected under The Juris Review chamber network. Tap to verify.
                          </p>
                        </div>
                      </button>
                      {infoEncryptionOpen && (
                        <div className="px-5 pb-4 pt-1 bg-black/50 space-y-2 text-xs">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                            Chamber Security Code
                          </p>
                          <p className="font-mono text-sm tracking-widest text-white bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-center tabular-nums">
                            {chamberVerificationCode}
                          </p>
                          <p className="text-[11px] text-neutral-400 leading-relaxed">
                            Verified private session between you and {activeHeaderInfo.title}.
                          </p>
                        </div>
                      )}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setInfoDisappearingOpen((p) => !p)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <Clock className="w-5 h-5 text-neutral-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                              Disappearing messages
                            </p>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              {(() => {
                                const t =
                                  discussionSettings.disappearingTimerByRoom?.[activeRoom.id] ||
                                  "off";
                                return t === "24h"
                                  ? "24 hours"
                                  : t === "7d"
                                    ? "7 days"
                                    : t === "90d"
                                      ? "90 days"
                                      : "Off";
                              })()}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${
                            infoDisappearingOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {infoDisappearingOpen && (
                        <div className="px-5 pb-4 pt-1 bg-black/50 space-y-2">
                          <div className="grid grid-cols-4 gap-1.5">
                            {(
                              [
                                { id: "off" as const, label: "Off" },
                                { id: "24h" as const, label: "24 hrs" },
                                { id: "7d" as const, label: "7 days" },
                                { id: "90d" as const, label: "90 days" },
                              ] as const
                            ).map((timer) => {
                              const currentTimer =
                                discussionSettings.disappearingTimerByRoom?.[activeRoom.id] ||
                                "off";
                              const active = currentTimer === timer.id;
                              return (
                                <button
                                  key={timer.id}
                                  type="button"
                                  onClick={() => {
                                    const next = {
                                      ...(discussionSettings.disappearingTimerByRoom || {}),
                                      [activeRoom.id]: timer.id,
                                    };
                                    updateDiscussionSettings({ disappearingTimerByRoom: next });
                                    setSettingsNotice(
                                      timer.id === "off"
                                        ? "Disappearing messages turned off."
                                        : `Disappearing timer set to ${timer.label}.`
                                    );
                                  }}
                                  className={`py-2 px-2 rounded-lg text-xs font-medium border text-center transition-colors cursor-pointer ${
                                    active
                                      ? "bg-white text-black border-white font-semibold"
                                      : "bg-neutral-900 text-neutral-300 border-neutral-800 hover:border-neutral-600"
                                  }`}
                                >
                                  {timer.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Advanced Chat Privacy, Lock Chat & Export */}
                    <button
                      type="button"
                      onClick={() => {
                        const nextMap = {
                          ...(discussionSettings.advancedPrivacyByRoom || {}),
                          [activeRoom.id]: !advancedPrivacyEnabled,
                        };
                        updateDiscussionSettings({ advancedPrivacyByRoom: nextMap });
                        setSettingsNotice(
                          !advancedPrivacyEnabled
                            ? "Advanced Chat Privacy enabled: chat export & media downloads disabled."
                            : "Advanced Chat Privacy turned off."
                        );
                      }}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <ShieldCheck className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Advanced chat privacy
                          </p>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Block chat export and auto-saving shared media
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                          advancedPrivacyEnabled
                            ? "bg-white text-black"
                            : "bg-neutral-900 border border-neutral-700 text-neutral-300"
                        }`}
                      >
                        {advancedPrivacyEnabled ? "On" : "Off"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={advancedPrivacyEnabled}
                      onClick={handleExportChat}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <Download className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">Export chat (.txt)</p>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            {advancedPrivacyEnabled
                              ? "Blocked by Advanced Chat Privacy"
                              : "Download text transcript of this conversation"}
                          </p>
                        </div>
                      </div>
                    </button>
                  </div>

                  {/* Academic Info, Groups in Common & Preferences */}
                  <div className="divide-y divide-neutral-900">
                    {activeHeaderInfo.subjectTrack && (
                      <div className="px-5 py-3.5 flex items-center gap-4">
                        <GraduationCap className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {activeHeaderInfo.subjectTrack}
                          </p>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            {activeHeaderInfo.subjectCountry || "Academic Track"}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="px-5 py-3.5 space-y-2">
                      <div className="flex items-center gap-4">
                        <Users className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white tabular-nums">
                            {commonPrivateGroups.length === 0
                              ? "No groups in common"
                              : `${commonPrivateGroups.length} group${commonPrivateGroups.length === 1 ? "" : "s"} in common`}
                          </p>
                        </div>
                      </div>
                      {commonPrivateGroups.length > 0 && (
                        <div className="pl-9 space-y-1">
                          {commonPrivateGroups.slice(0, 4).map((grp) => (
                            <button
                              key={grp.id}
                              type="button"
                              onClick={() => {
                                setSettingsOpen(false);
                                setActiveRoom({ kind: "private", id: grp.id });
                              }}
                              className="w-full py-1.5 px-2.5 rounded-lg hover:bg-neutral-900 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
                            >
                              <MemberAvatar
                                name={grp.title}
                                avatarUrl={grp.avatarUrl}
                                size="xs"
                              />
                              <span className="text-xs font-medium text-neutral-200 truncate">
                                {grp.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setInfoModalTab("settings")}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <SlidersHorizontal className="w-5 h-5 text-neutral-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Chat preferences
                          </p>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Enter to send, read receipts, wallpaper
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                    </button>
                  </div>

                  {/* Safety & Danger Actions: Block, Report, Delete chat */}
                  {activeHeaderInfo.subjectUid && (
                    <div className="divide-y divide-neutral-900">
                      <button
                        type="button"
                        onClick={() => {
                          const uid = activeHeaderInfo.subjectUid!;
                          setSettingsOpen(false);
                          if (blockedUids.includes(uid)) {
                            void handleUnblockUserDirect(uid, activeHeaderInfo.title);
                          } else {
                            setDeleteConfirmError(null);
                            setConfirmBlockTarget({
                              uid,
                              displayName: activeHeaderInfo.title,
                            });
                          }
                        }}
                        className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        {blockedUids.includes(activeHeaderInfo.subjectUid) ? (
                          <UserCheck className="w-5 h-5 text-white shrink-0" />
                        ) : (
                          <Ban className="w-5 h-5 text-neutral-200 shrink-0" />
                        )}
                        <span className="text-sm font-medium text-neutral-100">
                          {blockedUids.includes(activeHeaderInfo.subjectUid)
                            ? `Unblock ${activeHeaderInfo.title}`
                            : `Block ${activeHeaderInfo.title}`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          setReportTarget({
                            uid: activeHeaderInfo.subjectUid!,
                            displayName: activeHeaderInfo.title,
                            contextRoomId: activeRoom.id,
                          });
                        }}
                        className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <Flag className="w-5 h-5 text-neutral-200 shrink-0" />
                        <span className="text-sm font-medium text-neutral-100">
                          Report {activeHeaderInfo.title}
                        </span>
                      </button>

                      {activeHeaderInfo.canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            requestDeleteCurrentRoom();
                          }}
                          className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-5 h-5 text-neutral-300 shrink-0" />
                          <span className="text-sm font-medium text-neutral-200">
                            Delete chat
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 3 WhatsApp Navigation Tabs: Members, Media, Settings (For Groups / Chambers / Topics) */}
              {!activeHeaderInfo?.isDm && (
                <div className="sticky top-0 z-10 flex items-center justify-around border-b border-neutral-800 bg-neutral-950 px-2 shrink-0">
                  {activeRoom && (
                    <button
                      type="button"
                      onClick={() => setInfoModalTab("members")}
                      className={`py-3 px-4 text-xs font-semibold relative cursor-pointer transition-colors ${
                        infoModalTab === "members"
                          ? "text-white"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                    >
                      <span>Members</span>
                      {infoModalTab === "members" && (
                        <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-white rounded-full" />
                      )}
                    </button>
                  )}
                  {activeRoom && (
                    <button
                      type="button"
                      onClick={() => setInfoModalTab("media")}
                      className={`py-3 px-4 text-xs font-semibold relative cursor-pointer transition-colors ${
                        infoModalTab === "media"
                          ? "text-white"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                    >
                      <span>Media, Links &amp; Docs</span>
                      {infoModalTab === "media" && (
                        <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-white rounded-full" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInfoModalTab("settings")}
                    className={`py-3 px-4 text-xs font-semibold relative cursor-pointer transition-colors ${
                      infoModalTab === "settings"
                        ? "text-white"
                        : "text-neutral-400 hover:text-neutral-200"
                    }`}
                  >
                    <span>Settings</span>
                    {infoModalTab === "settings" && (
                      <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-white rounded-full" />
                    )}
                  </button>
                </div>
              )}

              {/* TAB 1: MEMBERS (Matching WhatsApp screenshot for Groups / Chambers) */}
              {!activeHeaderInfo?.isDm && infoModalTab === "members" && (
                <div className="p-4 space-y-4">
                  {/* Search members bar */}
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-medium text-neutral-400">
                      {activePrivateChat
                        ? `${activePrivateChat.participants.length} members`
                        : activeChamberRoom
                          ? activeChamberRoom.id === DEFAULT_CHAMBER_ROOM_ID
                            ? "Standing Chamber Directory"
                            : `${chamberParticipantsList.length} ${
                                chamberParticipantsList.length === 1 ? "member" : "members"
                              }`
                          : "Participants"}
                    </p>
                    <div className="relative flex-1 max-w-xs">
                      <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={memberFilterQuery}
                        onChange={(e) => setMemberFilterQuery(e.target.value)}
                        placeholder="Search members..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-neutral-900 border border-neutral-800 rounded-full text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-600"
                      />
                    </div>
                  </div>

                  {/* Add Members Action (WhatsApp style) */}
                  {activePrivateChat?.kind === "group" && isCurrentUserAdmin && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAddMembersOpen((p) => !p);
                          setAddMemberQuery("");
                        }}
                        className="w-full p-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 cursor-pointer transition-colors text-left"
                      >
                        <div className="w-10 h-10 rounded-full bg-neutral-900 border border-neutral-700 flex items-center justify-center text-white shrink-0">
                          <UserPlus className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white">
                            {addMembersOpen ? "Close member picker" : "Add members"}
                          </p>
                          <p className="text-[10px] text-neutral-400">
                            Invite members from directory
                          </p>
                        </div>
                      </button>

                      {addMembersOpen && (
                        <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
                          <input
                            type="text"
                            value={addMemberQuery}
                            onChange={(e) => setAddMemberQuery(e.target.value)}
                            placeholder="Type name or level to add..."
                            className="w-full px-3 py-1.5 text-xs bg-black border border-neutral-700 rounded-lg text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                          />
                          <label className="flex items-center justify-between gap-2 px-1 py-1 text-[11px] text-neutral-300 cursor-pointer">
                            <span>Share recent history (last 20 messages)</span>
                            <input
                              type="checkbox"
                              checked={shareHistoryOnAdd}
                              onChange={(e) => setShareHistoryOnAdd(e.target.checked)}
                              className="w-3.5 h-3.5 accent-white"
                            />
                          </label>
                          <div className="max-h-40 overflow-y-auto divide-y divide-neutral-800">
                            {memberDirectory
                              .filter(
                                (m) =>
                                  !activePrivateChat.participantUids.includes(m.uid) &&
                                  (!addMemberQuery.trim() ||
                                    m.displayName
                                      .toLowerCase()
                                      .includes(addMemberQuery.trim().toLowerCase()) ||
                                    m.lawLevel
                                      .toLowerCase()
                                      .includes(addMemberQuery.trim().toLowerCase()))
                              )
                              .slice(0, 10)
                              .map((candidate) => (
                                <div
                                  key={candidate.uid}
                                  className="py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <MemberAvatar
                                      name={candidate.displayName}
                                      avatarUrl={candidate.avatarUrl}
                                      size="xs"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-white font-medium truncate">
                                        {candidate.displayName}
                                      </p>
                                      <p className="text-[10px] text-neutral-400 truncate">
                                        {candidate.lawLevel}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={addingMembers}
                                    onClick={() =>
                                      void handleAddMemberToGroup(candidate)
                                    }
                                    className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer shrink-0"
                                  >
                                    Add
                                  </button>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Private Group Member List with exact WhatsApp-Style Group Admin Pills */}
                  {activePrivateChat && (
                    <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-neutral-950 overflow-hidden">
                      {activePrivateChat.participants
                        .filter((p) => {
                          if (!memberFilterQuery.trim()) return true;
                          const q = memberFilterQuery.trim().toLowerCase();
                          const live = memberMap[p.uid];
                          return (
                            (live?.displayName || p.displayName).toLowerCase().includes(q) ||
                            (live?.lawLevel || p.track).toLowerCase().includes(q) ||
                            (live?.country || p.country).toLowerCase().includes(q)
                          );
                        })
                        .map((p) => {
                          const live = memberMap[p.uid];
                          const pIsFounder = isFounderUser(p.uid);
                          const pIsAdmin = isUserAdminInActiveRoom(p.uid);
                          const isOnline = isUserCurrentlyOnline(
                            live?.isOnline,
                            live?.lastSeenAtMs,
                            presenceNowTick
                          );
                          const status =
                            p.uid === profile.uid
                              ? "You"
                              : formatLastSeenLabel(
                                  live?.isOnline,
                                  live?.lastSeenAtMs,
                                  presenceNowTick
                                );
                          const displayName = live?.displayName || p.displayName;
                          const canManageThisPeer =
                            activePrivateChat.kind === "group" &&
                            isCurrentUserAdmin &&
                            p.uid !== profile.uid;

                          return (
                            <div
                              key={p.uid}
                              className="px-3 py-2.5 flex items-center justify-between gap-2.5 text-xs hover:bg-neutral-900/60 transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  openMemberProfile({
                                    uid: p.uid,
                                    displayName,
                                    track: live?.lawLevel || p.track,
                                    country: live?.country || p.country,
                                    role: live?.role,
                                    avatarUrl: live?.avatarUrl || p.avatarUrl,
                                  })
                                }
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <MemberAvatar
                                  name={displayName}
                                  avatarUrl={live?.avatarUrl || p.avatarUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-white font-medium truncate">
                                      {displayName}
                                    </span>
                                    {p.uid === profile.uid && (
                                      <span className="text-[10px] text-neutral-400">
                                        (You)
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-neutral-400 truncate">
                                    <span
                                      className={
                                        isOnline || p.uid === profile.uid
                                          ? "text-neutral-200"
                                          : "text-neutral-500"
                                      }
                                    >
                                      {status}
                                    </span>
                                    {" · "}
                                    {live?.lawLevel || p.track}
                                  </p>
                                </div>
                              </button>

                              {/* WhatsApp Admin Pill & Moderation Controls */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                {pIsFounder ? (
                                  <span className="px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                                    <Crown className="w-2.5 h-2.5 fill-black" />
                                    <span>Founder</span>
                                  </span>
                                ) : pIsAdmin && activePrivateChat.kind === "group" ? (
                                  <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-neutral-300 border border-neutral-700 text-[10px] font-semibold shrink-0">
                                    Group Admin
                                  </span>
                                ) : null}

                                {canManageThisPeer && (
                                  <div className="flex items-center gap-1 pl-1">
                                    {!pIsFounder && (
                                      <button
                                        type="button"
                                        disabled={updatingAdminUid === p.uid}
                                        onClick={() =>
                                          void handleToggleAdminStatus(
                                            p.uid,
                                            displayName,
                                            !pIsAdmin
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-full border border-neutral-700 hover:border-white text-[10px] font-semibold text-neutral-200 hover:text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
                                      >
                                        {updatingAdminUid === p.uid
                                          ? "..."
                                          : pIsAdmin
                                            ? "Dismiss Admin"
                                            : "Make Admin"}
                                      </button>
                                    )}
                                    {(!pIsFounder || profile.role === "founder") &&
                                      activePrivateChat.participants.length > 2 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDeleteConfirmError(null);
                                            setConfirmRemoveMemberTarget({
                                              chatId: activePrivateChat.id,
                                              uid: p.uid,
                                              displayName,
                                            });
                                          }}
                                          aria-label={`Remove ${displayName}`}
                                          title={`Remove ${displayName}`}
                                          className="p-1 rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 cursor-pointer"
                                        >
                                          <UserMinus className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Chamber Room Member Directory + Participant Management + Side Chat */}
                  {activeChamberRoom && (
                    <div className="space-y-3">
                      {activeChamberRoom.id !== DEFAULT_CHAMBER_ROOM_ID && isCurrentUserAdmin && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAddChamberMemberOpen((p) => !p);
                              setAddChamberMemberSearch("");
                              setSelectedMembersToAdd([]);
                            }}
                            className="w-full p-2.5 rounded-xl bg-neutral-900/60 border border-neutral-800 hover:border-white flex items-center gap-3 cursor-pointer transition-colors text-left"
                          >
                            <div className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                              <UserPlus className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white">
                                {addChamberMemberOpen ? "Close Member Picker" : "Add Members to Chamber"}
                              </p>
                              <p className="text-[10px] text-neutral-400">
                                Explicitly add verified Members &amp; Founders to this room
                              </p>
                            </div>
                          </button>

                          {addChamberMemberOpen && (() => {
                            const existingUids = new Set(
                              chamberParticipantsList.map((p) => p.uid)
                            );
                            const availableCandidates = memberDirectory
                              .filter(
                                (m) =>
                                  (m.role === "founder" || m.role === "member") &&
                                  !existingUids.has(m.uid)
                              )
                              .filter((m) => {
                                if (!addChamberMemberSearch.trim()) return true;
                                const q = addChamberMemberSearch.trim().toLowerCase();
                                return (
                                  m.displayName.toLowerCase().includes(q) ||
                                  m.lawLevel.toLowerCase().includes(q) ||
                                  (m.country ?? "").toLowerCase().includes(q)
                                );
                              });
                            return (
                              <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                                <input
                                  type="text"
                                  value={addChamberMemberSearch}
                                  onChange={(e) => setAddChamberMemberSearch(e.target.value)}
                                  placeholder="Search Members & Founders to add..."
                                  className="w-full px-3 py-1.5 text-xs bg-black border border-neutral-700 rounded-lg text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                                />
                                <div className="max-h-40 overflow-y-auto divide-y divide-neutral-800 rounded-lg border border-neutral-800 bg-black">
                                  {availableCandidates.length === 0 ? (
                                    <p className="p-3 text-[11px] text-neutral-500 text-center">
                                      No eligible members left to add.
                                    </p>
                                  ) : (
                                    availableCandidates.map((candidate) => {
                                      const checked = selectedMembersToAdd.some(
                                        (s) => s.uid === candidate.uid
                                      );
                                      return (
                                        <label
                                          key={`ch-add-${candidate.uid}`}
                                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-neutral-900 cursor-pointer"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={(e) => {
                                                if (e.target.checked) {
                                                  setSelectedMembersToAdd((prev) => [...prev, candidate]);
                                                } else {
                                                  setSelectedMembersToAdd((prev) =>
                                                    prev.filter((s) => s.uid !== candidate.uid)
                                                  );
                                                }
                                              }}
                                              className="w-3.5 h-3.5 accent-white cursor-pointer shrink-0"
                                            />
                                            <MemberAvatar
                                              name={candidate.displayName}
                                              avatarUrl={candidate.avatarUrl}
                                              size="xs"
                                            />
                                            <div className="min-w-0">
                                              <p className="text-white font-medium truncate">
                                                {candidate.displayName}
                                              </p>
                                              <p className="text-[10px] text-neutral-400 truncate">
                                                {candidate.role === "founder" ? "Founder · " : ""}
                                                {candidate.lawLevel}
                                              </p>
                                            </div>
                                          </div>
                                        </label>
                                      );
                                    })
                                  )}
                                </div>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={selectedMembersToAdd.length === 0 || addingChamberMembers}
                                    onClick={() => void handleAddParticipantsToChamber()}
                                    className="px-3.5 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
                                  >
                                    {addingChamberMembers
                                      ? "Adding..."
                                      : `Add Selected (${selectedMembersToAdd.length})`}
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-white">
                              Start Side Chat with Members
                            </p>
                            <p className="text-[11px] text-neutral-400">
                              Select chamber members for a focused 1:1 or group discussion.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSideChatOpen((o) => !o);
                              setSideChatMemberUids([]);
                              setSideChatTitle("");
                            }}
                            className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 cursor-pointer shrink-0"
                          >
                            {sideChatOpen ? "Close" : "Select Members"}
                          </button>
                        </div>

                        {sideChatOpen && (
                          <div className="space-y-2 pt-2 border-t border-neutral-800">
                            {sideChatMemberUids.length > 1 && (
                              <input
                                type="text"
                                value={sideChatTitle}
                                onChange={(e) => setSideChatTitle(e.target.value)}
                                maxLength={100}
                                placeholder={`${activeChamberRoom.title} · Side Chat`}
                                className="w-full px-3 py-1.5 rounded-lg bg-black border border-neutral-700 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                              />
                            )}
                            <div className="max-h-36 overflow-y-auto divide-y divide-neutral-800 rounded-lg border border-neutral-800 bg-black">
                              {chamberParticipantsList
                                .filter((m) => m.uid !== profile.uid)
                                .map((m) => {
                                  const checked = sideChatMemberUids.includes(m.uid);
                                  return (
                                    <label
                                      key={`side-${m.uid}`}
                                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-neutral-900"
                                    >
                                      <span className="text-white truncate">{m.displayName}</span>
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) =>
                                          setSideChatMemberUids((prev) =>
                                            e.target.checked
                                              ? [...prev, m.uid]
                                              : prev.filter((id) => id !== m.uid)
                                          )
                                        }
                                        className="w-3.5 h-3.5 accent-white cursor-pointer"
                                      />
                                    </label>
                                  );
                                })}
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={sideChatMemberUids.length === 0 || creatingSideChat}
                                onClick={() => void handleStartSideChatFromChamber()}
                                className="px-3.5 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
                              >
                                {creatingSideChat
                                  ? "Opening..."
                                  : `Launch Side Chat (${sideChatMemberUids.length})`}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-neutral-950 overflow-hidden">
                        {chamberParticipantsList
                          .filter((m) => {
                            if (!memberFilterQuery.trim()) return true;
                            const q = memberFilterQuery.trim().toLowerCase();
                            return (
                              m.displayName.toLowerCase().includes(q) ||
                              m.lawLevel.toLowerCase().includes(q) ||
                              m.country.toLowerCase().includes(q)
                            );
                          })
                          .map((m) => {
                            const mIsFounder = m.role === "founder";
                            const mIsAdmin = isUserAdminInActiveRoom(m.uid);
                            const canManageChamberPeer =
                              isCurrentUserAdmin &&
                              !mIsFounder &&
                              m.uid !== profile.uid;
                            const canRemoveChamberPeer =
                              activeChamberRoom.id !== DEFAULT_CHAMBER_ROOM_ID &&
                              isCurrentUserAdmin &&
                              m.uid !== activeChamberRoom.creatorUid &&
                              m.uid !== profile.uid &&
                              (!mIsFounder || profile.role === "founder");
                            return (
                              <div
                                key={m.uid}
                                className="px-3 py-2.5 flex items-center justify-between gap-2.5 text-xs hover:bg-neutral-900/60 transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    openMemberProfile({
                                      uid: m.uid,
                                      displayName: m.displayName,
                                      track: m.lawLevel,
                                      country: m.country,
                                      role: m.role,
                                      avatarUrl: m.avatarUrl,
                                    })
                                  }
                                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <MemberAvatar
                                    name={m.displayName}
                                    avatarUrl={m.avatarUrl}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-white font-medium truncate">
                                        {m.displayName}
                                      </span>
                                      {m.uid === profile.uid && (
                                        <span className="text-[10px] text-neutral-400">
                                          (You)
                                        </span>
                                      )}
                                      {m.uid === activeChamberRoom.creatorUid &&
                                        activeChamberRoom.id !== DEFAULT_CHAMBER_ROOM_ID && (
                                          <span className="text-[10px] text-neutral-400">
                                            · Creator
                                          </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-neutral-400 truncate">
                                      {m.lawLevel} · {m.country}
                                    </p>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                                  {mIsFounder ? (
                                    <span className="px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                                      <Crown className="w-2.5 h-2.5 fill-black" />
                                      <span>Founder</span>
                                    </span>
                                  ) : mIsAdmin ? (
                                    <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-neutral-300 border border-neutral-700 text-[10px] font-semibold shrink-0">
                                      Chamber Admin
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-md bg-neutral-900 text-neutral-400 text-[10px]">
                                      Verified Member
                                    </span>
                                  )}

                                  {m.uid !== profile.uid && (
                                    <button
                                      type="button"
                                      onClick={() => void handleShareChamberHistoryWithMember(m)}
                                      title="Share last 20 chamber messages via DM"
                                      className="px-2 py-1 rounded-full border border-neutral-800 hover:border-white text-[10px] font-medium text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap"
                                    >
                                      Share 20 msgs
                                    </button>
                                  )}

                                  {canManageChamberPeer && (
                                    <button
                                      type="button"
                                      disabled={updatingAdminUid === m.uid}
                                      onClick={() =>
                                        void handleToggleAdminStatus(
                                          m.uid,
                                          m.displayName,
                                          !mIsAdmin
                                        )
                                      }
                                      className="px-2.5 py-1 rounded-full border border-neutral-700 hover:border-white text-[10px] font-semibold text-neutral-200 hover:text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
                                    >
                                      {updatingAdminUid === m.uid
                                        ? "..."
                                        : mIsAdmin
                                          ? "Dismiss Admin"
                                          : "Make Admin"}
                                    </button>
                                  )}

                                  {canRemoveChamberPeer && (
                                    <button
                                      type="button"
                                      disabled={removingChamberUid === m.uid}
                                      onClick={() => void handleRemoveParticipantFromChamber(m.uid)}
                                      aria-label={`Remove ${m.displayName} from chamber`}
                                      title={`Remove ${m.displayName}`}
                                      className="p-1.5 rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 cursor-pointer disabled:opacity-40"
                                    >
                                      <UserMinus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: MEDIA, LINKS & DOCS (WhatsApp-style Chamber & Group Gallery) */}
              {infoModalTab === "media" && (() => {
                const visualItems = roomMediaAttachments.filter(
                  (i) => i.attachment.kind === "image" || i.attachment.kind === "video"
                );
                const docItems = roomMediaAttachments.filter(
                  (i) => i.attachment.kind === "file" || i.attachment.kind === "audio"
                );
                const essayItems = roomMediaAttachments.filter(
                  (i) => i.attachment.kind === "essay" || i.attachment.kind === "quote"
                );
                const totalItemsCount =
                  visualItems.length +
                  docItems.length +
                  essayItems.length +
                  roomExtractedLinks.length;
                const linksTotalCount = essayItems.length + roomExtractedLinks.length;

                return (
                  <div className="p-4 space-y-4">
                    {/* Media, Links & Docs Filter Chips */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                      {(
                        [
                          { id: "all" as const, label: "All" },
                          { id: "media" as const, label: "Media" },
                          { id: "docs" as const, label: "Docs" },
                          { id: "links" as const, label: "Links" },
                        ] as const
                      ).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setMediaTabFilter(chip.id)}
                          className={`px-3 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap cursor-pointer tabular-nums transition-colors ${
                            mediaTabFilter === chip.id
                              ? "bg-white text-black border-white font-semibold"
                              : "border-neutral-800 text-neutral-300 hover:border-neutral-600 bg-neutral-900/60"
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {totalItemsCount === 0 ||
                    (mediaTabFilter === "media" && visualItems.length === 0) ||
                    (mediaTabFilter === "docs" && docItems.length === 0) ||
                    (mediaTabFilter === "links" && linksTotalCount === 0) ? (
                      <div className="py-12 text-center space-y-2">
                        <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 flex items-center justify-center mx-auto">
                          {mediaTabFilter === "docs" ? (
                            <FileText className="w-5 h-5" />
                          ) : mediaTabFilter === "links" ? (
                            <Link2 className="w-5 h-5" />
                          ) : (
                            <ImageIcon className="w-5 h-5" />
                          )}
                        </div>
                        <p className="text-xs text-neutral-300 font-medium">
                          {mediaTabFilter === "media"
                            ? "No photos or videos shared yet"
                            : mediaTabFilter === "docs"
                              ? "No documents or voice notes yet"
                              : mediaTabFilter === "links"
                                ? "No links or shared essays yet"
                                : "No shared media, links, or docs yet"}
                        </p>
                        <p className="text-[11px] text-neutral-500 max-w-xs mx-auto">
                          Photos, videos, PDFs, voice notes, essays, and web links sent in this room appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {/* Visual Media Grid (Photos & Videos) */}
                        {(mediaTabFilter === "all" || mediaTabFilter === "media") &&
                          visualItems.length > 0 && (
                            <div className="space-y-2">
                              {mediaTabFilter === "all" && (
                                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                                  Photos &amp; Videos
                                </p>
                              )}
                              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                {visualItems.map(({ attachment: att, messageId }) => {
                                  if (att.kind === "image") {
                                    return (
                                      <button
                                        key={`${messageId}-${att.id}`}
                                        type="button"
                                        onClick={() => setLightboxImage(att)}
                                        title={att.name}
                                        className="group relative aspect-square rounded-xl overflow-hidden bg-neutral-900 border border-neutral-800 cursor-pointer hover:border-white transition-colors"
                                      >
                                        <ResolvedDiscussionImage
                                          att={att}
                                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                        />
                                      </button>
                                    );
                                  }
                                  return (
                                    <button
                                      key={`${messageId}-${att.id}`}
                                      type="button"
                                      onClick={() => {
                                        setSettingsOpen(false);
                                        scrollToMessage(messageId);
                                      }}
                                      title={`View video ${att.name} in chat`}
                                      className="aspect-square rounded-xl overflow-hidden bg-neutral-900 border border-neutral-800 hover:border-white relative flex flex-col items-center justify-center gap-1 p-2 cursor-pointer transition-colors"
                                    >
                                      <Film className="w-6 h-6 text-neutral-300" />
                                      <span className="text-[9px] text-neutral-400 truncate w-full text-center">
                                        {att.name}
                                      </span>
                                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-mono uppercase text-neutral-200">
                                        Video
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        {/* Documents & Audio Files List */}
                        {(mediaTabFilter === "all" || mediaTabFilter === "docs") &&
                          docItems.length > 0 && (
                            <div className="space-y-2">
                              {mediaTabFilter === "all" && (
                                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                                  Documents &amp; Audio
                                </p>
                              )}
                              <div className="rounded-xl border border-neutral-800 bg-black divide-y divide-neutral-900">
                                {docItems.map(
                                  ({ attachment: att, messageId, createdAtLabel, senderName }) => (
                                    <div
                                      key={`doc-${messageId}-${att.id}`}
                                      className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-950 transition-colors"
                                    >
                                      <button
                                        type="button"
                                        disabled={advancedPrivacyEnabled}
                                        onClick={() => {
                                          if (advancedPrivacyEnabled) return;
                                          void handleDownloadAttachment(att);
                                        }}
                                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group disabled:opacity-60"
                                      >
                                        <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0 text-white group-hover:border-white transition-colors">
                                          {att.kind === "audio" ? (
                                            <Mic className="w-4 h-4" />
                                          ) : (
                                            <FileText className="w-4 h-4" />
                                          )}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-white truncate group-hover:underline">
                                            {att.name}
                                          </p>
                                          <p className="text-[10px] text-neutral-400 font-mono truncate">
                                            {att.kind === "audio" && att.durationSec
                                              ? `${Math.floor(att.durationSec / 60)}:${String(
                                                  att.durationSec % 60
                                                ).padStart(2, "0")} · `
                                              : att.size > 0
                                                ? `${formatFileSize(att.size)} · `
                                                : ""}
                                            {senderName} · {createdAtLabel}
                                          </p>
                                        </div>
                                      </button>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {!advancedPrivacyEnabled && (
                                          <button
                                            type="button"
                                            onClick={() => void handleDownloadAttachment(att)}
                                            aria-label={`Download ${att.name}`}
                                            title="Download"
                                            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer"
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSettingsOpen(false);
                                            scrollToMessage(messageId);
                                          }}
                                          aria-label="Show in chat"
                                          title="Show in chat"
                                          className="px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-white text-[10px] font-medium text-neutral-300 hover:text-white cursor-pointer"
                                        >
                                          Jump
                                        </button>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {/* Shared Essays & Extracted External URLs List */}
                        {(mediaTabFilter === "all" || mediaTabFilter === "links") &&
                          linksTotalCount > 0 && (
                            <div className="space-y-2">
                              {mediaTabFilter === "all" && (
                                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                                  Links &amp; Shared Essays
                                </p>
                              )}
                              <div className="rounded-xl border border-neutral-800 bg-black divide-y divide-neutral-900">
                                {essayItems.map(
                                  ({ attachment: att, messageId, createdAtLabel, senderName }) => (
                                    <div
                                      key={`essay-${messageId}-${att.id}`}
                                      className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-950 transition-colors"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (att.essayMeta?.articleId) {
                                            setSettingsOpen(false);
                                            onOpenArticle?.(
                                              att.essayMeta.articleId,
                                              att.essayMeta.quotedText
                                            );
                                          }
                                        }}
                                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                                      >
                                        <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0 text-white group-hover:border-white transition-colors">
                                          <FileText className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-white truncate group-hover:underline">
                                            {att.essayMeta?.title || att.name}
                                          </p>
                                          <p className="text-[10px] text-neutral-400 font-mono truncate">
                                            {att.kind === "quote" ? "Quoted Excerpt" : "TJR Essay"} ·{" "}
                                            {senderName} · {createdAtLabel}
                                          </p>
                                        </div>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSettingsOpen(false);
                                          scrollToMessage(messageId);
                                        }}
                                        className="px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-white text-[10px] font-medium text-neutral-300 hover:text-white cursor-pointer shrink-0"
                                      >
                                        Jump
                                      </button>
                                    </div>
                                  )
                                )}

                                {roomExtractedLinks.map((lnk) => (
                                  <div
                                    key={lnk.id}
                                    className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-950 transition-colors"
                                  >
                                    <a
                                      href={lnk.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                                    >
                                      <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0 text-white group-hover:border-white transition-colors">
                                        <Link2 className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-white truncate group-hover:underline flex items-center gap-1">
                                          <span className="truncate">{lnk.url}</span>
                                          <ExternalLink className="w-3 h-3 shrink-0 text-neutral-400" />
                                        </p>
                                        <p className="text-[10px] text-neutral-400 font-mono truncate">
                                          {lnk.domain} · {lnk.senderName} · {lnk.createdAtLabel}
                                        </p>
                                      </div>
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSettingsOpen(false);
                                        scrollToMessage(lnk.messageId);
                                      }}
                                      className="px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-white text-[10px] font-medium text-neutral-300 hover:text-white cursor-pointer shrink-0"
                                    >
                                      Jump
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB 3: SETTINGS (Full WhatsApp Group & Chat Preferences) */}
              {infoModalTab === "settings" && (
                <div className="divide-y divide-neutral-900">
                  {/* WhatsApp Quick Settings Rows for Group / Chamber */}
                  {activeRoom && activeHeaderInfo && !activeHeaderInfo.isDm && (
                    <div className="divide-y divide-neutral-900">
                      <button
                        type="button"
                        onClick={() => setInfoStorageOpen((p) => !p)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <Folder className="w-5 h-5 text-neutral-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">Manage storage</p>
                            <p className="text-xs text-neutral-400 tabular-nums mt-0.5">
                              {formatFileSize(roomStorageStats.totalBytes)}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${
                            infoStorageOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {infoStorageOpen && (
                        <div className="px-5 py-3 bg-black/50 space-y-2.5 text-xs">
                          <div className="grid grid-cols-3 gap-2">
                            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                              <p className="text-[10px] font-mono uppercase text-neutral-400">
                                Messages
                              </p>
                              <p className="text-white font-semibold tabular-nums mt-0.5">
                                {formatFileSize(roomStorageStats.textBytes)}
                              </p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                              <p className="text-[10px] font-mono uppercase text-neutral-400">
                                Media
                              </p>
                              <p className="text-white font-semibold tabular-nums mt-0.5">
                                {formatFileSize(roomStorageStats.visualBytes)}
                              </p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                              <p className="text-[10px] font-mono uppercase text-neutral-400">
                                Docs
                              </p>
                              <p className="text-white font-semibold tabular-nums mt-0.5">
                                {formatFileSize(roomStorageStats.docAudioBytes)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setInfoModalTab("media")}
                            className="px-3 py-1.5 rounded-full bg-white text-black font-semibold text-[11px] hover:bg-neutral-200 cursor-pointer"
                          >
                            Browse Media &amp; Docs
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setMuteModalRoom({
                            roomId: activeRoom.id,
                            title: activeHeaderInfo.title,
                          })
                        }
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          {isRoomCurrentlyMuted(activeRoom.id) ? (
                            <BellOff className="w-5 h-5 text-neutral-400 shrink-0" />
                          ) : (
                            <Bell className="w-5 h-5 text-neutral-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">Notifications</p>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              {isRoomCurrentlyMuted(activeRoom.id)
                                ? "Muted"
                                : "On"}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                          {isRoomCurrentlyMuted(activeRoom.id)
                            ? "Change"
                            : "Mute"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateDiscussionSettings({
                            showInlineMediaPreviews:
                              discussionSettings.showInlineMediaPreviews === false,
                          })
                        }
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <ImageIcon className="w-5 h-5 text-neutral-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">Media visibility</p>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              {discussionSettings.showInlineMediaPreviews !== false
                                ? "On"
                                : "Off"}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                          {discussionSettings.showInlineMediaPreviews !== false
                            ? "Inline"
                            : "Compact"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          setChatSearchOpen(true);
                          setChatMessageFilter("starred");
                        }}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <Bookmark className="w-5 h-5 text-neutral-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">Kept messages</p>
                            <p className="text-xs text-neutral-400 tabular-nums mt-0.5">
                              {keptMessagesCount > 0 ? `${keptMessagesCount} kept` : "None"}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                    </div>
                  )}

                  <div className="p-4 space-y-4">
                  {/* WhatsApp Group Permissions Section */}
                  {activeHeaderInfo && !activeHeaderInfo.isDm && (
                    <div className="space-y-3 p-4 rounded-xl bg-black border border-neutral-800">
                      <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                        Group Permissions
                      </p>

                      {/* Send Messages Permission (Broadcast Mode) */}
                      <div className="flex items-center justify-between gap-3 py-1">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                            <span>Send Messages: Only Admins</span>
                          </p>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            {activeAdminsOnly
                              ? "Broadcast active: only Founders & Group Admins can post."
                              : "All members can send messages and voice notes."}
                          </p>
                        </div>
                        {isCurrentUserAdmin ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={activeAdminsOnly}
                            disabled={togglingAdminsOnly}
                            onClick={() => void handleToggleAdminsOnly()}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap ${
                              activeAdminsOnly
                                ? "bg-white text-black border-white"
                                : "bg-neutral-900 text-neutral-200 border-neutral-700 hover:border-white"
                            }`}
                          >
                            {togglingAdminsOnly
                              ? "Updating..."
                              : activeAdminsOnly
                                ? "Admins Only (On)"
                                : "All Members (Off)"}
                          </button>
                        ) : (
                          <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                            {activeAdminsOnly ? "Only Admins" : "All Members"}
                          </span>
                        )}
                      </div>

                      {/* Edit Group Info Permission */}
                      <div className="flex items-center justify-between gap-3 py-1 border-t border-neutral-900 pt-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white">
                            Edit Group Settings
                          </p>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            {activeEditSettingsAdminsOnly
                              ? "Only Group Admins & Founders can change subject name, photo, and description."
                              : "All members can change subject name, photo, and description."}
                          </p>
                        </div>
                        {isCurrentUserAdmin ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={activeEditSettingsAdminsOnly}
                            disabled={togglingEditSettings}
                            onClick={() => void handleToggleEditSettingsAdminsOnly()}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap ${
                              activeEditSettingsAdminsOnly
                                ? "bg-white text-black border-white"
                                : "bg-neutral-900 text-neutral-200 border-neutral-700 hover:border-white"
                            }`}
                          >
                            {togglingEditSettings
                              ? "Updating..."
                              : activeEditSettingsAdminsOnly
                                ? "Only Admins"
                                : "All Members"}
                          </button>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-300 font-medium shrink-0">
                            {activeEditSettingsAdminsOnly ? "Only Admins" : "All Members"}
                          </span>
                        )}
                      </div>
                      {settingsNotice && (
                        <p
                          role="status"
                          className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2"
                        >
                          {settingsNotice}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Disappearing Messages + Advanced Privacy + Lock + Export */}
                  {activeRoom && (
                    <div className="space-y-3">
                      <div className="p-4 rounded-xl bg-black border border-neutral-800 space-y-2.5">
                        <div className="flex items-center gap-2 text-white">
                          <Clock className="w-4 h-4 text-neutral-300 shrink-0" />
                          <p className="text-xs font-semibold">Disappearing Messages</p>
                        </div>
                        <p className="text-[11px] text-neutral-400">
                          When enabled, messages sent in this room expire automatically after the selected timer.
                        </p>
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          {(
                            [
                              { id: "off" as const, label: "Off" },
                              { id: "24h" as const, label: "24 hrs" },
                              { id: "7d" as const, label: "7 days" },
                              { id: "90d" as const, label: "90 days" },
                            ] as const
                          ).map((timer) => {
                            const currentTimer =
                              discussionSettings.disappearingTimerByRoom?.[activeRoom.id] || "off";
                            const active = currentTimer === timer.id;
                            return (
                              <button
                                key={timer.id}
                                type="button"
                                onClick={() => {
                                  const next = {
                                    ...(discussionSettings.disappearingTimerByRoom || {}),
                                    [activeRoom.id]: timer.id,
                                  };
                                  updateDiscussionSettings({ disappearingTimerByRoom: next });
                                  setSettingsNotice(
                                    timer.id === "off"
                                      ? "Disappearing messages turned off."
                                      : `Disappearing timer set to ${timer.label}.`
                                  );
                                }}
                                className={`py-1.5 px-2 rounded-lg text-xs font-medium border text-center transition-colors cursor-pointer ${
                                  active
                                    ? "bg-white text-black border-white font-semibold"
                                    : "bg-neutral-900 text-neutral-300 border-neutral-800 hover:border-neutral-600"
                                }`}
                              >
                                {timer.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-black border border-neutral-800 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                              <span>Advanced Chat Privacy</span>
                            </p>
                            <p className="text-[11px] text-neutral-400 mt-0.5">
                              Disables chat export and blocks downloading or auto-saving shared media.
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={advancedPrivacyEnabled}
                            onClick={() => {
                              const nextMap = {
                                ...(discussionSettings.advancedPrivacyByRoom || {}),
                                [activeRoom.id]: !advancedPrivacyEnabled,
                              };
                              updateDiscussionSettings({ advancedPrivacyByRoom: nextMap });
                              setSettingsNotice(
                                !advancedPrivacyEnabled
                                  ? "Advanced Chat Privacy enabled."
                                  : "Advanced Chat Privacy turned off."
                              );
                            }}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer shrink-0 ${
                              advancedPrivacyEnabled
                                ? "bg-white text-black border-white"
                                : "bg-neutral-900 text-neutral-200 border-neutral-700 hover:border-white"
                            }`}
                          >
                            {advancedPrivacyEnabled ? "On" : "Off"}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-900">
                          <button
                            type="button"
                            disabled={advancedPrivacyEnabled}
                            onClick={handleExportChat}
                            className="px-3 py-1.5 rounded-full border border-neutral-700 hover:border-white text-[11px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {advancedPrivacyEnabled ? "Export Blocked" : "Export Chat (.txt)"}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Messaging Preferences */}
                  <div className="space-y-2">
                    <p className="text-xs font-mono uppercase tracking-wider text-neutral-400 px-1">
                      Messaging Preferences
                    </p>

                    {(
                      [
                        {
                          key: "enterToSend" as const,
                          label: "Press Enter to send",
                          desc: "Use Shift+Enter to insert a line break while drafting.",
                        },
                        {
                          key: "showInlineMediaPreviews" as const,
                          label: "Show inline image previews",
                          desc: "Display pictures directly inside chat bubbles.",
                        },
                        {
                          key: "compactDensity" as const,
                          label: "Compact message spacing",
                          desc: "Fit more replies on smaller screens.",
                        },
                        {
                          key: "messageSoundEnabled" as const,
                          label: "Message alert chimes",
                          desc: "Play subtle audio cue for new messages.",
                        },
                        {
                          key: "showOnlineStatus" as const,
                          label: "Share online status & last seen",
                          desc: "Allow peers to see when you are active on The Juris Review.",
                        },
                        {
                          key: "readReceiptsEnabled" as const,
                          label: "Read receipts",
                          desc: "Show delivery and read checkmarks on sent messages.",
                        },
                      ] as const
                    ).map((pref) => (
                      <label
                        key={pref.key}
                        className="p-3.5 rounded-xl bg-neutral-900/50 border border-neutral-800 flex items-center justify-between gap-3 cursor-pointer hover:border-neutral-700 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white">
                            {pref.label}
                          </p>
                          <p className="text-[11px] text-neutral-400">{pref.desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={discussionSettings[pref.key] !== false}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updateDiscussionSettings({ [pref.key]: checked });
                            if (pref.key === "showOnlineStatus" && profile?.uid) {
                              void updateUserPresence(profile.uid, checked);
                            }
                          }}
                          className="w-4 h-4 accent-white rounded shrink-0 cursor-pointer"
                        />
                      </label>
                    ))}

                    {/* Chat Backdrop Pattern */}
                    <div className="p-3.5 rounded-xl bg-neutral-900/50 border border-neutral-800 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white">
                          Chat wallpaper
                        </p>
                        <p className="text-[11px] text-neutral-400">
                          Choose dot grid pattern or solid dark monochrome.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(
                          [
                            { id: "subtle-grid" as const, label: "Pattern" },
                            { id: "plain" as const, label: "Solid" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateDiscussionSettings({ chatWallpaper: opt.id })
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                              (discussionSettings.chatWallpaper || "subtle-grid") ===
                              opt.id
                                ? "bg-white text-black border-white font-semibold"
                                : "border-neutral-700 text-neutral-300 hover:border-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Personal Profile Avatar Quick Switcher */}
                  <div className="p-3.5 rounded-xl bg-neutral-900/40 border border-neutral-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <MemberAvatar
                        name={profile.displayName}
                        avatarUrl={memberMap[profile.uid]?.avatarUrl || profile.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {profile.displayName}
                        </p>
                        <p className="text-[10px] text-neutral-400 truncate">
                          Your profile photo across chats
                        </p>
                      </div>
                    </div>
                    {onUpdateProfileAvatar && (
                      <button
                        type="button"
                        disabled={uploadingQuickAvatar}
                        onClick={() => quickAvatarInputRef.current?.click()}
                        className="px-3 py-1 rounded-full bg-white text-black text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        {uploadingQuickAvatar ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        <span>Change</span>
                      </button>
                    )}
                  </div>

                  {/* Chamber Confidentiality & Encryption Info */}
                  <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Messages and audio calls are protected under The Juris Review verified chamber network. Access is restricted to confirmed members.
                    </p>
                  </div>

                  {/* Room Actions / Danger Zone */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-900">
                    {activePrivateChat && activePrivateChat.kind === "group" && (
                      <button
                        type="button"
                        disabled={leavingGroup}
                        onClick={() => {
                          setDeleteConfirmError(null);
                          setConfirmLeaveGroupTarget({
                            id: activePrivateChat.id,
                            title: activePrivateChat.title,
                          });
                        }}
                        className="min-h-[36px] px-3.5 rounded-full border border-neutral-700 hover:border-white text-xs font-medium text-neutral-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{leavingGroup ? "Leaving..." : "Leave Group"}</span>
                      </button>
                    )}

                    {activeHeaderInfo?.canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          requestDeleteCurrentRoom();
                        }}
                        className="min-h-[36px] px-3.5 rounded-full border border-neutral-700 text-neutral-300 hover:border-white hover:text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Room</span>
                      </button>
                    )}
                  </div>
                  </div>
                </div>
              )}

              {settingsNotice && (
                <div className="px-4 pb-3">
                  <p
                    role="status"
                    className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3.5 py-2.5"
                  >
                    {settingsNotice}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Delete Message(s) Choice Modal (For Me vs For Everyone) */}
      {deleteTargetMsgs.length > 0 && profile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-msg-dialog-title"
          onClick={() => setDeleteTargetMsgs([])}
        >
          <div
            className="w-full max-w-sm bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="delete-msg-dialog-title"
                  className="font-display text-lg font-semibold text-white"
                >
                  {deleteTargetMsgs.length === 1
                    ? "Delete Message?"
                    : `Delete ${deleteTargetMsgs.length} Messages?`}
                </h2>
                <p className="text-xs text-neutral-400 mt-1 line-clamp-2">
                  {deleteTargetMsgs.length === 1
                    ? deleteTargetMsgs[0].body ||
                      deleteTargetMsgs[0].attachments?.[0]?.name ||
                      "Selected message"
                    : `${deleteTargetMsgs.length} selected messages will be removed.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetMsgs([])}
                aria-label="Close delete dialog"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmError(null);
                  setConfirmDeleteMsgs({
                    mode: "me",
                    msgs: deleteTargetMsgs,
                  });
                  setDeleteTargetMsgs([]);
                }}
                className="w-full min-h-[42px] px-4 rounded-xl border border-neutral-700 bg-neutral-900 hover:border-white text-xs font-semibold text-white cursor-pointer text-center"
              >
                Delete for me
              </button>

              {deleteTargetMsgs.every((m) => canDeleteMessageForEveryone(m)) && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmError(null);
                    setConfirmDeleteMsgs({
                      mode: "everyone",
                      msgs: deleteTargetMsgs,
                    });
                    setDeleteTargetMsgs([]);
                  }}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer text-center"
                >
                  Delete for everyone
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeleteTargetMsgs([])}
                className="w-full min-h-[38px] px-4 rounded-xl text-xs font-medium text-neutral-400 hover:text-white cursor-pointer text-center"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Message Modal (Single-Tap or Multi-Select) */}
      {forwardSourceMsg && profile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forward-msg-dialog-title"
          onClick={() => {
            setForwardSourceMsg(null);
            setForwardSelectedTargets([]);
          }}
        >
          <div
            className="w-full max-w-md max-h-[82vh] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2
                  id="forward-msg-dialog-title"
                  className="font-display text-lg font-semibold text-white inline-flex items-center gap-2"
                >
                  <Forward className="w-4 h-4" />
                  <span>Forward Message</span>
                </h2>
                <p className="text-xs text-neutral-400 truncate mt-0.5">
                  {forwardSourceMsg.body ||
                    forwardSourceMsg.attachments?.[0]?.name ||
                    "Attachment"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setForwardSourceMsg(null);
                  setForwardSelectedTargets([]);
                }}
                aria-label="Close forward modal"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {privateChats.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Private Chats &amp; Groups
                  </p>
                  <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-black">
                    {privateChats.map((chat) => {
                      const peer = getPrivatePeer(chat, profile.uid);
                      const label =
                        chat.kind === "dm" && peer
                          ? memberMap[peer.uid]?.displayName || peer.displayName
                          : chat.title;
                      const targetKey = `private:${chat.id}`;
                      const isChecked = forwardSelectedTargets.some(
                        (t) => t.kind === "private" && t.id === chat.id
                      );
                      return (
                        <div
                          key={chat.id}
                          onClick={() =>
                            setForwardSelectedTargets((prev) =>
                              prev.some((t) => t.kind === "private" && t.id === chat.id)
                                ? prev.filter((t) => !(t.kind === "private" && t.id === chat.id))
                                : [...prev, { kind: "private", id: chat.id }]
                            )
                          }
                          className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-neutral-900/60 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              aria-label={`Select ${label}`}
                              className="w-4 h-4 accent-white shrink-0 pointer-events-none"
                            />
                            <span className="text-xs font-medium text-white truncate">
                              {label}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={forwardingTargetKey !== null}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleForwardToRoom({
                                kind: "private",
                                id: chat.id,
                              });
                            }}
                            className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer shrink-0 inline-flex items-center gap-1"
                          >
                            {forwardingTargetKey === targetKey ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Send</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {canAccessChamber && visibleChamberRooms.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Members &amp; Founders Chamber
                  </p>
                  <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-black">
                    {visibleChamberRooms.map((room) => {
                      const targetKey = `chamber:${room.id}`;
                      const isChecked = forwardSelectedTargets.some(
                        (t) => t.kind === "chamber" && t.id === room.id
                      );
                      return (
                        <div
                          key={room.id}
                          onClick={() =>
                            setForwardSelectedTargets((prev) =>
                              prev.some((t) => t.kind === "chamber" && t.id === room.id)
                                ? prev.filter((t) => !(t.kind === "chamber" && t.id === room.id))
                                : [...prev, { kind: "chamber", id: room.id }]
                            )
                          }
                          className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-neutral-900/60 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              aria-label={`Select ${room.title}`}
                              className="w-4 h-4 accent-white shrink-0 pointer-events-none"
                            />
                            <span className="text-xs font-medium text-white truncate">
                              {room.title}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={forwardingTargetKey !== null}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleForwardToRoom({
                                kind: "chamber",
                                id: room.id,
                              });
                            }}
                            className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer shrink-0 inline-flex items-center gap-1"
                          >
                            {forwardingTargetKey === targetKey ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Send</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {threads.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Public Discussion Topics
                  </p>
                  <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-black">
                    {threads.map((th) => {
                      const targetKey = `public:${th.id}`;
                      const isChecked = forwardSelectedTargets.some(
                        (t) => t.kind === "public" && t.id === th.id
                      );
                      return (
                        <div
                          key={th.id}
                          onClick={() =>
                            setForwardSelectedTargets((prev) =>
                              prev.some((t) => t.kind === "public" && t.id === th.id)
                                ? prev.filter((t) => !(t.kind === "public" && t.id === th.id))
                                : [...prev, { kind: "public", id: th.id }]
                            )
                          }
                          className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-neutral-900/60 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              aria-label={`Select ${th.title}`}
                              className="w-4 h-4 accent-white shrink-0 pointer-events-none"
                            />
                            <span className="text-xs font-medium text-white truncate">
                              {th.title}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={forwardingTargetKey !== null}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleForwardToRoom({
                                kind: "public",
                                id: th.id,
                              });
                            }}
                            className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer shrink-0 inline-flex items-center gap-1"
                          >
                            {forwardingTargetKey === targetKey ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Send</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {forwardSelectedTargets.length > 0 && (
              <div className="px-4 py-3 bg-neutral-900 border-t border-neutral-800 flex items-center justify-between gap-3 shrink-0">
                <span className="text-xs text-neutral-300 font-medium">
                  {forwardSelectedTargets.length} selected
                </span>
                <button
                  type="button"
                  disabled={forwardingTargetKey !== null}
                  onClick={() => void handleForwardToMultipleRooms()}
                  className="min-h-[36px] px-4 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {forwardingTargetKey === "multi" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Forward to {forwardSelectedTargets.length}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Clickable Member / User Info Modal */}
      <MemberProfileModal
        member={inspectedMember}
        currentUid={profile?.uid}
        blockedUids={blockedUids}
        nowTick={presenceNowTick}
        startingChat={startingPrivateChat}
        uploadingAvatar={uploadingQuickAvatar}
        onClose={() => setInspectedMember(null)}
        onChangeOwnAvatar={
          onUpdateProfileAvatar
            ? () => quickAvatarInputRef.current?.click()
            : undefined
        }
        onSaveSelfTags={(username, roleTag) => {
          const next = { username, roleTag };
          setSelfTags(next);
          try {
            localStorage.setItem("tjr_self_custom_tags_v1", JSON.stringify(next));
          } catch {}
          setInspectedMember((prev) =>
            prev ? { ...prev, username: username || undefined, roleTag: roleTag || undefined } : prev
          );
        }}
        onMessagePrivately={(target) => {
          setInspectedMember(null);
          void handleOpenDirectChatWithUser({
            uid: target.uid,
            displayName: target.displayName,
            track: target.lawLevel,
            country: target.country,
            avatarUrl: target.avatarUrl,
          });
        }}
        onBlockUser={async (uid, displayName) => {
          setInspectedMember(null);
          setDeleteConfirmError(null);
          setConfirmBlockTarget({ uid, displayName });
        }}
        onUnblockUser={async (uid, displayName) => {
          await handleUnblockUserDirect(uid, displayName);
        }}
        onReportUser={(target) => {
          setInspectedMember(null);
          setReportTarget({
            uid: target.uid,
            displayName: target.displayName,
            contextRoomId: activeRoom?.id,
          });
        }}
      />

      {/* Long-Press / Context-Menu Options Modal for Discussions Rail */}
      {roomActionTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-action-dialog-title"
          onClick={() => setRoomActionTarget(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-900 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-400">
                  {roomActionTarget.subtitle}
                </p>
                <h2
                  id="room-action-dialog-title"
                  className="font-display text-base font-semibold text-white truncate mt-0.5"
                >
                  {roomActionTarget.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRoomActionTarget(null)}
                aria-label="Close discussion options"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2 flex flex-col gap-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  if (roomActionTarget.matchedMsgId) {
                    pendingScrollMsgRef.current = roomActionTarget.matchedMsgId;
                  }
                  setActiveRoom({
                    kind: roomActionTarget.kind,
                    id: roomActionTarget.id,
                  });
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-white cursor-pointer transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-neutral-300 shrink-0" />
                <span>Open Discussion</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  togglePinChatKey(roomActionTarget.chatKey);
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-white cursor-pointer transition-colors"
              >
                {roomActionTarget.isPinned ? (
                  <>
                    <PinOff className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Unpin from Top</span>
                  </>
                ) : (
                  <>
                    <Pin className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Pin to Top</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleFavoriteChatKey(roomActionTarget.chatKey);
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-white cursor-pointer transition-colors"
              >
                <Star
                  className={`w-4 h-4 shrink-0 ${
                    favoriteChatKeys.includes(roomActionTarget.chatKey)
                      ? "text-white fill-white"
                      : "text-neutral-300"
                  }`}
                />
                <span>
                  {favoriteChatKeys.includes(roomActionTarget.chatKey)
                    ? "Remove from Favorites"
                    : "Add to Favorites"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleMarkUnreadKey(roomActionTarget.chatKey);
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-white cursor-pointer transition-colors"
              >
                <CheckCheck className="w-4 h-4 text-neutral-300 shrink-0" />
                <span>
                  {markedUnreadKeys.includes(roomActionTarget.chatKey)
                    ? "Mark as Read"
                    : "Mark as Unread"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMuteModalRoom({
                    roomId: roomActionTarget.id,
                    title: roomActionTarget.title,
                  });
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-white cursor-pointer transition-colors"
              >
                {isRoomCurrentlyMuted(roomActionTarget.id) ? (
                  <>
                    <Bell className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Mute Settings (Muted)</span>
                  </>
                ) : (
                  <>
                    <BellOff className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Mute Notifications</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleArchiveChatKey(roomActionTarget.chatKey);
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-white cursor-pointer transition-colors"
              >
                {roomActionTarget.isArchived ? (
                  <>
                    <ArchiveRestore className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Unarchive Chat</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Archive Chat</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleClearActiveChat({
                    kind: roomActionTarget.kind,
                    id: roomActionTarget.id,
                  });
                  setRoomActionTarget(null);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-neutral-200 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4 text-neutral-400 shrink-0" />
                <span>Clear Chat</span>
              </button>

              {roomActionTarget.kind === "private" &&
                privateChats.find((c) => c.id === roomActionTarget.id)?.kind === "group" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmError(null);
                      setConfirmLeaveGroupTarget({
                        id: roomActionTarget.id,
                        title: roomActionTarget.title,
                      });
                      setRoomActionTarget(null);
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-medium text-neutral-200 border-t border-neutral-900 mt-1 pt-3 cursor-pointer transition-colors"
                  >
                    <LogOut className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Leave Group</span>
                  </button>
                )}

              {roomActionTarget.canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmError(null);
                    setConfirmDeleteRoomTarget({
                      kind: roomActionTarget.kind,
                      id: roomActionTarget.id,
                      title: roomActionTarget.title,
                    });
                    setRoomActionTarget(null);
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-neutral-900 flex items-center gap-3 font-semibold text-white border-t border-neutral-900 mt-1 pt-3 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4 text-neutral-300 shrink-0" />
                  <span>
                    {roomActionTarget.kind === "private"
                      ? "Delete Chat"
                      : roomActionTarget.kind === "chamber"
                        ? "Delete Chamber Room"
                        : "Delete Discussion"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Deleting a Discussion / Room */}
      <ConfirmDeletionDialog
        open={Boolean(confirmDeleteRoomTarget)}
        title={
          confirmDeleteRoomTarget?.kind === "private"
            ? "Delete Private Chat?"
            : confirmDeleteRoomTarget?.kind === "chamber"
              ? "Delete Chamber Room?"
              : "Delete Public Discussion?"
        }
        itemLabel={confirmDeleteRoomTarget?.title}
        description="This discussion thread and its messages will be permanently deleted for all participants."
        confirmLabel="Delete Discussion"
        loading={deletingConfirm}
        error={deleteConfirmError}
        onCancel={() => {
          if (!deletingConfirm) {
            setConfirmDeleteRoomTarget(null);
            setDeleteConfirmError(null);
          }
        }}
        onConfirm={async () => {
          if (!confirmDeleteRoomTarget) return;
          setDeletingConfirm(true);
          setDeleteConfirmError(null);
          try {
            await handleDeleteRoomByTarget(confirmDeleteRoomTarget);
            setConfirmDeleteRoomTarget(null);
          } catch (err) {
            setDeleteConfirmError(
              formatDiscussionError(err, "Unable to delete this discussion.")
            );
          } finally {
            setDeletingConfirm(false);
          }
        }}
      />

      {/* Confirmation Dialog for Deleting Discussion Message(s) */}
      <ConfirmDeletionDialog
        open={Boolean(confirmDeleteMsgs)}
        title={
          confirmDeleteMsgs?.mode === "everyone"
            ? confirmDeleteMsgs.msgs.length === 1
              ? "Delete Message for Everyone?"
              : `Delete ${confirmDeleteMsgs.msgs.length} Messages for Everyone?`
            : confirmDeleteMsgs?.msgs.length === 1
              ? "Remove Message for You?"
              : `Remove ${confirmDeleteMsgs?.msgs.length ?? 0} Messages for You?`
        }
        itemLabel={
          confirmDeleteMsgs?.msgs.length === 1
            ? confirmDeleteMsgs.msgs[0].body ||
              confirmDeleteMsgs.msgs[0].attachments?.[0]?.name ||
              "Selected message"
            : `${confirmDeleteMsgs?.msgs.length ?? 0} selected messages`
        }
        description={
          confirmDeleteMsgs?.mode === "everyone"
            ? "This message will be permanently removed from the conversation for everyone."
            : "This message will be hidden from your personal view."
        }
        confirmLabel={
          confirmDeleteMsgs?.mode === "everyone"
            ? "Delete for Everyone"
            : "Delete for Me"
        }
        loading={deletingConfirm}
        error={deleteConfirmError}
        onCancel={() => {
          if (!deletingConfirm) {
            setConfirmDeleteMsgs(null);
            setDeleteConfirmError(null);
          }
        }}
        onConfirm={async () => {
          if (!confirmDeleteMsgs) return;
          setDeletingConfirm(true);
          setDeleteConfirmError(null);
          try {
            const ids = confirmDeleteMsgs.msgs.map((m) => m.id);
            if (confirmDeleteMsgs.mode === "everyone") {
              await handleDeleteMessagesForEveryone(ids);
            } else {
              await handleDeleteMessagesForMe(ids);
            }
            setConfirmDeleteMsgs(null);
          } catch (err) {
            setDeleteConfirmError(
              formatDiscussionError(err, "Unable to delete message(s).")
            );
          } finally {
            setDeletingConfirm(false);
          }
        }}
      />

      {/* Confirmation Dialog for Removing a Group Member */}
      <ConfirmDeletionDialog
        open={Boolean(confirmRemoveMemberTarget)}
        title="Remove Member from Group?"
        itemLabel={confirmRemoveMemberTarget?.displayName}
        description="This participant will no longer see new messages or participate in this private group."
        confirmLabel="Remove Member"
        loading={deletingConfirm}
        error={deleteConfirmError}
        onCancel={() => {
          if (!deletingConfirm) {
            setConfirmRemoveMemberTarget(null);
            setDeleteConfirmError(null);
          }
        }}
        onConfirm={handleConfirmRemoveGroupMember}
      />

      {/* Confirmation Dialog Before Leaving Any Group */}
      <ConfirmDeletionDialog
        open={Boolean(confirmLeaveGroupTarget)}
        eyebrow="Confirm Departure"
        title="Leave Group?"
        itemLabel={confirmLeaveGroupTarget?.title}
        description="You will no longer receive messages from this group unless a group admin adds you back."
        confirmLabel="Leave Group"
        loadingLabel="Leaving..."
        icon={<LogOut className="w-4 h-4" />}
        confirmIcon={<LogOut className="w-3.5 h-3.5" />}
        loading={leavingGroup}
        error={deleteConfirmError}
        onCancel={() => {
          if (!leavingGroup) {
            setConfirmLeaveGroupTarget(null);
            setDeleteConfirmError(null);
          }
        }}
        onConfirm={async () => {
          if (!confirmLeaveGroupTarget) return;
          setDeleteConfirmError(null);
          try {
            await handleLeavePrivateGroup(confirmLeaveGroupTarget.id);
            setConfirmLeaveGroupTarget(null);
          } catch (err) {
            setDeleteConfirmError(
              err instanceof Error ? err.message : "Could not leave group right now."
            );
          }
        }}
      />

      {/* Confirmation Dialog for Blocking a User */}
      <ConfirmDeletionDialog
        open={Boolean(confirmBlockTarget)}
        eyebrow="Block Contact"
        title={
          confirmBlockTarget
            ? `Block ${confirmBlockTarget.displayName}?`
            : "Block Contact?"
        }
        itemLabel={confirmBlockTarget?.displayName}
        description="Blocked contacts can no longer send you direct messages, and their messages in shared rooms will stay hidden unless you choose to view them."
        confirmLabel="Block User"
        loadingLabel="Blocking..."
        icon={<Ban className="w-4 h-4" />}
        confirmIcon={<Ban className="w-3.5 h-3.5" />}
        loading={deletingConfirm}
        error={deleteConfirmError}
        onCancel={() => {
          if (!deletingConfirm) {
            setConfirmBlockTarget(null);
            setDeleteConfirmError(null);
          }
        }}
        onConfirm={async () => {
          if (!confirmBlockTarget) return;
          setDeletingConfirm(true);
          setDeleteConfirmError(null);
          try {
            await handleConfirmBlockUser(
              confirmBlockTarget.uid,
              confirmBlockTarget.displayName
            );
            setConfirmBlockTarget(null);
          } catch (err) {
            setDeleteConfirmError(
              formatDiscussionError(err, "Unable to block user right now.")
            );
          } finally {
            setDeletingConfirm(false);
          }
        }}
      />

      {/* WhatsApp-Style Report User Modal */}
      <ReportUserModal
        target={reportTarget}
        alreadyBlocked={Boolean(reportTarget && blockedUids.includes(reportTarget.uid))}
        onClose={() => setReportTarget(null)}
        onSubmit={handleSubmitReport}
      />

      {/* Poll Creator / Editor Modal */}
      <PollCreatorModal
        open={pollCreatorOpen || Boolean(editingPollTarget)}
        initialPoll={editingPollTarget?.poll ?? null}
        onClose={() => {
          setPollCreatorOpen(false);
          setEditingPollTarget(null);
        }}
        onCreatePoll={(poll) => {
          if (editingPollTarget) {
            void handleSaveEditedPoll(poll);
          } else {
            void handleSendPoll(poll);
          }
        }}
      />

      {/* Pin Duration Modal */}
      {pinDurationTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose pin duration"
          onClick={() => setPinDurationTarget(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-neutral-950 border border-neutral-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pin className="w-4 h-4 text-white" />
                <h2 className="text-sm font-semibold text-white">Pin Message</h2>
              </div>
              <button
                type="button"
                onClick={() => setPinDurationTarget(null)}
                aria-label="Cancel pin"
                className="p-1.5 rounded-full text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              Choose how long this message stays pinned at the top of the conversation.
            </p>
            <div className="space-y-2">
              {(
                [
                  { id: "24h" as const, label: "24 hours" },
                  { id: "7d" as const, label: "7 days" },
                  { id: "30d" as const, label: "30 days" },
                  { id: "permanent" as const, label: "Permanent (until unpinned)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    const msg = pinDurationTarget;
                    setPinDurationTarget(null);
                    void handlePinMessage(msg, opt.id);
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-white text-xs font-medium text-white cursor-pointer transition-colors"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Starred Messages & Folders Modal */}
      {starredFoldersModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Starred Messages and Folders"
          onClick={() => setStarredFoldersModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="px-4 py-3.5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-white fill-white" />
                <h2 className="text-sm font-semibold text-white">
                  Starred Messages &amp; Folders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStarredFoldersModalOpen(false)}
                aria-label="Close starred folders"
                className="p-1.5 rounded-full text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto flex-1 text-xs">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createStarredFolder(newStarredFolderName);
                  setNewStarredFolderName("");
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newStarredFolderName}
                  onChange={(e) => setNewStarredFolderName(e.target.value)}
                  maxLength={32}
                  placeholder="New folder name (e.g. Case Law)..."
                  className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
                <button
                  type="submit"
                  disabled={!newStarredFolderName.trim()}
                  className="px-3.5 py-2 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  Create
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveStarredFolder("all")}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer ${
                    activeStarredFolder === "all"
                      ? "bg-white text-black border-white font-semibold"
                      : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-600"
                  }`}
                >
                  All Folders
                </button>
                {starredFoldersState.folders.map((folder) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setActiveStarredFolder(folder)}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer ${
                      activeStarredFolder === folder
                        ? "bg-white text-black border-white font-semibold"
                        : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-600"
                    }`}
                  >
                    {folder}
                  </button>
                ))}
              </div>

              {(() => {
                const starredInActive = activeRoom
                  ? messages
                      .filter(
                        (m) =>
                          profile?.uid &&
                          m.starredByUids?.includes(profile.uid) &&
                          !m.hiddenForUids?.includes(profile.uid)
                      )
                      .map((m) => ({
                        msgKey: `${activeRoom.kind}:${activeRoom.id}:${m.id}`,
                        roomKind: activeRoom.kind,
                        roomId: activeRoom.id,
                        msgId: m.id,
                        senderName: memberMap[m.senderUid]?.displayName || m.senderName,
                        body:
                          m.body.trim() ||
                          m.attachments?.[0]?.name ||
                          "Attachment",
                        createdAtLabel: m.createdAtLabel,
                      }))
                  : [];

                const seenKeys = new Set(starredInActive.map((x) => x.msgKey));
                const assignedFromCache = Object.entries(
                  starredFoldersState.assignments
                )
                  .filter(([k]) => !seenKeys.has(k))
                  .map(([msgKey]) => {
                    const parts = msgKey.split(":");
                    const roomKind = parts[0] as "private" | "public" | "chamber";
                    const roomId = parts[1] || "";
                    const msgId = parts.slice(2).join(":");
                    const cached = roomMsgCache[`${roomKind}:${roomId}`]?.find(
                      (c) => c.id === msgId
                    );
                    if (!cached) return null;
                    return {
                      msgKey,
                      roomKind,
                      roomId,
                      msgId,
                      senderName: cached.senderName,
                      body: cached.body || cached.attNames || "Starred message",
                      createdAtLabel: new Date(cached.createdAtMs).toLocaleDateString(),
                    };
                  })
                  .filter((x): x is NonNullable<typeof x> => Boolean(x));

                const items = [...starredInActive, ...assignedFromCache].filter(
                  (item) =>
                    activeStarredFolder === "all" ||
                    starredFoldersState.assignments[item.msgKey] === activeStarredFolder
                );

                if (items.length === 0) {
                  return (
                    <div className="py-10 text-center text-neutral-400 border border-dashed border-neutral-800 rounded-xl">
                      No starred messages in this folder yet. Star any message in a chat to organize it here.
                    </div>
                  );
                }

                return (
                  <div className="divide-y divide-neutral-900 border border-neutral-800 rounded-xl bg-black">
                    {items.map((item) => (
                      <div key={item.msgKey} className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white truncate">
                            {item.senderName}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                            {item.createdAtLabel}
                          </span>
                        </div>
                        <p className="text-neutral-300 line-clamp-2">{item.body}</p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <select
                            value={
                              starredFoldersState.assignments[item.msgKey] || "none"
                            }
                            onChange={(e) =>
                              assignStarredFolder(item.msgKey, e.target.value)
                            }
                            aria-label="Select folder for starred message"
                            className="px-2 py-1 rounded-lg bg-neutral-900 border border-neutral-700 text-[10px] text-white focus:outline-none focus:border-white"
                          >
                            <option value="none">Unfiled</option>
                            {starredFoldersState.folders.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setStarredFoldersModalOpen(false);
                              if (
                                activeRoom?.kind === item.roomKind &&
                                activeRoom?.id === item.roomId
                              ) {
                                scrollToMessage(item.msgId);
                              } else {
                                pendingScrollMsgRef.current = item.msgId;
                                setActiveRoom({
                                  kind: item.roomKind,
                                  id: item.roomId,
                                });
                              }
                            }}
                            className="px-2.5 py-1 rounded-full bg-white text-black text-[10px] font-semibold hover:bg-neutral-200 cursor-pointer"
                          >
                            Jump to message
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Contact Card Picker Modal */}
      <ContactPickerModal
        open={contactPickerOpen}
        members={memberDirectory.filter((m) => m.uid !== profile?.uid)}
        onClose={() => setContactPickerOpen(false)}
        onSelectContact={(contact) => {
          void handleSendContactCard(contact);
        }}
      />

      {/* Message Info / Reactions Inspector Modal */}
      <MessageInfoModal
        open={Boolean(msgInfoTarget)}
        message={msgInfoTarget?.msg || null}
        mode={msgInfoTarget?.mode || "info"}
        currentUid={profile?.uid}
        resolveMemberName={(uid) => {
          if (uid === profile?.uid) {
            return { name: profile.displayName || "You", avatarUrl: profile.avatarUrl };
          }
          const m = memberMap[uid];
          return { name: m?.displayName || "Member", avatarUrl: m?.avatarUrl };
        }}
        onRemoveMyReaction={(messageId, emoji) => {
          void handleToggleReaction(messageId, emoji);
        }}
        onClose={() => setMsgInfoTarget(null)}
      />

      {/* Timed Mute Notifications Modal (8h / 1w / Always / Unmute) */}
      <TimedMuteModal
        open={Boolean(muteModalRoom)}
        roomTitle={muteModalRoom?.title || "Chat"}
        isCurrentlyMuted={muteModalRoom ? isRoomCurrentlyMuted(muteModalRoom.roomId) : false}
        onSelectDuration={(durationMs) => {
          if (muteModalRoom) {
            handleApplyTimedMute(muteModalRoom.roomId, durationMs);
          }
        }}
        onClose={() => setMuteModalRoom(null)}
      />

      {/* Scheduled Messages Queue Modal */}
      {scheduledMsgModalOpen && (
        <ScheduledMessagesModal
          open={scheduledMsgModalOpen}
          onClose={() => setScheduledMsgModalOpen(false)}
          activeRoomTitle={activeHeaderInfo?.title || "Discussion"}
          initialDraftBody={replyText}
          queuedMessages={scheduledMessages}
          onSchedule={({ body, sendAtMs }) => {
            if (!activeRoom) return;
            const nextItem: ScheduledMessageItem = {
              id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              roomKind: activeRoom.kind,
              roomId: activeRoom.id,
              roomTitle: activeHeaderInfo?.title || "Discussion",
              body,
              sendAtMs,
              createdAtMs: Date.now(),
            };
            setScheduledMessages((prev) => {
              const next = [...prev, nextItem].sort((a, b) => a.sendAtMs - b.sendAtMs);
              try {
                localStorage.setItem("tjr_scheduled_msgs_v1", JSON.stringify(next));
              } catch {}
              return next;
            });
          }}
          onSendNow={(id) => {
            const target = scheduledMessages.find((m) => m.id === id);
            if (!target) return;
            setScheduledMessages((prev) => {
              const next = prev.filter((m) => m.id !== id);
              try {
                localStorage.setItem("tjr_scheduled_msgs_v1", JSON.stringify(next));
              } catch {}
              return next;
            });
            void sendMessageToActiveRoom({
              body: target.body,
              targetRoom: { kind: target.roomKind, id: target.roomId },
            }).catch((err) => {
              setChatError(formatDiscussionError(err, "Could not send scheduled message."));
            });
          }}
          onDelete={(id) => {
            setScheduledMessages((prev) => {
              const next = prev.filter((m) => m.id !== id);
              try {
                localStorage.setItem("tjr_scheduled_msgs_v1", JSON.stringify(next));
              } catch {}
              return next;
            });
          }}
        />
      )}

      {/* Room QR Code Invite Modal */}
      <QrInviteModal
        open={qrInviteOpen}
        roomTitle={activeHeaderInfo?.title || "The Juris Review"}
        inviteLink={
          typeof window !== "undefined" && activeRoom
            ? `${window.location.origin}/?room=${encodeURIComponent(activeRoom.kind)}:${encodeURIComponent(activeRoom.id)}`
            : ""
        }
        onClose={() => setQrInviteOpen(false)}
      />

      {activeChamberRoom && (
        <ChamberMemberDesk
          open={chamberDeskOpen}
          chamberId={activeChamberRoom.id}
          chamberTitle={activeChamberRoom.title}
          profile={profile}
          articles={articles}
          onClose={() => setChamberDeskOpen(false)}
          onJumpToMessage={(messageId) => {
            setChamberDeskOpen(false);
            scrollToMessage(messageId);
          }}
          onCiteInChamber={(citationText) => {
            setChamberDeskOpen(false);
            setReplyText((prev) =>
              prev.trim() ? `${prev}\n${citationText}` : citationText
            );
          }}
          onOpenArticleInReader={(articleId) => {
            setChamberDeskOpen(false);
            onOpenArticle?.(articleId);
          }}
        />
      )}
    </div>
  );
}
