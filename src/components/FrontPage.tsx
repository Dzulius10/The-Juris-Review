import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Forward,
  Layers,
  ListPlus,
  Megaphone,
  MessageSquareText,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import {
  DiscussionThread,
  EditorialColumn,
  Flashcard,
  FounderNotice,
  JournalArticle,
  LegalSubject,
  MarginNote,
  StudentProfile,
} from "../types/journal";
import { tjrLogoUrl } from "../assets/media";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";
import { DashboardWidgets } from "./DashboardWidgets";
import { EditorialImage } from "./EditorialImage";
import { AppNavTab } from "./TopBar";

interface FrontPageProps {
  articles: JournalArticle[];
  founderNotices?: FounderNotice[];
  recentThreads?: DiscussionThread[];
  marginNotes?: MarginNote[];
  flashcards?: Flashcard[];
  activeTab: AppNavTab;
  profile: StudentProfile | null;
  bookmarkedIds: string[];
  endorsedIds: string[];
  queuedIds?: string[];
  notesCount?: number;
  flashcardsCount?: number;
  readingProgress: Record<string, number>;
  todayStudySeconds?: number;
  dailyGoalMinutes?: number;
  currentStreakDays?: number;
  unreadNotificationsCount?: number;
  isSyncingFeed: boolean;
  feedSyncedCount: number | null;
  onSyncFeed: () => void;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenAuth: (mode: "login" | "signup") => void;
  onOpenArticle: (articleId: string) => void;
  onOpenDiscussionThread?: (threadId: string) => void;
  onToggleBookmark: (articleId: string) => void;
  onToggleEndorse: (articleId: string) => void;
  onToggleQueue?: (articleId: string) => void;
  onSendToDiscussion?: (article: JournalArticle) => void;
  onOpenAuthorProfile?: (authorName: string, article?: JournalArticle) => void;
  onDeleteCustomArticle: (articleId: string) => void;
  onDeletePublishedEssay?: (articleId: string) => void;
  onDeleteNote?: (noteId: string) => void;
  onDeleteFlashcard?: (cardId: string) => void;
  onOpenImport: () => void;
  onOpenSummarizer?: () => void;
  onOpenPublishEssay?: () => void;
  onUpdateDailyGoal?: (minutes: number) => void;
  onOpenNotifications?: () => void;
  requestedShelfSubTab?: {
    subTab: "saved" | "endorsed" | "queued" | "notes";
    nonce: number;
  } | null;
  onOpenShelf?: (subTab?: "saved" | "endorsed" | "queued" | "notes") => void;
}

const SUBJECT_FILTERS: Array<"All" | LegalSubject> = [
  "All",
  "Legal Education",
  "Constitutional Law",
  "Tech & Privacy",
  "Administrative Law",
  "Contracts",
  "Criminal Procedure",
  "Jurisprudence",
  "My Readings",
];

const EDITORIAL_DESKS: Array<{
  label: string;
  column: "All" | EditorialColumn;
}> = [
  { label: "All Essays", column: "All" },
  { label: "Guest Writers' Monday", column: "Guest Writers' Monday" },
  { label: "Opinion Corner", column: "Opinion Corner" },
  { label: "Constitutional & Rights", column: "Constitutional & Rights" },
  { label: "Law, Tech & Practice", column: "Law, Tech & Practice" },
  { label: "Casebook & Notes", column: "Casebook & Notes" },
];

const PAGE_SIZE = 6;

type SearchScope = "all" | "articles" | "notes" | "flashcards";

function getArticleBodySnippet(article: JournalArticle, rawQuery: string): string | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  for (const sec of article.sections ?? []) {
    for (const para of sec.paragraphs ?? []) {
      const idx = para.toLowerCase().indexOf(q);
      if (idx !== -1) {
        const start = Math.max(0, idx - 48);
        const end = Math.min(para.length, idx + q.length + 110);
        const prefix = start > 0 ? "..." : "";
        const suffix = end < para.length ? "..." : "";
        return `${prefix}${para.slice(start, end).trim()}${suffix}`;
      }
    }
  }
  return null;
}

export function FrontPage({
  articles,
  founderNotices = [],
  recentThreads = [],
  marginNotes = [],
  flashcards = [],
  activeTab,
  profile,
  bookmarkedIds,
  endorsedIds,
  queuedIds = [],
  notesCount = 0,
  flashcardsCount = 0,
  readingProgress,
  todayStudySeconds = 0,
  dailyGoalMinutes = 30,
  currentStreakDays = 0,
  unreadNotificationsCount = 0,
  isSyncingFeed,
  feedSyncedCount,
  onSyncFeed,
  onSelectTab,
  onOpenAuth,
  onOpenArticle,
  onOpenDiscussionThread,
  onToggleBookmark,
  onToggleEndorse,
  onToggleQueue,
  onSendToDiscussion,
  onOpenAuthorProfile,
  onDeleteCustomArticle,
  onDeletePublishedEssay,
  onDeleteNote,
  onDeleteFlashcard,
  onOpenImport,
  onOpenSummarizer,
  onOpenPublishEssay,
  onUpdateDailyGoal,
  onOpenNotifications,
  requestedShelfSubTab,
  onOpenShelf,
}: FrontPageProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<SearchScope>("all");
  const [subjectFilter, setSubjectFilter] = useState<"All" | LegalSubject>("All");
  const [selectedDesk, setSelectedDesk] = useState<"All" | EditorialColumn>("All");
  const [readingListSubTab, setReadingListSubTab] = useState<
    "saved" | "endorsed" | "queued" | "notes"
  >("saved");
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "note" | "flashcard" | "custom" | "published";
    id: string;
    title: string;
    label: string;
    description: string;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [brokenNoticeImageKey, setBrokenNoticeImageKey] = useState<string | null>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("tjr_recent_searches_v1");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  const saveSearchQueryToRecent = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem("tjr_recent_searches_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isFounder = profile?.role === "founder";

  const articleTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of articles) {
      map[a.id] = a.title;
    }
    return map;
  }, [articles]);

  const resumeArticle = useMemo(() => {
    const candidates = articles
      .map((a) => ({ article: a, pct: readingProgress[a.id] ?? 0 }))
      .filter((x) => x.pct > 0 && x.pct < 95)
      .sort((a, b) => b.pct - a.pct);
    return candidates[0] ?? null;
  }, [articles, readingProgress]);

  useEffect(() => {
    setPage(1);
    setSearchScope("all");
    if (activeTab === "columns" && selectedDesk === "All") {
      setSelectedDesk("Guest Writers' Monday");
    } else if (activeTab === "issue") {
      setSelectedDesk("All");
    }
  }, [activeTab]);

  useEffect(() => {
    setPage(1);
    if (!searchQuery.trim()) {
      setSearchScope("all");
    }
  }, [searchQuery, subjectFilter, selectedDesk, readingListSubTab]);

  useEffect(() => {
    if (requestedShelfSubTab) {
      setReadingListSubTab(requestedShelfSubTab.subTab);
      setPage(1);
      setTimeout(() => {
        const el = document.getElementById("shelf-content-anchor");
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 60);
    }
  }, [requestedShelfSubTab]);

  const deskCounts = useMemo(() => {
    const counts: Record<string, number> = { All: articles.length };
    for (const a of articles) {
      if (a.column) {
        counts[a.column] = (counts[a.column] ?? 0) + 1;
      }
    }
    return counts;
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((article) => {
      if (activeTab === "bookmarks") {
        if (readingListSubTab === "saved" && !bookmarkedIds.includes(article.id)) {
          return false;
        }
        if (readingListSubTab === "endorsed" && !endorsedIds.includes(article.id)) {
          return false;
        }
        if (readingListSubTab === "queued" && !queuedIds.includes(article.id)) {
          return false;
        }
      }
      if (activeTab === "custom" && !article.isCustom) {
        return false;
      }
      if (
        (activeTab === "issue" || activeTab === "columns") &&
        selectedDesk !== "All" &&
        article.column !== selectedDesk
      ) {
        return false;
      }
      if (
        activeTab === "archive" &&
        subjectFilter !== "All" &&
        article.subject !== subjectFilter
      ) {
        return false;
      }
      if (q) {
        const matchesHeader =
          article.title.toLowerCase().includes(q) ||
          (article.subtitle ?? "").toLowerCase().includes(q) ||
          article.author.toLowerCase().includes(q) ||
          (article.citation ?? "").toLowerCase().includes(q) ||
          (article.subject ?? "").toLowerCase().includes(q) ||
          (article.column ?? "").toLowerCase().includes(q) ||
          (article.abstract ?? "").toLowerCase().includes(q) ||
          (article.syllabusTakeaway ?? "").toLowerCase().includes(q);
        const matchesBody =
          !matchesHeader &&
          (article.sections ?? []).some(
            (sec) =>
              sec.heading.toLowerCase().includes(q) ||
              (sec.pullQuote ?? "").toLowerCase().includes(q) ||
              sec.paragraphs.some((p) => p.toLowerCase().includes(q))
          );
        if (!matchesHeader && !matchesBody) return false;
      }
      return true;
    });
  }, [
    articles,
    activeTab,
    readingListSubTab,
    bookmarkedIds,
    endorsedIds,
    queuedIds,
    selectedDesk,
    subjectFilter,
    searchQuery,
  ]);

  const matchingNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return marginNotes.filter((note) => {
      const parentTitle = articleTitleMap[note.articleId] ?? "";
      return (
        parentTitle.toLowerCase().includes(q) ||
        note.excerpt.toLowerCase().includes(q) ||
        note.note.toLowerCase().includes(q) ||
        (note.aiSummary ?? "").toLowerCase().includes(q)
      );
    });
  }, [marginNotes, articleTitleMap, searchQuery]);

  const matchingFlashcards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return flashcards.filter((card) => {
      return (
        card.term.toLowerCase().includes(q) ||
        card.definition.toLowerCase().includes(q) ||
        (card.example ?? "").toLowerCase().includes(q) ||
        (card.subject ?? "").toLowerCase().includes(q) ||
        (card.articleTitle ?? "").toLowerCase().includes(q)
      );
    });
  }, [flashcards, searchQuery]);

  const isSearching = Boolean(searchQuery.trim());
  const totalSearchMatches =
    filteredArticles.length + matchingNotes.length + matchingFlashcards.length;

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const visibleArticles = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredArticles.slice(start, start + PAGE_SIZE);
  }, [filteredArticles, safePage]);

  const showLeadFeature =
    activeTab === "issue" &&
    safePage === 1 &&
    selectedDesk === "All" &&
    !isSearching &&
    visibleArticles.length > 0;

  const leadArticle = showLeadFeature ? visibleArticles[0] : null;
  const gridArticles = showLeadFeature ? visibleArticles.slice(1) : visibleArticles;

  const sectionHeading =
    activeTab === "issue"
      ? selectedDesk === "All"
        ? "Current Issue & Essays"
        : selectedDesk
      : activeTab === "columns"
        ? selectedDesk === "All"
          ? "Editorial Desks"
          : selectedDesk
        : activeTab === "archive"
          ? subjectFilter === "All"
            ? "Case & Essay Archive"
            : subjectFilter
          : activeTab === "bookmarks"
            ? readingListSubTab === "saved"
              ? "Saved Readings"
              : readingListSubTab === "endorsed"
                ? "Endorsed Essays"
                : readingListSubTab === "queued"
                  ? "Reading Queue"
                  : "Margin Notes & Annotations"
            : "My Personal Readings";

  return (
    <div className="w-full min-w-0 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8 overflow-x-hidden">
      {/* Editorial Publication Header */}
      <section className="pb-6 border-b border-neutral-200 dark:border-neutral-800 flex flex-col lg:flex-row lg:items-end justify-between gap-5 min-w-0">
        <div className="space-y-2.5 max-w-2xl min-w-0 w-full">
          <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {activeTab !== "issue" && (
              <button
                type="button"
                onClick={() => onSelectTab("issue")}
                aria-label="Back to Current Issue"
                title="Back to Current Issue"
                className="w-8 h-8 rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white inline-flex items-center justify-center cursor-pointer transition-colors mr-1"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <span>The Juris Review</span>
            <span aria-hidden="true">·</span>
            <span>Essays, Discussion &amp; AI</span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-black dark:text-white leading-[1.12] text-balance break-words">
            {sectionHeading}
          </h1>

          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed break-words">
            Open for everyone to read thoughtful essays, debate ideas with peers,
            and ask AI questions — featuring Guest Writers’ Monday, Opinion Corner,
            and commentary tools.
          </p>
        </div>

        <div className="w-full lg:w-auto flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center gap-3 min-w-0 lg:shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenPublishEssay && (
              <button
                type="button"
                onClick={() => {
                  if (!profile) {
                    onOpenAuth("signup");
                  } else {
                    onOpenPublishEssay();
                  }
                }}
                aria-label={isFounder ? "Publish Essay" : "Post Essay"}
                title={isFounder ? "Publish Essay" : "Post Essay"}
                className="w-10 h-10 rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white active:scale-[0.98] inline-flex items-center justify-center cursor-pointer transition-all shrink-0"
              >
                <PenTool className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onSyncFeed}
              disabled={isSyncingFeed}
              aria-label="Sync Latest Essays"
              title="Sync Latest Essays"
              className="w-10 h-10 rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white active:scale-[0.98] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 transition-all shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingFeed ? "animate-spin" : ""}`} />
            </button>
            {onOpenSummarizer && (
              <button
                type="button"
                onClick={onOpenSummarizer}
                aria-label="Summarize Text"
                title="Summarize Text"
                className="w-10 h-10 rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white active:scale-[0.98] inline-flex items-center justify-center cursor-pointer transition-all shrink-0"
              >
                <Sparkles className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectTab("flashcards")}
              aria-label="Study Flashcards"
              title="Study Flashcards"
              className="w-10 h-10 rounded-full border border-neutral-700 bg-neutral-900 text-white hover:border-white active:scale-[0.98] inline-flex items-center justify-center cursor-pointer transition-all shrink-0"
            >
              <Layers className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("ask")}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-85 active:scale-[0.98] cursor-pointer transition-all shadow-md shrink-0 whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 shrink-0" />
              <span>Ask AI</span>
            </button>
          </div>
        </div>
      </section>

      {/* Customizable Interactive Study Widgets */}
      {activeTab === "issue" && (
        <DashboardWidgets
          todayStudySeconds={todayStudySeconds}
          dailyGoalMinutes={dailyGoalMinutes}
          currentStreakDays={currentStreakDays}
          bookmarkedCount={bookmarkedIds.length}
          endorsedCount={endorsedIds.length}
          notesCount={notesCount}
          flashcardsCount={flashcardsCount}
          unreadNotificationsCount={unreadNotificationsCount}
          recentThreads={recentThreads}
          onSelectTab={onSelectTab}
          onOpenDiscussionThread={(threadId) => {
            if (onOpenDiscussionThread) {
              onOpenDiscussionThread(threadId);
            } else {
              onSelectTab("discussions");
            }
          }}
          onOpenImport={onOpenImport}
          onOpenSummarizer={onOpenSummarizer}
          onUpdateDailyGoal={(mins) => onUpdateDailyGoal?.(mins)}
          onOpenNotifications={() => onOpenNotifications?.()}
          onOpenShelf={onOpenShelf}
        />
      )}

      {/* Interactive Continue Reading Strip when user has an active essay in progress */}
      {resumeArticle && activeTab === "issue" && (
        <section className="p-4 sm:p-5 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-neutral-600 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 tabular-nums">
                Continue Reading · {resumeArticle.pct}% complete
              </p>
              <p className="text-sm font-semibold text-white truncate">
                {resumeArticle.article.title}
              </p>
              <div className="h-1 w-44 max-w-full bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white origin-left"
                  style={{ transform: `scaleX(${resumeArticle.pct / 100})` }}
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenArticle(resumeArticle.article.id)}
            className="min-h-[40px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 active:scale-[0.98] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto transition-all"
          >
            <span>Resume Reading</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Latest Founder Bulletin for Signed-in Readers, Members, and Founders */}
      {profile && founderNotices.length > 0 && activeTab === "issue" && (
        <section className="p-4 sm:p-5 rounded-xl border border-black dark:border-white bg-neutral-50 dark:bg-neutral-950 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0 mt-0.5">
                <Megaphone className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-neutral-500 dark:text-neutral-400">
                    Founder Directive · {founderNotices[0].createdAtLabel}
                  </span>
                  {founderNotices[0].priority === "urgent" && (
                    <span className="px-2 py-0.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-[10px] font-mono uppercase font-semibold">
                      Priority
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-black dark:text-white">
                  {founderNotices[0].title}
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                  {founderNotices[0].body}
                </p>
              </div>
            </div>

            {profile.role === "founder" && (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectTab("founder")}
                  aria-label="Edit Directive in Founder Desk"
                  title="Edit Directive"
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:border-black dark:hover:border-white"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Edit Directive</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTab("founder")}
                  aria-label="Open Founder Desk"
                  title="Founder Desk"
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Founder Desk</span>
                </button>
              </div>
            )}
          </div>

          {founderNotices[0].image &&
            brokenNoticeImageKey !== `${founderNotices[0].id}:${founderNotices[0].image}` && (
              <figure className="space-y-1.5">
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-black/50 overflow-hidden">
                  <img
                    src={founderNotices[0].image}
                    alt={founderNotices[0].imageCaption || founderNotices[0].title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenNoticeImageKey(
                        `${founderNotices[0].id}:${founderNotices[0].image}`
                      )
                    }
                    className="w-full max-h-96 object-contain"
                  />
                </div>
                {founderNotices[0].imageCaption && (
                  <figcaption className="text-[11px] text-neutral-500 dark:text-neutral-400 italic">
                    {founderNotices[0].imageCaption}
                  </figcaption>
                )}
              </figure>
            )}

          {founderNotices[0].image &&
            brokenNoticeImageKey === `${founderNotices[0].id}:${founderNotices[0].image}` &&
            profile.role === "founder" && (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 italic">
                Directive picture unavailable — open Founder Desk and click Edit to re-upload a permanent picture.
              </p>
            )}
        </section>
      )}

      {/* Explainer Strip when inside "My Readings" */}
      {activeTab === "custom" && (
        <section className="p-5 sm:p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-black dark:text-white">
              Your Personal Study Shelf
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Use <span className="font-semibold text-black dark:text-white">Add Case / Note</span>{" "}
              to paste any court judgment, statute excerpt, or lecture handout (or upload{" "}
              <span className="font-mono">.txt/.md</span>). Your pasted notes open in the TJR
              reader with AI passage explanations, IRAC briefs, quizzes, and watermarked printing.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenImport}
            className="px-4 py-2.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Case / Note</span>
          </button>
        </section>
      )}

      {/* Search & Desk / Subject Filter Toolbar */}
      <section
        id="shelf-content-anchor"
        className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0 w-full"
      >
        <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-2 pb-1 sm:pb-0 min-w-0 w-full md:flex-1">
          {(activeTab === "issue" || activeTab === "columns") &&
            EDITORIAL_DESKS.map((desk) => {
              const active = selectedDesk === desk.column;
              return (
                <button
                  key={desk.column}
                  type="button"
                  onClick={() => setSelectedDesk(desk.column)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-full border transition-all active:scale-[0.97] cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-black border-white font-semibold"
                      : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                  }`}
                >
                  {desk.label} ({deskCounts[desk.column] ?? 0})
                </button>
              );
            })}

          {activeTab === "archive" &&
            SUBJECT_FILTERS.map((subject) => {
              const active = subjectFilter === subject;
              return (
                <button
                  key={subject}
                  type="button"
                  onClick={() => setSubjectFilter(subject)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-full border transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-black border-white font-semibold"
                      : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                  }`}
                >
                  {subject}
                </button>
              );
            })}

          {activeTab === "bookmarks" && (
            <>
              <button
                type="button"
                onClick={() => setReadingListSubTab("saved")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-full border cursor-pointer tabular-nums whitespace-nowrap shrink-0 transition-all ${
                  readingListSubTab === "saved"
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                }`}
              >
                Saved ({bookmarkedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setReadingListSubTab("endorsed")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-full border cursor-pointer tabular-nums whitespace-nowrap shrink-0 transition-all ${
                  readingListSubTab === "endorsed"
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                }`}
              >
                Endorsed ({endorsedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setReadingListSubTab("queued")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-full border cursor-pointer tabular-nums whitespace-nowrap shrink-0 transition-all ${
                  readingListSubTab === "queued"
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                }`}
              >
                Reading Queue ({queuedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setReadingListSubTab("notes")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-full border cursor-pointer tabular-nums whitespace-nowrap shrink-0 transition-all ${
                  readingListSubTab === "notes"
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                }`}
              >
                Notes ({marginNotes.length})
              </button>
            </>
          )}
        </div>

        <div className="relative w-full md:w-96 min-w-0 shrink-0">
          <label htmlFor="editorial-search" className="sr-only">
            Search articles, custom notes, or flashcards by title or content
          </label>
          <Search
            className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            id="editorial-search"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowSearchDropdown(true);
            }}
            onFocus={() => setShowSearchDropdown(true)}
            onBlur={() => setTimeout(() => setShowSearchDropdown(false), 200)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && searchQuery.trim()) {
                saveSearchQueryToRecent(searchQuery);
                setShowSearchDropdown(false);
              }
            }}
            placeholder="Search articles, custom notes, flashcards..."
            aria-label="Search articles, custom notes, or flashcards by title or content"
            className={`w-full min-h-[42px] pl-10 py-2 text-xs sm:text-sm bg-neutral-950 border border-neutral-800 focus:border-white rounded-full text-white placeholder:text-neutral-500 focus:outline-none ${
              searchQuery ? "pr-10" : "pr-4"
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {showSearchDropdown && (
            <div className="absolute top-full left-0 right-0 mt-2 z-30 bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl p-3 space-y-3">
              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  Filter by Category
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "all", label: "All Types" },
                      { id: "articles", label: "Articles" },
                      { id: "notes", label: "Notes" },
                      { id: "flashcards", label: "Flashcards" },
                    ] as const
                  ).map((chip) => {
                    const active = searchScope === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          setSearchScope(chip.id);
                          if (searchQuery.trim()) saveSearchQueryToRecent(searchQuery);
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? "bg-white text-black font-semibold"
                            : "bg-neutral-900 text-neutral-300 border border-neutral-800 hover:border-neutral-600 hover:text-white"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!searchQuery.trim() && recentSearches.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-neutral-900">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearches([]);
                        try {
                          localStorage.removeItem("tjr_recent_searches_v1");
                        } catch {}
                      }}
                      className="text-[10px] text-neutral-400 hover:text-white underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setSearchQuery(term);
                          setShowSearchDropdown(false);
                          saveSearchQueryToRecent(term);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 hover:text-white hover:border-neutral-700 cursor-pointer transition-colors"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {isSearching && (
        <section className="space-y-3 -mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
            <span>
              Found{" "}
              <strong className="text-white tabular-nums">
                {totalSearchMatches}
              </strong>{" "}
              {totalSearchMatches === 1 ? "match" : "matches"} for “
              {searchQuery.trim()}”
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="underline font-medium text-white cursor-pointer"
            >
              Clear search
            </button>
          </div>

          <div className="flex flex-nowrap overflow-x-auto items-center gap-2 pb-1 min-w-0 w-full">
            {(
              [
                { id: "all", label: `All (${totalSearchMatches})` },
                { id: "articles", label: `Articles & Readings (${filteredArticles.length})` },
                { id: "notes", label: `Custom Notes (${matchingNotes.length})` },
                { id: "flashcards", label: `Flashcards (${matchingFlashcards.length})` },
              ] as const
            ).map((scope) => {
              const active = searchScope === scope.id;
              return (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => setSearchScope(scope.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 text-xs rounded-full border whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                    active
                      ? "bg-white text-black border-white font-semibold"
                      : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                  }`}
                >
                  {scope.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Matching Custom Notes & Flashcards Results (when searching) */}
      {isSearching &&
        (searchScope === "all" || searchScope === "notes") &&
        matchingNotes.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-2">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-white inline-flex items-center gap-2">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Matching Custom Notes ({matchingNotes.length})</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchingNotes.map((note) => {
                const parentTitle =
                  articleTitleMap[note.articleId] || "Journal Reading";
                return (
                  <article
                    key={note.id}
                    className="p-4 sm:p-5 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-3 hover:border-neutral-600 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
                        <span className="truncate font-medium text-neutral-200">
                          {parentTitle}
                        </span>
                        <span className="shrink-0 tabular-nums">{note.createdAt}</span>
                      </div>

                      {note.excerpt && (
                        <blockquote className="text-xs italic text-neutral-400 bg-black border border-neutral-900 rounded-lg px-3 py-2 line-clamp-2">
                          “{note.excerpt}”
                        </blockquote>
                      )}

                      <p className="text-sm text-white leading-relaxed whitespace-pre-wrap">
                        {note.note}
                      </p>

                      {note.aiSummary && (
                        <p className="text-xs text-neutral-400 line-clamp-2">
                          AI summary: {note.aiSummary}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-neutral-900 flex items-center justify-between gap-2">
                      {onDeleteNote ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setPendingDelete({
                              kind: "note",
                              id: note.id,
                              title: "Delete Margin Note?",
                              label: note.note,
                              description:
                                "This margin note will be permanently removed from your study notes.",
                            });
                          }}
                          aria-label="Delete custom note"
                          className="min-w-[36px] min-h-[36px] rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-white inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenArticle(note.articleId)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <span>Open Reading</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

      {isSearching &&
        (searchScope === "all" || searchScope === "flashcards") &&
        matchingFlashcards.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-2">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-white inline-flex items-center gap-2">
                <Layers className="w-4 h-4 shrink-0" />
                <span>Matching Flashcards ({matchingFlashcards.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => onSelectTab("flashcards")}
                className="text-xs font-medium text-neutral-300 hover:text-white underline cursor-pointer shrink-0"
              >
                Open Quiz Deck
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {matchingFlashcards.map((card) => (
                <article
                  key={card.id}
                  className="p-4 sm:p-5 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-3 hover:border-neutral-600 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
                      <span className="truncate">{card.subject}</span>
                      <span className="shrink-0">
                        {card.mastered ? "Mastered" : `${card.timesReviewed} reviews`}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-semibold text-white leading-snug">
                      {card.term}
                    </h3>

                    <p className="text-sm text-neutral-300 leading-relaxed line-clamp-3">
                      {card.definition}
                    </p>

                    {card.example && (
                      <p className="text-xs text-neutral-400 italic line-clamp-2">
                        Example: {card.example}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-neutral-900 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {onDeleteFlashcard && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setPendingDelete({
                              kind: "flashcard",
                              id: card.id,
                              title: "Delete Flashcard?",
                              label: card.term,
                              description:
                                "This flashcard and its review stats will be permanently removed from your deck.",
                            });
                          }}
                          aria-label={`Delete flashcard ${card.term}`}
                          className="min-w-[36px] min-h-[36px] rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-white inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {card.articleId && (
                        <button
                          type="button"
                          onClick={() => onOpenArticle(card.articleId!)}
                          className="min-h-[36px] px-3 py-1 rounded-full border border-neutral-800 text-[11px] text-neutral-300 hover:border-white hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          Source Essay
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectTab("flashcards")}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <span>Study</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

      {/* Main Content Area (Articles & Custom Readings) */}
      {isSearching &&
      ((searchScope === "notes" && matchingNotes.length === 0) ||
        (searchScope === "flashcards" && matchingFlashcards.length === 0) ||
        (searchScope === "articles" && filteredArticles.length === 0) ||
        (searchScope === "all" && totalSearchMatches === 0)) ? (
        <section className="py-14 px-6 border border-neutral-800 rounded-xl bg-neutral-950 text-center space-y-3">
          <h2 className="font-display text-2xl font-semibold text-white">
            No {searchScope === "all" ? "matches" : searchScope} found for “{searchQuery.trim()}”
          </h2>
          <p className="text-sm text-neutral-400 max-w-md mx-auto leading-relaxed">
            Try searching another legal term, article title, author, custom note, or flashcard phrase.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="px-5 py-2 text-xs font-semibold rounded-full bg-white text-black cursor-pointer hover:opacity-85"
          >
            Clear Search
          </button>
        </section>
      ) : activeTab === "bookmarks" && readingListSubTab === "notes" && !isSearching ? (
        marginNotes.length === 0 ? (
          <section className="py-14 px-6 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-neutral-50 dark:bg-neutral-950 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold text-black dark:text-white">
              No margin notes saved yet
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
              Highlight any passage or save an AI summary note while reading an essay to build your study notes shelf here.
            </p>
            <button
              type="button"
              onClick={() => onSelectTab("issue")}
              className="px-5 py-2 text-xs font-semibold rounded-full bg-white text-black cursor-pointer hover:opacity-85"
            >
              Browse Essays
            </button>
          </section>
        ) : (
          <section className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {marginNotes.map((note) => {
                const parentTitle =
                  articleTitleMap[note.articleId] || "Journal Reading";
                return (
                  <article
                    key={note.id}
                    className="p-4 sm:p-5 rounded-xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-3 hover:border-neutral-600 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
                        <span className="truncate font-medium text-neutral-200">
                          {parentTitle}
                        </span>
                        <span className="shrink-0 tabular-nums">{note.createdAt}</span>
                      </div>

                      {note.excerpt && (
                        <blockquote className="text-xs italic text-neutral-400 bg-black border border-neutral-900 rounded-lg px-3 py-2 line-clamp-2">
                          “{note.excerpt}”
                        </blockquote>
                      )}

                      <p className="text-sm text-white leading-relaxed whitespace-pre-wrap">
                        {note.note}
                      </p>

                      {note.aiSummary && (
                        <p className="text-xs text-neutral-400 line-clamp-2">
                          AI summary: {note.aiSummary}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-neutral-900 flex items-center justify-between gap-2">
                      {onDeleteNote ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setPendingDelete({
                              kind: "note",
                              id: note.id,
                              title: "Delete Margin Note?",
                              label: note.note,
                              description:
                                "This margin note will be permanently removed from your study notes.",
                            });
                          }}
                          aria-label="Delete margin note"
                          className="min-w-[36px] min-h-[36px] rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-white inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenArticle(note.articleId)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <span>Open Essay</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )
      ) : isSearching && (searchScope === "notes" || searchScope === "flashcards") ? null : filteredArticles.length === 0 ? (
        <section className="py-14 px-6 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-neutral-50 dark:bg-neutral-950 text-center space-y-3">
          <h2 className="font-display text-2xl font-semibold text-black dark:text-white">
            {activeTab === "custom"
              ? "No personal readings added yet"
              : activeTab === "bookmarks"
                ? readingListSubTab === "endorsed"
                  ? "No endorsed essays yet"
                  : readingListSubTab === "queued"
                    ? "Your reading queue is empty"
                    : "Your reading shelf is empty"
                : "No essays match this filter"}
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
            {activeTab === "custom"
              ? "Paste a case judgment, statutory extract, or class outline to read and study it with TJR AI tools."
              : activeTab === "bookmarks"
                ? readingListSubTab === "endorsed"
                  ? "Endorse essays with the thumbs-up icon while browsing to collect them here."
                  : readingListSubTab === "queued"
                    ? "Use the queue icon on any essay card to add it to your reading queue."
                    : "Save or endorse essays while browsing to build your personal study docket here."
                : "Try selecting another editorial desk or clearing your search query."}
          </p>
          {activeTab === "custom" && (
            <button
              type="button"
              onClick={onOpenImport}
              className="px-5 py-2 text-xs font-medium rounded-full bg-black text-white dark:bg-white dark:text-black cursor-pointer"
            >
              Add Case / Note
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-10">
          {/* Featured Lead Story (Full-Color Cover + Editorial Summary) */}
          {leadArticle && (
            <motion.article
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black"
            >
              <button
                type="button"
                onClick={() => onOpenArticle(leadArticle.id)}
                className="lg:col-span-7 overflow-hidden bg-neutral-100 dark:bg-neutral-900 cursor-pointer block text-left"
              >
                <EditorialImage
                  src={leadArticle.image ?? tjrLogoUrl}
                  alt={leadArticle.imageCaption ?? leadArticle.title}
                  title={leadArticle.title}
                  className="w-full h-64 sm:h-80 lg:h-full max-h-[420px] object-cover hover:scale-[1.015] transition-transform duration-300"
                />
              </button>

              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <span className="font-semibold text-black dark:text-white">
                      Lead Essay · {leadArticle.column ?? leadArticle.subject}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{leadArticle.publishedDate}</span>
                    {(leadArticle.video || (leadArticle.mediaVideos?.length ?? 0) > 0) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-black dark:text-white font-semibold">Video</span>
                      </>
                    )}
                  </div>

                  <h2
                    onClick={() => onOpenArticle(leadArticle.id)}
                    className="font-display text-2xl sm:text-3xl font-semibold text-black dark:text-white leading-tight cursor-pointer hover:opacity-75 transition-opacity text-balance"
                  >
                    {leadArticle.title}
                  </h2>

                  <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-4">
                    {leadArticle.abstract}
                  </p>

                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    By{" "}
                    {onOpenAuthorProfile ? (
                      <button
                        type="button"
                        onClick={() => onOpenAuthorProfile(leadArticle.author, leadArticle)}
                        className="font-medium text-black dark:text-white underline-offset-2 hover:underline cursor-pointer"
                      >
                        {leadArticle.author}
                      </button>
                    ) : (
                      <span className="font-medium text-black dark:text-white">
                        {leadArticle.author}
                      </span>
                    )}{" "}
                    ·{" "}
                    <span className="tabular-nums">{leadArticle.readTimeMinutes} min read</span>
                    {leadArticle.approvedByName ? (
                      <> · Ordered by {leadArticle.approvedByName}</>
                    ) : null}
                    {leadArticle.sharedPlatforms && leadArticle.sharedPlatforms.length > 0 ? (
                      <> · Shared on {leadArticle.sharedPlatforms.length} social page{leadArticle.sharedPlatforms.length === 1 ? "" : "s"}</>
                    ) : null}
                  </p>
                </div>

                <div className="pt-4 border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleEndorse(leadArticle.id)}
                      aria-pressed={endorsedIds.includes(leadArticle.id)}
                      aria-label={
                        endorsedIds.includes(leadArticle.id)
                          ? "Remove endorsement"
                          : "Endorse essay"
                      }
                      title={
                        endorsedIds.includes(leadArticle.id)
                          ? "Endorsed"
                          : "Endorse"
                      }
                      className={`min-w-[38px] min-h-[38px] p-2 rounded-full border cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0 ${
                        endorsedIds.includes(leadArticle.id)
                          ? "bg-white text-black border-white"
                          : "border-neutral-800 text-neutral-300 hover:border-white hover:text-white"
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(leadArticle.id)}
                      aria-pressed={bookmarkedIds.includes(leadArticle.id)}
                      aria-label={
                        bookmarkedIds.includes(leadArticle.id)
                          ? "Remove bookmark"
                          : "Bookmark essay"
                      }
                      title={
                        bookmarkedIds.includes(leadArticle.id)
                          ? "Saved"
                          : "Save"
                      }
                      className={`min-w-[38px] min-h-[38px] p-2 rounded-full border cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0 ${
                        bookmarkedIds.includes(leadArticle.id)
                          ? "bg-white text-black border-white"
                          : "border-neutral-800 text-neutral-300 hover:border-white hover:text-white"
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    {onToggleQueue && (
                      <button
                        type="button"
                        onClick={() => onToggleQueue(leadArticle.id)}
                        aria-pressed={queuedIds.includes(leadArticle.id)}
                        aria-label={
                          queuedIds.includes(leadArticle.id)
                            ? "Remove from queue"
                            : "Save to reading queue"
                        }
                        title={
                          queuedIds.includes(leadArticle.id)
                            ? "In Reading Queue"
                            : "Save to Queue"
                        }
                        className={`min-w-[38px] min-h-[38px] p-2 rounded-full border cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0 ${
                          queuedIds.includes(leadArticle.id)
                            ? "bg-white text-black border-white"
                            : "border-neutral-800 text-neutral-300 hover:border-white hover:text-white"
                        }`}
                      >
                        <ListPlus className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}

                    {onSendToDiscussion && (
                      <button
                        type="button"
                        onClick={() => onSendToDiscussion(leadArticle)}
                        aria-label="Send essay to discussion"
                        title="Send to Discussion"
                        className="min-w-[38px] min-h-[38px] p-2 rounded-full border border-neutral-800 text-neutral-300 hover:border-white hover:text-white cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0"
                      >
                        <Forward className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenArticle(leadArticle.id)}
                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-white text-black hover:opacity-85 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ml-auto"
                  >
                    <span>Read</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            </motion.article>
          )}

          {/* Responsive Editorial Cards Grid (1 col Phone · 2 cols Tablet · 3 cols Laptop/Desktop) */}
          {gridArticles.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {gridArticles.map((article, idx) => {
                const isBookmarked = bookmarkedIds.includes(article.id);
                const isEndorsed = endorsedIds.includes(article.id);
                const progress = readingProgress[article.id] ?? 0;
                const hasVideo = Boolean(
                  article.video || (article.mediaVideos?.length ?? 0) > 0
                );

                return (
                  <motion.article
                    key={article.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, delay: idx * 0.03 }}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black overflow-hidden flex flex-col justify-between hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
                  >
                    <div>
                      {article.image ? (
                        <button
                          type="button"
                          onClick={() => onOpenArticle(article.id)}
                          className="w-full h-48 overflow-hidden block border-b border-neutral-200 dark:border-neutral-800 cursor-pointer bg-neutral-100 dark:bg-neutral-900"
                        >
                          <EditorialImage
                            src={article.image}
                            alt={article.imageCaption ?? article.title}
                            title={article.title}
                            className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                          />
                        </button>
                      ) : article.video ? (
                        <button
                          type="button"
                          onClick={() => onOpenArticle(article.id)}
                          className="w-full h-48 overflow-hidden block border-b border-neutral-200 dark:border-neutral-800 cursor-pointer bg-black"
                        >
                          <video
                            src={article.video}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover opacity-90 hover:opacity-100 transition-opacity"
                          />
                        </button>
                      ) : null}

                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                          <span className="font-semibold text-black dark:text-white truncate">
                            {article.column ?? article.subject}
                          </span>
                          <span className="tabular-nums shrink-0">
                            {article.publishedDate} · {article.readTimeMinutes}m
                            {hasVideo ? " · Video" : ""}
                          </span>
                        </div>

                        <h3
                          onClick={() => onOpenArticle(article.id)}
                          className="font-display text-xl font-semibold text-black dark:text-white leading-snug cursor-pointer hover:opacity-75 transition-opacity line-clamp-2"
                        >
                          {article.title}
                        </h3>

                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          {onOpenAuthorProfile ? (
                            <button
                              type="button"
                              onClick={() => onOpenAuthorProfile(article.author, article)}
                              className="hover:text-white hover:underline underline-offset-2 cursor-pointer"
                            >
                              {article.author}
                            </button>
                          ) : (
                            article.author
                          )}
                          {article.approvedByName ? (
                            <span> · By order of {article.approvedByName}</span>
                          ) : null}
                          {article.sharedPlatforms && article.sharedPlatforms.length > 0 ? (
                            <span> · {article.sharedPlatforms.length} social</span>
                          ) : null}
                        </p>

                        <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-3">
                          {isSearching
                            ? getArticleBodySnippet(article, searchQuery) ||
                              article.abstract
                            : article.abstract}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2 space-y-3">
                      {progress > 0 && (
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400 mb-1 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              {progress >= 95 && <CheckCheck className="w-3 h-3" />}
                              <span>{progress >= 95 ? "Finished" : "Reading"}</span>
                            </span>
                            <span>{progress}%</span>
                          </div>
                          <div className="h-1 w-full bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-black dark:bg-white origin-left"
                              style={{ transform: `scaleX(${Math.min(1, progress / 100)})` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="pt-3 border-t border-neutral-900 flex items-center justify-between gap-2 w-full">
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleEndorse(article.id)}
                            aria-pressed={isEndorsed}
                            aria-label={isEndorsed ? "Remove endorsement" : "Endorse essay"}
                            className={`min-w-[38px] min-h-[38px] p-2 rounded-full border cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0 ${
                              isEndorsed
                                ? "bg-white text-black border-white"
                                : "border-neutral-800 text-neutral-300 hover:border-white"
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleBookmark(article.id)}
                            aria-pressed={isBookmarked}
                            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark essay"}
                            className={`min-w-[38px] min-h-[38px] p-2 rounded-full border cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0 ${
                              isBookmarked
                                ? "bg-white text-black border-white"
                                : "border-neutral-800 text-neutral-300 hover:border-white"
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>

                          {onToggleQueue && (
                            <button
                              type="button"
                              onClick={() => onToggleQueue(article.id)}
                              aria-pressed={queuedIds.includes(article.id)}
                              aria-label={queuedIds.includes(article.id) ? "Remove from queue" : "Save to reading queue"}
                              title={queuedIds.includes(article.id) ? "In Reading Queue" : "Save to Queue"}
                              className={`min-w-[38px] min-h-[38px] p-2 rounded-full border cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0 ${
                                queuedIds.includes(article.id)
                                  ? "bg-white text-black border-white"
                                  : "border-neutral-800 text-neutral-300 hover:border-white"
                              }`}
                            >
                              <ListPlus className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {onSendToDiscussion && (
                            <button
                              type="button"
                              onClick={() => onSendToDiscussion(article)}
                              aria-label="Send essay to discussion"
                              title="Send to Discussion"
                              className="min-w-[38px] min-h-[38px] p-2 rounded-full border border-neutral-800 text-neutral-300 hover:border-white hover:text-white cursor-pointer active:scale-[0.95] transition-all inline-flex items-center justify-center shrink-0"
                            >
                              <Forward className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {article.isCustom && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setPendingDelete({
                                  kind: "custom",
                                  id: article.id,
                                  title: "Delete Custom Reading?",
                                  label: article.title,
                                  description:
                                    "This imported reading will be permanently removed from My Readings.",
                                });
                              }}
                              aria-label="Delete custom reading"
                              className="min-w-[38px] min-h-[38px] p-2 rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-white cursor-pointer inline-flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {article.isPublishedAppEssay &&
                            onDeletePublishedEssay &&
                            (profile?.role === "founder" ||
                              (profile?.role === "member" &&
                                article.authorUid === profile?.uid)) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setPendingDelete({
                                    kind: "published",
                                    id: article.id,
                                    title: "Unpublish & Delete Essay?",
                                    label: article.title,
                                    description:
                                      "This essay will be permanently unpublished and removed from the Front Page for all readers.",
                                  });
                                }}
                                aria-label="Delete published essay"
                                title="Unpublish essay"
                                className="min-w-[38px] min-h-[38px] p-2 rounded-full border border-neutral-800 text-neutral-400 hover:text-white hover:border-white cursor-pointer inline-flex items-center justify-center shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenArticle(article.id)}
                          className="min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-full bg-white text-black hover:opacity-85 active:scale-[0.97] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ml-auto transition-all"
                        >
                          <span>Read</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pt-2 flex items-center justify-between gap-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="px-4 py-2 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default hover:border-black dark:hover:border-white"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                Page {safePage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="px-4 py-2 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default hover:border-black dark:hover:border-white"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDeletionDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title ?? "Confirm Deletion"}
        itemLabel={pendingDelete?.label}
        description={pendingDelete?.description}
        confirmLabel="Delete"
        loading={deletingItem}
        error={deleteError}
        onCancel={() => {
          if (!deletingItem) {
            setPendingDelete(null);
            setDeleteError(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeletingItem(true);
          setDeleteError(null);
          try {
            if (pendingDelete.kind === "note") {
              await onDeleteNote?.(pendingDelete.id);
            } else if (pendingDelete.kind === "flashcard") {
              await onDeleteFlashcard?.(pendingDelete.id);
            } else if (pendingDelete.kind === "custom") {
              await onDeleteCustomArticle(pendingDelete.id);
            } else if (pendingDelete.kind === "published") {
              await onDeletePublishedEssay?.(pendingDelete.id);
            }
            setPendingDelete(null);
          } catch (err) {
            setDeleteError(
              err instanceof Error ? err.message : "Unable to delete item."
            );
          } finally {
            setDeletingItem(false);
          }
        }}
      />
    </div>
  );
}
