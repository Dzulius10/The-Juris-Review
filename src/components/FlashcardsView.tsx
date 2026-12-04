import { FormEvent, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  Flame,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Flashcard, JournalArticle } from "../types/journal";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";
import { fetchWithNetworkRetry, formatClientAiError } from "../utils/aiFetch";

interface FlashcardsViewProps {
  flashcards: Flashcard[];
  articles: JournalArticle[];
  onSaveFlashcard: (card: Flashcard) => Promise<void> | void;
  onDeleteFlashcard: (cardId: string) => Promise<void> | void;
  onOpenArticle: (articleId: string) => void;
  onBackToIssue: () => void;
}

const DEFAULT_LEGAL_DISTRACTORS = [
  "A procedural doctrine requiring parties to exhaust administrative remedies before filing an originating summons.",
  "A statutory presumption that penal legislation applies prospectively unless expressly stated otherwise by Parliament.",
  "A common-law rule barring extrinsic oral evidence from contradicting a fully integrated written instrument.",
  "An equitable remedy compelling specific performance where damages at law would be an inadequate substitute.",
  "A constitutional threshold requiring a claimant to establish sufficient personal interest and direct injury.",
];

const SUBJECT_PRESETS = [
  "Constitutional Law",
  "Nigerian Law & Bar",
  "Legal Education",
  "Administrative Law",
  "Contracts",
  "Criminal Procedure",
  "Tech & Privacy",
  "Jurisprudence",
  "General Law",
];

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) % 1000003;
  }
  for (let i = copy.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function FlashcardsView({
  flashcards,
  articles,
  onSaveFlashcard,
  onDeleteFlashcard,
  onOpenArticle,
  onBackToIssue,
}: FlashcardsViewProps) {
  const [viewMode, setViewMode] = useState<"deck" | "quiz">("deck");
  const [filterStatus, setFilterStatus] = useState<"all" | "learning" | "mastered">("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});

  // Create / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [formTerm, setFormTerm] = useState("");
  const [formDefinition, setFormDefinition] = useState("");
  const [formExample, setFormExample] = useState("");
  const [formSubject, setFormSubject] = useState("Constitutional Law");
  const [formArticleId, setFormArticleId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [savingCard, setSavingCard] = useState(false);
  const [generatingDef, setGeneratingDef] = useState(false);

  // Delete confirmation state
  const [pendingDeleteCard, setPendingDeleteCard] = useState<Flashcard | null>(null);
  const [deletingCard, setDeletingCard] = useState(false);
  const [deleteCardError, setDeleteCardError] = useState<string | null>(null);

  // Quiz state
  const [quizFormat, setQuizFormat] = useState<"multiple-choice" | "recall">("multiple-choice");
  const [quizCards, setQuizCards] = useState<Flashcard[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSeed, setQuizSeed] = useState(1);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [recallRevealed, setRecallRevealed] = useState(false);
  const [recallFeedback, setRecallFeedback] = useState<"correct" | "incorrect" | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [streakCount, setStreakCount] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  const subjects = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const c of flashcards) {
      if (c.subject) set.add(c.subject);
    }
    return Array.from(set);
  }, [flashcards]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flashcards.filter((c) => {
      if (filterStatus === "learning" && c.mastered) return false;
      if (filterStatus === "mastered" && !c.mastered) return false;
      if (subjectFilter !== "All" && c.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        c.term.toLowerCase().includes(q) ||
        c.definition.toLowerCase().includes(q) ||
        (c.example && c.example.toLowerCase().includes(q)) ||
        (c.articleTitle && c.articleTitle.toLowerCase().includes(q))
      );
    });
  }, [flashcards, filterStatus, subjectFilter, searchQuery]);

  const masteredCount = useMemo(
    () => flashcards.filter((c) => c.mastered).length,
    [flashcards]
  );

  const learningCount = flashcards.length - masteredCount;

  const openCreateModal = (card?: Flashcard) => {
    setFormError(null);
    if (card) {
      setEditingCard(card);
      setFormTerm(card.term);
      setFormDefinition(card.definition);
      setFormExample(card.example ?? "");
      setFormSubject(card.subject || "General Law");
      setFormArticleId(card.articleId ?? "");
    } else {
      setEditingCard(null);
      setFormTerm("");
      setFormDefinition("");
      setFormExample("");
      setFormSubject("Constitutional Law");
      setFormArticleId("");
    }
    setEditorOpen(true);
  };

  const handleAutoDefineTerm = async () => {
    if (!formTerm.trim()) {
      setFormError("Enter a legal term or concept first to draft its definition with AI.");
      return;
    }
    setFormError(null);
    setGeneratingDef(true);
    try {
      const matchedArticle = articles.find((a) => a.id === formArticleId);
      const res = await fetchWithNetworkRetry("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selection: formTerm.trim(),
          articleTitle: matchedArticle?.title ?? formSubject,
          articleCitation: matchedArticle?.citation ?? "The Juris Review Flashcards",
          articleExcerpt: matchedArticle?.abstract ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to draft definition.");
      }
      const explanation = String(data.explanation || "").trim();
      const sig = String(data.doctrinalSignificance || "").trim();
      if (explanation) {
        setFormDefinition(explanation);
      }
      if (sig && !formExample.trim()) {
        setFormExample(sig);
      }
    } catch (err) {
      setFormError(
        formatClientAiError(err, "Could not generate AI definition.")
      );
    } finally {
      setGeneratingDef(false);
    }
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formTerm.trim()) {
      setFormError("Please enter a legal term, maxim, or concept.");
      return;
    }
    if (!formDefinition.trim()) {
      setFormError("Please enter the definition or legal rule.");
      return;
    }

    setSavingCard(true);
    try {
      const matchedArticle = articles.find((a) => a.id === formArticleId);
      const card: Flashcard = {
        id: editingCard?.id ?? `fc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        term: formTerm.trim().slice(0, 240),
        definition: formDefinition.trim().slice(0, 4000),
        example: formExample.trim() ? formExample.trim().slice(0, 1500) : undefined,
        subject: formSubject.trim() || "General Law",
        articleId: matchedArticle?.id ?? editingCard?.articleId,
        articleTitle: matchedArticle?.title ?? editingCard?.articleTitle,
        timesReviewed: editingCard?.timesReviewed ?? 0,
        timesCorrect: editingCard?.timesCorrect ?? 0,
        mastered: editingCard?.mastered ?? false,
        createdAt:
          editingCard?.createdAt ??
          new Date().toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
        updatedAtMs: Date.now(),
      };
      await onSaveFlashcard(card);
      setEditorOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save flashcard."
      );
    } finally {
      setSavingCard(false);
    }
  };

  const startQuiz = (pool: Flashcard[], format = quizFormat) => {
    if (pool.length === 0) return;
    const nextSeed = Date.now();
    const shuffled = deterministicShuffle(pool, `quiz-${nextSeed}`);
    setQuizFormat(format);
    setQuizCards(shuffled);
    setQuizIndex(0);
    setQuizSeed(nextSeed);
    setSelectedChoice(null);
    setRecallRevealed(false);
    setRecallFeedback(null);
    setCorrectCount(0);
    setAnsweredCount(0);
    setStreakCount(0);
    setMissedIds([]);
    setQuizFinished(false);
    setViewMode("quiz");
  };

  const currentQuizCard = quizCards[quizIndex] ?? null;

  const currentQuizOptions = useMemo(() => {
    if (!currentQuizCard) return { options: [] as string[], correctIdx: 0 };
    const others = flashcards
      .filter((c) => c.id !== currentQuizCard.id && c.definition.trim() !== currentQuizCard.definition.trim())
      .map((c) => c.definition.trim());

    const shuffledOthers = deterministicShuffle(
      others,
      `${currentQuizCard.id}-${quizSeed}`
    ).slice(0, 3);

    const distractorPool = [...shuffledOthers];
    let fallbackIdx = 0;
    while (distractorPool.length < 3 && fallbackIdx < DEFAULT_LEGAL_DISTRACTORS.length) {
      const d = DEFAULT_LEGAL_DISTRACTORS[fallbackIdx];
      if (d !== currentQuizCard.definition.trim() && !distractorPool.includes(d)) {
        distractorPool.push(d);
      }
      fallbackIdx += 1;
    }

    const combined = [currentQuizCard.definition.trim(), ...distractorPool.slice(0, 3)];
    const mixed = deterministicShuffle(combined, `opts-${currentQuizCard.id}-${quizSeed}`);
    return {
      options: mixed,
      correctIdx: mixed.indexOf(currentQuizCard.definition.trim()),
    };
  }, [currentQuizCard, flashcards, quizSeed]);

  const recordOutcome = (card: Flashcard, isCorrect: boolean) => {
    const nextReviewed = (card.timesReviewed || 0) + 1;
    const nextCorrect = (card.timesCorrect || 0) + (isCorrect ? 1 : 0);
    const nextMastered = isCorrect && nextCorrect >= 2 ? true : isCorrect ? card.mastered : false;

    const updated: Flashcard = {
      ...card,
      timesReviewed: nextReviewed,
      timesCorrect: nextCorrect,
      mastered: nextMastered,
      updatedAtMs: Date.now(),
    };

    void onSaveFlashcard(updated);
    setQuizCards((prev) => prev.map((c) => (c.id === card.id ? updated : c)));

    setAnsweredCount((c) => c + 1);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      setStreakCount((s) => s + 1);
    } else {
      setStreakCount(0);
      setMissedIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    }
  };

  const handleSelectMcqOption = (idx: number) => {
    if (!currentQuizCard || selectedChoice !== null) return;
    setSelectedChoice(idx);
    const isCorrect = idx === currentQuizOptions.correctIdx;
    recordOutcome(currentQuizCard, isCorrect);
  };

  const handleRecallGrade = (isCorrect: boolean) => {
    if (!currentQuizCard || recallFeedback !== null) return;
    setRecallFeedback(isCorrect ? "correct" : "incorrect");
    recordOutcome(currentQuizCard, isCorrect);
  };

  const handleNextQuestion = () => {
    if (quizIndex + 1 >= quizCards.length) {
      setQuizFinished(true);
      return;
    }
    setQuizIndex((i) => i + 1);
    setSelectedChoice(null);
    setRecallRevealed(false);
    setRecallFeedback(null);
  };

  const toggleFlipCard = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen bg-black text-neutral-100">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Top Header */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-neutral-800">
          <div className="space-y-2.5 max-w-2xl">
            <button
              type="button"
              onClick={onBackToIssue}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-400 hover:text-white cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Reading Room</span>
            </button>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-400">
              <Layers className="w-4 h-4 text-white" />
              <span>Active-Recall Flashcards &amp; Quizzing</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Legal Flashcards &amp; Concept Quiz
            </h1>
            <p className="text-sm sm:text-base text-neutral-400 leading-relaxed">
              Save legal terms, doctrines, and case holdings while reading any essay — then quiz
              yourself with instant feedback to lock them in for exams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="min-h-[44px] px-4 py-2 rounded-full border border-neutral-700 hover:border-white text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Flashcard</span>
            </button>

            <button
              type="button"
              disabled={flashcards.length === 0}
              onClick={() =>
                startQuiz(
                  filteredCards.length > 0 ? filteredCards : flashcards,
                  quizFormat
                )
              }
              className="min-h-[44px] px-5 py-2 rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer disabled:cursor-default transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {viewMode === "quiz"
                  ? "Restart Quiz"
                  : `Quiz (${filteredCards.length || flashcards.length})`}
              </span>
            </button>
          </div>
        </section>

        {/* Stats Strip */}
        <section className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl border border-neutral-800 bg-neutral-950">
            <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
              Total Cards
            </p>
            <p className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1 tabular-nums">
              {flashcards.length}
            </p>
          </div>
          <div className="p-4 sm:p-5 rounded-2xl border border-neutral-800 bg-neutral-950">
            <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
              To Review
            </p>
            <p className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1 tabular-nums">
              {learningCount}
            </p>
          </div>
          <div className="p-4 sm:p-5 rounded-2xl border border-neutral-800 bg-neutral-950">
            <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
              Mastered
            </p>
            <p className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1 tabular-nums">
              {masteredCount}
            </p>
          </div>
        </section>

        {/* QUIZ MODE */}
        {viewMode === "quiz" ? (
          <section className="max-w-3xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-neutral-800 bg-neutral-950">
              <button
                type="button"
                onClick={() => setViewMode("deck")}
                className="min-h-[40px] px-3.5 py-1.5 rounded-full border border-neutral-700 hover:border-white text-sm font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Deck</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startQuiz(quizCards, "multiple-choice")}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium cursor-pointer border transition-colors ${
                    quizFormat === "multiple-choice"
                      ? "bg-white text-black border-white font-semibold"
                      : "border-neutral-700 text-neutral-300 hover:text-white"
                  }`}
                >
                  Multiple Choice
                </button>
                <button
                  type="button"
                  onClick={() => startQuiz(quizCards, "recall")}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium cursor-pointer border transition-colors ${
                    quizFormat === "recall"
                      ? "bg-white text-black border-white font-semibold"
                      : "border-neutral-700 text-neutral-300 hover:text-white"
                  }`}
                >
                  Flip &amp; Recall
                </button>
              </div>

              <div className="flex items-center gap-4 text-sm font-mono tabular-nums text-neutral-300">
                <span className="inline-flex items-center gap-1 text-white">
                  <Flame className="w-4 h-4" />
                  {streakCount} streak
                </span>
                <span>
                  {correctCount}/{answeredCount} correct
                </span>
              </div>
            </div>

            {quizFinished ? (
              <div className="p-6 sm:p-10 rounded-2xl border border-neutral-800 bg-neutral-950 text-center space-y-6">
                <div className="w-14 h-14 rounded-full bg-white text-black mx-auto flex items-center justify-center">
                  <Award className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                    Quiz Complete
                  </p>
                  <h2 className="font-display text-3xl font-semibold text-white">
                    {answeredCount > 0
                      ? `${Math.round((correctCount / answeredCount) * 100)}% Accuracy`
                      : "Session Complete"}
                  </h2>
                  <p className="text-base text-neutral-300">
                    You answered <strong className="text-white tabular-nums">{correctCount}</strong> out of{" "}
                    <strong className="text-white tabular-nums">{answeredCount}</strong> flashcards correctly.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {missedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        startQuiz(
                          flashcards.filter((c) => missedIds.includes(c.id)),
                          quizFormat
                        )
                      }
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 cursor-pointer inline-flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Quiz Missed ({missedIds.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startQuiz(quizCards, quizFormat)}
                    className="min-h-[44px] px-5 py-2.5 rounded-full border border-neutral-700 hover:border-white text-white text-sm font-medium cursor-pointer inline-flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Quiz All Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("deck")}
                    className="min-h-[44px] px-5 py-2.5 rounded-full border border-neutral-800 text-neutral-300 hover:text-white text-sm font-medium cursor-pointer"
                  >
                    Return to Deck
                  </button>
                </div>
              </div>
            ) : currentQuizCard ? (
              <div className="p-6 sm:p-8 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-6">
                {/* Progress Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-neutral-400 tabular-nums">
                    <span>
                      CARD {quizIndex + 1} OF {quizCards.length} · {currentQuizCard.subject}
                    </span>
                    <span>
                      {Math.round(((quizIndex + 1) / Math.max(1, quizCards.length)) * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-300"
                      style={{
                        width: `${Math.round(((quizIndex + 1) / Math.max(1, quizCards.length)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Term Prompt */}
                <div className="space-y-2 py-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                    Legal Term / Concept
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white leading-snug">
                    {currentQuizCard.term}
                  </h2>
                  {currentQuizCard.articleTitle && (
                    <p className="text-xs text-neutral-400 inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>From: {currentQuizCard.articleTitle}</span>
                    </p>
                  )}
                </div>

                {quizFormat === "multiple-choice" ? (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-neutral-300">
                      Select the accurate definition or rule:
                    </p>
                    <div className="space-y-2.5">
                      {currentQuizOptions.options.map((opt, idx) => {
                        const answered = selectedChoice !== null;
                        const isPicked = selectedChoice === idx;
                        const isRightOpt = idx === currentQuizOptions.correctIdx;

                        let styleClass =
                          "border-neutral-800 bg-black text-neutral-200 hover:border-neutral-500";
                        if (answered) {
                          if (isRightOpt) {
                            styleClass =
                              "border-emerald-500 bg-emerald-950/50 text-white";
                          } else if (isPicked && !isRightOpt) {
                            styleClass =
                              "border-red-500 bg-red-950/50 text-red-100";
                          } else {
                            styleClass = "border-neutral-900 bg-black text-neutral-500 opacity-70";
                          }
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={answered}
                            onClick={() => handleSelectMcqOption(idx)}
                            className={`w-full text-left p-4 rounded-xl border text-sm sm:text-[15px] leading-relaxed flex items-start justify-between gap-3 cursor-pointer disabled:cursor-default transition-colors ${styleClass}`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 shrink-0 mt-0.5">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <span>{opt}</span>
                            </div>
                            {answered && isRightOpt && (
                              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                            )}
                            {answered && isPicked && !isRightOpt && (
                              <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Immediate Feedback Panel */}
                    {selectedChoice !== null && (
                      <div
                        role="status"
                        className={`p-4 sm:p-5 rounded-xl border space-y-2 ${
                          selectedChoice === currentQuizOptions.correctIdx
                            ? "border-emerald-500/60 bg-emerald-950/35 text-emerald-100"
                            : "border-red-500/60 bg-red-950/35 text-red-100"
                        }`}
                      >
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          {selectedChoice === currentQuizOptions.correctIdx ? (
                            <>
                              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                              <span>Correct! You nailed this concept.</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-5 h-5 text-red-400" />
                              <span>Not quite — review the exact principle below:</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm leading-relaxed text-white">
                          {currentQuizCard.definition}
                        </p>
                        {currentQuizCard.example && (
                          <p className="text-xs sm:text-sm text-neutral-300 pt-1 border-t border-white/10">
                            <strong className="text-white">Application / Note:</strong>{" "}
                            {currentQuizCard.example}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {!recallRevealed ? (
                      <div className="p-8 rounded-xl border border-dashed border-neutral-700 bg-black text-center space-y-4">
                        <p className="text-sm sm:text-base text-neutral-300">
                          Recite the legal rule, elements, or authority from memory, then reveal the answer.
                        </p>
                        <button
                          type="button"
                          onClick={() => setRecallRevealed(true)}
                          className="min-h-[44px] px-6 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 cursor-pointer"
                        >
                          Reveal Answer
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-5 rounded-xl border border-neutral-700 bg-black space-y-2.5">
                          <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                            Definition / Legal Rule
                          </p>
                          <p className="text-base leading-relaxed text-white">
                            {currentQuizCard.definition}
                          </p>
                          {currentQuizCard.example && (
                            <p className="text-sm text-neutral-300 pt-2 border-t border-neutral-800">
                              <strong className="text-white">Context / Authority:</strong>{" "}
                              {currentQuizCard.example}
                            </p>
                          )}
                        </div>

                        {recallFeedback === null ? (
                          <div className="space-y-2">
                            <p className="text-xs font-mono uppercase tracking-wider text-neutral-400 text-center">
                              How did you do?
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => handleRecallGrade(false)}
                                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-red-500/60 bg-red-950/30 hover:bg-red-950/60 text-red-100 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <XCircle className="w-4 h-4 text-red-400" />
                                <span>Needs Review (Incorrect)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRecallGrade(true)}
                                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-emerald-500/60 bg-emerald-950/30 hover:bg-emerald-950/60 text-emerald-100 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                <span>Got It Right (Correct)</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            role="status"
                            className={`p-4 rounded-xl border text-sm font-medium flex items-center gap-2.5 ${
                              recallFeedback === "correct"
                                ? "border-emerald-500/60 bg-emerald-950/35 text-emerald-200"
                                : "border-red-500/60 bg-red-950/35 text-red-200"
                            }`}
                          >
                            {recallFeedback === "correct" ? (
                              <>
                                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                <span>Marked correct — review progress saved.</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                                <span>Added to missed cards so you can drill it again.</span>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(selectedChoice !== null || recallFeedback !== null) && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="min-h-[44px] px-6 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>
                        {quizIndex + 1 >= quizCards.length
                          ? "Finish & View Results"
                          : "Next Flashcard"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        ) : (
          /* DECK MANAGEMENT VIEW */
          <>
            <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "all", label: `All (${flashcards.length})` },
                    { id: "learning", label: `To Review (${learningCount})` },
                    { id: "mastered", label: `Mastered (${masteredCount})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilterStatus(chip.id)}
                    className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border cursor-pointer tabular-nums transition-colors ${
                      filterStatus === chip.id
                        ? "bg-white text-black border-white font-semibold"
                        : "bg-black border-neutral-800 text-neutral-300 hover:border-white"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}

                {subjects.length > 2 && (
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    aria-label="Filter flashcards by legal subject"
                    className="min-h-[38px] px-3 py-1.5 rounded-full text-xs sm:text-sm bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-white"
                  >
                    {subjects.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj === "All" ? "All Subjects" : subj}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search terms or definitions..."
                  aria-label="Search flashcards"
                  className="w-full pl-10 pr-4 min-h-[40px] text-sm bg-neutral-950 border border-neutral-800 focus:border-white rounded-full text-white placeholder:text-neutral-500 focus:outline-none"
                />
              </div>
            </section>

            {filteredCards.length === 0 ? (
              <section className="p-8 sm:p-12 rounded-2xl border border-dashed border-neutral-800 bg-neutral-950 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-700 mx-auto flex items-center justify-center text-white">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {flashcards.length === 0
                      ? "Your flashcard deck is ready"
                      : "No flashcards match this filter"}
                  </h2>
                  <p className="text-sm text-neutral-400 leading-relaxed">
                    {flashcards.length === 0
                      ? "Highlight any legal term or passage inside an article and tap Flashcard, or create your first card manually right here."
                      : "Try clearing your search or switching subject filters."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Flashcard</span>
                </button>
              </section>
            ) : (
              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {filteredCards.map((card) => {
                  const flipped = Boolean(flippedIds[card.id]);
                  const accuracy =
                    card.timesReviewed > 0
                      ? Math.round((card.timesCorrect / card.timesReviewed) * 100)
                      : null;

                  return (
                    <article
                      key={card.id}
                      className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                        card.mastered
                          ? "border-neutral-600 bg-neutral-950"
                          : "border-neutral-800 bg-neutral-950 hover:border-neutral-600"
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
                          <span className="truncate uppercase tracking-wider">
                            {card.subject}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border shrink-0 ${
                              card.mastered
                                ? "bg-white text-black border-white font-semibold"
                                : "border-neutral-700 text-neutral-300"
                            }`}
                          >
                            {card.mastered ? "Mastered" : "Review"}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleFlipCard(card.id)}
                          className="w-full text-left space-y-2 cursor-pointer group"
                          aria-label={`Flip flashcard ${card.term}`}
                        >
                          {!flipped ? (
                            <>
                              <h3 className="font-display text-xl font-semibold text-white leading-snug group-hover:opacity-85">
                                {card.term}
                              </h3>
                              <p className="text-xs font-mono text-neutral-500">
                                Tap to reveal definition →
                              </p>
                            </>
                          ) : (
                            <div className="space-y-2 p-3.5 rounded-xl bg-black border border-neutral-800">
                              <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                                {card.term}
                              </p>
                              <p className="text-sm text-neutral-100 leading-relaxed">
                                {card.definition}
                              </p>
                              {card.example && (
                                <p className="text-xs text-neutral-400 pt-1.5 border-t border-neutral-800">
                                  {card.example}
                                </p>
                              )}
                            </div>
                          )}
                        </button>

                        {card.articleTitle && card.articleId && (
                          <button
                            type="button"
                            onClick={() => onOpenArticle(card.articleId!)}
                            className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white cursor-pointer truncate max-w-full"
                          >
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{card.articleTitle}</span>
                          </button>
                        )}
                      </div>

                      <div className="pt-3 border-t border-neutral-900 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono tabular-nums text-neutral-400">
                          {accuracy !== null
                            ? `${accuracy}% (${card.timesCorrect}/${card.timesReviewed})`
                            : "Not quizzed yet"}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveFlashcard({
                                ...card,
                                mastered: !card.mastered,
                                updatedAtMs: Date.now(),
                              })
                            }
                            aria-label={
                              card.mastered ? "Mark as needs review" : "Mark as mastered"
                            }
                            title={card.mastered ? "Mark as needs review" : "Mark mastered"}
                            className={`w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                              card.mastered
                                ? "bg-white text-black"
                                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openCreateModal(card)}
                            aria-label="Edit flashcard"
                            title="Edit flashcard"
                            className="w-9 h-9 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteCardError(null);
                              setPendingDeleteCard(card);
                            }}
                            aria-label="Delete flashcard"
                            title="Delete flashcard"
                            className="w-9 h-9 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>

      {/* Create / Edit Flashcard Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fc-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="fc-modal-title"
                  className="font-display text-xl font-semibold text-white"
                >
                  {editingCard ? "Edit Flashcard" : "New Legal Flashcard"}
                </h2>
                <p className="text-xs text-neutral-400">
                  Saved privately to your study account for instant quizzing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveForm}
              className="p-5 space-y-4 overflow-y-auto"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="fc-term"
                    className="text-xs font-medium text-neutral-300"
                  >
                    Term, Doctrine, or Legal Concept
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleAutoDefineTerm()}
                    disabled={generatingDef || !formTerm.trim()}
                    className="text-xs font-medium text-white hover:underline disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{generatingDef ? "Drafting..." : "AI Draft Answer"}</span>
                  </button>
                </div>
                <input
                  id="fc-term"
                  type="text"
                  value={formTerm}
                  onChange={(e) => setFormTerm(e.target.value)}
                  placeholder="e.g. Locus Standi, Mens Rea, Ultra Vires..."
                  maxLength={240}
                  className="w-full px-3.5 min-h-[44px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="fc-def"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Definition / Governing Legal Rule
                </label>
                <textarea
                  id="fc-def"
                  rows={4}
                  value={formDefinition}
                  onChange={(e) => setFormDefinition(e.target.value)}
                  placeholder="State the crisp rule, test, or meaning you want to recall..."
                  maxLength={4000}
                  className="w-full px-3.5 py-2.5 text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="fc-example"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Case Authority or Exam Application (Optional)
                </label>
                <input
                  id="fc-example"
                  type="text"
                  value={formExample}
                  onChange={(e) => setFormExample(e.target.value)}
                  placeholder="e.g. Adesanya v. President (1981) — threshold standing"
                  maxLength={1500}
                  className="w-full px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="fc-subject"
                    className="block text-xs font-medium text-neutral-300 mb-1.5"
                  >
                    Subject Area
                  </label>
                  <select
                    id="fc-subject"
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                    className="w-full px-3 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white focus:outline-none focus:border-white"
                  >
                    {SUBJECT_PRESETS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="fc-article"
                    className="block text-xs font-medium text-neutral-300 mb-1.5"
                  >
                    Link to Article (Optional)
                  </label>
                  <select
                    id="fc-article"
                    value={formArticleId}
                    onChange={(e) => setFormArticleId(e.target.value)}
                    className="w-full px-3 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white focus:outline-none focus:border-white"
                  >
                    <option value="">None</option>
                    {articles.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title.slice(0, 60)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 min-h-[42px] text-sm text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="px-5 min-h-[44px] rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingCard
                    ? "Saving..."
                    : editingCard
                      ? "Save Changes"
                      : "Save Flashcard"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeletionDialog
        open={Boolean(pendingDeleteCard)}
        title="Delete Flashcard?"
        itemLabel={pendingDeleteCard?.term}
        description="This flashcard and its review history will be permanently removed from your deck."
        confirmLabel="Delete Flashcard"
        loading={deletingCard}
        error={deleteCardError}
        onCancel={() => {
          if (!deletingCard) {
            setPendingDeleteCard(null);
            setDeleteCardError(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteCard) return;
          setDeletingCard(true);
          setDeleteCardError(null);
          try {
            await onDeleteFlashcard(pendingDeleteCard.id);
            setPendingDeleteCard(null);
          } catch (err) {
            setDeleteCardError(
              err instanceof Error ? err.message : "Unable to delete flashcard."
            );
          } finally {
            setDeletingCard(false);
          }
        }}
      />
    </div>
  );
}
