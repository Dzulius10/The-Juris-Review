import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { deleteUser, onAuthStateChanged } from "firebase/auth";
import { tjrLogoUrl } from "./assets/media";
import { AccountSuspendedScreen } from "./components/AccountSuspendedScreen";
import { AboutView } from "./components/AboutView";
import { AskAIView } from "./components/AskAIView";
import { AuthView } from "./components/AuthView";
import { AuthorCardModal } from "./components/AuthorCardModal";
import { ChannelsView } from "./components/ChannelsView";
import { DiscussionsView } from "./components/DiscussionsView";
import {
  EssayForwardPickerModal,
  ForwardTargetPayload,
} from "./components/EssayForwardPickerModal";
import { FlashcardsView } from "./components/FlashcardsView";
import { FounderUsersView } from "./components/FounderUsersView";
import { FounderView } from "./components/FounderView";
import { FrontPage } from "./components/FrontPage";
import { ImportModal } from "./components/ImportModal";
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
  createAccountWithEmail,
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
  subscribeDiscussions,
  subscribeFounderNotices,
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
} from "./services/notifications";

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

  const navigateFromNotification = useCallback(
    (item: {
      targetTab?: string;
      targetArticleId?: string;
      targetThreadId?: string;
    }) => {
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
    []
  );

  // Listen for notification clicks from Service Worker or Web Notification fallback
  useEffect(() => {
    const extractNavPayload = (data: Record<string, unknown>) => ({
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
