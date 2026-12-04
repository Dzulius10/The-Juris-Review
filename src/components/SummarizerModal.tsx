import { FormEvent, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Layers,
  Loader2,
  Scale,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  Flashcard,
  JournalArticle,
  LegalSummaryResult,
} from "../types/journal";
import { fetchWithNetworkRetry, formatClientAiError } from "../utils/aiFetch";

interface SummarizerModalProps {
  open: boolean;
  onClose: () => void;
  articles: JournalArticle[];
  initialText?: string;
  initialTitle?: string;
  onSaveFlashcard: (card: Flashcard) => Promise<void> | void;
}

export function SummarizerModal({
  open,
  onClose,
  articles,
  initialText = "",
  initialTitle = "",
  onSaveFlashcard,
}: SummarizerModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [text, setText] = useState(initialText);
  const [focus, setFocus] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LegalSummaryResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedCardIndexes, setSavedCardIndexes] = useState<Record<number, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleLoadArticle = (articleId: string) => {
    const found = articles.find((a) => a.id === articleId);
    if (!found) return;
    setTitle(found.title);
    const fullBody = [
      found.title,
      found.subtitle,
      found.abstract,
      ...found.sections.map((s) => `${s.heading}\n${s.paragraphs.join("\n\n")}`),
    ]
      .filter(Boolean)
      .join("\n\n");
    setText(fullBody.slice(0, 70000));
    setResult(null);
    setError(null);
  };

  const handleFileUpload = async (file: File) => {
    setError(null);
    if (file.size > 4 * 1024 * 1024) {
      setError("Please upload a text/document file under 4 MB.");
      return;
    }
    try {
      const content = await file.text();
      if (!content.trim()) {
        setError("That file appears to have no readable plain text. Paste the legal text directly instead.");
        return;
      }
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ""));
      }
      setText(content.slice(0, 70000));
      setResult(null);
    } catch {
      setError("Could not read that file. Paste the legal text directly below.");
    }
  };

  const handleSummarize = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (text.trim().length < 25) {
      setError("Paste at least a short paragraph of legal text to summarize.");
      return;
    }
    setLoading(true);
    setResult(null);
    setSavedCardIndexes({});
    try {
      const res = await fetchWithNetworkRetry("/api/ai/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "Legal Text Summary",
          text: text.trim(),
          focus: focus.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to summarize this legal text.");
      }
      setResult(data as LegalSummaryResult);
    } catch (err) {
      setError(
        formatClientAiError(err, "Unable to summarize right now.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopySummary = async () => {
    if (!result) return;
    const formatted = [
      title ? `# ${title}` : "# Legal Summary",
      result.plainSummary,
      "\nKey Points:",
      ...result.keyPoints.map((kp) => `- ${kp}`),
      "\nLegal Arguments:",
      ...result.legalArguments.map((arg) => `- ${arg.sideOrTheme}: ${arg.argument}`),
      `\nBottom Line: ${result.bottomLineTakeaway}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSavePointAsFlashcard = async (
    idx: number,
    term: string,
    definition: string
  ) => {
    const card: Flashcard = {
      id: `fc-${Date.now()}-${idx}`,
      term: term.slice(0, 220),
      definition: definition.slice(0, 3500),
      articleTitle: title.trim() || "Legal Text Summary",
      subject: "General Law",
      timesReviewed: 0,
      timesCorrect: 0,
      mastered: false,
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      updatedAtMs: Date.now(),
    };
    await onSaveFlashcard(card);
    setSavedCardIndexes((prev) => ({ ...prev, [idx]: true }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summarizer-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="summarizer-modal-title"
              className="font-display text-lg sm:text-xl font-semibold text-white inline-flex items-center gap-2"
            >
              <Scale className="w-5 h-5 shrink-0" />
              <span>AI Plain-English Summarizer</span>
            </h2>
            <p className="text-xs text-neutral-400">
              Turn long essays, contracts, policies, or court decisions into clear key takeaways.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summarizer"
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <form onSubmit={handleSummarize} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sum-title"
                  className="block text-xs font-medium text-neutral-300 mb-1"
                >
                  Case / Document Title (Optional)
                </label>
                <input
                  id="sum-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Marbury v. Madison or Companies Act s. 42"
                  className="w-full px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="sum-article-picker"
                  className="block text-xs font-medium text-neutral-300 mb-1"
                >
                  Or Load a TJR Reading
                </label>
                <select
                  id="sum-article-picker"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleLoadArticle(e.target.value);
                  }}
                  className="w-full px-3 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white focus:outline-none focus:border-white"
                >
                  <option value="">Choose an article...</option>
                  {articles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title.slice(0, 75)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="sum-text"
                  className="text-xs font-medium text-neutral-300"
                >
                  Paste Text or Document
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.csv,.json,.html"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-medium text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload .txt / .md</span>
                  </button>
                </div>
              </div>
              <textarea
                id="sum-text"
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste any essay, contract clause, policy document, statute, or court ruling here..."
                className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="text"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="Optional focus (e.g. 'everyday impact', 'cancellation fees', or 'remedies')"
                aria-label="Optional summarization focus"
                className="flex-1 px-3.5 min-h-[42px] text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
              />

              <button
                type="submit"
                disabled={loading || text.trim().length < 25}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{loading ? "Summarizing..." : "Summarize Text"}</span>
              </button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-neutral-700 bg-neutral-900 text-sm text-white flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-4 pt-3 border-t border-neutral-800">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-white inline-flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  <span>Plain-English Summary</span>
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="min-h-[36px] px-3 py-1 rounded-full border border-neutral-700 hover:border-white text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-black border border-neutral-800 text-sm sm:text-[15px] leading-relaxed text-neutral-100">
                {result.plainSummary}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                  Key Points
                </h4>
                <ul className="space-y-2">
                  {result.keyPoints.map((kp, idx) => (
                    <li
                      key={idx}
                      className="p-3.5 rounded-xl bg-neutral-900/70 border border-neutral-800 text-sm text-neutral-100 leading-relaxed flex items-start justify-between gap-3"
                    >
                      <span>{kp}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleSavePointAsFlashcard(
                            idx,
                            `${title || "Legal Rule"} · Point ${idx + 1}`,
                            kp
                          )
                        }
                        disabled={Boolean(savedCardIndexes[idx])}
                        title="Save this point as a flashcard"
                        className="shrink-0 px-2.5 py-1 rounded-full border border-neutral-700 hover:border-white text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {savedCardIndexes[idx] ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Layers className="w-3 h-3" />
                            <span>Flashcard</span>
                          </>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {result.legalArguments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                    Legal Arguments &amp; Analysis
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {result.legalArguments.map((arg, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-neutral-900/60 border border-neutral-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono uppercase tracking-wider font-semibold text-white">
                            {arg.sideOrTheme}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleSavePointAsFlashcard(
                                100 + idx,
                                `${arg.sideOrTheme}${title ? ` (${title})` : ""}`,
                                arg.argument
                              )
                            }
                            disabled={Boolean(savedCardIndexes[100 + idx])}
                            className="text-[11px] text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            {savedCardIndexes[100 + idx] ? "Saved" : "+ Card"}
                          </button>
                        </div>
                        <p className="text-sm text-neutral-300 leading-relaxed">
                          {arg.argument}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-white text-black space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-wider font-semibold text-neutral-700">
                  Bottom-Line Takeaway
                </p>
                <p className="text-sm font-medium leading-relaxed">
                  {result.bottomLineTakeaway}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
