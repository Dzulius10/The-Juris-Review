import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { deleteUser, onAuthStateChanged } from "firebase/auth";
import { Phone, PhoneIncoming, PhoneOff, Video, Volume2, VolumeX } from "lucide-react";
import { tjrLogoUrl } from "./assets/media";
import { AccountSuspendedScreen } from "./components/AccountSuspendedScreen";
import { AboutView } from "./components/AboutView";
import { AskAIView } from "./components/AskAIView";
import { AuthView } from "./components/AuthView";
import { AuthorCardModal } from "./components/AuthorCardModal";
import { ChannelsView } from "./components/ChannelsView";
import { DiscussionCallPanel } from "./components/DiscussionCallPanel";
import { CallsView } from "./components/CallsView";
import { ActiveCallSession, DiscussionsView } from "./components/DiscussionsView";
import {
  EssayForwardPickerModal,
  ForwardTargetPayload,
} from "./components/EssayForwardPickerModal";
import { FlashcardsView } from "./components/FlashcardsView";
import { FounderUsersView } from "./components/FounderUsersView";
import { FounderView } from "./components/FounderView";
import { FrontPage } from "./components/FrontPage";
import { ImportModal } from "./components/ImportModal";
import { MemberAvatar } from "./components/MemberAvatar";
import { OfflineIndicator } from "./components/OfflineIndicator";
import {
  computeStreaks,
  ProgressDashboard,
  toLocalDateKey,
} from "./components/ProgressDashboard";
import { PublishEssayModal } from "./components/PublishEssayModal";
import { ReaderView } from "./components/ReaderView";
import { SummarizerModal } from "./components/SummarizerModal";
import { AppNavTab, TopBar } from "./components/TopBar";
import { CURATED_ARTICLES } from "./data/articles";
import {
  auth,
  cancelCallInvitesForRoom,
  createAccountWithEmail,
  createCallInvite,
  createOrOpenPrivateChat,
  deleteCurrentUserAccount,
  deleteEssaySubmission,
  deletePublishedEssay,
  deleteUserAiChat,
  deleteUserCustomArticle,
  deleteUserFlashcard,
  deleteUserNote,
  loadOrCreateUserAccount,
  markEssaySharedPlatform,
  publishEssay,
  respondToCallInvite,
  saveUserAiChat,
  saveUserCustomArticle,
  saveUserFlashcard,
  saveUserNote,
  sendPasswordReset,
  sendVerificationToCurrentUser,
  signInWithEmail,
  signOutAccount,
  submitEssayForApproval,
  submitModerationAppeal,
  subscribeCallInviteStatus,
  subscribeDiscussions,
  subscribeFounderNotices,
  subscribeIncomingCallInvites,
  subscribeOwnRoleGrant,
  subscribePublishedArticles,
  subscribeUserAiChats,
  subscribeUserCustomArticles,
  subscribeUserEssaySubmissions,
  subscribeUserFlashcards,
  subscribeUserModeration,
  subscribeUserNotes,
  updateUserAccountFields,
  updateUserPresence,
} from "./firebase";
import {
  AiChatSession,
  AppUserDirectoryEntry,
  ArticleMediaItem,
  DiscussionThread,
  EditorialColumn,
  EssaySubmission,
  Flashcard,
  FounderNotice,
  JournalArticle,
  LegalSubject,
  MarginNote,
  NotificationPrefs,
  ReaderPreferences,
  StudentProfile,
  UserModerationStatus,
} from "./types/journal";
import { buildCustomArticle, buildPublishedArticle } from "./utils/articleText";
import {
  clearQueuedWrites,
  subscribeBackgroundSyncStatus,
  triggerBackgroundSync,
} from "./services/backgroundSync";
import {
  checkAndTriggerDailyStudyReminder,
  getNotificationPrefs,
  pushAppNotification,
  subscribeNotificationPrefs,
  triggerIncomingCallSystemNotification,
} from "./services/notifications";

interface IncomingCallInvite {
  inviteId?: string;
  callId: string;
  roomId: string;
  roomKind: "private" | "public" | "chamber";
  roomTitle: string;
  mode: "audio" | "video";
  callerUid: string;
  callerName: string;
  callerAvatarUrl?: string;
  targetUids: string[];
  createdAtMs: number;
}

const STORAGE_KEYS = {
  bookmarks: "tjr_bookmarks_v1",
  endorsed: "tjr_endorsed_v1",
  queued: "tjr_queued_v1",
  progress: "tjr_progress_v1",
  studyByDate: "tjr_study_seconds_by_date_v1",
  totalStudy: "tjr_total_study_seconds_v1",
  dailyGoal: "tjr_daily_goal_minutes_v1",
  notes: "tjr_notes_v1",
  flashcards: "tjr_flashcards_v1",
  customArticles: "tjr_custom_articles_v1",
  aiChats: "tjr_ai_chats_v1",
  preferences: "tjr_preferences_v1",
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatFriendlyAuthError(err: unknown): string {
  let raw = err instanceof Error ? err.message : String(err);
  if (raw.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) raw = parsed.error;
    } catch {
      // keep raw
    }
  }
  if (raw.includes("ROLE_NOT_AUTHORIZED:")) {
    return raw.split("ROLE_NOT_AUTHORIZED:")[1] || raw;
  }
  if (raw.includes("ROLE_NOT_FOUNDER:")) {
    return raw.split("ROLE_NOT_FOUNDER:")[1] || raw;
  }
  if (
    raw.toLowerCase().includes("missing or insufficient permissions") ||
    raw.includes("permission-denied")
  ) {
    return "Account permission verification could not complete right now. Please try logging in again.";
  }
  if (raw.includes("auth/operation-not-allowed")) {
    return "Email/Password sign-in is not yet enabled in Firebase Console. Open project fleet-nirvana-q7cdj → Authentication → Sign-in method → Email/Password → Enable → Save.";
  }
  if (raw.includes("auth/email-already-in-use")) {
    return "An account with this email address already exists. Switch to Log In above to sign in.";
  }
  if (
    raw.includes("auth/invalid-credential") ||
    raw.includes("auth/wrong-password") ||
    raw.includes("auth/user-not-found")
  ) {
    return "Incorrect email or password. Please check your credentials or use Forgot password.";
  }
  if (raw.includes("auth/weak-password")) {
    return "Please choose a stronger password (at least 6 characters).";
  }
  if (raw.includes("auth/invalid-email")) {
    return "Please enter a valid email address.";
  }
  if (raw.includes("auth/network-request-failed")) {
    return "Network connection interrupted. Please check your internet connection and try again.";
  }
  if (raw.includes("auth/too-many-requests")) {
    return "Too many attempts right now. Please wait a minute and try again.";
  }
  return raw || "Unable to complete authentication.";
}

function primeAudioPlaybackGesture(): void {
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
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 150);
  } catch {
    // Ignore AudioContext restriction
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppNavTab>("issue");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [readerFocusMode, setReaderFocusMode] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [summarizerOpen, setSummarizerOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [userModeration, setUserModeration] = useState<UserModerationStatus | null>(
    null
  );
  const [moderationNowMs, setModerationNowMs] = useState(() => Date.now());
  const [emailVerified, setEmailVerified] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.dailyGoal, 30)
  );

  const [publishedArticles, setPublishedArticles] = useState<JournalArticle[]>([]);
  const [substackArticles, setSubstackArticles] = useState<JournalArticle[]>([]);
  const [isSyncingFeed, setIsSyncingFeed] = useState(false);
  const [feedSyncedCount, setFeedSyncedCount] = useState<number | null>(null);

  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.bookmarks, [])
  );
  const [endorsedIds, setEndorsedIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.endorsed, [])
  );
  const [queuedIds, setQueuedIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.queued, [])
  );
  const [requestedShelfSubTab, setRequestedShelfSubTab] = useState<{
    subTab: "saved" | "endorsed" | "queued" | "notes";
    nonce: number;
  } | null>(null);
  const [forwardPayload, setForwardPayload] = useState<ForwardTargetPayload | null>(
    null
  );
  const [authorModalState, setAuthorModalState] = useState<{
    authorName: string;
    referenceArticle?: JournalArticle;
  } | null>(null);
  const [activeHighlightQuote, setActiveHighlightQuote] = useState<string | null>(
    null
  );
  const preCompleteProgressRef = useRef<Record<string, number>>({});
  const [readingProgress, setReadingProgress] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>(STORAGE_KEYS.progress, {})
  );
  const [studySecondsByDate, setStudySecondsByDate] = useState<
    Record<string, number>
  >(() => readStorage<Record<string, number>>(STORAGE_KEYS.studyByDate, {}));
  const [totalStudySeconds, setTotalStudySeconds] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.totalStudy, 0)
  );
  const [marginNotes, setMarginNotes] = useState<MarginNote[]>(() =>
    readStorage<MarginNote[]>(STORAGE_KEYS.notes, [])
  );
  const [flashcards, setFlashcards] = useState<Flashcard[]>(() =>
    readStorage<Flashcard[]>(STORAGE_KEYS.flashcards, [])
  );
  const [customArticles, setCustomArticles] = useState<JournalArticle[]>(() =>
    readStorage<JournalArticle[]>(STORAGE_KEYS.customArticles, [])
  );
  const [aiChats, setAiChats] = useState<AiChatSession[]>(() =>
    readStorage<AiChatSession[]>(STORAGE_KEYS.aiChats, [])
  );
  const [activeAiChatId, setActiveAiChatId] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<ReaderPreferences>(() => {
    const saved = readStorage<ReaderPreferences>(STORAGE_KEYS.preferences, {
      theme: "dark",
      fontSize: "md",
    });
    return {
      theme: "dark",
      fontSize:
        saved.fontSize === "sm" || saved.fontSize === "md" || saved.fontSize === "lg"
          ? saved.fontSize
          : "md",
    };
  });

  const [founderNotices, setFounderNotices] = useState<FounderNotice[]>([]);
  const [mySubmissions, setMySubmissions] = useState<EssaySubmission[]>([]);
  const [recentThreads, setRecentThreads] = useState<DiscussionThread[]>([]);
  const [pendingDiscussionId, setPendingDiscussionId] = useState<string | null>(
    null
  );
  const [pendingPrivateChatId, setPendingPrivateChatId] = useState<string | null>(
    null
  );
  const [jumpToDiscussionRoom, setJumpToDiscussionRoom] = useState<{
    kind: "public" | "private" | "chamber";
    id: string;
    nonce: number;
  } | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [callMinimized, setCallMinimized] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallInvite | null>(null);
  const [ringtoneMuted, setRingtoneMuted] = useState(false);
  const [viewedDiscussionRoomId, setViewedDiscussionRoomId] = useState<
    string | null
  >(null);

  const activeCallRef = useRef<ActiveCallSession | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<IncomingCallInvite | null>(null);
  incomingCallRef.current = incomingCall;
  const profileRef = useRef<StudentProfile | null>(null);
  profileRef.current = profile;
  const globalCallWsRef = useRef<WebSocket | null>(null);
  const dismissedCallIdsRef = useRef<Set<string>>(
    (() => {
      try {
        if (typeof window !== "undefined") {
          const raw = window.sessionStorage.getItem("tjr_dismissed_call_ids_v1");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              return new Set(
                parsed.filter((id): id is string => typeof id === "string")
              );
            }
          }
        }
      } catch {
        // ignore storage errors
      }
      return new Set<string>();
    })()
  );
  const markCallDismissed = useCallback((callId: string) => {
    if (!callId) return;
    dismissedCallIdsRef.current.add(callId);
    try {
      if (typeof window !== "undefined") {
        const recent = Array.from(dismissedCallIdsRef.current).slice(-100);
        window.sessionStorage.setItem(
          "tjr_dismissed_call_ids_v1",
          JSON.stringify(recent)
        );
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());
  const activeOutgoingInviteIdRef = useRef<string | null>(null);
  const [activeOutgoingInvite, setActiveOutgoingInvite] = useState<{
    inviteId: string;
    roomId: string;
  } | null>(null);
  const firestoreInvitesRef = useRef<IncomingCallInvite[]>([]);
  const serverInvitesRef = useRef<IncomingCallInvite[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(
    () => getNotificationPrefs()
  );

  const pendingDeepLinkRef = useRef<string | null>(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("essay")
      : null
  );
  const pendingQuoteParamRef = useRef<string | null>(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("quote")
      : null
  );
  const pendingViewParamRef = useRef<string | null>(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("view")
      : null
  );
  const pendingActionParamRef = useRef<string | null>(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("action")
      : null
  );
  const pendingThreadParamRef = useRef<string | null>(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("thread")
      : null
  );

  // Store pending login/signup profile so auth listener updates new user profile fields cleanly
  const pendingAuthIntentRef = useRef<{
    mode: "login" | "signup";
    displayName?: string;
    lawLevel?: string;
    country?: string;
  } | null>(null);
  const roleUpgradeSignOutRef = useRef<string | null>(null);

  const stateRef = useRef({
    bookmarkedIds,
    endorsedIds,
    queuedIds,
    readingProgress,
    studySecondsByDate,
    totalStudySeconds,
    preferences,
    aiChats,
  });
  stateRef.current = {
    bookmarkedIds,
    endorsedIds,
    queuedIds,
    readingProgress,
    studySecondsByDate,
    totalStudySeconds,
    preferences,
    aiChats,
  };

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const activeArticleIdRef = useRef(activeArticleId);
  activeArticleIdRef.current = activeArticleId;
  const notificationPrefsRef = useRef(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;

  useEffect(() => {
    const unsubPrefs = subscribeNotificationPrefs(setNotificationPrefs);
    return () => {
      unsubPrefs();
    };
  }, []);

  useEffect(() => {
    let unsubNotes: (() => void) | null = null;
    let unsubFlashcards: (() => void) | null = null;
    let unsubCustom: (() => void) | null = null;
    let unsubAiChats: (() => void) | null = null;
    let unsubNotices: (() => void) | null = null;
    let unsubMySubmissions: (() => void) | null = null;
    let unsubDiscussions: (() => void) | null = null;
    let unsubModeration: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubNotes) {
        unsubNotes();
        unsubNotes = null;
      }
      if (unsubFlashcards) {
        unsubFlashcards();
        unsubFlashcards = null;
      }
      if (unsubCustom) {
        unsubCustom();
        unsubCustom = null;
      }
      if (unsubAiChats) {
        unsubAiChats();
        unsubAiChats = null;
      }
      if (unsubNotices) {
        unsubNotices();
        unsubNotices = null;
      }
      if (unsubMySubmissions) {
        unsubMySubmissions();
        unsubMySubmissions = null;
      }
      if (unsubDiscussions) {
        unsubDiscussions();
        unsubDiscussions = null;
      }
      if (unsubModeration) {
        unsubModeration();
        unsubModeration = null;
      }

      if (!user) {
        setProfile(null);
        setUserModeration(null);
        setFounderNotices([]);
        setMySubmissions([]);
        setRecentThreads([]);
        setEmailVerified(true);
        setAuthReady(true);
        return;
      }

      setEmailVerified(user.emailVerified);
      const pendingIntent = pendingAuthIntentRef.current;
      pendingAuthIntentRef.current = null;

      try {
        const localChatsBeforeLogin = [...stateRef.current.aiChats];

        const snapshot = await loadOrCreateUserAccount(
          user,
          {
            bookmarkedIds: stateRef.current.bookmarkedIds,
            endorsedIds: stateRef.current.endorsedIds,
            queuedIds: stateRef.current.queuedIds,
            readingProgress: stateRef.current.readingProgress,
            studySecondsByDate: stateRef.current.studySecondsByDate,
            totalStudySeconds: stateRef.current.totalStudySeconds,
            theme: "dark",
            fontSize: stateRef.current.preferences.fontSize,
          },
          pendingIntent
        );

        const resolvedProfile = snapshot.profile;

        setProfile(resolvedProfile);
        setDailyGoalMinutes(resolvedProfile.dailyGoalMinutes || 30);
        setBookmarkedIds(snapshot.bookmarkedIds);
        setEndorsedIds(snapshot.endorsedIds);
        setQueuedIds(snapshot.queuedIds ?? []);
        setReadingProgress(snapshot.readingProgress);
        setStudySecondsByDate(snapshot.studySecondsByDate);
        setTotalStudySeconds(snapshot.totalStudySeconds);
        setPreferences({
          theme: "dark",
          fontSize: snapshot.fontSize,
        });

        unsubModeration = subscribeUserModeration(
          user.uid,
          (status) => {
            setUserModeration(status);
            setModerationNowMs(Date.now());
          },
          (err) => {
            console.warn("Moderation listener notice:", err.message);
          }
        );

        // When a confirmed Founder logs in or signs up, open their special Founder Desk page
        if (resolvedProfile.role === "founder" && pendingIntent !== null) {
          setActiveTab("founder");
          setActiveArticleId(null);
        } else if (
          resolvedProfile.role !== "founder" &&
          resolvedProfile.role !== "member"
        ) {
          setActiveTab((prev) =>
            prev === "founder" || prev === "account" ? "issue" : prev
          );
        } else if (pendingIntent === null) {
          setActiveTab((prev) => (prev === "account" ? "issue" : prev));
        }

        unsubNotes = subscribeUserNotes(
          user.uid,
          (remoteNotes) => {
            setMarginNotes(remoteNotes);
          },
          (err) => {
            console.warn("Notes sync listener notice:", err.message);
          }
        );
        unsubFlashcards = subscribeUserFlashcards(
          user.uid,
          (remoteCards) => {
            setFlashcards(remoteCards);
          },
          (err) => {
            console.warn("Flashcards sync listener notice:", err.message);
          }
        );
        unsubCustom = subscribeUserCustomArticles(
          user.uid,
          (remoteCustom) => {
            setCustomArticles(remoteCustom);
          },
          (err) => {
            console.warn("Custom articles listener notice:", err.message);
          }
        );

        let noticesHydrated = false;
        const knownNoticeIds = new Set<string>();
        unsubNotices = subscribeFounderNotices(
          (notices) => {
            setFounderNotices(notices);
            if (!noticesHydrated) {
              noticesHydrated = true;
              for (const n of notices) knownNoticeIds.add(n.id);
              return;
            }
            for (const n of notices) {
              if (!knownNoticeIds.has(n.id)) {
                knownNoticeIds.add(n.id);
                if (notificationPrefsRef.current.directiveAlertsEnabled) {
                  pushAppNotification({
                    dedupeKey: `directive:${n.id}`,
                    dedupeWindowMs: 86_400_000,
                    title:
                      n.priority === "urgent"
                        ? `Priority Directive: ${n.title}`
                        : `Founder Directive: ${n.title}`,
                    body: n.body,
                    category: "directive",
                    targetTab: "issue",
                  });
                }
              }
            }
          },
          () => setFounderNotices([])
        );

        let submissionsHydrated = false;
        const knownSubmissionStatus = new Map<string, string>();
        unsubMySubmissions = subscribeUserEssaySubmissions(
          user.uid,
          (items) => {
            setMySubmissions(items);
            if (!submissionsHydrated) {
              submissionsHydrated = true;
              for (const s of items) knownSubmissionStatus.set(s.id, s.status);
              return;
            }
            for (const s of items) {
              const prevStatus = knownSubmissionStatus.get(s.id);
              knownSubmissionStatus.set(s.id, s.status);
              if (
                prevStatus &&
                prevStatus !== s.status &&
                s.status !== "pending" &&
                notificationPrefsRef.current.directiveAlertsEnabled
              ) {
                pushAppNotification({
                  dedupeKey: `sub-status:${s.id}:${s.status}`,
                  dedupeWindowMs: 86_400_000,
                  title:
                    s.status === "approved"
                      ? "Essay Approved & Published"
                      : "Submission Update",
                  body:
                    s.status === "approved"
                      ? `Your essay "${s.title}" is now live in The Juris Review.`
                      : `Your submission "${s.title}" was reviewed: ${s.reviewNote || "Please check submission status."}`,
                  category: "submission",
                  targetTab: "issue",
                  targetArticleId: s.publishedArticleId,
                });
              }
            }
          },
          () => setMySubmissions([])
        );

        let discussionsHydrated = false;
        const knownThreadUpdatedAt = new Map<string, number>();
        const userFirstName = resolvedProfile.displayName
          .trim()
          .split(/\s+/)[0]
          ?.toLowerCase();
        unsubDiscussions = subscribeDiscussions(
          (threads) => {
            setRecentThreads(threads.slice(0, 4));
            if (!discussionsHydrated) {
              discussionsHydrated = true;
              for (const t of threads) {
                knownThreadUpdatedAt.set(t.id, t.updatedAtMs);
              }
              return;
            }
            for (const t of threads) {
              const prevUpdated = knownThreadUpdatedAt.get(t.id);
              knownThreadUpdatedAt.set(t.id, t.updatedAtMs);
              const isNewActivity =
                prevUpdated === undefined || t.updatedAtMs > prevUpdated + 500;
              const isOwnReplyPreview =
                Boolean(userFirstName) &&
                t.lastMessagePreview
                  .toLowerCase()
                  .startsWith(`${userFirstName}:`);
              const isOwnThread =
                prevUpdated === undefined && t.creatorUid === user.uid;

              if (
                isNewActivity &&
                !isOwnReplyPreview &&
                !isOwnThread &&
                notificationPrefsRef.current.discussionAlertsEnabled &&
                activeTabRef.current !== "discussions"
              ) {
                pushAppNotification({
                  dedupeKey: `disc:${t.id}:${t.replyCount}`,
                  dedupeWindowMs: 12000,
                  title: `Peer Discussion: ${t.title}`,
                  body:
                    t.lastMessagePreview ||
                    `${t.creatorName} opened a topic in ${t.category}.`,
                  category: "discussion",
                  targetTab: "discussions",
                  targetThreadId: t.id,
                });
              }
            }
          },
          () => setRecentThreads([])
        );

        let pushedGuestChats = false;
        unsubAiChats = subscribeUserAiChats(
          user.uid,
          (remoteChats) => {
            if (!pushedGuestChats && localChatsBeforeLogin.length > 0) {
              pushedGuestChats = true;
              const remoteIds = new Set(remoteChats.map((c) => c.id));
              const unsyncedLocal = localChatsBeforeLogin.filter(
                (c) => !remoteIds.has(c.id) && c.messages.length > 0
              );
              for (const localChat of unsyncedLocal) {
                void saveUserAiChat(user.uid, localChat).catch(() => {});
              }
            }
            setAiChats(remoteChats);
          },
          (err) => {
            console.warn("AI chats listener notice:", err.message);
          }
        );

        if (typeof navigator !== "undefined" && navigator.onLine) {
          void triggerBackgroundSync("auth-restored", true, user.uid);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes("ROLE_NOT_AUTHORIZED:") ||
          msg.includes("ROLE_NOT_FOUNDER:")
        ) {
          if (pendingIntent?.mode === "signup") {
            await deleteUser(user).catch(() => signOutAccount());
          } else {
            await signOutAccount().catch(() => {});
          }
          setProfile(null);
          setActiveTab("account");
        }
        setAuthError(formatFriendlyAuthError(err));
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      if (unsubNotes) unsubNotes();
      if (unsubFlashcards) unsubFlashcards();
      if (unsubCustom) unsubCustom();
      if (unsubAiChats) unsubAiChats();
      if (unsubNotices) unsubNotices();
      if (unsubMySubmissions) unsubMySubmissions();
      if (unsubDiscussions) unsubDiscussions();
      if (unsubModeration) unsubModeration();
    };
  }, []);

  // Automatically log out a signed-in user once their account is confirmed as Member or Founder,
  // so re-logging in activates their Member or Founder place cleanly.
  useEffect(() => {
    if (!profile?.uid || !profile.email) return;
    const unsubGrant = subscribeOwnRoleGrant(profile.email, (grant) => {
      if (!grant) return;
      if (grant.role !== profile.role) {
        const triggerKey = `${profile.uid}:${grant.role}`;
        if (roleUpgradeSignOutRef.current === triggerKey) return;
        roleUpgradeSignOutRef.current = triggerKey;
        const confirmedLabel =
          grant.role === "founder" ? "Founder" : "TJR Member";
        void (async () => {
          setActiveCall(null);
          setCallMinimized(false);
          setViewedDiscussionRoomId(null);
          await updateUserPresence(profile.uid, false).catch(() => {});
          await signOutAccount().catch(() => {});
          setProfile(null);
          setUserModeration(null);
          setActiveArticleId(null);
          setReaderFocusMode(false);
          setActiveTab("account");
          setAuthMode("login");
          setAuthError(null);
          setAuthNotice(
            `Your account has been confirmed as a ${confirmedLabel}. You were logged out automatically — please log back in below to take your place as a ${confirmedLabel}.`
          );
        })();
      }
    });
    return () => unsubGrant();
  }, [profile?.uid, profile?.email, profile?.role]);

  // Live countdown ticker for 8-hour account restriction auto-unlock
  useEffect(() => {
    if (!userModeration || userModeration.suspendedUntilMs <= Date.now()) {
      return;
    }
    setModerationNowMs(Date.now());
    const id = window.setInterval(() => {
      setModerationNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [userModeration?.suspendedUntilMs]);

  const syncSubstackFeed = useCallback(async () => {
    setIsSyncingFeed(true);
    try {
      const res = await fetch("/api/tjr/feed");
      if (!res.ok) return;
      const data = (await res.json()) as { articles?: JournalArticle[] };
      if (Array.isArray(data.articles) && data.articles.length > 0) {
        setSubstackArticles(data.articles);
        setFeedSyncedCount(data.articles.length);
      }
    } catch {
      // Fallback silently to bundled curated readings when offline
    } finally {
      setIsSyncingFeed(false);
    }
  }, []);

  useEffect(() => {
    void syncSubstackFeed();
    const unsubPublished = subscribePublishedArticles(
      (articles) => setPublishedArticles(articles),
      () => {
        // Keep rendering seamlessly if offline or unavailable
      }
    );
    return () => {
      unsubPublished();
    };
  }, [syncSubstackFeed]);

  // Persist local cache
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarkedIds));
  }, [bookmarkedIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.endorsed, JSON.stringify(endorsedIds));
  }, [endorsedIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.queued, JSON.stringify(queuedIds));
  }, [queuedIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(readingProgress));
  }, [readingProgress]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.studyByDate,
      JSON.stringify(studySecondsByDate)
    );
  }, [studySecondsByDate]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.totalStudy,
      JSON.stringify(totalStudySeconds)
    );
  }, [totalStudySeconds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(marginNotes));
  }, [marginNotes]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.flashcards, JSON.stringify(flashcards));
  }, [flashcards]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.customArticles,
      JSON.stringify(customArticles)
    );
  }, [customArticles]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.aiChats, JSON.stringify(aiChats));
  }, [aiChats]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.preferences, JSON.stringify(preferences));
  }, [preferences]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.dailyGoal, JSON.stringify(dailyGoalMinutes));
  }, [dailyGoalMinutes]);

  // Active study timer for Ask AI screen (ReaderView owns the high-precision timer when reading an article)
  const isActivelyStudyingInAi = activeTab === "ask" && !activeArticleId;
  useEffect(() => {
    if (!isActivelyStudyingInAi) return;

    const tick = setInterval(() => {
      if (document.hidden) return;
      const todayKey = toLocalDateKey(new Date());
      setTotalStudySeconds((prev) => prev + 10);
      setStudySecondsByDate((prev) => ({
        ...prev,
        [todayKey]: (prev[todayKey] ?? 0) + 10,
      }));
    }, 10000);

    return () => clearInterval(tick);
  }, [isActivelyStudyingInAi]);

  const recordStudySeconds = useCallback((delta: number) => {
    const clean = Math.max(0, Math.round(delta));
    if (clean <= 0) return;
    const todayKey = toLocalDateKey(new Date());
    setTotalStudySeconds((prev) => prev + clean);
    setStudySecondsByDate((prev) => ({
      ...prev,
      [todayKey]: (prev[todayKey] ?? 0) + clean,
    }));
  }, []);

  // Sync progress & study telemetry to Firestore when signed in
  useEffect(() => {
    if (!profile?.uid) return;
    const targetUid = profile.uid;
    const syncTimer = setTimeout(() => {
      if (!auth.currentUser || auth.currentUser.uid !== targetUid) return;
      void updateUserAccountFields(targetUid, {
        readingProgress,
        studySecondsByDate,
        totalStudySeconds,
      }).catch((err) => {
        console.error("Failed to sync reading telemetry:", err);
      });
    }, 4000);

    return () => clearTimeout(syncTimer);
  }, [profile?.uid, readingProgress, studySecondsByDate, totalStudySeconds]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("paper-white");
    root.classList.add("dark");
  }, []);

  useEffect(() => {
    if (!activeArticleId) {
      setReaderFocusMode(false);
    }
  }, [activeArticleId]);

  const allArticles = useMemo(() => {
    const curatedAdjusted =
      substackArticles.length > 0 || publishedArticles.length > 0
        ? CURATED_ARTICLES.map((a) => ({
            ...a,
            featuredTier: "archive" as const,
          }))
        : CURATED_ARTICLES;
    return [
      ...customArticles,
      ...publishedArticles,
      ...substackArticles,
      ...curatedAdjusted,
    ];
  }, [customArticles, publishedArticles, substackArticles]);

  useEffect(() => {
    const targetId = pendingDeepLinkRef.current;
    if (!targetId) return;
    const found = allArticles.find((a) => a.id === targetId);
    if (found) {
      pendingDeepLinkRef.current = null;
      const q = pendingQuoteParamRef.current;
      pendingQuoteParamRef.current = null;
      setActiveHighlightQuote(q || null);
      setActiveArticleId(found.id);
    }
  }, [allArticles, profile]);

  const activeArticle = useMemo(
    () => allArticles.find((a) => a.id === activeArticleId) ?? null,
    [allArticles, activeArticleId]
  );

  const activeArticleNotes = useMemo(
    () => marginNotes.filter((n) => n.articleId === activeArticleId),
    [marginNotes, activeArticleId]
  );

  const todayStudySeconds = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    return studySecondsByDate[todayKey] ?? 0;
  }, [studySecondsByDate]);

  const currentStreakDays = useMemo(
    () => computeStreaks(studySecondsByDate).currentStreak,
    [studySecondsByDate]
  );

  // Handle initial URL view/action/thread query params (e.g., from PWA app shortcuts)
  useEffect(() => {
    if (!profile) return;
    const viewParam = pendingViewParamRef.current;
    const actionParam = pendingActionParamRef.current;
    const threadParam = pendingThreadParamRef.current;

    if (
      viewParam &&
      [
        "issue",
        "columns",
        "archive",
        "bookmarks",
        "custom",
        "flashcards",
        "progress",
        "ask",
        "discussions",
        "calls",
        "channels",
        "about",
        "account",
      ].includes(viewParam)
    ) {
      pendingViewParamRef.current = null;
      setActiveTab(viewParam as AppNavTab);
      setActiveArticleId(null);
    }
    if (threadParam) {
      pendingThreadParamRef.current = null;
      setActiveTab("discussions");
      setPendingDiscussionId(threadParam);
      setActiveArticleId(null);
    }
    if (actionParam === "import") {
      pendingActionParamRef.current = null;
      setImportOpen(true);
    }
    if (viewParam || actionParam || threadParam) {
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", window.location.pathname);
      }
    }
  }, [profile]);

  // Real-time online/last-seen presence heartbeat for signed-in users
  useEffect(() => {
    if (!profile?.uid) return;
    const uid = profile.uid;
    const shouldBroadcastOnline = () => {
      try {
        const raw = localStorage.getItem("tjr_discussion_settings_v1");
        if (!raw) return true;
        const parsed = JSON.parse(raw) as { showOnlineStatus?: boolean };
        return parsed.showOnlineStatus !== false;
      } catch {
        return true;
      }
    };

    void updateUserPresence(uid, shouldBroadcastOnline());

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void updateUserPresence(uid, shouldBroadcastOnline());
      }
    }, 45_000);

    const handleVisibility = () => {
      if (!navigator.onLine) return;
      void updateUserPresence(
        uid,
        document.visibilityState === "visible" && shouldBroadcastOnline()
      );
    };

    const handlePageHide = () => {
      void updateUserPresence(uid, false);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [profile?.uid]);

  const sendCallRespond = useCallback(
    (
      roomId: string,
      action: "answer" | "decline" | "cancel",
      inviteId?: string,
      isGroupInvite?: boolean
    ) => {
      const uid = profileRef.current?.uid;
      if (uid && inviteId && (action === "cancel" || !isGroupInvite)) {
        void respondToCallInvite({
          inviteId,
          uid,
          status:
            action === "answer"
              ? "answered"
              : action === "decline"
              ? "declined"
              : "cancelled",
        });
      }
      if (uid && action === "cancel") {
        const outgoingId = activeOutgoingInviteIdRef.current;
        if (outgoingId) {
          activeOutgoingInviteIdRef.current = null;
          setActiveOutgoingInvite(null);
          void respondToCallInvite({
            inviteId: outgoingId,
            uid,
            status: "cancelled",
          });
        }
        void cancelCallInvitesForRoom(roomId, uid);
      }

      const ws = globalCallWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          const wsType =
            action === "answer"
              ? "answer-call"
              : action === "decline"
              ? "decline-call"
              : "cancel-ring";
          ws.send(JSON.stringify({ type: wsType, roomId, uid }));
        } catch {
          // ignore WS send error; HTTP fallback follows
        }
      }
      void fetch("/api/calls/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, uid, action }),
      }).catch(() => {});
    },
    []
  );

  const ringUsersForCall = useCallback((call: ActiveCallSession) => {
    const currentProfile = profileRef.current;
    if (!currentProfile?.uid || !call.targetUids || call.targetUids.length === 0) {
      return;
    }
    const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const inviteId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    activeOutgoingInviteIdRef.current = inviteId;
    setActiveOutgoingInvite({ inviteId, roomId: call.roomId });

    void createCallInvite({
      inviteId,
      callId,
      roomId: call.roomId,
      roomKind: call.roomKind,
      roomTitle: call.roomTitle,
      mode: call.mode,
      callerUid: currentProfile.uid,
      callerName: currentProfile.displayName,
      callerAvatarUrl: currentProfile.avatarUrl,
      targetUids: call.targetUids,
    }).catch((err) => {
      console.warn(
        "Failed to create Firestore call invite:",
        err instanceof Error ? err.message : String(err)
      );
    });

    const payload = {
      type: "ring-call",
      callId,
      roomId: call.roomId,
      roomKind: call.roomKind,
      roomTitle: call.roomTitle,
      mode: call.mode,
      callerUid: currentProfile.uid,
      callerName: currentProfile.displayName,
      callerAvatarUrl: currentProfile.avatarUrl,
      targetUids: call.targetUids,
    };
    const ws = globalCallWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // HTTP fallback follows
      }
    }
    void fetch("/api/calls/ring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }, []);

  const answerIncomingCall = useCallback(
    (inv: IncomingCallInvite) => {
      primeAudioPlaybackGesture();
      markCallDismissed(inv.callId);
      const isGroupInvite = (inv.targetUids?.length ?? 0) > 1;
      sendCallRespond(inv.roomId, "answer", inv.inviteId, isGroupInvite);
      setIncomingCall(null);
      setRingtoneMuted(false);
      setActiveArticleId(null);
      setReaderFocusMode(false);
      setActiveCall({
        roomId: inv.roomId,
        roomKind: inv.roomKind,
        roomTitle: inv.roomTitle,
        mode: inv.mode,
        isLargeGroupVoiceChat:
          inv.roomKind === "public" || (inv.targetUids?.length ?? 0) > 20,
      });
      setJumpToDiscussionRoom({
        kind: inv.roomKind,
        id: inv.roomId,
        nonce: Date.now(),
      });
      setCallMinimized(false);
      setActiveTab("discussions");
    },
    [markCallDismissed, sendCallRespond]
  );

  const declineIncomingCall = useCallback(
    (inv: IncomingCallInvite) => {
      markCallDismissed(inv.callId);
      const isGroupInvite = (inv.targetUids?.length ?? 0) > 1;
      sendCallRespond(inv.roomId, "decline", inv.inviteId, isGroupInvite);
      setIncomingCall((prev) => (prev?.callId === inv.callId ? null : prev));
      setRingtoneMuted(false);
    },
    [markCallDismissed, sendCallRespond]
  );

  // Global App-Wide Incoming Call Listener (Firestore Primary + WebSocket/Polling Boost)
  useEffect(() => {
    const uid = profile?.uid;
    if (!uid) {
      firestoreInvitesRef.current = [];
      serverInvitesRef.current = [];
      setIncomingCall(null);
      return;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const reconcileInvites = () => {
      if (disposed) return;
      const byCallId = new Map<string, IncomingCallInvite>();
      for (const inv of serverInvitesRef.current) {
        if (inv && inv.callId) byCallId.set(inv.callId, inv);
      }
      for (const inv of firestoreInvitesRef.current) {
        if (inv && inv.callId) byCallId.set(inv.callId, inv);
      }

      const eligible = Array.from(byCallId.values())
        .filter(
          (inv) =>
            inv &&
            inv.roomId &&
            inv.callerUid !== uid &&
            !dismissedCallIdsRef.current.has(inv.callId) &&
            activeCallRef.current?.roomId !== inv.roomId
        )
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

      if (eligible.length === 0) {
        if (incomingCallRef.current) {
          setIncomingCall(null);
        }
        return;
      }

      const nextInv = eligible[0];
      setIncomingCall((prev) => {
        if (
          prev &&
          prev.callId === nextInv.callId &&
          prev.inviteId === nextInv.inviteId
        ) {
          return prev;
        }
        return nextInv;
      });

      if (!notifiedCallIdsRef.current.has(nextInv.callId)) {
        notifiedCallIdsRef.current.add(nextInv.callId);
        setRingtoneMuted(false);
        triggerIncomingCallSystemNotification({
          callId: nextInv.callId,
          roomId: nextInv.roomId,
          roomKind: nextInv.roomKind,
          roomTitle: nextInv.roomTitle,
          mode: nextInv.mode,
          callerName: nextInv.callerName,
        });
        pushAppNotification({
          dedupeKey: `incoming-call:${nextInv.callId}`,
          dedupeWindowMs: 45_000,
          title: `${nextInv.callerName} is calling`,
          body:
            nextInv.mode === "video"
              ? `Incoming Video Call · ${nextInv.roomTitle}`
              : `Incoming Voice Call · ${nextInv.roomTitle}`,
          category: "discussion",
          targetTab: "discussions",
        });
      }
    };

    const unsubFirestoreInvites = subscribeIncomingCallInvites(
      uid,
      (fsInvites) => {
        firestoreInvitesRef.current = fsInvites.map((inv) => ({
          inviteId: inv.id,
          callId: inv.callId,
          roomId: inv.roomId,
          roomKind: inv.roomKind,
          roomTitle: inv.roomTitle,
          mode: inv.mode,
          callerUid: inv.callerUid,
          callerName: inv.callerName,
          callerAvatarUrl: inv.callerAvatarUrl,
          targetUids: inv.targetUids,
          createdAtMs: inv.createdAtMs,
        }));
        reconcileInvites();
      },
      (err) => {
        console.warn("Incoming call invite listener error:", err.message);
      }
    );

    const connectWs = () => {
      if (disposed) return;
      try {
        const wsProtocol =
          window.location.protocol === "https:" ? "wss:" : "ws:";
        ws = new WebSocket(`${wsProtocol}//${window.location.host}/ws/calls`);
        globalCallWsRef.current = ws;

        ws.onopen = () => {
          if (disposed || !ws) return;
          ws.send(JSON.stringify({ type: "register-user", uid }));
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(String(event.data || "{}")) as {
              type?: string;
              invite?: IncomingCallInvite;
              invites?: IncomingCallInvite[];
              roomId?: string;
              callId?: string;
            };
            if (data.type === "incoming-call" && data.invite) {
              const incoming = data.invite;
              serverInvitesRef.current = [
                incoming,
                ...serverInvitesRef.current.filter(
                  (i) => i.callId !== incoming.callId
                ),
              ];
              reconcileInvites();
            } else if (
              data.type === "incoming-calls" &&
              Array.isArray(data.invites)
            ) {
              serverInvitesRef.current = data.invites;
              reconcileInvites();
            } else if (data.type === "call-ended") {
              serverInvitesRef.current = serverInvitesRef.current.filter(
                (i) =>
                  !(
                    (data.callId && i.callId === data.callId) ||
                    (data.roomId && i.roomId === data.roomId)
                  )
              );
              firestoreInvitesRef.current = firestoreInvitesRef.current.filter(
                (i) =>
                  !(
                    (data.callId && i.callId === data.callId) ||
                    (data.roomId && i.roomId === data.roomId)
                  )
              );
              reconcileInvites();
            } else if (
              data.type === "call-declined" &&
              data.roomId &&
              activeCallRef.current?.roomId === data.roomId &&
              activeCallRef.current.roomKind === "private" &&
              (activeCallRef.current.targetUids?.length ?? 0) === 1
            ) {
              activeOutgoingInviteIdRef.current = null;
              setActiveOutgoingInvite(null);
              setActiveCall(null);
              setCallMinimized(false);
            }
          } catch {
            // ignore malformed WS frame
          }
        };

        ws.onclose = () => {
          if (globalCallWsRef.current === ws) {
            globalCallWsRef.current = null;
          }
          if (!disposed) {
            reconnectTimer = window.setTimeout(connectWs, 3500);
          }
        };
      } catch {
        reconnectTimer = window.setTimeout(connectWs, 4000);
      }
    };

    const pollIncoming = async () => {
      if (disposed) return;
      try {
        const res = await fetch(
          `/api/calls/incoming?uid=${encodeURIComponent(uid)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          invites?: IncomingCallInvite[];
        };
        if (Array.isArray(data.invites)) {
          serverInvitesRef.current = data.invites;
          reconcileInvites();
        }
      } catch {
        // ignore transient poll error
      }
    };

    connectWs();
    void pollIncoming();
    const pollInterval = window.setInterval(() => {
      void pollIncoming();
    }, 3500);
    pingTimer = window.setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 20_000);

    return () => {
      disposed = true;
      unsubFirestoreInvites();
      firestoreInvitesRef.current = [];
      serverInvitesRef.current = [];
      window.clearInterval(pollInterval);
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      if (globalCallWsRef.current === ws) {
        globalCallWsRef.current = null;
      }
    };
  }, [profile?.uid]);

  // If the other user declines a 1:1 private call via Firestore, stop caller's ringing screen cleanly
  useEffect(() => {
    if (
      !activeOutgoingInvite ||
      !activeCall ||
      activeCall.roomId !== activeOutgoingInvite.roomId ||
      activeCall.roomKind !== "private" ||
      (activeCall.targetUids?.length ?? 0) !== 1
    ) {
      return;
    }
    const unsub = subscribeCallInviteStatus(
      activeOutgoingInvite.inviteId,
      (status) => {
        if (status === "declined") {
          activeOutgoingInviteIdRef.current = null;
          setActiveOutgoingInvite(null);
          setActiveCall(null);
          setCallMinimized(false);
        }
      }
    );
    return () => unsub();
  }, [activeOutgoingInvite, activeCall]);

  // WhatsApp-style Ringtone & Haptic Vibration Loop while Incoming Call is active
  useEffect(() => {
    if (!incomingCall) return;

    const currentCallId = incomingCall.callId;
    const autoExpireTimer = window.setTimeout(() => {
      markCallDismissed(currentCallId);
      setIncomingCall((prev) =>
        prev?.callId === currentCallId ? null : prev
      );
    }, 45_000);

    if (ringtoneMuted) {
      return () => {
        window.clearTimeout(autoExpireTimer);
      };
    }

    let audioCtx: AudioContext | null = null;
    const playRingBurst = () => {
      try {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate([320, 140, 320]);
        }
      } catch {
        // ignore vibrate errors
      }
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) {
          audioCtx = new AudioCtx();
        }
        if (audioCtx.state === "suspended") {
          void audioCtx.resume().catch(() => {});
        }
        const now = audioCtx.currentTime;
        const notes = [
          { freq: 523.25, start: 0, dur: 0.16 },
          { freq: 659.25, start: 0.18, dur: 0.18 },
          { freq: 587.33, start: 0.42, dur: 0.16 },
          { freq: 783.99, start: 0.6, dur: 0.24 },
        ];
        for (const n of notes) {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(n.freq, now + n.start);
          gain.gain.setValueAtTime(0.0001, now + n.start);
          gain.gain.exponentialRampToValueAtTime(0.11, now + n.start + 0.025);
          gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + n.start + n.dur
          );
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + n.start);
          osc.stop(now + n.start + n.dur + 0.02);
        }
      } catch {
        // ignore audio autoplay restrictions
      }
    };

    playRingBurst();
    const ringInterval = window.setInterval(playRingBurst, 2400);

    return () => {
      window.clearTimeout(autoExpireTimer);
      window.clearInterval(ringInterval);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [incomingCall?.callId, ringtoneMuted]);

  const navigateFromNotification = useCallback(
    (item: {
      action?: string;
      targetTab?: string;
      targetArticleId?: string;
      targetThreadId?: string;
      targetRoomId?: string;
      targetRoomKind?: string;
      targetRoomTitle?: string;
      targetCallMode?: string;
    }) => {
      if (item.targetRoomId) {
        const currentIncoming = incomingCallRef.current;
        if (item.action === "decline") {
          if (currentIncoming && currentIncoming.roomId === item.targetRoomId) {
            declineIncomingCall(currentIncoming);
          } else {
            sendCallRespond(item.targetRoomId, "decline");
          }
          return;
        }
        const roomKind: "public" | "private" | "chamber" =
          item.targetRoomKind === "private" || item.targetRoomKind === "chamber"
            ? item.targetRoomKind
            : "public";
        const mode: "audio" | "video" =
          item.targetCallMode === "video" ? "video" : "audio";
        if (currentIncoming && currentIncoming.roomId === item.targetRoomId) {
          answerIncomingCall(currentIncoming);
          return;
        }
        sendCallRespond(item.targetRoomId, "answer");
        setIncomingCall(null);
        setActiveArticleId(null);
        setReaderFocusMode(false);
        setActiveCall({
          roomId: item.targetRoomId,
          roomKind,
          roomTitle: item.targetRoomTitle || "Legal Call",
          mode,
          isLargeGroupVoiceChat: roomKind === "public",
        });
        setJumpToDiscussionRoom({
          kind: roomKind,
          id: item.targetRoomId,
          nonce: Date.now(),
        });
        setCallMinimized(false);
        setActiveTab("discussions");
        return;
      }
      if (item.targetArticleId) {
        setActiveArticleId(item.targetArticleId);
        return;
      }
      if (item.targetThreadId) {
        setActiveArticleId(null);
        setActiveTab("discussions");
        setPendingDiscussionId(item.targetThreadId);
        return;
      }
      if (item.targetTab) {
        setActiveArticleId(null);
        setActiveTab(item.targetTab as AppNavTab);
      }
    },
    [answerIncomingCall, declineIncomingCall, sendCallRespond]
  );

  // Listen for notification clicks from Service Worker or Web Notification fallback
  useEffect(() => {
    const extractNavPayload = (data: Record<string, unknown>) => ({
      action: typeof data.action === "string" ? data.action : undefined,
      targetTab:
        typeof data.targetTab === "string" ? data.targetTab : undefined,
      targetArticleId:
        typeof data.targetArticleId === "string"
          ? data.targetArticleId
          : undefined,
      targetThreadId:
        typeof data.targetThreadId === "string"
          ? data.targetThreadId
          : undefined,
      targetRoomId:
        typeof data.targetRoomId === "string" ? data.targetRoomId : undefined,
      targetRoomKind:
        typeof data.targetRoomKind === "string"
          ? data.targetRoomKind
          : undefined,
      targetRoomTitle:
        typeof data.targetRoomTitle === "string"
          ? data.targetRoomTitle
          : undefined,
      targetCallMode:
        typeof data.targetCallMode === "string"
          ? data.targetCallMode
          : undefined,
    });

    const handleCustomNavigate = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail) return;
      navigateFromNotification(extractNavPayload(detail));
    };

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | undefined;
      if (data && data.type === "TJR_NOTIFICATION_NAVIGATE") {
        navigateFromNotification(extractNavPayload(data));
      }
    };

    window.addEventListener("tjr:notification-navigate", handleCustomNavigate);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }
    return () => {
      window.removeEventListener(
        "tjr:notification-navigate",
        handleCustomNavigate
      );
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
    };
  }, [navigateFromNotification]);

  // Trigger Study Goal Reached & Scheduled Daily Reminder Notifications
  useEffect(() => {
    if (!profile) return;
    const todayKey = toLocalDateKey(new Date());
    const goalSeconds = Math.max(60, dailyGoalMinutes * 60);
    if (
      notificationPrefs.studyRemindersEnabled &&
      todayStudySeconds >= goalSeconds
    ) {
      try {
        if (localStorage.getItem("tjr_goal_reached_date_v1") !== todayKey) {
          localStorage.setItem("tjr_goal_reached_date_v1", todayKey);
          pushAppNotification({
            dedupeKey: `goal-reached:${todayKey}`,
            dedupeWindowMs: 86_400_000,
            title: "Daily Study Goal Completed",
            body: `You hit your ${dailyGoalMinutes}-minute reading goal today (${currentStreakDays}-day streak).`,
            category: "study",
            targetTab: "progress",
          });
        }
      } catch {
        // ignore storage errors
      }
    }

    checkAndTriggerDailyStudyReminder({
      todayDateKey: todayKey,
      todayStudySeconds,
      dailyGoalMinutes,
      streakDays: currentStreakDays,
    });

    const reminderInterval = setInterval(() => {
      checkAndTriggerDailyStudyReminder({
        todayDateKey: toLocalDateKey(new Date()),
        todayStudySeconds,
        dailyGoalMinutes,
        streakDays: currentStreakDays,
      });
    }, 60000);

    return () => clearInterval(reminderInterval);
  }, [
    profile,
    todayStudySeconds,
    dailyGoalMinutes,
    currentStreakDays,
    notificationPrefs.studyRemindersEnabled,
  ]);

  // Notify when Service Worker finishes syncing offline Firestore writes
  const lastSyncNotifTsRef = useRef<number | null>(null);
  useEffect(() => {
    const unsub = subscribeBackgroundSyncStatus((status) => {
      if (
        status.lastSyncedAt &&
        status.lastSyncedCount > 0 &&
        status.lastSyncedAt !== lastSyncNotifTsRef.current
      ) {
        const hadPrev = lastSyncNotifTsRef.current !== null;
        lastSyncNotifTsRef.current = status.lastSyncedAt;
        if (hadPrev || status.pendingCount === 0) {
          pushAppNotification({
            dedupeKey: `sync-done:${status.lastSyncedAt}`,
            dedupeWindowMs: 15000,
            title: "Offline Changes Synced",
            body: `Synced ${status.lastSyncedCount} queued ${status.lastSyncedCount === 1 ? "write" : "writes"} back to your cloud account.`,
            category: "sync",
            targetTab: "issue",
          });
        }
      }
    });
    return unsub;
  }, []);

  const handleSelectTab = (tab: AppNavTab) => {
    setActiveTab(tab);
    setActiveArticleId(null);
    setReaderFocusMode(false);
    setAuthError(null);
    setAuthNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setActiveTab("account");
    setActiveArticleId(null);
    setReaderFocusMode(false);
    setAuthError(null);
    setAuthNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleUpdatePreferences = (next: ReaderPreferences) => {
    const darkLocked: ReaderPreferences = {
      theme: "dark",
      fontSize: next.fontSize,
    };
    setPreferences(darkLocked);
    if (profile?.uid) {
      void updateUserAccountFields(profile.uid, {
        theme: "dark",
        fontSize: darkLocked.fontSize,
      }).catch((err) => console.error("Preferences sync error:", err));
    }
  };

  const handleToggleBookmark = (articleId: string) => {
    setBookmarkedIds((prev) => {
      const next = prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [...prev, articleId];
      if (profile?.uid) {
        void updateUserAccountFields(profile.uid, {
          bookmarkedIds: next,
        }).catch((err) => console.error("Bookmark sync error:", err));
      }
      return next;
    });
  };

  const handleToggleEndorse = (articleId: string) => {
    setEndorsedIds((prev) => {
      const next = prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [...prev, articleId];
      if (profile?.uid) {
        void updateUserAccountFields(profile.uid, {
          endorsedIds: next,
        }).catch((err) => console.error("Endorse sync error:", err));
      }
      return next;
    });
  };

  const handleToggleQueue = (articleId: string) => {
    setQueuedIds((prev) => {
      const next = prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [articleId, ...prev];
      if (profile?.uid) {
        void updateUserAccountFields(profile.uid, {
          queuedIds: next,
        }).catch((err) => console.error("Queue sync error:", err));
      }
      return next;
    });
  };

  const handleToggleReadComplete = (articleId: string) => {
    setReadingProgress((prev) => {
      const current = prev[articleId] ?? 0;
      if (current >= 95) {
        const restored = preCompleteProgressRef.current[articleId] ?? 0;
        return { ...prev, [articleId]: restored };
      }
      preCompleteProgressRef.current[articleId] = current;
      return { ...prev, [articleId]: 100 };
    });
  };

  const handleOpenArticle = useCallback((articleId: string, quoteSnippet?: string) => {
    setActiveHighlightQuote(quoteSnippet?.trim() || null);
    setActiveArticleId(articleId);
  }, []);

  const handleOpenAuthorProfile = useCallback(
    (authorName: string, referenceArticle?: JournalArticle) => {
      setAuthorModalState({ authorName, referenceArticle });
    },
    []
  );

  const handleProgressChange = useCallback(
    (percent: number) => {
      if (!activeArticleId) return;
      const todayKey = toLocalDateKey(new Date());
      setStudySecondsByDate((prev) => {
        if ((prev[todayKey] ?? 0) > 0) return prev;
        return { ...prev, [todayKey]: 15 };
      });
      setTotalStudySeconds((prev) => (prev === 0 ? 15 : prev));

      setReadingProgress((prev) => {
        const existing = prev[activeArticleId] ?? 0;
        if (percent <= existing) return prev;
        return { ...prev, [activeArticleId]: percent };
      });
    },
    [activeArticleId]
  );

  const handleAddNote = (
    excerpt: string,
    note: string,
    aiSummary?: string,
    targetArticleId?: string
  ) => {
    const articleId =
      targetArticleId ||
      activeArticleId ||
      activeArticle?.id ||
      allArticles[0]?.id;
    if (!articleId) return;
    const entry: MarginNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      articleId,
      excerpt: (excerpt || "Article passage").trim().slice(0, 4000),
      note: (note || "Summary note").trim().slice(0, 4000),
      aiSummary: aiSummary?.trim().slice(0, 4000),
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
    };
    setMarginNotes((prev) => [entry, ...prev.filter((n) => n.id !== entry.id)]);
    if (profile?.uid) {
      void saveUserNote(profile.uid, entry).catch((err) =>
        console.error("Save note sync error:", err)
      );
    }
  };

  const handleDeleteNote = (noteId: string) => {
    setMarginNotes((prev) => prev.filter((n) => n.id !== noteId));
    if (profile?.uid) {
      void deleteUserNote(profile.uid, noteId).catch((err) =>
        console.error("Delete note sync error:", err)
      );
    }
  };

  const handleSaveFlashcard = useCallback(
    (card: Flashcard) => {
      setFlashcards((prev) => {
        const exists = prev.some((c) => c.id === card.id);
        return exists
          ? prev.map((c) => (c.id === card.id ? card : c))
          : [card, ...prev];
      });
      if (profile?.uid && auth.currentUser?.uid === profile.uid) {
        void saveUserFlashcard(profile.uid, card).catch((err) =>
          console.error("Save flashcard sync error:", err)
        );
      }
    },
    [profile?.uid]
  );

  const handleDeleteFlashcard = useCallback(
    (cardId: string) => {
      setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
      if (profile?.uid && auth.currentUser?.uid === profile.uid) {
        void deleteUserFlashcard(profile.uid, cardId).catch((err) =>
          console.error("Delete flashcard sync error:", err)
        );
      }
    },
    [profile?.uid]
  );

  const handleImport = (data: {
    title: string;
    citation: string;
    author: string;
    rawText: string;
  }) => {
    const newArticle = buildCustomArticle(data);
    setCustomArticles((prev) => [newArticle, ...prev]);
    if (profile?.uid) {
      void saveUserCustomArticle(profile.uid, newArticle, data.rawText).catch(
        (err) => console.error("Import article sync error:", err)
      );
    }
    setImportOpen(false);
    setActiveArticleId(newArticle.id);
  };

  const handleDeleteCustomArticle = (articleId: string) => {
    setCustomArticles((prev) => prev.filter((a) => a.id !== articleId));
    setBookmarkedIds((prev) => prev.filter((id) => id !== articleId));
    if (profile?.uid) {
      void deleteUserCustomArticle(profile.uid, articleId).catch((err) =>
        console.error("Delete imported article sync error:", err)
      );
    }
    if (activeArticleId === articleId) {
      setActiveArticleId(null);
    }
  };

  const handleCreateEmailAccount = async (input: {
    displayName: string;
    email: string;
    password: string;
    lawLevel: string;
    country: string;
  }) => {
    setAuthError(null);
    setAuthNotice(null);
    roleUpgradeSignOutRef.current = null;
    pendingAuthIntentRef.current = {
      mode: "signup",
      displayName: input.displayName,
      lawLevel: input.lawLevel,
      country: input.country,
    };
    try {
      await createAccountWithEmail({
        displayName: input.displayName,
        email: input.email,
        password: input.password,
      });
    } catch (err) {
      pendingAuthIntentRef.current = null;
      throw new Error(formatFriendlyAuthError(err));
    }
  };

  const handleSignInEmail = async (input: {
    email: string;
    password: string;
  }) => {
    setAuthError(null);
    setAuthNotice(null);
    roleUpgradeSignOutRef.current = null;
    pendingAuthIntentRef.current = {
      mode: "login",
    };
    try {
      await signInWithEmail({
        email: input.email,
        password: input.password,
      });
    } catch (err) {
      pendingAuthIntentRef.current = null;
      throw new Error(formatFriendlyAuthError(err));
    }
  };

  const handleSignOut = async () => {
    setActiveCall(null);
    setCallMinimized(false);
    setViewedDiscussionRoomId(null);
    if (profile?.uid) {
      await updateUserPresence(profile.uid, false).catch(() => {});
    }
    await signOutAccount();
    setProfile(null);
    setUserModeration(null);
    setAuthError(null);
    setAuthNotice(null);
    setActiveTab((prev) =>
      prev === "founder" || prev === "users" ? "issue" : prev
    );
  };

  const handleDeleteAccount = async (currentPassword: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setActiveCall(null);
    setCallMinimized(false);
    setViewedDiscussionRoomId(null);
    const deletedUid = profile?.uid ?? auth.currentUser?.uid ?? null;
    try {
      await deleteCurrentUserAccount(currentPassword);
      if (deletedUid) {
        void clearQueuedWrites(deletedUid).catch(() => {});
      }
      for (const key of Object.values(STORAGE_KEYS)) {
        if (key !== STORAGE_KEYS.preferences) {
          localStorage.removeItem(key);
        }
      }
      setBookmarkedIds([]);
      setEndorsedIds([]);
      setQueuedIds([]);
      setReadingProgress({});
      setStudySecondsByDate({});
      setTotalStudySeconds(0);
      setMarginNotes([]);
      setFlashcards([]);
      setCustomArticles([]);
      setAiChats([]);
      setMySubmissions([]);
      setActiveAiChatId(null);
      setDailyGoalMinutes(30);
      setProfile(null);
      setActiveArticleId(null);
      setActiveTab("account");
      setAuthMode("signup");
      setAuthNotice(
        "Your account and private reading data have been permanently deleted."
      );
    } catch (err) {
      throw new Error(formatFriendlyAuthError(err));
    }
  };

  const handlePublishEssay = async (input: {
    orderedByFounder: string;
    title: string;
    subtitle: string;
    author: string;
    affiliation: string;
    citation: string;
    subject: Exclude<LegalSubject, "My Readings">;
    column: EditorialColumn;
    featuredTier: "lead" | "featured" | "archive";
    abstract: string;
    syllabusTakeaway: string;
    rawText: string;
    image: string;
    imageCaption?: string;
    video?: string;
    videoCaption?: string;
    mediaImages?: ArticleMediaItem[];
    mediaVideos?: ArticleMediaItem[];
  }): Promise<JournalArticle | null> => {
    if (!profile?.uid) {
      throw new Error("Please sign in to post an essay.");
    }
    const { orderedByFounder, ...essayFields } = input;
    if (profile.role === "founder") {
      const newId = await publishEssay({
        authorUid: profile.uid,
        ...essayFields,
      });
      const publishedDate = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      return buildPublishedArticle({
        id: newId,
        authorUid: profile.uid,
        ...essayFields,
        publishedDate,
      });
    }

    await submitEssayForApproval({
      submitter: profile,
      orderedByFounder,
      ...essayFields,
    });
    return null;
  };

  const handleDeletePublishedEssay = async (articleId: string) => {
    await deletePublishedEssay(articleId);
    if (activeArticleId === articleId) {
      setActiveArticleId(null);
    }
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    lawLevel: string;
    country: string;
    dailyGoalMinutes: number;
    avatarUrl?: string;
  }) => {
    setDailyGoalMinutes(updates.dailyGoalMinutes);
    if (!profile?.uid) return;
    await updateUserAccountFields(profile.uid, updates);
    setProfile((prev) => {
      if (!prev) return prev;
      const nextAvatar =
        updates.avatarUrl === undefined
          ? prev.avatarUrl
          : updates.avatarUrl.trim()
            ? updates.avatarUrl
            : undefined;
      return {
        ...prev,
        displayName: updates.displayName,
        lawLevel: updates.lawLevel,
        country: updates.country,
        dailyGoalMinutes: updates.dailyGoalMinutes,
        avatarUrl: nextAvatar,
        isNewAccount: false,
      };
    });
  };

  const handleStartPrivateChatFromFounder = async (
    target: AppUserDirectoryEntry
  ) => {
    if (!profile?.uid || target.uid === profile.uid) {
      handleSelectTab("discussions");
      return;
    }
    const chatId = await createOrOpenPrivateChat({
      creator: profile,
      recipients: [
        {
          uid: target.uid,
          displayName: target.displayName,
          track: target.lawLevel,
          country: target.country,
          avatarUrl: target.avatarUrl,
        },
      ],
    });
    setPendingDiscussionId(null);
    setPendingPrivateChatId(chatId);
    handleSelectTab("discussions");
  };

  const handleUpdateDailyGoal = (minutes: number) => {
    const clean = Math.max(5, Math.min(480, Math.round(minutes)));
    setDailyGoalMinutes(clean);
    if (profile?.uid) {
      setProfile((prev) => (prev ? { ...prev, dailyGoalMinutes: clean } : prev));
      void updateUserAccountFields(profile.uid, {
        dailyGoalMinutes: clean,
      }).catch((err) => console.error("Daily goal sync error:", err));
    }
  };

  const handleUpsertAiChat = useCallback(
    (session: AiChatSession) => {
      setAiChats((prev) => {
        const rest = prev.filter((s) => s.id !== session.id);
        return [session, ...rest].slice(0, 50);
      });
      if (profile?.uid && auth.currentUser?.uid === profile.uid) {
        void saveUserAiChat(profile.uid, session).catch((err) =>
          console.error("Save AI chat sync error:", err)
        );
      }
    },
    [profile?.uid]
  );

  const handleDeleteAiChat = useCallback(
    (chatId: string) => {
      setAiChats((prev) => prev.filter((s) => s.id !== chatId));
      setActiveAiChatId((prev) => (prev === chatId ? null : prev));
      if (profile?.uid && auth.currentUser?.uid === profile.uid) {
        void deleteUserAiChat(profile.uid, chatId).catch((err) =>
          console.error("Delete AI chat sync error:", err)
        );
      }
    },
    [profile?.uid]
  );

  if (!authReady) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-6 text-center">
          <img
            src={tjrLogoUrl}
            alt="The Juris Review emblem"
            className="w-14 h-14 rounded-full object-cover border border-neutral-800 mb-4"
          />
          <p className="font-display text-xl font-semibold tracking-tight text-white">
            The Juris Review
          </p>
          <p className="mt-1.5 text-xs font-mono text-neutral-400">
            Restoring your reading session...
          </p>
        </div>
      </MotionConfig>
    );
  }

  if (!profile) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen w-full min-w-0 overflow-x-hidden flex flex-col bg-black text-white">
          <AuthView
            profile={null}
            emailVerified={emailVerified}
            authError={authError}
            authNotice={authNotice}
            initialMode={authMode}
            onBack={() => {}}
            onOpenProgress={() => {}}
            onCreateEmailAccount={handleCreateEmailAccount}
            onSignInEmail={handleSignInEmail}
            onResetPassword={sendPasswordReset}
            onResendVerification={sendVerificationToCurrentUser}
            onSaveProfile={handleSaveProfile}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            onSelectTab={handleSelectTab}
          />
          <OfflineIndicator />
        </div>
      </MotionConfig>
    );
  }

  if (
    userModeration &&
    userModeration.suspendedUntilMs > moderationNowMs
  ) {
    return (
      <MotionConfig reducedMotion="user">
        <AccountSuspendedScreen
          profile={profile}
          moderation={userModeration}
          onSubmitAppeal={(note) => submitModerationAppeal(profile.uid, note)}
          onSignOut={handleSignOut}
        />
      </MotionConfig>
    );
  }

  const hideChromeForFocus = Boolean(activeArticle && readerFocusMode);
  const effectiveCallMinimized = Boolean(
    activeCall &&
      (callMinimized ||
        (activeTab !== "discussions" && activeTab !== "calls") ||
        Boolean(activeArticle) ||
        (activeTab === "discussions" && viewedDiscussionRoomId !== activeCall.roomId))
  );

  const lockDiscussionsViewport = activeTab === "discussions" && !activeArticle;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`${
          lockDiscussionsViewport
            ? "h-[100dvh] overflow-hidden"
            : "min-h-screen overflow-x-hidden"
        } w-full min-w-0 flex flex-col bg-black text-white`}
      >
        <div
          aria-hidden="true"
          className="tjr-print-watermark hidden print:flex flex-col items-center justify-center opacity-[0.07] -rotate-12 select-none"
        >
          <img
            src={tjrLogoUrl}
            alt=""
            className="w-24 h-24 rounded-full mb-3 grayscale"
          />
          <span className="font-display text-3xl font-bold tracking-[0.22em] uppercase text-black">
            The Juris Review
          </span>
        </div>
        {!hideChromeForFocus && (
          <TopBar
            activeTab={activeTab}
            isReading={Boolean(activeArticle)}
            profile={profile}
            onSelectTab={handleSelectTab}
            onOpenAuth={handleOpenAuth}
            onOpenImport={() => setImportOpen(true)}
          />
        )}

        {/* WhatsApp-style App-Wide Incoming Call Ringing Card */}
        {incomingCall && !activeCall && (
          <div
            role="alertdialog"
            aria-label={`Incoming ${incomingCall.mode === "video" ? "video" : "voice"} call from ${incomingCall.callerName}`}
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[80] w-[calc(100vw-1.25rem)] max-w-md rounded-2xl border border-emerald-500/45 bg-neutral-950/95 backdrop-blur-xl shadow-2xl p-3.5 animate-in fade-in slide-in-from-top-3 duration-200"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <MemberAvatar
                  name={incomingCall.callerName}
                  avatarUrl={incomingCall.callerAvatarUrl}
                  sizeClass="w-12 h-12"
                  textSizeClass="text-sm"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 text-black flex items-center justify-center ring-2 ring-neutral-950 animate-pulse">
                  {incomingCall.mode === "video" ? (
                    <Video className="w-2.5 h-2.5" />
                  ) : (
                    <PhoneIncoming className="w-2.5 h-2.5" />
                  )}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>
                    Incoming {incomingCall.mode === "video" ? "Video" : "Voice"} Call
                  </span>
                </p>
                <p className="text-sm font-semibold text-white truncate">
                  {incomingCall.callerName}
                </p>
                {incomingCall.roomTitle &&
                  incomingCall.roomTitle !== incomingCall.callerName && (
                    <p className="text-[11px] text-neutral-400 truncate">
                      {incomingCall.roomTitle}
                    </p>
                  )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRingtoneMuted((m) => !m)}
                  aria-label={ringtoneMuted ? "Unmute ringtone" : "Silence ringtone"}
                  title={ringtoneMuted ? "Unmute ringtone" : "Silence ringtone"}
                  className="w-9 h-9 rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white hover:border-neutral-600 inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  {ringtoneMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => declineIncomingCall(incomingCall)}
                  aria-label="Decline call"
                  title="Decline"
                  className="w-10 h-10 rounded-full bg-red-600 hover:bg-red-500 text-white inline-flex items-center justify-center cursor-pointer transition-all active:scale-95 shadow-lg"
                >
                  <PhoneOff className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => answerIncomingCall(incomingCall)}
                  aria-label="Answer call"
                  title="Answer"
                  className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black inline-flex items-center justify-center cursor-pointer transition-all active:scale-95 shadow-lg"
                >
                  {incomingCall.mode === "video" ? (
                    <Video className="w-4 h-4" />
                  ) : (
                    <Phone className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeCall && profile && (
          <DiscussionCallPanel
            key={`${activeCall.roomId}`}
            roomId={activeCall.roomId}
            roomKind={activeCall.roomKind}
            roomTitle={activeCall.roomTitle}
            profile={profile}
            initialMode={activeCall.mode}
            isLargeGroupVoiceChat={activeCall.isLargeGroupVoiceChat}
            minimized={effectiveCallMinimized}
            onToggleMinimize={() => setCallMinimized((m) => !m)}
            onReturnToRoom={() => {
              setActiveArticleId(null);
              setReaderFocusMode(false);
              setJumpToDiscussionRoom({
                kind: activeCall.roomKind,
                id: activeCall.roomId,
                nonce: Date.now(),
              });
              setCallMinimized(false);
              handleSelectTab("discussions");
            }}
            onClose={() => {
              sendCallRespond(activeCall.roomId, "cancel");
              activeOutgoingInviteIdRef.current = null;
              setActiveOutgoingInvite(null);
              setActiveCall(null);
              setCallMinimized(false);
            }}
          />
        )}

        <div
          className={`flex-1 w-full min-w-0 flex flex-col ${
            lockDiscussionsViewport ? "min-h-0 overflow-hidden" : ""
          }`}
        >
          {activeArticle ? (
            <ReaderView
              article={activeArticle}
              allArticles={allArticles}
              onOpenArticle={(id) => {
                setActiveArticleId(id);
                setActiveHighlightQuote(null);
              }}
              profile={profile}
              isBookmarked={bookmarkedIds.includes(activeArticle.id)}
              isEndorsed={endorsedIds.includes(activeArticle.id)}
              isQueued={queuedIds.includes(activeArticle.id)}
              readingProgressPct={readingProgress[activeArticle.id] ?? 0}
              highlightQuote={activeHighlightQuote}
              focusMode={readerFocusMode}
              preferences={preferences}
              notes={activeArticleNotes}
              todayStudySeconds={todayStudySeconds}
              dailyGoalMinutes={dailyGoalMinutes}
              currentStreakDays={currentStreakDays}
              onToggleFocusMode={() => setReaderFocusMode((prev) => !prev)}
              onRecordStudySeconds={recordStudySeconds}
              onOpenProgress={() => handleSelectTab("progress")}
              onMarkPlatformShared={markEssaySharedPlatform}
              onBack={() => {
                setActiveArticleId(null);
                setActiveHighlightQuote(null);
                setReaderFocusMode(false);
                if (typeof window !== "undefined" && window.location.search.includes("essay=")) {
                  window.history.replaceState(null, "", window.location.pathname);
                }
              }}
              onToggleBookmark={() => handleToggleBookmark(activeArticle.id)}
              onToggleEndorse={() => handleToggleEndorse(activeArticle.id)}
              onToggleQueue={() => handleToggleQueue(activeArticle.id)}
              onToggleReadComplete={() => handleToggleReadComplete(activeArticle.id)}
              onOpenSendToDiscussion={(opts) =>
                setForwardPayload({
                  article: activeArticle,
                  quotedText: opts?.quotedText,
                  initialComment: opts?.initialComment,
                  promptAngle: opts?.promptAngle,
                })
              }
              onOpenAuthorProfile={(name) =>
                handleOpenAuthorProfile(name, activeArticle)
              }
              onOpenAuth={handleOpenAuth}
              onUpdatePreferences={handleUpdatePreferences}
              onProgressChange={handleProgressChange}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onSaveFlashcard={handleSaveFlashcard}
            />
          ) : activeTab === "flashcards" ? (
            <FlashcardsView
              flashcards={flashcards}
              articles={allArticles}
              onSaveFlashcard={handleSaveFlashcard}
              onDeleteFlashcard={handleDeleteFlashcard}
              onOpenArticle={(id) => handleOpenArticle(id)}
              onBackToIssue={() => handleSelectTab("issue")}
            />
          ) : activeTab === "ask" ? (
            <AskAIView
              articles={allArticles}
              sessions={aiChats}
              activeSessionId={activeAiChatId}
              isSignedIn={Boolean(profile)}
              userName={profile?.displayName}
              onSelectSession={setActiveAiChatId}
              onUpsertSession={handleUpsertAiChat}
              onDeleteSession={handleDeleteAiChat}
              onSaveFlashcard={handleSaveFlashcard}
              onOpenAuth={handleOpenAuth}
              onBack={() => handleSelectTab("issue")}
              onOpenArticle={(id) => handleOpenArticle(id)}
            />
          ) : activeTab === "discussions" ? (
            <DiscussionsView
              profile={profile}
              articles={allArticles}
              initialThreadId={pendingDiscussionId}
              initialPrivateChatId={pendingPrivateChatId}
              jumpToRoom={jumpToDiscussionRoom}
              activeCall={activeCall}
              onStartCall={(call) => {
                primeAudioPlaybackGesture();
                setActiveCall(call);
                setCallMinimized(false);
                ringUsersForCall(call);
              }}
              onFocusActiveCall={() => setCallMinimized(false)}
              onViewedRoomChange={setViewedDiscussionRoomId}
              onOpenArticle={handleOpenArticle}
              onBack={() => handleSelectTab("issue")}
              onOpenAuth={handleOpenAuth}
              onBlockedUidsChange={(blockedUids) =>
                setProfile((prev) =>
                  prev ? { ...prev, blockedUids } : prev
                )
              }
              onUpdateProfileAvatar={async (avatarUrl) => {
                if (!profile) return;
                await handleSaveProfile({
                  displayName: profile.displayName,
                  lawLevel: profile.lawLevel,
                  country: profile.country || "Worldwide",
                  dailyGoalMinutes:
                    profile.dailyGoalMinutes || dailyGoalMinutes || 30,
                  avatarUrl,
                });
              }}
            />
          ) : activeTab === "calls" ? (
            <CallsView
              profile={profile}
              activeCall={activeCall}
              onStartCall={(call) => {
                primeAudioPlaybackGesture();
                setActiveCall(call);
                setCallMinimized(false);
                ringUsersForCall(call);
              }}
              onFocusActiveCall={() => setCallMinimized(false)}
              onOpenRoomChat={(roomKind, roomId) => {
                setJumpToDiscussionRoom({
                  kind: roomKind,
                  id: roomId,
                  nonce: Date.now(),
                });
                handleSelectTab("discussions");
              }}
              onBack={() => handleSelectTab("issue")}
              onOpenAuth={handleOpenAuth}
            />
          ) : activeTab === "progress" ? (
            <ProgressDashboard
              articles={allArticles}
              readingProgress={readingProgress}
              studySecondsByDate={studySecondsByDate}
              totalStudySeconds={totalStudySeconds}
              dailyGoalMinutes={dailyGoalMinutes}
              bookmarkedIds={bookmarkedIds}
              endorsedIds={endorsedIds}
              notesCount={marginNotes.length}
              profile={profile}
              onBack={() => handleSelectTab("issue")}
              onOpenArticle={(id) => handleOpenArticle(id)}
              onOpenAccount={() => handleOpenAuth("signup")}
              onUpdateDailyGoal={handleUpdateDailyGoal}
            />
          ) : activeTab === "users" && profile?.role === "founder" ? (
            <FounderUsersView
              profile={profile}
              onBack={() => handleSelectTab("issue")}
              onSelectTab={handleSelectTab}
              onStartPrivateChat={handleStartPrivateChatFromFounder}
            />
          ) : activeTab === "founder" && (profile?.role === "founder" || profile?.role === "member") ? (
            <FounderView
              profile={profile}
              articlesCount={allArticles.length}
              publishedArticles={publishedArticles}
              onBack={() => handleSelectTab("issue")}
              onSelectTab={handleSelectTab}
              onOpenPublishEssay={() => setPublishOpen(true)}
              onOpenArticle={(id) => handleOpenArticle(id)}
              onDeletePublishedEssay={handleDeletePublishedEssay}
              onStartPrivateChat={handleStartPrivateChatFromFounder}
            />
          ) : activeTab === "channels" ? (
            <ChannelsView onBack={() => handleSelectTab("issue")} />
          ) : activeTab === "about" ? (
            <AboutView
              profile={profile}
              articlesCount={allArticles.length}
              onBack={() => handleSelectTab("issue")}
              onSelectTab={handleSelectTab}
              onOpenImport={() => setImportOpen(true)}
              onOpenSummarizer={() => setSummarizerOpen(true)}
              onOpenPublishEssay={() => setPublishOpen(true)}
            />
          ) : activeTab === "account" ? (
            <AuthView
              profile={profile}
              emailVerified={emailVerified}
              authError={authError}
              authNotice={authNotice}
              initialMode={authMode}
              onBack={() => handleSelectTab("issue")}
              onSelectTab={handleSelectTab}
              onOpenProgress={() => handleSelectTab("progress")}
              onOpenFounderDesk={() => handleSelectTab("founder")}
              onCreateEmailAccount={handleCreateEmailAccount}
              onSignInEmail={handleSignInEmail}
              onResetPassword={sendPasswordReset}
              onResendVerification={sendVerificationToCurrentUser}
              onSaveProfile={handleSaveProfile}
              onSignOut={handleSignOut}
              onDeleteAccount={handleDeleteAccount}
            />
          ) : (
            <FrontPage
              articles={allArticles}
              founderNotices={founderNotices}
              recentThreads={recentThreads}
              marginNotes={marginNotes}
              flashcards={flashcards}
              activeTab={activeTab}
              profile={profile}
              bookmarkedIds={bookmarkedIds}
              endorsedIds={endorsedIds}
              queuedIds={queuedIds}
              notesCount={marginNotes.length}
              flashcardsCount={flashcards.length}
              readingProgress={readingProgress}
              todayStudySeconds={todayStudySeconds}
              dailyGoalMinutes={dailyGoalMinutes}
              currentStreakDays={currentStreakDays}
              isSyncingFeed={isSyncingFeed}
              feedSyncedCount={feedSyncedCount}
              onSyncFeed={() => void syncSubstackFeed()}
              onSelectTab={handleSelectTab}
              onOpenAuth={handleOpenAuth}
              onOpenArticle={(id) => handleOpenArticle(id)}
              onOpenDiscussionThread={(threadId) => {
                setPendingPrivateChatId(null);
                setPendingDiscussionId(threadId);
                handleSelectTab("discussions");
              }}
              onToggleBookmark={handleToggleBookmark}
              onToggleEndorse={handleToggleEndorse}
              onToggleQueue={handleToggleQueue}
              onSendToDiscussion={(article) => setForwardPayload({ article })}
              onOpenAuthorProfile={handleOpenAuthorProfile}
              onDeleteCustomArticle={handleDeleteCustomArticle}
              onDeletePublishedEssay={(id) => void handleDeletePublishedEssay(id)}
              onDeleteNote={handleDeleteNote}
              onDeleteFlashcard={handleDeleteFlashcard}
              onOpenImport={() => setImportOpen(true)}
              onOpenSummarizer={() => setSummarizerOpen(true)}
              onOpenPublishEssay={() => setPublishOpen(true)}
              onUpdateDailyGoal={handleUpdateDailyGoal}
              requestedShelfSubTab={requestedShelfSubTab}
              onOpenShelf={(subTab = "saved") => {
                setActiveArticleId(null);
                setReaderFocusMode(false);
                setRequestedShelfSubTab({ subTab, nonce: Date.now() });
                handleSelectTab("bookmarks");
              }}
            />
          )}
        </div>

        <ImportModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          onImport={handleImport}
        />
        <SummarizerModal
          open={summarizerOpen}
          onClose={() => setSummarizerOpen(false)}
          articles={allArticles}
          onSaveFlashcard={handleSaveFlashcard}
        />
        <PublishEssayModal
          isOpen={publishOpen}
          profile={profile}
          mySubmissions={mySubmissions}
          onClose={() => setPublishOpen(false)}
          onPublish={handlePublishEssay}
          onOpenPublishedArticle={(id) => handleOpenArticle(id)}
          onDeleteSubmission={deleteEssaySubmission}
          onMarkPlatformShared={markEssaySharedPlatform}
        />
        <EssayForwardPickerModal
          isOpen={Boolean(forwardPayload)}
          profile={profile}
          payload={forwardPayload}
          onClose={() => setForwardPayload(null)}
          onOpenAuth={(mode) => {
            setForwardPayload(null);
            handleOpenAuth(mode);
          }}
          onOpenSentRoom={(target) => {
            setForwardPayload(null);
            setActiveArticleId(null);
            setActiveHighlightQuote(null);
            setReaderFocusMode(false);
            setJumpToDiscussionRoom({
              kind: target.kind,
              id: target.id,
              nonce: Date.now(),
            });
            handleSelectTab("discussions");
          }}
        />
        <AuthorCardModal
          authorName={authorModalState?.authorName ?? null}
          referenceArticle={authorModalState?.referenceArticle}
          articles={allArticles}
          onClose={() => setAuthorModalState(null)}
          onOpenArticle={(id) => {
            setAuthorModalState(null);
            handleOpenArticle(id);
          }}
        />
        <OfflineIndicator uid={profile?.uid} />
      </div>
    </MotionConfig>
  );
}
