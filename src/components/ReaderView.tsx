import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  BookOpenText,
  BookA,
  Check,
  Download,
  ExternalLink,
  Forward,
  Highlighter,
  Layers,
  Loader2,
  Maximize2,
  MessageSquareText,
  Minimize2,
  MoreHorizontal,
  NotebookPen,
  Printer,
  Quote,
  Search,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  User,
  Volume2,
  X,
} from "lucide-react";
import { getAuthorProfile } from "../data/authors";
import {
  EssayHighlight,
  ExplainResult,
  Flashcard,
  JournalArticle,
  MarginNote,
  ReaderFontSize,
  ReaderPreferences,
  StudentProfile,
} from "../types/journal";
import {
  buildEssayShareUrl,
  generateEssayDiscussionPrompts,
} from "../utils/articleText";
import {
  buildPrintableEssayHtml,
  downloadPrintableEssayHtml,
  triggerIframePrint,
} from "../utils/printEssay";
import { tjrLogoUrl } from "../assets/media";
import { EditorialImage } from "./EditorialImage";
import { SocialSyndicationPanel } from "./SocialSyndicationPanel";
import { CompanionTab, StudyCompanion } from "./StudyCompanion";
import { StudySessionOverlay } from "./StudySessionOverlay";
import { fetchWithNetworkRetry, formatClientAiError } from "../utils/aiFetch";
import { SocialPlatformId } from "../utils/socialSyndication";
import { ListenEssayBar } from "./ListenEssayBar";
import { QuoteCardModal } from "./QuoteCardModal";
import { RejoinderSection } from "./RejoinderSection";
import { extractLegalCitations } from "../utils/legalCitations";

export interface DictionaryDefinition {
  definition: string;
  example?: string;
  synonyms?: string[];
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  definitions: DictionaryDefinition[];
}

export interface DictionaryEntry {
  word: string;
  phonetic?: string;
  audio?: string;
  meanings: DictionaryMeaning[];
  source: "dictionary" | "ai";
}

interface ReaderViewProps {
  article: JournalArticle;
  allArticles?: JournalArticle[];
  onOpenArticle?: (articleId: string) => void;
  profile?: StudentProfile | null;
  isBookmarked: boolean;
  isEndorsed: boolean;
  isQueued?: boolean;
  readingProgressPct?: number;
  highlightQuote?: string | null;
  focusMode?: boolean;
  preferences: ReaderPreferences;
  notes: MarginNote[];
  todayStudySeconds?: number;
  dailyGoalMinutes?: number;
  currentStreakDays?: number;
  onToggleFocusMode?: () => void;
  onRecordStudySeconds?: (delta: number) => void;
  onOpenProgress?: () => void;
  onMarkPlatformShared?: (
    articleId: string,
    platformId: SocialPlatformId
  ) => Promise<void> | void;
  onBack: () => void;
  onToggleBookmark: () => void;
  onToggleEndorse: () => void;
  onToggleQueue?: () => void;
  onToggleReadComplete?: () => void;
  onOpenSendToDiscussion?: (opts?: {
    quotedText?: string;
    initialComment?: string;
    promptAngle?: string;
  }) => void;
  onOpenAuthorProfile?: (authorName: string) => void;
  onOpenAuth?: (mode: "login" | "signup") => void;
  onUpdatePreferences: (next: ReaderPreferences) => void;
  onProgressChange: (percent: number) => void;
  onAddNote: (
    excerpt: string,
    note: string,
    aiSummary?: string,
    articleId?: string
  ) => void;
  onDeleteNote: (noteId: string) => void;
  onSaveFlashcard?: (card: Flashcard) => Promise<void> | void;
}

const ESSAY_SCROLL_STORAGE_KEY = "tjr_essay_scroll_v1";
const ESSAY_HIGHLIGHTS_STORAGE_KEY = "tjr_essay_highlights_v1";

interface SavedScrollPosition {
  scrollY: number;
  pct: number;
  updatedAt: number;
}

function readSavedEssayScroll(
  uid: string | undefined,
  articleId: string
): SavedScrollPosition | null {
  try {
    const raw = localStorage.getItem(ESSAY_SCROLL_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SavedScrollPosition>;
    return (
      map[`${uid || "anon"}:${articleId}`] ??
      map[`anon:${articleId}`] ??
      null
    );
  } catch {
    return null;
  }
}

function writeSavedEssayScroll(
  uid: string | undefined,
  articleId: string,
  scrollY: number,
  pct: number
): void {
  try {
    const raw = localStorage.getItem(ESSAY_SCROLL_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, SavedScrollPosition>) : {};
    map[`${uid || "anon"}:${articleId}`] = {
      scrollY: Math.max(0, Math.round(scrollY)),
      pct,
      updatedAt: Date.now(),
    };
    localStorage.setItem(ESSAY_SCROLL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function readSavedEssayHighlights(
  uid: string | undefined,
  articleId: string
): EssayHighlight[] {
  try {
    const raw = localStorage.getItem(ESSAY_HIGHLIGHTS_STORAGE_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, EssayHighlight[]>;
    const list = map[`${uid || "anon"}:${articleId}`] ?? map[`anon:${articleId}`];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeSavedEssayHighlights(
  uid: string | undefined,
  articleId: string,
  highlights: EssayHighlight[]
): void {
  try {
    const raw = localStorage.getItem(ESSAY_HIGHLIGHTS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, EssayHighlight[]>) : {};
    map[`${uid || "anon"}:${articleId}`] = highlights.slice(0, 80);
    localStorage.setItem(ESSAY_HIGHLIGHTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function ReaderView({
  article,
  allArticles = [],
  onOpenArticle,
  profile = null,
  isBookmarked,
  isEndorsed,
  isQueued = false,
  readingProgressPct = 0,
  highlightQuote = null,
  focusMode = false,
  preferences,
  notes,
  todayStudySeconds = 0,
  dailyGoalMinutes = 30,
  currentStreakDays = 0,
  onToggleFocusMode,
  onRecordStudySeconds,
  onOpenProgress,
  onMarkPlatformShared,
  onBack,
  onToggleBookmark,
  onToggleEndorse,
  onToggleQueue,
  onToggleReadComplete,
  onOpenSendToDiscussion,
  onOpenAuthorProfile,
  onOpenAuth,
  onUpdatePreferences,
  onProgressChange,
  onAddNote,
  onDeleteNote,
  onSaveFlashcard,
}: ReaderViewProps) {
  const [scrollPercent, setScrollPercent] = useState(0);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [unsyncedSeconds, setUnsyncedSeconds] = useState(0);
  const [isTimerPaused, setIsTimerPaused] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const [printPreviewHtml, setPrintPreviewHtml] = useState<string | null>(null);
  const [mobileCompanionOpen, setMobileCompanionOpen] = useState(false);
  const [companionTab, setCompanionTab] = useState<CompanionTab>("tutor");
  const [highlightedFootnote, setHighlightedFootnote] = useState<number | null>(null);
  const [citationPeek, setCitationPeek] = useState<{
    title: string;
    type: "case" | "statute" | "footnote";
    detail: string;
    fnId?: number;
  } | null>(null);
  const [activeParagraphKey, setActiveParagraphKey] = useState<string | null>(null);
  const [quoteImageText, setQuoteImageText] = useState<string | null>(null);
  const [readerTipDismissed, setReaderTipDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tjr_reader_tip_dismissed_v1") === "1";
    } catch {
      return false;
    }
  });

  const relatedArticles = useMemo(() => {
    if (!allArticles || allArticles.length <= 1) return [];
    const candidates = allArticles.filter(
      (a) => a.id !== article.id && !a.isCustom
    );
    const scored = candidates.map((item) => {
      let score = 0;
      if (article.column && item.column === article.column) score += 2;
      if (article.subject && item.subject === article.subject) score += 1;
      return { item, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map((s) => s.item);
  }, [allArticles, article.id, article.column, article.subject]);

  const [selectionBox, setSelectionBox] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);

  const [pendingExplain, setPendingExplain] = useState<{
    selection: string;
    loading: boolean;
    result: ExplainResult | null;
    error: string | null;
  } | null>(null);

  const [flashcardModalOpen, setFlashcardModalOpen] = useState(false);
  const [flashcardTerm, setFlashcardTerm] = useState("");
  const [flashcardDefinition, setFlashcardDefinition] = useState("");
  const [flashcardExample, setFlashcardExample] = useState("");
  const [flashcardAiLoading, setFlashcardAiLoading] = useState(false);
  const [flashcardSaving, setFlashcardSaving] = useState(false);
  const [flashcardError, setFlashcardError] = useState<string | null>(null);
  const [flashcardToast, setFlashcardToast] = useState<string | null>(null);
  const [dictionaryOpen, setDictionaryOpen] = useState(false);
  const [dictionaryWord, setDictionaryWord] = useState("");
  const [dictionaryInput, setDictionaryInput] = useState("");
  const [dictionaryLoading, setDictionaryLoading] = useState(false);
  const [dictionaryError, setDictionaryError] = useState<string | null>(null);
  const [dictionaryEntry, setDictionaryEntry] = useState<DictionaryEntry | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [activeHighlightedQuote, setActiveHighlightedQuote] = useState<string | null>(null);
  const [essayHighlights, setEssayHighlights] = useState<EssayHighlight[]>(() =>
    readSavedEssayHighlights(profile?.uid, article.id)
  );

  const proseContainerRef = useRef<HTMLDivElement>(null);
  const unsyncedRef = useRef(0);
  const recordStudyRef = useRef(onRecordStudySeconds);
  recordStudyRef.current = onRecordStudySeconds;
  const scrollRestoredRef = useRef(false);
  const initialPctRef = useRef(readingProgressPct);
  initialPctRef.current = readingProgressPct;

  useEffect(() => {
    setSessionSeconds(0);
    setUnsyncedSeconds(0);
    unsyncedRef.current = 0;
    setCitationPeek(null);
    setHighlightedFootnote(null);
    setEssayHighlights(readSavedEssayHighlights(profile?.uid, article.id));
  }, [article.id, profile?.uid]);

  useEffect(() => {
    if (isTimerPaused) {
      if (unsyncedRef.current > 0) {
        const flush = unsyncedRef.current;
        unsyncedRef.current = 0;
        setUnsyncedSeconds(0);
        recordStudyRef.current?.(flush);
      }
      return;
    }

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSessionSeconds((prev) => prev + 1);
      unsyncedRef.current += 1;
      if (unsyncedRef.current >= 5) {
        const delta = unsyncedRef.current;
        unsyncedRef.current = 0;
        setUnsyncedSeconds(0);
        recordStudyRef.current?.(delta);
      } else {
        setUnsyncedSeconds(unsyncedRef.current);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      if (unsyncedRef.current > 0) {
        const flush = unsyncedRef.current;
        unsyncedRef.current = 0;
        setUnsyncedSeconds(0);
        recordStudyRef.current?.(flush);
      }
    };
  }, [article.id, isTimerPaused]);

  useEffect(() => {
    setPendingExplain(null);
    setSelectionBox(null);
    setHighlightedFootnote(null);
    scrollRestoredRef.current = false;

    const savedScroll = readSavedEssayScroll(profile?.uid, article.id);
    const fallbackPct = initialPctRef.current;
    const shouldRestoreSaved =
      !highlightQuote &&
      ((savedScroll !== null && savedScroll.scrollY > 40) ||
        (fallbackPct > 2 && fallbackPct < 98));

    let cancelled = false;

    const measureProgress = () => {
      if (cancelled || !scrollRestoredRef.current) return;
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollPercent(100);
        onProgressChange(100);
        return;
      }
      const currentY = window.scrollY;
      const pct = Math.min(100, Math.max(0, Math.round((currentY / total) * 100)));
      setScrollPercent(pct);
      writeSavedEssayScroll(profile?.uid, article.id, currentY, pct);
      if (pct > 0) {
        onProgressChange(pct);
      }
    };

    const restoreAndMeasure = () => {
      if (cancelled) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      if (shouldRestoreSaved) {
        const targetY =
          savedScroll && savedScroll.scrollY > 40
            ? Math.min(savedScroll.scrollY, maxScroll)
            : Math.round((fallbackPct / 100) * maxScroll);
        window.scrollTo({ top: Math.max(0, targetY), behavior: "auto" });
      } else if (!highlightQuote) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      scrollRestoredRef.current = true;
      measureProgress();
    };

    const rafId = window.requestAnimationFrame(restoreAndMeasure);
    const lateRestoreId = shouldRestoreSaved
      ? window.setTimeout(restoreAndMeasure, 140)
      : null;

    window.addEventListener("scroll", measureProgress, { passive: true });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (lateRestoreId !== null) window.clearTimeout(lateRestoreId);
      window.removeEventListener("scroll", measureProgress);
    };
  }, [article.id, profile?.uid, highlightQuote, onProgressChange]);

  useEffect(() => {
    setActiveParagraphKey(null);
  }, [article.id]);

  useEffect(() => {
    if (!highlightQuote || !highlightQuote.trim()) {
      setActiveHighlightedQuote(null);
      return;
    }
    const normalizedNeedle = highlightQuote.trim().toLowerCase().slice(0, 48);
    setActiveHighlightedQuote(highlightQuote.trim());
    const timer = window.setTimeout(() => {
      const container = proseContainerRef.current;
      if (!container) return;
      const paragraphs = Array.from(container.querySelectorAll("p"));
      const match = paragraphs.find((p) =>
        (p.textContent || "").toLowerCase().includes(normalizedNeedle)
      );
      if (match) {
        match.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 160);
    return () => window.clearTimeout(timer);
  }, [article.id, highlightQuote]);


  const dictionaryLookupIdRef = useRef(0);

  const lookupWord = useCallback(async (query: string) => {
    const raw = query.trim().replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "");
    if (!raw) return;

    const lookupId = ++dictionaryLookupIdRef.current;

    setDictionaryWord(raw);
    setDictionaryInput(raw);
    setDictionaryOpen(true);
    setDictionaryLoading(true);
    setDictionaryError(null);
    setDictionaryEntry(null);

    // 1. Try Free Dictionary API with a short timeout so fallback stays snappy
    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(raw.toLowerCase())}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (lookupId !== dictionaryLookupIdRef.current) return;
      if (res.ok) {
        const data = await res.json();
        if (lookupId !== dictionaryLookupIdRef.current) return;
        if (Array.isArray(data) && data.length > 0) {
          const item = data[0];
          const audio = item.phonetics?.find((p: { audio?: string }) => p.audio && p.audio.trim().length > 0)?.audio;
          const phonetic = item.phonetic || item.phonetics?.find((p: { text?: string }) => p.text)?.text;
          const meanings: DictionaryMeaning[] = (item.meanings || []).map((m: { partOfSpeech?: string; definitions?: Array<{ definition: string; example?: string; synonyms?: string[] }> }) => ({
            partOfSpeech: m.partOfSpeech || "term",
            definitions: (m.definitions || []).slice(0, 3).map((d) => ({
              definition: d.definition,
              example: d.example,
              synonyms: d.synonyms?.slice(0, 4),
            })),
          }));

          setDictionaryEntry({
            word: item.word || raw,
            phonetic,
            audio,
            meanings,
            source: "dictionary",
          });
          setDictionaryLoading(false);
          return;
        }
      }
    } catch {
      // Fallback to AI lexicon assistant
    }

    if (lookupId !== dictionaryLookupIdRef.current) return;

    // 2. Fallback to AI explain for Latin legal maxims, historical phrases, and specialized terms
    try {
      const aiRes = await fetchWithNetworkRetry("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selection: raw,
          articleTitle: article.title,
          articleCitation: "The Juris Review Quick Dictionary",
          articleExcerpt: `Define "${raw}" clearly in plain English for both general readers and law students, noting ordinary meaning, legal usage, or Latin origin if applicable.`,
        }),
      });

      if (lookupId !== dictionaryLookupIdRef.current) return;

      if (aiRes.ok) {
        const json = (await aiRes.json()) as {
          explanation?: string;
          doctrinalSignificance?: string;
          keyTerms?: Array<{ term?: string; definition?: string }>;
          simplifiedText?: string;
          result?: string;
          summary?: string;
        };
        const mainDef = (
          json.explanation ||
          json.simplifiedText ||
          json.result ||
          json.summary ||
          ""
        ).trim();

        if (!mainDef) {
          setDictionaryError(`Could not find a definition for "${raw}". Try another word or phrase.`);
          return;
        }

        const extraDefs: DictionaryMeaning["definitions"] = (
          Array.isArray(json.keyTerms) ? json.keyTerms : []
        )
          .filter((kt) => kt && (kt.term?.trim() || kt.definition?.trim()))
          .slice(0, 3)
          .map((kt) => ({
            definition:
              kt.term?.trim() && kt.definition?.trim()
                ? `${kt.term.trim()}: ${kt.definition.trim()}`
                : (kt.definition || kt.term || "").trim(),
          }));

        setDictionaryEntry({
          word: raw,
          phonetic: "Lexicon & Jurisprudence",
          meanings: [
            {
              partOfSpeech: "definition & context",
              definitions: [
                {
                  definition: mainDef,
                  example: json.doctrinalSignificance?.trim() || undefined,
                },
                ...extraDefs,
              ],
            },
          ],
          source: "ai",
        });
      } else {
        setDictionaryError(`Could not find a definition for "${raw}". Try another word or phrase.`);
      }
    } catch {
      if (lookupId === dictionaryLookupIdRef.current) {
        setDictionaryError("Dictionary lookup failed. Please check your connection.");
      }
    } finally {
      if (lookupId === dictionaryLookupIdRef.current) {
        setDictionaryLoading(false);
      }
    }
  }, [article.title]);

  const playWordAudio = useCallback((word: string, audioUrl?: string) => {
    if (audioUrl) {
      const snd = new Audio(audioUrl);
      setAudioPlaying(true);
      snd.onended = () => setAudioPlaying(false);
      snd.onerror = () => {
        if ("speechSynthesis" in window) {
          const u = new SpeechSynthesisUtterance(word);
          u.lang = "en-US";
          u.onend = () => setAudioPlaying(false);
          window.speechSynthesis.speak(u);
        } else {
          setAudioPlaying(false);
        }
      };
      snd.play().catch(() => {
        if ("speechSynthesis" in window) {
          const u = new SpeechSynthesisUtterance(word);
          u.lang = "en-US";
          u.onend = () => setAudioPlaying(false);
          window.speechSynthesis.speak(u);
        } else {
          setAudioPlaying(false);
        }
      });
    } else if ("speechSynthesis" in window) {
      setAudioPlaying(true);
      const u = new SpeechSynthesisUtterance(word);
      u.lang = "en-US";
      u.onend = () => setAudioPlaying(false);
      window.speechSynthesis.speak(u);
    }
  }, []);

  const handleOpenDictionary = useCallback((initialWord?: string) => {
    const target = initialWord?.trim() || "";
    if (target) {
      void lookupWord(target);
    } else {
      dictionaryLookupIdRef.current += 1;
      setDictionaryWord("");
      setDictionaryInput("");
      setDictionaryEntry(null);
      setDictionaryError(null);
      setDictionaryLoading(false);
      setDictionaryOpen(true);
    }
  }, [lookupWord]);

  const authorProfile = getAuthorProfile(article.author, article);
  const discussionPrompts = generateEssayDiscussionPrompts(article);

  useEffect(() => {
    if (focusMode) {
      setMobileCompanionOpen(false);
    }
  }, [focusMode]);

  useEffect(() => {
    if (!onToggleFocusMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.key === "Escape" && focusMode) {
        e.preventDefault();
        onToggleFocusMode();
      } else if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        onToggleFocusMode();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [focusMode, onToggleFocusMode]);

  useEffect(() => {
    let selectionTimer: number | null = null;

    const syncSelectionToolbar = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionBox(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 3 || text.length > 1500) {
        setSelectionBox(null);
        return;
      }
      const container = proseContainerRef.current;
      if (!container || !sel.anchorNode || !container.contains(sel.anchorNode)) {
        setSelectionBox(null);
        return;
      }
      if (sel.rangeCount === 0) {
        setSelectionBox(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      setSelectionBox({
        text,
        top: Math.max(76, rect.top - 52),
        left: Math.min(window.innerWidth - 360, Math.max(12, rect.left + rect.width / 2 - 165)),
      });
    };

    const handleSelectionChange = () => {
      if (selectionTimer !== null) {
        window.clearTimeout(selectionTimer);
      }
      selectionTimer = window.setTimeout(syncSelectionToolbar, 140);
    };

    document.addEventListener("mouseup", syncSelectionToolbar);
    document.addEventListener("touchend", handleSelectionChange, { passive: true });
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      if (selectionTimer !== null) window.clearTimeout(selectionTimer);
      document.removeEventListener("mouseup", syncSelectionToolbar);
      document.removeEventListener("touchend", handleSelectionChange);
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, []);

  const isTextHighlighted = useCallback(
    (rawText: string): boolean => {
      const normalized = rawText.trim();
      if (!normalized) return false;
      return essayHighlights.some(
        (h) => h.text.toLowerCase() === normalized.toLowerCase()
      );
    },
    [essayHighlights]
  );

  const toggleHighlightText = useCallback(
    (rawText: string) => {
      const normalized = rawText.trim().slice(0, 1500);
      if (normalized.length < 3) return;
      setEssayHighlights((prev) => {
        const exists = prev.some(
          (h) => h.text.toLowerCase() === normalized.toLowerCase()
        );
        const next = exists
          ? prev.filter((h) => h.text.toLowerCase() !== normalized.toLowerCase())
          : [
              {
                id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                text: normalized,
                createdAtMs: Date.now(),
              },
              ...prev,
            ].slice(0, 80);
        writeSavedEssayHighlights(profile?.uid, article.id, next);
        return next;
      });
      setSelectionBox(null);
      window.getSelection()?.removeAllRanges();
    },
    [article.id, profile?.uid]
  );

  const removeHighlightById = useCallback(
    (highlightId: string) => {
      setEssayHighlights((prev) => {
        const next = prev.filter((h) => h.id !== highlightId);
        writeSavedEssayHighlights(profile?.uid, article.id, next);
        return next;
      });
    },
    [article.id, profile?.uid]
  );

  const clearAllHighlights = useCallback(() => {
    setEssayHighlights([]);
    writeSavedEssayHighlights(profile?.uid, article.id, []);
  }, [article.id, profile?.uid]);

  const requestExplanation = async (text: string, surroundingExcerpt?: string) => {
    setSelectionBox(null);
    setCompanionTab("tutor");
    setMobileCompanionOpen(true);

    setPendingExplain({
      selection: text,
      loading: true,
      result: null,
      error: null,
    });

    try {
      const response = await fetchWithNetworkRetry(
        "/api/ai/explain",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            selection: text,
            articleTitle: article.title,
            articleCitation: article.citation,
            articleExcerpt: surroundingExcerpt ?? article.abstract,
          }),
        },
        2
      );

      const data = (await response.json()) as ExplainResult & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Failed to explain passage.");
      }
      setPendingExplain({
        selection: text,
        loading: false,
        result: data,
        error: null,
      });
    } catch (err) {
      setPendingExplain({
        selection: text,
        loading: false,
        result: null,
        error: formatClientAiError(err, "Failed to explain passage."),
      });
    }
  };

  const handleSaveSelectionNote = (text: string) => {
    setSelectionBox(null);
    onAddNote(text, "Highlighted passage for seminar review.");
    setCompanionTab("notes");
    setMobileCompanionOpen(true);
  };

  const handleOpenFlashcardFromSelection = (text: string) => {
    setSelectionBox(null);
    const trimmed = text.trim();
    const isShortTerm = trimmed.length <= 90 && !trimmed.includes("\n");
    setFlashcardTerm(isShortTerm ? trimmed : "");
    setFlashcardDefinition(isShortTerm ? "" : trimmed);
    setFlashcardExample(article.citation ? `Authority: ${article.citation}` : "");
    setFlashcardError(null);
    setFlashcardModalOpen(true);
  };

  const handleAiDraftFlashcard = async () => {
    const queryText = flashcardTerm.trim() || flashcardDefinition.trim();
    if (!queryText) return;
    setFlashcardError(null);
    setFlashcardAiLoading(true);
    try {
      const response = await fetchWithNetworkRetry(
        "/api/ai/explain",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            selection: queryText,
            articleTitle: article.title,
            articleCitation: article.citation,
            articleExcerpt: article.abstract,
          }),
        },
        2
      );
      const data = (await response.json()) as ExplainResult & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Unable to draft flashcard answer.");
      }
      if (!flashcardTerm.trim() && data.keyTerms?.[0]?.term) {
        setFlashcardTerm(data.keyTerms[0].term);
      }
      if (data.explanation) {
        setFlashcardDefinition(data.explanation);
      }
      if (data.doctrinalSignificance) {
        setFlashcardExample(data.doctrinalSignificance);
      }
    } catch (err) {
      setFlashcardError(
        formatClientAiError(err, "Could not draft definition automatically.")
      );
    } finally {
      setFlashcardAiLoading(false);
    }
  };

  const handleSaveFlashcardModal = async () => {
    if (!onSaveFlashcard) return;
    if (!flashcardTerm.trim() || !flashcardDefinition.trim()) {
      setFlashcardError("Enter both a legal term/concept and its definition.");
      return;
    }
    setFlashcardSaving(true);
    setFlashcardError(null);
    try {
      await onSaveFlashcard({
        id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        term: flashcardTerm.trim().slice(0, 240),
        definition: flashcardDefinition.trim().slice(0, 4000),
        example: flashcardExample.trim()
          ? flashcardExample.trim().slice(0, 1500)
          : undefined,
        articleId: article.id,
        articleTitle: article.title,
        subject: article.subject || "General Law",
        timesReviewed: 0,
        timesCorrect: 0,
        mastered: false,
        createdAt: new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        updatedAtMs: Date.now(),
      });
      setFlashcardModalOpen(false);
      setFlashcardToast(`Saved flashcard: ${flashcardTerm.trim().slice(0, 40)}`);
      window.setTimeout(() => setFlashcardToast(null), 3200);
    } catch (err) {
      setFlashcardError(
        err instanceof Error ? err.message : "Failed to save flashcard."
      );
    } finally {
      setFlashcardSaving(false);
    }
  };

  const jumpToFootnote = (fnId: number) => {
    setHighlightedFootnote(fnId);
    const el = document.getElementById(`footnote-${fnId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const openFootnotePeek = (fnId: number) => {
    const matched = article.footnotes.find((f) => f.id === fnId);
    if (!matched) {
      jumpToFootnote(fnId);
      return;
    }
    setCitationPeek({
      title: `[${matched.id}] ${matched.citation}`,
      type: "footnote",
      detail: matched.note || "Referenced authority in essay footnotes.",
      fnId: matched.id,
    });
  };

  const openLegalAuthorityPeek = (
    raw: string,
    type: "case" | "statute" | "citation"
  ) => {
    const lower = raw.toLowerCase();
    const matchedFootnote = article.footnotes.find(
      (f) =>
        f.citation.toLowerCase().includes(lower) ||
        f.note.toLowerCase().includes(lower)
    );
    setCitationPeek({
      title: raw,
      type: type === "statute" ? "statute" : "case",
      detail: matchedFootnote
        ? `${matchedFootnote.citation}. ${matchedFootnote.note}`
        : `${
            type === "statute" ? "Statutory provision" : "Judicial authority"
          } cited in “${article.title}” (${article.citation}).`,
      fnId: matchedFootnote?.id,
    });
  };

  const renderTextWithLegalCitations = (
    segment: string,
    keyPrefix: string
  ) => {
    const citations = extractLegalCitations(segment);
    if (citations.length === 0) {
      return <Fragment key={keyPrefix}>{segment}</Fragment>;
    }
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let guard = 0;
    while (cursor < segment.length && guard < 40) {
      guard += 1;
      let earliestIdx = -1;
      let earliestMatch: (typeof citations)[number] | null = null;
      for (const c of citations) {
        const foundAt = segment.indexOf(c.raw, cursor);
        if (foundAt !== -1 && (earliestIdx === -1 || foundAt < earliestIdx)) {
          earliestIdx = foundAt;
          earliestMatch = c;
        }
      }
      if (earliestIdx === -1 || !earliestMatch) {
        nodes.push(
          <Fragment key={`${keyPrefix}-tail`}>{segment.slice(cursor)}</Fragment>
        );
        break;
      }
      if (earliestIdx > cursor) {
        nodes.push(
          <Fragment key={`${keyPrefix}-pre-${cursor}`}>
            {segment.slice(cursor, earliestIdx)}
          </Fragment>
        );
      }
      const matchRef = earliestMatch;
      nodes.push(
        <button
          key={`${keyPrefix}-cit-${earliestIdx}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openLegalAuthorityPeek(matchRef.raw, matchRef.type);
          }}
          title={`Inspect ${matchRef.type === "statute" ? "statutory" : "case"} authority`}
          className="inline font-medium text-neutral-200 hover:text-white cursor-pointer transition-colors"
        >
          {matchRef.raw}
        </button>
      );
      cursor = earliestIdx + matchRef.raw.length;
    }
    return <Fragment key={keyPrefix}>{nodes}</Fragment>;
  };

  const renderWithHighlights = (
    segment: string,
    keyPrefix: string,
    wholeParagraphHighlight?: EssayHighlight
  ): React.ReactNode => {
    if (wholeParagraphHighlight) {
      return (
        <mark
          key={`${keyPrefix}-hl-full`}
          onClick={(e) => {
            e.stopPropagation();
            removeHighlightById(wholeParagraphHighlight.id);
          }}
          title="Highlighted passage — click to remove highlight"
          className="bg-amber-300/30 text-white rounded-xs px-0.5 cursor-pointer hover:bg-amber-300/45 transition-colors"
        >
          {renderTextWithLegalCitations(segment, keyPrefix)}
        </mark>
      );
    }

    if (essayHighlights.length === 0 || !segment) {
      return renderTextWithLegalCitations(segment, keyPrefix);
    }

    const sorted = [...essayHighlights]
      .filter((h) => h.text.length >= 3)
      .sort((a, b) => b.text.length - a.text.length);

    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    const lowerSegment = segment.toLowerCase();
    let guard = 0;

    while (cursor < segment.length && guard < 80) {
      guard += 1;
      let bestIdx = -1;
      let bestMatch: EssayHighlight | null = null;
      for (const hl of sorted) {
        const idx = lowerSegment.indexOf(hl.text.toLowerCase(), cursor);
        if (
          idx !== -1 &&
          (bestIdx === -1 ||
            idx < bestIdx ||
            (idx === bestIdx && hl.text.length > (bestMatch?.text.length ?? 0)))
        ) {
          bestIdx = idx;
          bestMatch = hl;
        }
      }
      if (bestIdx === -1 || !bestMatch) {
        nodes.push(
          renderTextWithLegalCitations(segment.slice(cursor), `${keyPrefix}-tail`)
        );
        break;
      }
      if (bestIdx > cursor) {
        nodes.push(
          renderTextWithLegalCitations(
            segment.slice(cursor, bestIdx),
            `${keyPrefix}-pre-${cursor}`
          )
        );
      }
      const matchedSlice = segment.slice(bestIdx, bestIdx + bestMatch.text.length);
      const matchedId = bestMatch.id;
      nodes.push(
        <mark
          key={`${keyPrefix}-hl-${bestIdx}`}
          onClick={(e) => {
            e.stopPropagation();
            removeHighlightById(matchedId);
          }}
          title="Highlighted text — click to remove highlight"
          className="bg-amber-300/35 text-white rounded-xs px-0.5 cursor-pointer hover:bg-amber-300/55 transition-colors"
        >
          {renderTextWithLegalCitations(matchedSlice, `${keyPrefix}-hlcit-${bestIdx}`)}
        </mark>
      );
      cursor = bestIdx + bestMatch.text.length;
    }

    return <Fragment key={keyPrefix}>{nodes}</Fragment>;
  };

  const renderParagraphWithFootnotes = (text: string) => {
    const wholeMatch = essayHighlights.find(
      (h) => h.text.toLowerCase() === text.trim().toLowerCase()
    );
    const parts = text.split(/(\[\d+\])/g);
    return parts.map((part, idx) => {
      const match = part.match(/^\[(\d+)\]$/);
      if (!match) {
        return renderWithHighlights(part, `seg-${idx}`, wholeMatch);
      }
      const num = Number(match[1]);
      return (
        <sup key={idx} className="mx-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openFootnotePeek(num);
            }}
            aria-label={`Peek footnote ${num}`}
            className="font-mono text-[11px] font-semibold text-black dark:text-white hover:opacity-70 px-0.5 cursor-pointer"
          >
            [{num}]
          </button>
        </sup>
      );
    });
  };

  const proseSizeClass =
    preferences.fontSize === "sm"
      ? "text-[17px] sm:text-[18.5px] leading-[1.82] sm:leading-[1.88]"
      : preferences.fontSize === "lg"
        ? "text-[21px] sm:text-[23.5px] leading-[1.92] sm:leading-[1.98]"
        : "text-[19px] sm:text-[20.5px] leading-[1.88] sm:leading-[1.94]";

  return (
    <div className="min-h-screen relative">
      {/* Print-Only Juris Review Logo Watermark (repeats behind every printed page) */}
      <div
        aria-hidden="true"
        className="hidden print:flex print:fixed print:inset-0 print:items-center print:justify-center print:pointer-events-none print:z-0"
      >
        <div className="flex flex-col items-center justify-center opacity-[0.08] -rotate-12 select-none">
          <img
            src={tjrLogoUrl}
            alt=""
            className="w-[340px] h-[340px] object-contain"
          />
          <p className="font-display text-2xl tracking-[0.28em] uppercase font-semibold text-black mt-3">
            The Juris Review
          </p>
        </div>
      </div>

      {/* Reader Utility Bar — sticky below TopBar with embedded progress bar and zero-overlap spacing */}
      <div
        className={`sticky ${
          focusMode ? "top-0" : "top-14 sm:top-16"
        } z-20 bg-black/95 backdrop-blur-md border-b border-neutral-800 print:hidden`}
      >
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left cluster: Back Button + Active Title */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-full border border-neutral-700 text-xs font-medium text-white hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Back</span>
            </button>

            <div className="hidden sm:flex items-center gap-2.5 min-w-0">
              <img
                src={tjrLogoUrl}
                alt="The Juris Review"
                className="w-7 h-7 rounded-full object-cover border border-neutral-800 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {article.title}
                </p>
                <p className="text-[11px] font-mono text-neutral-400 truncate tabular-nums">
                  {article.citation} · {scrollPercent}% read
                </p>
              </div>
            </div>
          </div>

          {/* Right cluster: Balanced Desktop Buttons & Clean Tablet/Mobile Overflow */}
          <div className="flex items-center gap-1.5 sm:gap-2 relative shrink-0">
            {onToggleFocusMode && (
              <button
                type="button"
                onClick={onToggleFocusMode}
                aria-pressed={focusMode}
                aria-label={focusMode ? "Exit Focus Mode" : "Enter Focus Mode"}
                title={
                  focusMode
                    ? "Exit Focus Mode (Esc or F)"
                    : "Focus Mode — hide sidebar & top navigation (F)"
                }
                className={`${
                  focusMode ? "inline-flex" : "hidden lg:inline-flex"
                } min-h-[38px] px-3 rounded-full border text-xs font-medium items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all ${
                  focusMode
                    ? "bg-white text-black border-white font-semibold"
                    : "border-neutral-700 text-neutral-200 hover:border-white"
                }`}
              >
                {focusMode ? (
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{focusMode ? "Exit Focus" : "Focus Mode"}</span>
              </button>
            )}

            {!focusMode && (
              <>
                {onOpenSendToDiscussion && (
                  <button
                    type="button"
                    onClick={() => onOpenSendToDiscussion()}
                    aria-label="Send essay to discussion"
                    title="Send to Discussion"
                    className="hidden xl:inline-flex min-h-[38px] px-3.5 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all"
                  >
                    <Forward className="w-3.5 h-3.5 shrink-0" />
                    <span>Send to Discussion</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenDictionary()}
                  aria-label="Quick Dictionary"
                  title="Quick Dictionary"
                  className="min-w-[38px] min-h-[38px] xl:px-3 rounded-full border border-neutral-800 text-xs font-medium text-neutral-200 hover:border-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all"
                >
                  <BookA className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Dictionary</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const html = buildPrintableEssayHtml(
                      article,
                      window.location.origin
                    );
                    setPrintPreviewHtml(html);
                    triggerIframePrint(html);
                  }}
                  aria-label="Print essay with The Juris Review watermark"
                  title="Print essay with The Juris Review watermark"
                  className="hidden xl:inline-flex min-w-[38px] min-h-[38px] px-3 rounded-full border border-neutral-800 text-xs font-medium text-neutral-200 hover:border-white items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleEndorse}
                  aria-pressed={isEndorsed}
                  aria-label={isEndorsed ? "Remove endorsement" : "Endorse essay"}
                  title={isEndorsed ? "Endorsed" : "Endorse"}
                  className={`hidden xl:inline-flex min-w-[38px] min-h-[38px] px-3 rounded-full border text-xs font-medium items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all ${
                    isEndorsed
                      ? "bg-white text-black border-white"
                      : "border-neutral-800 text-neutral-200 hover:border-white"
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEndorsed ? "Endorsed" : "Endorse"}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleBookmark}
              aria-label={isBookmarked ? "Remove bookmark" : "Bookmark reading"}
              title={isBookmarked ? "Saved" : "Save"}
              className={`min-w-[38px] min-h-[38px] xl:px-3 rounded-full border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all ${
                isBookmarked
                  ? "bg-white text-black border-white"
                  : "border-neutral-800 text-neutral-200 hover:border-white"
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">
                {isBookmarked ? "Saved" : "Save"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPrefs((prev) => !prev)}
              aria-expanded={showPrefs}
              aria-label="Adjust reader text size"
              title="Text Size"
              className="hidden lg:inline-flex min-w-[38px] min-h-[38px] xl:px-3 rounded-full border border-neutral-800 text-xs font-medium text-neutral-200 hover:border-white items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Text Size</span>
            </button>

            {!focusMode && (
              <button
                type="button"
                onClick={() => setMobileCompanionOpen(true)}
                aria-label="Open Reader Aid"
                title="Open Reader Aid"
                className="lg:hidden min-h-[38px] px-3 rounded-full text-xs font-semibold bg-white text-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.97] transition-all"
              >
                <BookOpenText className="w-3.5 h-3.5 shrink-0" />
                <span>Reader Aid</span>
              </button>
            )}

            {/* Overflow tools button prevents bar crowding below xl (1280px) */}
            {!focusMode && (
              <button
                type="button"
                onClick={() => {
                  setShowPrefs(false);
                  setShowMobileTools((prev) => !prev);
                }}
                aria-expanded={showMobileTools}
                aria-label="More reader tools"
                title="Send to Discussion, Dictionary, Focus, Print, Endorse & Text Size"
                className="xl:hidden min-w-[38px] min-h-[38px] rounded-full border border-neutral-800 text-neutral-200 hover:border-white inline-flex items-center justify-center cursor-pointer shrink-0 active:scale-[0.97] transition-all"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}

            {/* Mobile/Tablet Tools Overflow Popover */}
            {showMobileTools && (
              <div className="xl:hidden absolute right-0 top-12 w-60 bg-neutral-950 border border-neutral-700 rounded-xl shadow-2xl p-3 z-40 space-y-2.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-neutral-800">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    Reading Tools
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMobileTools(false)}
                    aria-label="Close reading tools"
                    className="p-1 text-neutral-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {onOpenSendToDiscussion && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileTools(false);
                      onOpenSendToDiscussion();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <Forward className="w-3.5 h-3.5" />
                    <span>Send to Discussion</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowMobileTools(false);
                    handleOpenDictionary();
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-800 text-xs font-medium text-white hover:border-neutral-600 flex items-center gap-2 cursor-pointer"
                >
                  <BookA className="w-3.5 h-3.5" />
                  <span>Quick Dictionary</span>
                </button>

                {onToggleFocusMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileTools(false);
                      onToggleFocusMode();
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-800 text-xs font-medium text-white hover:border-neutral-600 flex items-center justify-between cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Maximize2 className="w-3.5 h-3.5" />
                      Focus Mode
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      {focusMode ? "ON" : "OFF"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowMobileTools(false);
                    onToggleEndorse();
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-800 text-xs font-medium text-white hover:border-neutral-600 flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ThumbsUp className="w-3.5 h-3.5" />
                    {isEndorsed ? "Endorsed" : "Endorse Essay"}
                  </span>
                  {isEndorsed && <Check className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMobileTools(false);
                    const html = buildPrintableEssayHtml(
                      article,
                      window.location.origin
                    );
                    setPrintPreviewHtml(html);
                    triggerIframePrint(html);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-800 text-xs font-medium text-white hover:border-neutral-600 flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Essay</span>
                </button>

                <div className="pt-1 border-t border-neutral-800">
                  <span className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                    Text Size
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-black rounded-lg border border-neutral-800">
                    {(
                      [
                        { id: "sm", label: "S" },
                        { id: "md", label: "M" },
                        { id: "lg", label: "L" },
                      ] as Array<{ id: ReaderFontSize; label: string }>
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({ ...preferences, fontSize: s.id })
                        }
                        className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                          preferences.fontSize === s.id
                            ? "bg-white text-black"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Desktop Text Size Popover */}
            {showPrefs && (
              <div className="absolute right-0 top-12 w-56 bg-neutral-950 border border-neutral-700 rounded-xl shadow-2xl p-4 z-40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Reader Typography
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPrefs(false)}
                    aria-label="Close typography settings"
                    className="text-neutral-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                    Text Size
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-black border border-neutral-800 rounded-md">
                    {(
                      [
                        { id: "sm", label: "Small" },
                        { id: "md", label: "Medium" },
                        { id: "lg", label: "Large" },
                      ] as Array<{ id: ReaderFontSize; label: string }>
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({ ...preferences, fontSize: s.id })
                        }
                        className={`py-1 text-xs font-medium rounded-sm cursor-pointer ${
                          preferences.fontSize === s.id
                            ? "bg-white text-black"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Scroll Depth Progress attached cleanly to bottom border of sticky Reader Bar */}
        <div
          aria-hidden="true"
          className="h-0.5 w-full bg-neutral-900 overflow-hidden"
        >
          <div
            className="h-full bg-white origin-left transition-transform duration-150"
            style={{ transform: `scaleX(${scrollPercent / 100})` }}
          />
        </div>
      </div>

      {/* Floating Text Selection Toolbar (screen only) */}
      {selectionBox && (
        <div
          style={{
            top: selectionBox.top,
            left: Math.min(
              selectionBox.left,
              typeof window !== "undefined" ? Math.max(12, window.innerWidth - 336) : 200
            ),
          }}
          className="fixed z-50 flex flex-wrap items-center gap-1 p-1 max-w-[calc(100vw-1.5rem)] bg-white text-black rounded-lg shadow-xl border border-neutral-200 print:hidden"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleHighlightText(selectionBox.text)}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isTextHighlighted(selectionBox.text)
                ? "bg-amber-200 text-black hover:bg-amber-300"
                : "bg-amber-100 text-black hover:bg-amber-200"
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>
              {isTextHighlighted(selectionBox.text) ? "Unhighlight" : "Highlight"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void requestExplanation(selectionBox.text)}
            className="px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-200 rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>Explain</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const text = selectionBox.text.trim();
              setSelectionBox(null);
              handleOpenDictionary(text);
            }}
            className="px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-200 rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BookA className="w-3.5 h-3.5" />
            <span>Dictionary</span>
          </button>
          {onSaveFlashcard && (
            <button
              type="button"
              onClick={() => handleOpenFlashcardFromSelection(selectionBox.text)}
              className="px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-200 rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Flashcard</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSaveSelectionNote(selectionBox.text)}
            className="px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-200 rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>Save Note</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const text = selectionBox.text;
              setSelectionBox(null);
              setQuoteImageText(text);
            }}
            className="px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-200 rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Quote className="w-3.5 h-3.5" />
            <span>Quote Image</span>
          </button>
        </div>
      )}

      {/* Quick Flashcard Saved Toast */}
      {flashcardToast && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 px-4 py-2.5 rounded-full bg-white text-black text-xs font-semibold shadow-xl flex items-center gap-2 print:hidden"
        >
          <Check className="w-4 h-4" />
          <span>{flashcardToast}</span>
        </div>
      )}

      {/* Main 65 / 35 Asymmetric Reading Canvas (expands centered when Focus Mode is active) */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-8 print:py-0 print:px-0 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start print:block">
          {/* Reading Column */}
          <article
            ref={proseContainerRef}
            className={`${focusMode ? "lg:col-span-12" : "lg:col-span-8"} print:w-full transition-all duration-200`}
          >
            <div className={`${focusMode ? "max-w-[72ch]" : "max-w-[68ch]"} mx-auto print:max-w-none`}>
              {/* Print-only Header Banner */}
              <div className="hidden print:flex items-center justify-between border-b border-black pb-3 mb-6">
                <div className="flex items-center gap-2.5">
                  <img
                    src={tjrLogoUrl}
                    alt="The Juris Review"
                    className="w-8 h-8 object-cover border border-neutral-300"
                  />
                  <div>
                    <p className="font-display text-sm font-semibold text-black">
                      The Juris Review · Legal Writing &amp; Review
                    </p>
                    <p className="text-[10px] font-serif italic text-neutral-600">
                      Where the conversation becomes literature. | Dissecting the law, one publication at a time. | An annex of The Learned Conversation
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-neutral-600">
                  {article.citation}
                </span>
              </div>

              {/* Refined Literary Header */}
              <header className="pb-8 border-b border-neutral-800/80 print:border-neutral-300">
                {/* Literary Kicker */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400 print:text-neutral-700">
                  <span className="text-white font-medium">The Juris Review</span>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span>{article.column || article.subject || article.volume}</span>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span className="tabular-nums">{article.readTimeMinutes} min read</span>
                </div>

                {/* Literary Title */}
                <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold leading-[1.12] tracking-tight text-white print:text-black mt-4 text-balance">
                  {article.title}
                </h1>

                {/* Literary Subtitle / Epigraph */}
                {article.subtitle && (
                  <p className="font-prose italic text-lg sm:text-xl md:text-[21px] text-neutral-300 print:text-neutral-800 mt-4 leading-relaxed max-w-[65ch]">
                    {article.subtitle}
                  </p>
                )}

                {/* Literary Byline & Clean Metadata Box */}
                <div className="mt-8 pt-5 pb-5 border-y border-neutral-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-300 print:text-neutral-800">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full border border-neutral-700 bg-neutral-900 flex items-center justify-center font-display font-semibold text-white text-sm shrink-0">
                      {article.author.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      {onOpenAuthorProfile ? (
                        <button
                          type="button"
                          onClick={() => onOpenAuthorProfile(article.author)}
                          className="font-semibold text-white hover:underline text-sm truncate block text-left cursor-pointer"
                        >
                          {article.author}
                        </button>
                      ) : (
                        <span className="font-semibold text-white text-sm truncate block">
                          {article.author}
                        </span>
                      )}
                      <p className="text-neutral-400 text-xs truncate mt-0.5">
                        {article.affiliation || "Legal Writing & Review"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-neutral-400">
                    <span className="font-mono text-xs tabular-nums text-neutral-300">
                      {article.publishedDate}
                    </span>
                    {article.sourceUrl && (
                      <a
                        href={article.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-neutral-300 hover:text-white print:hidden transition-colors"
                      >
                        <span>Read on {article.sourcePlatform ?? "Substack"}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenDictionary()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-neutral-700 hover:border-neutral-500 bg-neutral-900/60 text-xs font-medium text-neutral-200 hover:text-white transition-all cursor-pointer print:hidden"
                      title="Look up legal and literary definitions"
                    >
                      <BookA className="w-3.5 h-3.5 text-neutral-300" />
                      <span>Quick Dictionary</span>
                    </button>
                  </div>
                </div>
              </header>

              {activeHighlightedQuote && (
                <div className="my-5 p-3.5 rounded-xl border border-white/30 bg-neutral-900/90 flex items-start justify-between gap-3 print:hidden">
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                      Quoted Passage from Discussion
                    </p>
                    <p className="text-xs italic text-white mt-1 leading-relaxed">
                      “{activeHighlightedQuote}”
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveHighlightedQuote(null)}
                    aria-label="Dismiss highlighted quote"
                    className="p-1 text-neutral-400 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Full-Color Lead Image (no grayscale) */}
              {article.image && (
                <figure className="my-8 print:break-inside-avoid">
                  <div className="aspect-[16/10] overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900">
                    <EditorialImage
                      src={article.image}
                      alt={article.imageCaption ?? article.title}
                      title={article.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {article.imageCaption && (
                    <figcaption className="font-prose text-xs italic text-neutral-500 dark:text-neutral-400 print:text-neutral-700 mt-2.5">
                      {article.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* Attached Essay Video (when published with a video) */}
              {article.video && (
                <>
                  <figure className="my-8 print:hidden">
                    <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800 bg-black">
                      <video
                        src={article.video}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-[460px] object-contain"
                      />
                    </div>
                    {article.videoCaption && (
                      <figcaption className="font-prose text-xs italic text-neutral-500 dark:text-neutral-400 mt-2.5">
                        {article.videoCaption}
                      </figcaption>
                    )}
                  </figure>
                  <p className="hidden print:block text-xs font-mono text-neutral-600 my-4">
                    [Companion video available on The Juris Review digital edition]
                  </p>
                </>
              )}

              {/* Additional Uploaded Gallery Pictures */}
              {article.mediaImages && article.mediaImages.length > 0 && (
                <div className="my-8 grid grid-cols-1 sm:grid-cols-2 gap-4 print:break-inside-avoid">
                  {article.mediaImages.map((item, idx) => (
                    <figure
                      key={`${item.url}-${idx}`}
                      className="rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-neutral-100 dark:bg-neutral-900"
                    >
                      <EditorialImage
                        src={item.url}
                        alt={item.caption ?? `${article.title} figure ${idx + 1}`}
                        title={article.title}
                        className="w-full h-56 object-cover"
                      />
                      {item.caption && (
                        <figcaption className="p-2.5 text-xs font-prose italic text-neutral-600 dark:text-neutral-400 bg-white dark:bg-black">
                          {item.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}

              {/* Additional Attached Videos */}
              {article.mediaVideos && article.mediaVideos.length > 0 && (
                <div className="my-8 space-y-4 print:hidden">
                  {article.mediaVideos.map((vid, idx) => (
                    <figure
                      key={`${vid.url}-${idx}`}
                      className="rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-black"
                    >
                      <video
                        src={vid.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-[380px] object-contain"
                      />
                      {vid.caption && (
                        <figcaption className="p-2.5 text-xs font-prose italic text-neutral-600 dark:text-neutral-400 bg-white dark:bg-black">
                          {vid.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}

              {/* Listen to Essay Audio Narration Bar */}
              <ListenEssayBar article={article} />

              {/* Plain-English Takeaway & Quick Actions */}
              <div className="my-8 p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 print:border-neutral-400 bg-neutral-50 dark:bg-neutral-950 print:bg-transparent print:break-inside-avoid space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-black dark:text-white print:text-black font-semibold">
                    In Plain English · Key Takeaway
                  </p>
                  <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums print:hidden">
                    {article.readTimeMinutes} min read
                  </span>
                </div>
                <p className="text-sm text-neutral-800 dark:text-neutral-200 print:text-black leading-relaxed">
                  {article.syllabusTakeaway}
                </p>
                {!focusMode && (
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setCompanionTab("summary");
                        setMobileCompanionOpen(true);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Plain-English Summary</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCompanionTab("tutor");
                        setMobileCompanionOpen(true);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                      <span>Ask a Question</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        document.getElementById("article-responses")?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Responses &amp; Debate</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Interactive Section Outline / Jump Card (screen only) */}
              {(article.sections.length > 1 || article.footnotes.length > 0) && (
                <nav
                  aria-label="Essay section outline"
                  className="my-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/70 space-y-2.5 print:hidden"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      Inside This Essay
                    </span>
                    {article.footnotes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          document.getElementById("article-footnotes")?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          });
                        }}
                        className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer tabular-nums"
                      >
                        Sources &amp; Notes ({article.footnotes.length}) ↓
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {article.sections.map((section, idx) => (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => {
                          document.getElementById(section.id)?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-900 hover:text-black dark:hover:text-white cursor-pointer text-left flex items-baseline gap-2 transition-colors"
                      >
                        <span className="font-mono text-[10px] text-neutral-500 tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="truncate">{section.heading}</span>
                      </button>
                    ))}
                  </div>
                </nav>
              )}

              {/* Helpful Dismissible Tip for Everyday Readers */}
              {!readerTipDismissed && !focusMode && (
                <div className="my-5 px-3.5 py-2.5 rounded-xl border border-neutral-800 bg-neutral-950 flex items-center justify-between gap-3 text-xs text-neutral-300 print:hidden">
                  <p className="leading-relaxed">
                    <span className="font-semibold text-white">Tip:</span>{" "}
                    Tap any paragraph or highlight any phrase to get a plain-English explanation, save a note, or share it to discussions.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setReaderTipDismissed(true);
                      try {
                        localStorage.setItem("tjr_reader_tip_dismissed_v1", "1");
                      } catch {
                        // ignore storage error
                      }
                    }}
                    aria-label="Dismiss reading tip"
                    className="p-1 text-neutral-400 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Essay Sections */}
              <div className="space-y-12 sm:space-y-14 mt-10">
                {article.sections.map((section, sIdx) => (
                  <section key={section.id} id={section.id} className="space-y-7 sm:space-y-8 scroll-mt-24">
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white print:text-black pt-4 pb-2 border-b border-neutral-800/60 tracking-tight">
                      {section.heading}
                    </h2>

                    {section.paragraphs.map((paragraph, pIdx) => {
                      const isOpening = sIdx === 0 && pIdx === 0;
                      const pKey = `${section.id}-${pIdx}`;
                      const isSelectedParagraph = activeParagraphKey === pKey;
                      const matchesDeepQuote = Boolean(
                        activeHighlightedQuote &&
                          paragraph
                            .toLowerCase()
                            .includes(
                              activeHighlightedQuote.trim().toLowerCase().slice(0, 48)
                            )
                      );
                      return (
                        <div
                          key={pIdx}
                          onClick={() =>
                            setActiveParagraphKey((prev) =>
                              prev === pKey ? null : pKey
                            )
                          }
                          className={`group relative rounded-lg px-2 -mx-2 py-1 transition-colors cursor-pointer ${
                            matchesDeepQuote
                              ? "bg-neutral-900 ring-1 ring-white/50"
                              : isSelectedParagraph
                                ? "bg-neutral-950/90 ring-1 ring-neutral-800"
                                : "hover:bg-neutral-950/40"
                          }`}
                        >
                          <p
                            className={`font-prose text-neutral-100 print:text-black max-w-[72ch] ${proseSizeClass} ${
                              isOpening
                                ? "first-letter:text-6xl sm:first-letter:text-7xl first-letter:font-display first-letter:font-bold first-letter:float-left first-letter:mr-4 first-letter:mt-1 first-letter:leading-none first-letter:text-white print:first-letter:text-black"
                                : ""
                            }`}
                          >
                            {renderParagraphWithFootnotes(paragraph)}
                          </p>
                          {!focusMode && (
                            <div
                              className={`mt-2.5 flex flex-wrap items-center gap-2 transition-opacity print:hidden ${
                                isSelectedParagraph
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void requestExplanation(
                                    paragraph,
                                    section.paragraphs.join("\n\n")
                                  );
                                }}
                                className="min-h-[36px] px-3 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Explain Simply
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDictionary();
                                }}
                                className="min-h-[36px] px-3 py-1.5 rounded-full border border-neutral-700 text-[11px] font-medium text-white hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <BookA className="w-3 h-3 shrink-0" />
                                <span>Dictionary</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleHighlightText(paragraph);
                                }}
                                className={`min-h-[36px] px-3 py-1.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                                  isTextHighlighted(paragraph)
                                    ? "bg-amber-300/25 border-amber-300 text-amber-100"
                                    : "border-neutral-700 text-neutral-200 hover:border-white hover:text-white"
                                }`}
                              >
                                <Highlighter className="w-3 h-3 shrink-0" />
                                <span>
                                  {isTextHighlighted(paragraph)
                                    ? "Remove highlight"
                                    : "Highlight"}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSaveSelectionNote(paragraph);
                                }}
                                className="min-h-[36px] px-3 py-1.5 rounded-full border border-neutral-700 text-[11px] font-medium text-neutral-300 hover:border-white hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Save Note
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {section.pullQuote && (
                      <blockquote className="my-8 py-6 border-y border-neutral-200 dark:border-neutral-800 print:border-neutral-400 text-center print:break-inside-avoid">
                        <p className="font-display text-xl sm:text-2xl italic text-black dark:text-white print:text-black leading-snug max-w-[44ch] mx-auto">
                          “{section.pullQuote}”
                        </p>
                      </blockquote>
                    )}
                  </section>
                ))}
              </div>

              {/* Footnotes & Authorities */}
              {article.footnotes.length > 0 && (
                <footer
                  id="article-footnotes"
                  className="mt-14 pt-8 border-t border-neutral-200 dark:border-neutral-800 print:border-neutral-400 scroll-mt-24"
                >
                  <h3 className="font-display text-lg font-semibold text-black dark:text-white print:text-black mb-4">
                    Sources, Footnotes &amp; References
                  </h3>
                  <ol className="space-y-3">
                    {article.footnotes.map((fn) => (
                      <li
                        key={fn.id}
                        id={`footnote-${fn.id}`}
                        className={`text-xs leading-relaxed p-2.5 rounded-sm transition-colors ${
                          highlightedFootnote === fn.id
                            ? "bg-neutral-100 dark:bg-neutral-900 border border-black dark:border-white"
                            : ""
                        }`}
                      >
                        <span className="font-mono font-semibold text-black dark:text-white print:text-black mr-2 tabular-nums">
                          [{fn.id}]
                        </span>
                        <span className="font-medium text-black dark:text-white print:text-black">
                          {fn.citation}.
                        </span>{" "}
                        <span className="text-neutral-600 dark:text-neutral-400 print:text-neutral-800">
                          {fn.note}
                        </span>
                      </li>
                    ))}
                  </ol>
                </footer>
              )}

              {citationPeek && (
                <div
                  role="dialog"
                  aria-label="Inline citation peek"
                  onClick={(e) => e.stopPropagation()}
                  className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-[400px] z-40 rounded-2xl border border-neutral-700 bg-neutral-950/95 backdrop-blur-md text-white p-4 shadow-2xl space-y-2.5 print:hidden"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                        {citationPeek.type === "statute"
                          ? "Law / Statute Reference"
                          : citationPeek.type === "case"
                            ? "Court Case Reference"
                            : "Source & Note"}
                      </span>
                      <p className="text-sm font-semibold text-white mt-1 leading-snug">
                        {citationPeek.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCitationPeek(null)}
                      aria-label="Close citation peek"
                      className="w-7 h-7 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {citationPeek.detail}
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetTitle = citationPeek.title;
                        const targetDetail = citationPeek.detail;
                        setCitationPeek(null);
                        void requestExplanation(targetTitle, targetDetail);
                      }}
                      className="px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Explain in Plain English</span>
                    </button>
                    {citationPeek.fnId && (
                      <button
                        type="button"
                        onClick={() => {
                          const fn = citationPeek.fnId!;
                          setCitationPeek(null);
                          jumpToFootnote(fn);
                        }}
                        className="text-[11px] font-semibold text-neutral-300 hover:text-white cursor-pointer"
                      >
                        Jump to Note [{citationPeek.fnId}] ↓
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Clickable Author Card */}
              <section
                aria-label="About the Author"
                className="mt-6 p-5 rounded-2xl border border-neutral-800 bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-11 h-11 rounded-full bg-neutral-900 border border-neutral-700 text-white flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-white">
                        {authorProfile.name}
                      </h3>
                      <span className="text-[11px] font-mono text-neutral-400">
                        · {authorProfile.roleBadge}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
                      {authorProfile.bio}
                    </p>
                  </div>
                </div>
                {onOpenAuthorProfile && (
                  <button
                    type="button"
                    onClick={() => onOpenAuthorProfile(article.author)}
                    className="min-h-[36px] px-4 py-1.5 rounded-full border border-neutral-700 text-xs font-medium text-white hover:border-white cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    Author Profile &amp; Essays
                  </button>
                )}
              </section>

              {/* Discussion Prompts Section */}
              {onOpenSendToDiscussion && discussionPrompts.length > 0 && (
                <section
                  aria-label="Discussion prompts"
                  className="mt-6 p-5 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-3.5 print:hidden"
                >
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                      Open Discussion Prompts
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                      Start a Conversation About This Essay
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {discussionPrompts.map((prompt) => (
                      <div
                        key={prompt.id}
                        className="p-3.5 rounded-xl border border-neutral-800 bg-black flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <span className="inline-block text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                            {prompt.angle}
                          </span>
                          <p className="text-xs sm:text-sm text-neutral-100 leading-relaxed">
                            {prompt.question}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSendToDiscussion({
                              initialComment: prompt.question,
                              promptAngle: prompt.angle,
                            })
                          }
                          className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap"
                        >
                          <Forward className="w-3.5 h-3.5" />
                          <span>Discuss This</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Response & Rejoinder Essays */}
              <RejoinderSection
                articleId={article.id}
                allArticles={allArticles}
                onOpenArticle={onOpenArticle}
              />

              {/* Keep Reading: Next & Related Essays */}
              {onOpenArticle && relatedArticles.length > 0 && (
                <section
                  aria-label="Keep reading related essays"
                  className="mt-8 p-5 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-4 print:hidden"
                >
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                      Keep Reading
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                      More Essays to Explore
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {relatedArticles.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => onOpenArticle(rel.id)}
                        className="p-4 rounded-xl border border-neutral-800 bg-black hover:border-white text-left flex flex-col justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 truncate tabular-nums">
                            {rel.column ?? rel.subject} · {rel.readTimeMinutes} min
                          </p>
                          <h4 className="font-display text-sm font-semibold text-white leading-snug line-clamp-2">
                            {rel.title}
                          </h4>
                          <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                            {rel.abstract}
                          </p>
                        </div>
                        <div className="pt-2 border-t border-neutral-900 flex items-center justify-between gap-2 text-[11px] text-neutral-300">
                          <span className="truncate">{rel.author}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-white shrink-0" />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Multi-Platform Social Publishing & Distribution */}
              <div className="mt-10 print:hidden">
                <SocialSyndicationPanel
                  article={article}
                  onMarkPlatformShared={(platformId) =>
                    onMarkPlatformShared?.(article.id, platformId)
                  }
                />
              </div>

              {/* Print-only Footer Attribution */}
              <div className="hidden print:block mt-10 pt-4 border-t border-neutral-300 text-[10px] font-mono text-neutral-600">
                Printed from The Juris Review (TJR) · {article.citation} · Founders: The Learned Conversation &amp; The Juris Review Editorial Collective · Programmer: Temidayo Ayomide Odunayo
              </div>
            </div>
          </article>

          {/* Sticky Desktop Study Companion (hidden in Focus Mode, screen only) */}
          {!focusMode && (
            <div className="hidden lg:block lg:col-span-4 sticky top-20 print:hidden">
              <StudyCompanion
                article={article}
                activeTab={companionTab}
                onChangeTab={setCompanionTab}
                pendingExplain={pendingExplain}
                onClearExplain={() => setPendingExplain(null)}
                notes={notes}
                onAddNote={onAddNote}
                onDeleteNote={onDeleteNote}
                onSaveFlashcard={onSaveFlashcard}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Slide-Over Study Companion (screen only, hidden in Focus Mode) */}
      {mobileCompanionOpen && !focusMode && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/70 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-md bg-white dark:bg-black h-full p-4 flex flex-col border-l border-neutral-200 dark:border-neutral-800">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileCompanionOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-black dark:text-white border border-neutral-300 dark:border-neutral-700 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Reader Aid</span>
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <StudyCompanion
                article={article}
                activeTab={companionTab}
                onChangeTab={setCompanionTab}
                pendingExplain={pendingExplain}
                onClearExplain={() => setPendingExplain(null)}
                notes={notes}
                onAddNote={onAddNote}
                onDeleteNote={onDeleteNote}
                onSaveFlashcard={onSaveFlashcard}
              />
            </div>
          </div>
        </div>
      )}

      {/* Printable Watermarked Sheet Modal (ensures printing & saving works reliably even in sandboxed iframes) */}
      {printPreviewHtml && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="print-sheet-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-xs print:hidden"
        >
          <div className="w-full max-w-4xl h-[88vh] bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div>
                <h2
                  id="print-sheet-title"
                  className="font-display text-lg font-semibold text-black dark:text-white"
                >
                  Watermarked Print Sheet
                </h2>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Includes The Juris Review watermark behind every page.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerIframePrint(printPreviewHtml)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-full bg-black text-white dark:bg-white dark:text-black inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadPrintableEssayHtml(article, printPreviewHtml)
                  }
                  className="px-3.5 py-1.5 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Printable Copy</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPrintPreviewHtml(null)}
                  aria-label="Close print preview"
                  className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-500 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-neutral-100 dark:bg-neutral-950 p-3 sm:p-5 overflow-hidden">
              <iframe
                title="Printable Essay Preview"
                srcDoc={printPreviewHtml}
                className="w-full h-full bg-white rounded-md border border-neutral-300 dark:border-neutral-800 shadow-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* Selection-to-Flashcard Quick Modal */}
      {flashcardModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reader-fc-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs print:hidden"
        >
          <div className="w-full max-w-lg rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="reader-fc-title"
                  className="font-display text-lg font-semibold text-white inline-flex items-center gap-2"
                >
                  <Layers className="w-4 h-4" />
                  <span>Save Flashcard from Reading</span>
                </h2>
                <p className="text-xs text-neutral-400 truncate max-w-sm">
                  {article.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFlashcardModalOpen(false)}
                aria-label="Close flashcard modal"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="reader-fc-term"
                    className="text-xs font-medium text-neutral-300"
                  >
                    Concept or Key Term
                  </label>
                  <button
                    type="button"
                    disabled={flashcardAiLoading || (!flashcardTerm.trim() && !flashcardDefinition.trim())}
                    onClick={() => void handleAiDraftFlashcard()}
                    className="text-xs font-medium text-white hover:opacity-80 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{flashcardAiLoading ? "Drafting..." : "AI Draft Definition"}</span>
                  </button>
                </div>
                <input
                  id="reader-fc-term"
                  type="text"
                  value={flashcardTerm}
                  onChange={(e) => setFlashcardTerm(e.target.value)}
                  placeholder="Enter the key term, concept, or idea..."
                  maxLength={240}
                  className="w-full px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="reader-fc-def"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Plain Explanation / Definition
                </label>
                <textarea
                  id="reader-fc-def"
                  rows={4}
                  value={flashcardDefinition}
                  onChange={(e) => setFlashcardDefinition(e.target.value)}
                  placeholder="Define the concept or takeaway clearly..."
                  maxLength={4000}
                  className="w-full px-3.5 py-2.5 text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="reader-fc-ex"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Context / Source (Optional)
                </label>
                <input
                  id="reader-fc-ex"
                  type="text"
                  value={flashcardExample}
                  onChange={(e) => setFlashcardExample(e.target.value)}
                  maxLength={1500}
                  className="w-full px-3.5 min-h-[40px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              {flashcardError && (
                <div
                  role="alert"
                  className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>{flashcardError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setFlashcardModalOpen(false)}
                  className="px-4 min-h-[40px] text-xs sm:text-sm text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={flashcardSaving}
                  onClick={() => void handleSaveFlashcardModal()}
                  className="px-5 min-h-[42px] rounded-full bg-white text-black text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {flashcardSaving ? "Saving..." : "Save Flashcard"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Dictionary Working Modal */}
      {dictionaryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reader-dict-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs print:hidden"
          onClick={() => setDictionaryOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Title + Search Bar + Close */}
            <div className="p-4 sm:p-5 bg-neutral-900 border-b border-neutral-800 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center">
                    <BookA className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 id="reader-dict-title" className="font-display text-base sm:text-lg font-semibold text-white">
                      Quick Dictionary
                    </h2>
                    <p className="text-[11px] text-neutral-400">
                      Definitions, phonetics &amp; jurisprudential lexicon
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDictionaryOpen(false)}
                  aria-label="Close dictionary"
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Instant Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (dictionaryInput.trim()) {
                    void lookupWord(dictionaryInput);
                  }
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                  <input
                    type="text"
                    value={dictionaryInput}
                    onChange={(e) => setDictionaryInput(e.target.value)}
                    placeholder="Look up any word, legal term, or Latin maxim..."
                    className="w-full pl-9 pr-3.5 py-2 text-sm bg-neutral-950 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!dictionaryInput.trim() || dictionaryLoading}
                  className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Search
                </button>
              </form>
            </div>

            {/* Content Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {dictionaryLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-neutral-400">
                  <Loader2 className="w-6 h-6 animate-spin text-white" />
                  <p className="text-xs">Looking up definition...</p>
                </div>
              ) : dictionaryError ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-neutral-300">{dictionaryError}</p>
                  {(dictionaryWord || dictionaryInput).trim() && (
                    <button
                      type="button"
                      onClick={() => void lookupWord((dictionaryWord || dictionaryInput).trim())}
                      className="px-4 py-1.5 rounded-full border border-neutral-700 hover:border-white text-xs text-white cursor-pointer"
                    >
                      Retry Lookup
                    </button>
                  )}
                </div>
              ) : dictionaryEntry ? (
                <div className="space-y-4">
                  {/* Word title, pronunciation & audio playback */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-800">
                    <div>
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-white capitalize">
                        {dictionaryEntry.word}
                      </h3>
                      {dictionaryEntry.phonetic && (
                        <p className="font-mono text-xs text-neutral-400 mt-0.5">
                          {dictionaryEntry.phonetic}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => playWordAudio(dictionaryEntry.word, dictionaryEntry.audio)}
                        title="Listen to pronunciation"
                        aria-label="Listen to pronunciation"
                        className={`min-h-[36px] px-3 rounded-full border border-neutral-700 hover:border-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                          audioPlaying ? "bg-white text-black" : "text-white"
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Listen</span>
                      </button>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-sm bg-neutral-900 border border-neutral-800 text-neutral-400">
                        {dictionaryEntry.source === "dictionary" ? "Lexicon" : "Juris AI"}
                      </span>
                    </div>
                  </div>

                  {/* Meanings by Part of Speech */}
                  <div className="space-y-4">
                    {dictionaryEntry.meanings.map((meaning, mIdx) => (
                      <div key={mIdx} className="space-y-2">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-neutral-900 text-neutral-300 font-mono text-xs italic">
                          {meaning.partOfSpeech}
                        </span>
                        <div className="space-y-3 pl-1">
                          {meaning.definitions.map((def, dIdx) => (
                            <div key={dIdx} className="text-sm">
                              <p className="font-prose text-neutral-100 leading-relaxed">
                                <span className="font-mono text-xs text-neutral-500 mr-2">
                                  {dIdx + 1}.
                                </span>
                                {def.definition}
                              </p>
                              {def.example && (
                                <p className="mt-1 pl-4 border-l-2 border-neutral-700 italic text-neutral-400 text-xs leading-relaxed">
                                  “{def.example}”
                                </p>
                              )}
                              {def.synonyms && def.synonyms.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-4 text-xs">
                                  <span className="text-[11px] text-neutral-500">Synonyms:</span>
                                  {def.synonyms.map((syn, sIdx) => (
                                    <button
                                      key={sIdx}
                                      type="button"
                                      onClick={() => void lookupWord(syn)}
                                      className="px-2 py-0.5 rounded-sm bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-[11px] underline cursor-pointer"
                                    >
                                      {syn}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium text-neutral-200">
                    No word searched yet
                  </p>
                  <p className="text-xs text-neutral-400 max-w-xs mx-auto leading-relaxed">
                    Type any word, legal term, or Latin maxim above—or highlight text inside an essay—to view its definition and pronunciation.
                  </p>
                </div>
              )}
            </div>

            {/* Footer Quick Actions: Save as Flashcard or Note */}
            {dictionaryEntry && (
              <div className="p-3.5 sm:p-4 bg-neutral-900 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <span className="text-neutral-400 text-[11px]">
                  Study aid for {article.title.slice(0, 32)}...
                </span>
                <div className="flex items-center gap-2">
                  {onSaveFlashcard && (
                    <button
                      type="button"
                      onClick={() => {
                        const firstDef = dictionaryEntry.meanings[0]?.definitions[0]?.definition || "Definition";
                        onSaveFlashcard({
                          id: `fc-dict-${Date.now()}`,
                          articleId: article.id,
                          articleTitle: article.title,
                          term: dictionaryEntry.word,
                          definition: firstDef,
                          subject: article.subject || "Vocabulary",
                          timesReviewed: 0,
                          timesCorrect: 0,
                          mastered: false,
                          createdAt: new Date().toISOString(),
                        });
                        setFlashcardToast(`Saved "${dictionaryEntry.word}" to Flashcards!`);
                        window.setTimeout(() => setFlashcardToast(null), 3000);
                      }}
                      className="px-3 py-1.5 rounded-full bg-white text-black font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Save as Flashcard</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const firstDef = dictionaryEntry.meanings[0]?.definitions[0]?.definition || "";
                      handleSaveSelectionNote(`${dictionaryEntry.word}: ${firstDef}`);
                      setFlashcardToast(`Saved definition to margin notes!`);
                      window.setTimeout(() => setFlashcardToast(null), 3000);
                    }}
                    className="px-3 py-1.5 rounded-full border border-neutral-700 hover:border-white text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <NotebookPen className="w-3.5 h-3.5" />
                    <span>Save Note</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visual Study Session Timer & Daily Goal Progress Overlay */}
      <StudySessionOverlay
        sessionSeconds={sessionSeconds}
        todayTotalSeconds={todayStudySeconds + unsyncedSeconds}
        dailyGoalMinutes={dailyGoalMinutes}
        scrollPercent={scrollPercent}
        isPaused={isTimerPaused}
        currentStreakDays={currentStreakDays}
        onTogglePause={() => setIsTimerPaused((prev) => !prev)}
        onOpenProgress={onOpenProgress}
      />

      {/* Editorial Quote Image Generator Modal */}
      <QuoteCardModal
        open={Boolean(quoteImageText)}
        quoteText={quoteImageText ?? ""}
        article={article}
        onClose={() => setQuoteImageText(null)}
      />
    </div>
  );
}
