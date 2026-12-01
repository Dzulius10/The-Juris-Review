import { ClipboardEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  ImagePlus,
  Layers,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Scale,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  ChatImageAttachment,
  ChatMessage,
  ExplainResult,
  Flashcard,
  IRACBrief,
  JournalArticle,
  LegalSummaryResult,
  MarginNote,
  QuizQuestion,
} from "../types/journal";
import { flattenArticleText } from "../utils/articleText";
import { fetchWithNetworkRetry, formatClientAiError } from "../utils/aiFetch";
import {
  extractBase64FromDataUrl,
  prepareImageAttachments,
} from "../utils/imageUpload";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";

export type CompanionTab = "tutor" | "summary" | "irac" | "quiz" | "notes";

interface StudyCompanionProps {
  article: JournalArticle;
  activeTab: CompanionTab;
  onChangeTab: (tab: CompanionTab) => void;
  pendingExplain: {
    selection: string;
    loading: boolean;
    result: ExplainResult | null;
    error: string | null;
  } | null;
  onClearExplain: () => void;
  notes: MarginNote[];
  onAddNote: (
    excerpt: string,
    note: string,
    aiSummary?: string,
    articleId?: string
  ) => void;
  onDeleteNote: (noteId: string) => void;
  onSaveFlashcard?: (card: Flashcard) => Promise<void> | void;
}

const QUICK_PROMPTS = [
  "Summarize the core holding",
  "Cold-call me on this reading",
  "What is the central doctrinal tension?",
  "Key exam issue-spotting takeaways",
];

export function StudyCompanion({
  article,
  activeTab,
  onChangeTab,
  pendingExplain,
  onClearExplain,
  notes,
  onAddNote,
  onDeleteNote,
  onSaveFlashcard,
}: StudyCompanionProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [pendingImages, setPendingImages] = useState<ChatImageAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [irac, setIrac] = useState<IRACBrief | null>(null);
  const [iracLoading, setIracLoading] = useState(false);
  const [iracError, setIracError] = useState<string | null>(null);
  const [copiedIrac, setCopiedIrac] = useState(false);

  const [summaryResult, setSummaryResult] = useState<LegalSummaryResult | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [savedFlashcardKeys, setSavedFlashcardKeys] = useState<Record<string, boolean>>({});

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  const [newNoteText, setNewNoteText] = useState("");
  const [savedExplainNotice, setSavedExplainNotice] = useState(false);
  const [summarySavedToast, setSummarySavedToast] = useState(false);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<MarginNote | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    chatAbortRef.current?.abort();
    setMessages([]);
    setChatInput("");
    setPendingImages([]);
    setChatError(null);
    setIrac(null);
    setIracError(null);
    setSummaryResult(null);
    setSummaryError(null);
    setSavedFlashcardKeys({});
    setQuestions([]);
    setQuizError(null);
    setSelectedAnswers({});
    setNewNoteText("");
    setSavedExplainNotice(false);
  }, [article.id]);

  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const handleAttachImages = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const { attachments, warning } = await prepareImageAttachments(
      files,
      pendingImages.length,
      4
    );
    if (attachments.length > 0) {
      setPendingImages((prev) => [...prev, ...attachments].slice(0, 4));
      setChatError(null);
    }
    if (warning) {
      setChatError(warning);
    }
  };

  const handlePasteImage = (e: ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void handleAttachImages(files);
    }
  };

  const sendChatMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    const imagesToSend = [...pendingImages];
    if ((!trimmed && imagesToSend.length === 0) || isStreaming) return;

    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;

    setChatError(null);
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      ...(imagesToSend.length > 0 ? { images: imagesToSend } : {}),
    };
    const assistantMsgId = `assistant-${Date.now()}`;
    const historySnapshot = [...messages];

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantMsgId, role: "assistant", content: "" },
    ]);
    setChatInput("");
    setPendingImages([]);
    setIsStreaming(true);

    const processSseEvent = (rawEvent: string) => {
      const cleanLine = rawEvent.trim();
      if (!cleanLine.startsWith("data:")) return;
      const payload = cleanLine.slice(5).trim();
      if (!payload) return;

      let parsed: { text?: string; error?: string; done?: boolean } | null = null;
      try {
        parsed = JSON.parse(payload) as {
          text?: string;
          error?: string;
          done?: boolean;
        };
      } catch {
        return;
      }

      if (parsed.error) {
        throw new Error(parsed.error);
      }

      if (parsed.text) {
        const delta = parsed.text;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: m.content + delta } : m
          )
        );
      }
    };

    try {
      const encodedImages = imagesToSend
        .map((img) => extractBase64FromDataUrl(img.dataUrl))
        .filter((x): x is { mimeType: string; data: string } => Boolean(x));

      const response = await fetchWithNetworkRetry(
        "/api/ai/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            title: article.title,
            citation: article.citation,
            fullText: flattenArticleText(article),
            images: encodedImages,
            history: historySnapshot.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            message: trimmed,
          }),
        },
        2
      );

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Request failed (${response.status})`);
      }

      if (!response.body) {
        throw new Error("Empty response stream from server.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          processSseEvent(line);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split("\n\n")) {
          processSseEvent(line);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantMsgId || m.content.length > 0)
        );
        return;
      }
      const message = formatClientAiError(
        err,
        "Unable to reach the study tutor."
      );
      setChatError(message);
      setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId || m.content.length > 0));
    } finally {
      setIsStreaming(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendChatMessage(chatInput);
  };

  const handleGenerateIrac = async () => {
    setIracLoading(true);
    setIracError(null);
    setCopiedIrac(false);
    try {
      const response = await fetchWithNetworkRetry(
        "/api/ai/irac",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: article.title,
            citation: article.citation,
            subject: article.subject,
            fullText: flattenArticleText(article),
          }),
        },
        2
      );
      const data = (await response.json()) as IRACBrief & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate IRAC brief.");
      }
      setIrac(data);
    } catch (err) {
      setIracError(
        formatClientAiError(err, "Failed to generate IRAC brief.")
      );
    } finally {
      setIracLoading(false);
    }
  };

  const handleCopyIrac = async () => {
    if (!irac) return;
    const md = [
      `# IRAC Brief: ${article.title}`,
      `**Citation:** ${article.citation}`,
      `\n## Issue\n${irac.issue}`,
      `\n## Rule\n${irac.rule}`,
      `\n## Application\n${irac.application}`,
      `\n## Conclusion\n${irac.conclusion}`,
      irac.keyPrecedents.length > 0
        ? `\n## Key Precedents\n${irac.keyPrecedents.map((p) => `- ${p}`).join("\n")}`
        : "",
    ].join("\n");
    await navigator.clipboard.writeText(md);
    setCopiedIrac(true);
    setTimeout(() => setCopiedIrac(false), 2000);
  };

  const handleGenerateQuiz = async () => {
    setQuizLoading(true);
    setQuizError(null);
    setSelectedAnswers({});
    try {
      const response = await fetchWithNetworkRetry(
        "/api/ai/quiz",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: article.title,
            citation: article.citation,
            fullText: flattenArticleText(article),
          }),
        },
        2
      );
      const data = (await response.json()) as {
        questions?: QuizQuestion[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate seminar questions.");
      }
      setQuestions(data.questions ?? []);
    } catch (err) {
      setQuizError(
        formatClientAiError(err, "Failed to generate seminar questions.")
      );
    } finally {
      setQuizLoading(false);
    }
  };

  const handleGenerateSummary = async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const response = await fetchWithNetworkRetry(
        "/api/ai/summarize",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: article.title,
            citation: article.citation,
            subject: article.subject,
            text: flattenArticleText(article),
          }),
        },
        2
      );
      const data = (await response.json()) as LegalSummaryResult & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Failed to summarize article.");
      }
      setSummaryResult(data);
    } catch (err) {
      setSummaryError(formatClientAiError(err, "Failed to summarize article."));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleSaveQuickFlashcard = async (
    key: string,
    term: string,
    definition: string,
    example?: string
  ) => {
    if (!onSaveFlashcard) return;
    await onSaveFlashcard({
      id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      term: term.trim().slice(0, 220),
      definition: definition.trim().slice(0, 3500),
      ...(example ? { example: example.slice(0, 1200) } : {}),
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
    setSavedFlashcardKeys((prev) => ({ ...prev, [key]: true }));
  };

  const handleSaveManualNote = (e: FormEvent) => {
    e.preventDefault();
    const clean = newNoteText.trim();
    if (!clean) return;
    onAddNote(article.title || "Reading Note", clean, undefined, article.id);
    setNewNoteText("");
  };

  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = questions.reduce((acc, q) => {
    return acc + (selectedAnswers[q.id] === q.correctIndex ? 1 : 0);
  }, 0);

  return (
    <aside
      aria-label="Study Companion"
      className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col h-full max-h-[calc(100vh-8.5rem)]"
    >
      {/* Header & Segmented Tabs */}
      <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-lg font-semibold text-black dark:text-white">
            Study Companion
          </h2>
          <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
            TJR SEMINAR DESK
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Study tools"
          className="grid grid-cols-5 gap-1 p-1 bg-neutral-200/70 dark:bg-neutral-900 rounded-md"
        >
          {(
            [
              { id: "tutor", label: "Tutor" },
              { id: "summary", label: "Summary" },
              { id: "irac", label: "IRAC" },
              { id: "quiz", label: "Quiz" },
              { id: "notes", label: `Notes (${notes.length})` },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`px-1.5 py-2 text-[11px] sm:text-xs font-medium rounded-sm transition-colors whitespace-nowrap truncate cursor-pointer ${
                  active
                    ? "bg-black text-white dark:bg-white dark:text-black font-semibold"
                    : "text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: SOCRATIC TUTOR */}
        {activeTab === "tutor" && (
          <div className="flex flex-col h-full justify-between gap-4">
            <div className="space-y-4">
              {pendingExplain && (
                <div className="bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-black dark:text-white font-semibold">
                      Passage Explanation
                    </span>
                    <button
                      type="button"
                      onClick={onClearExplain}
                      className="text-xs text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>

                  <p className="font-prose text-xs italic text-neutral-600 dark:text-neutral-400 line-clamp-3 border-b border-neutral-200 dark:border-neutral-800 pb-2">
                    “{pendingExplain.selection}”
                  </p>

                  {pendingExplain.loading && (
                    <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 py-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Analyzing passage in doctrinal context...</span>
                    </div>
                  )}

                  {pendingExplain.error && (
                    <div className="flex flex-col gap-2 text-xs text-black dark:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-2.5 rounded-sm">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{pendingExplain.error}</span>
                      </div>
                    </div>
                  )}

                  {pendingExplain.result && (
                    <div className="space-y-3 text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                      <p>{pendingExplain.result.explanation}</p>
                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <span className="font-semibold text-black dark:text-white">
                          Doctrinal Significance:{" "}
                        </span>
                        <span>{pendingExplain.result.doctrinalSignificance}</span>
                      </div>
                      {pendingExplain.result.keyTerms.length > 0 && (
                        <dl className="space-y-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                          {pendingExplain.result.keyTerms.map((item) => (
                            <div key={item.term}>
                              <dt className="font-semibold text-black dark:text-white inline">
                                {item.term}:{" "}
                              </dt>
                              <dd className="inline text-neutral-600 dark:text-neutral-400">
                                {item.definition}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                        {onSaveFlashcard && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSaveQuickFlashcard(
                                `explain-${pendingExplain.selection.slice(0, 32)}`,
                                pendingExplain.selection.slice(0, 140),
                                pendingExplain.result?.explanation ?? "",
                                pendingExplain.result?.doctrinalSignificance
                              )
                            }
                            disabled={Boolean(
                              savedFlashcardKeys[`explain-${pendingExplain.selection.slice(0, 32)}`]
                            )}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white hover:underline cursor-pointer disabled:opacity-60"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>
                              {savedFlashcardKeys[`explain-${pendingExplain.selection.slice(0, 32)}`]
                                ? "Flashcard Saved"
                                : "Save as Flashcard"}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onAddNote(
                              pendingExplain.selection,
                              pendingExplain.result?.explanation ?? "",
                              pendingExplain.result?.doctrinalSignificance
                            );
                            setSavedExplainNotice(true);
                            setTimeout(() => setSavedExplainNotice(false), 2000);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white hover:underline cursor-pointer ml-auto"
                        >
                          {savedExplainNotice ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Saved to Margin Notes</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              <span>Save to Margin Notes</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {messages.length === 0 && (
                <div className="space-y-3">
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    Ask a doctrinal question about{" "}
                    <span className="font-medium text-black dark:text-white">
                      {article.title}
                    </span>
                    , or highlight any sentence in the essay to request an explanation.
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendChatMessage(prompt)}
                        className="text-left px-3 py-2 text-xs font-medium bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 hover:border-black dark:hover:border-white rounded-md text-neutral-900 dark:text-neutral-100 transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.length > 0 && (
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-md p-3 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === "user"
                          ? "bg-black text-white dark:bg-white dark:text-black ml-6"
                          : "bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 mr-2"
                      }`}
                    >
                      <p className="text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                        {msg.role === "user" ? "Student" : "TJR Tutor"}
                      </p>
                      {Array.isArray(msg.images) && msg.images.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {msg.images.map((img) => (
                            <img
                              key={img.id}
                              src={img.dataUrl}
                              alt={img.name}
                              className="max-h-32 max-w-[160px] rounded-sm border border-neutral-300 dark:border-neutral-700 object-cover bg-white"
                            />
                          ))}
                        </div>
                      )}
                      {msg.content || (
                        msg.role === "assistant" ? (
                          <span className="inline-flex items-center gap-1.5 text-neutral-400">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Reviewing text...
                          </span>
                        ) : (
                          <span className="italic opacity-80">
                            Uploaded picture(s)
                          </span>
                        )
                      )}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 text-xs text-black dark:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-3 rounded-md"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{chatError}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: AI LEGAL SUMMARY */}
        {activeTab === "summary" && (
          <div className="space-y-4">
            {!summaryResult && !summaryLoading && (
              <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-5 text-center space-y-3">
                <Scale className="w-6 h-6 mx-auto text-black dark:text-white" />
                <h3 className="font-display text-base font-semibold text-black dark:text-white">
                  AI Plain-English Summary
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Condense this reading into an easy-to-understand overview highlighting key points
                  and competing legal arguments.
                </p>
                <button
                  type="button"
                  onClick={() => void handleGenerateSummary()}
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 rounded-md cursor-pointer"
                >
                  Summarize This Essay
                </button>
              </div>
            )}

            {summaryLoading && (
              <div className="py-12 flex flex-col items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-black dark:text-white" />
                <span>Summarizing key points &amp; legal arguments...</span>
              </div>
            )}

            {summaryError && (
              <div
                role="alert"
                className="flex flex-col gap-2 text-xs text-black dark:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-3 rounded-md"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{summaryError}</span>
                </div>
              </div>
            )}

            {summaryResult && !summaryLoading && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGenerateSummary()}
                    className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Summary</span>
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onAddNote(
                          article.title.slice(0, 500),
                          summaryResult.plainSummary.slice(0, 3900),
                          summaryResult.bottomLineTakeaway?.slice(0, 3900),
                          article.id
                        );
                        setSummarySavedToast(true);
                        setTimeout(() => setSummarySavedToast(false), 5000);
                      }}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-all active:scale-[0.98] ${
                        summarySavedToast
                          ? "px-3 py-1.5 rounded-full bg-emerald-600 text-white shadow-xs"
                          : "px-3 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black hover:opacity-90"
                      }`}
                    >
                      {summarySavedToast ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Saved to Margin Notes</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>Save Summary Note</span>
                        </>
                      )}
                    </button>
                    {summarySavedToast && (
                      <button
                        type="button"
                        onClick={() => onChangeTab("notes")}
                        className="text-xs font-semibold underline text-emerald-600 dark:text-emerald-400 cursor-pointer animate-pulse"
                      >
                        View Note →
                      </button>
                    )}
                  </div>
                </div>

                {summarySavedToast && (
                  <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>
                        <strong>Summary Note Saved!</strong> It is now recorded in your Margin Notes.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeTab("notes")}
                      className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer text-[11px] whitespace-nowrap shrink-0"
                    >
                      Open Notes Tab →
                    </button>
                  </div>
                )}

                <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3.5 space-y-1">
                  <h4 className="text-[11px] font-mono uppercase tracking-wider text-black dark:text-white font-semibold">
                    Overview
                  </h4>
                  <p className="text-xs sm:text-[13px] leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {summaryResult.plainSummary}
                  </p>
                </div>

                <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3.5 space-y-2">
                  <h4 className="text-[11px] font-mono uppercase tracking-wider text-black dark:text-white font-semibold">
                    Key Points
                  </h4>
                  <ul className="space-y-2">
                    {summaryResult.keyPoints.map((kp, idx) => (
                      <li
                        key={idx}
                        className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300 flex items-start justify-between gap-2 pb-2 border-b border-neutral-100 dark:border-neutral-900 last:border-b-0 last:pb-0"
                      >
                        <span>• {kp}</span>
                        {onSaveFlashcard && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSaveQuickFlashcard(
                                `sum-kp-${idx}`,
                                `${article.title.slice(0, 60)} · Key Point ${idx + 1}`,
                                kp
                              )
                            }
                            disabled={Boolean(savedFlashcardKeys[`sum-kp-${idx}`])}
                            className="shrink-0 text-[10px] font-mono underline text-black dark:text-white cursor-pointer disabled:opacity-50"
                          >
                            {savedFlashcardKeys[`sum-kp-${idx}`] ? "Saved" : "+Card"}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {summaryResult.legalArguments.length > 0 && (
                  <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3.5 space-y-2">
                    <h4 className="text-[11px] font-mono uppercase tracking-wider text-black dark:text-white font-semibold">
                      Legal Arguments
                    </h4>
                    <div className="space-y-2.5">
                      {summaryResult.legalArguments.map((arg, idx) => (
                        <div key={idx} className="text-xs leading-relaxed">
                          <span className="font-semibold text-black dark:text-white">
                            {arg.sideOrTheme}:{" "}
                          </span>
                          <span className="text-neutral-700 dark:text-neutral-300">
                            {arg.argument}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-black text-white dark:bg-white dark:text-black rounded-md p-3.5 space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                    Bottom-Line Takeaway
                  </p>
                  <p className="text-xs font-medium leading-relaxed">
                    {summaryResult.bottomLineTakeaway}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: IRAC CASE BRIEF */}
        {activeTab === "irac" && (
          <div className="space-y-4">
            {!irac && !iracLoading && (
              <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-5 text-center space-y-3">
                <h3 className="font-display text-base font-semibold text-black dark:text-white">
                  Structured IRAC Case Brief
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Synthesize Issue, Rule, Application, and Conclusion directly from this
                  reading for seminar preparation.
                </p>
                <button
                  type="button"
                  onClick={() => void handleGenerateIrac()}
                  className="px-4 py-2 text-xs font-medium text-white bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 rounded-md cursor-pointer"
                >
                  Generate IRAC Brief
                </button>
              </div>
            )}

            {iracLoading && (
              <div className="py-12 flex flex-col items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-black dark:text-white" />
                <span>Drafting structured IRAC brief...</span>
              </div>
            )}

            {iracError && (
              <div
                role="alert"
                className="flex flex-col gap-2 text-xs text-black dark:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-3 rounded-md"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{iracError}</span>
                </div>
              </div>
            )}

            {irac && !iracLoading && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGenerateIrac()}
                    className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Regenerate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyIrac()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white hover:underline cursor-pointer"
                  >
                    {copiedIrac ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Markdown</span>
                      </>
                    )}
                  </button>
                </div>

                {(
                  [
                    { label: "Issue", value: irac.issue },
                    { label: "Rule", value: irac.rule },
                    { label: "Application", value: irac.application },
                    { label: "Conclusion", value: irac.conclusion },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.label}
                    className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3.5"
                  >
                    <h4 className="text-[11px] font-mono uppercase tracking-wider text-black dark:text-white font-semibold mb-1">
                      {item.label}
                    </h4>
                    <p className="text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                      {item.value}
                    </p>
                  </div>
                ))}

                {irac.keyPrecedents.length > 0 && (
                  <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3.5">
                    <h4 className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                      Key Authorities Cited
                    </h4>
                    <ul className="space-y-1 text-xs text-neutral-700 dark:text-neutral-300 list-disc pl-4">
                      {irac.keyPrecedents.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SEMINAR COMPREHENSION QUIZ */}
        {activeTab === "quiz" && (
          <div className="space-y-4">
            {questions.length === 0 && !quizLoading && (
              <div className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-5 text-center space-y-3">
                <h3 className="font-display text-base font-semibold text-black dark:text-white">
                  Seminar Comprehension Check
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Test your grasp of the holdings, doctrinal distinctions, and arguments in
                  this reading with 4 targeted questions.
                </p>
                <button
                  type="button"
                  onClick={() => void handleGenerateQuiz()}
                  className="px-4 py-2 text-xs font-medium text-white bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 rounded-md cursor-pointer"
                >
                  Generate Seminar Questions
                </button>
              </div>
            )}

            {quizLoading && (
              <div className="py-12 flex flex-col items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-black dark:text-white" />
                <span>Preparing seminar questions...</span>
              </div>
            )}

            {quizError && (
              <div
                role="alert"
                className="flex flex-col gap-2 text-xs text-black dark:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 p-3 rounded-md"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{quizError}</span>
                </div>
              </div>
            )}

            {questions.length > 0 && !quizLoading && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                    Score: {correctCount} / {questions.length} ({answeredCount} answered)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleGenerateQuiz()}
                    className="inline-flex items-center gap-1 text-black dark:text-white font-medium hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>New Set</span>
                  </button>
                </div>

                {questions.map((q, qIdx) => {
                  const chosen = selectedAnswers[q.id];
                  const isAnswered = chosen !== undefined;

                  return (
                    <div
                      key={q.id}
                      className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3.5 space-y-2.5"
                    >
                      <p className="text-xs font-semibold text-black dark:text-white leading-relaxed">
                        <span className="font-mono text-neutral-400 mr-1.5 tabular-nums">
                          Q{qIdx + 1}.
                        </span>
                        {q.prompt}
                      </p>

                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isCorrect = optIdx === q.correctIndex;
                          let style =
                            "border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900";

                          if (isAnswered) {
                            if (isCorrect) {
                              style =
                                "border-black dark:border-white bg-black text-white dark:bg-white dark:text-black font-medium";
                            } else if (isSelected) {
                              style =
                                "border-neutral-500 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 line-through";
                            }
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={isAnswered}
                              onClick={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className={`w-full text-left px-3 py-2 text-xs border rounded-sm transition-colors cursor-pointer disabled:cursor-default ${style}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {isAnswered && (
                        <p className="text-[11px] leading-relaxed text-neutral-600 dark:text-neutral-400 pt-1 border-t border-neutral-200 dark:border-neutral-800">
                          <span className="font-semibold text-black dark:text-white">
                            {chosen === q.correctIndex ? "Correct — " : "Review — "}
                          </span>
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MARGIN NOTES */}
        {activeTab === "notes" && (
          <div className="space-y-4">
            <form onSubmit={handleSaveManualNote} className="space-y-2.5">
              <label
                htmlFor="manual-margin-note"
                className="block text-xs font-medium text-neutral-800 dark:text-neutral-200"
              >
                Add a Reading Note
              </label>

              <textarea
                id="manual-margin-note"
                rows={3}
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Type a key takeaway, counterpoint, or reminder..."
                className="w-full px-3 py-2 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus-visible:outline-2 focus-visible:outline-black dark:focus-visible:outline-white"
              />

              <button
                type="submit"
                disabled={!newNoteText.trim()}
                className="w-full py-2 text-xs font-medium text-white bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 disabled:opacity-40 rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Margin Note</span>
              </button>
            </form>

            {notes.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center py-6 leading-relaxed">
                No margin notes saved for this reading yet. Select any sentence in the
                essay to highlight and annotate it.
              </p>
            ) : (
              <div className="space-y-2.5">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-400">
                      <span>{n.createdAt}</span>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteNote(n)}
                        aria-label="Delete note"
                        className="text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {n.excerpt && (
                      <p className="font-prose text-xs italic text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-900 px-2 py-1.5 rounded-sm">
                        “{n.excerpt}”
                      </p>
                    )}
                    <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      {n.note}
                    </p>
                    {n.aiSummary && (
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 pt-1 border-t border-neutral-200 dark:border-neutral-800">
                        {n.aiSummary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chat Input Footer (shown when Tutor tab is active) */}
      {activeTab === "tutor" && (
        <form
          onSubmit={handleChatSubmit}
          className="p-3 border-t border-neutral-200 dark:border-neutral-800 shrink-0 bg-white dark:bg-black rounded-b-lg space-y-2"
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleAttachImages(e.target.files);
              e.target.value = "";
            }}
          />

          {pendingImages.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pendingImages.map((img) => (
                <div
                  key={img.id}
                  className="relative w-12 h-12 rounded-sm overflow-hidden border border-neutral-300 dark:border-neutral-700"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPendingImages((prev) =>
                        prev.filter((item) => item.id !== img.id)
                      )
                    }
                    aria-label={`Remove ${img.name}`}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-neutral-800 bg-neutral-950 focus-within:border-neutral-500 p-1.5 flex items-center gap-1 transition-colors">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={isStreaming || pendingImages.length >= 4}
              aria-label="Attach picture"
              title="Attach picture"
              className="w-9 h-9 rounded-full border border-transparent hover:border-neutral-700 hover:bg-black text-neutral-300 hover:text-white inline-flex items-center justify-center cursor-pointer shrink-0 transition-all active:scale-95 disabled:opacity-40"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <label htmlFor="tutor-chat-input" className="sr-only">
              Ask the AI tutor a question
            </label>
            <input
              id="tutor-chat-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onPaste={handlePasteImage}
              placeholder="Ask or paste image..."
              disabled={isStreaming}
              className="flex-1 min-w-0 px-2 py-2 text-xs bg-transparent border-0 text-white placeholder:text-neutral-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isStreaming || (!chatInput.trim() && pendingImages.length === 0)}
              aria-label="Send question"
              title="Send"
              className="w-9 h-9 rounded-full bg-white hover:bg-neutral-200 text-black disabled:opacity-30 inline-flex items-center justify-center cursor-pointer shrink-0 transition-all active:scale-95"
            >
              {isStreaming ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </form>
      )}
      <ConfirmDeletionDialog
        open={Boolean(pendingDeleteNote)}
        title="Delete Margin Note?"
        itemLabel={pendingDeleteNote?.note}
        description="This reading note will be permanently removed from your account."
        confirmLabel="Delete Note"
        onCancel={() => setPendingDeleteNote(null)}
        onConfirm={() => {
          if (!pendingDeleteNote) return;
          onDeleteNote(pendingDeleteNote.id);
          setPendingDeleteNote(null);
        }}
      />
    </aside>
  );
}
