import { ChangeEvent, FormEvent, useState } from "react";
import { Upload, X } from "lucide-react";

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (data: {
    title: string;
    citation: string;
    author: string;
    rawText: string;
  }) => void;
}

const SAMPLE_EXCERPT = `I. Facts and Procedural Posture

In Hadley v. Baxendale, 9 Exch. 341 (1854), the plaintiffs operated a steam flour mill in Gloucester. When the crankshaft of their steam engine fractured, the mill ceased operations. The plaintiffs engaged the defendants, common carriers operating under the name Pickford & Co., to transport the broken shaft to engineers in Greenwich as a pattern for a replacement.

The plaintiffs' servant informed the carrier's clerk that the mill was stopped and that the shaft must be delivered immediately, though the plaintiffs did not explicitly communicate that the mill had no spare shaft and would remain completely idle during any delay. Due to neglect by the carrier, delivery was delayed for several days, causing the plaintiffs to lose profits from milling operations.

II. Holding and Rule of Consequential Damages

Baron Alderson articulated the governing common-law rule of foreseeability in contract damages: where two parties make a contract which one of them breaks, the damages which the other party ought to receive should be either (1) such as may fairly and reasonably be considered arising naturally, according to the usual course of things, from the breach itself, or (2) such as may reasonably be supposed to have been in the contemplation of both parties at the time they made the contract as the probable result of its breach.`;

export function ImportModal({ isOpen, onClose, onImport }: ImportModalProps) {
  const [title, setTitle] = useState("");
  const [citation, setCitation] = useState("");
  const [author, setAuthor] = useState("");
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(txt|md)$/i, ""));
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
        setError(null);
      }
    };
    reader.readAsText(file);
  };

  const handleLoadSample = () => {
    setTitle("Hadley v. Baxendale — Consequential Damages Excerpt");
    setCitation("9 Exch. 341, 156 Eng. Rep. 145 (1854)");
    setAuthor("Court of Exchequer (Alderson, B.)");
    setRawText(SAMPLE_EXCERPT);
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!rawText.trim()) {
      setError("Please paste case text, statutory language, or upload a .txt/.md file.");
      return;
    }
    onImport({
      title: title.trim() || "Imported Legal Reading",
      citation: citation.trim() || "Student Course Packet",
      author: author.trim() || "Student Reader",
      rawText,
    });
    setTitle("");
    setCitation("");
    setAuthor("");
    setRawText("");
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="import-modal-title"
              className="font-display text-xl font-semibold text-black dark:text-white"
            >
              Add Case, Statute, or Lecture Note
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Turn your own study material into an interactive Juris Review reading with AI tools.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="p-2 text-neutral-500 hover:text-black dark:hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-700 dark:text-neutral-300 space-y-1">
            <p className="font-semibold text-black dark:text-white">
              What is this for?
            </p>
            <p className="leading-relaxed">
              Paste any court judgment, statute excerpt, or class handout (or upload a{" "}
              <span className="font-mono">.txt/.md</span> file). It saves to{" "}
              <span className="font-semibold text-black dark:text-white">My Readings</span>{" "}
              so you can highlight passages for AI explanations, generate an IRAC brief,
              practice quizzes, and print with a TJR watermark.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="import-title"
                className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
              >
                Reading Title
              </label>
              <input
                id="import-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Palsgraf v. Long Island R.R."
                className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus-visible:outline-2 focus-visible:outline-black dark:focus-visible:outline-white"
              />
            </div>
            <div>
              <label
                htmlFor="import-citation"
                className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
              >
                Citation / Course
              </label>
              <input
                id="import-citation"
                type="text"
                value={citation}
                onChange={(e) => setCitation(e.target.value)}
                placeholder="e.g. 248 N.Y. 339 (1928)"
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus-visible:outline-2 focus-visible:outline-black dark:focus-visible:outline-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="import-author"
                className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
              >
                Court / Author
              </label>
              <input
                id="import-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Cardozo, C.J."
                className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus-visible:outline-2 focus-visible:outline-black dark:focus-visible:outline-white"
              />
            </div>

            <div className="flex items-end gap-2 pt-5">
              <label className="px-3 py-2 text-xs font-medium border border-neutral-300 dark:border-neutral-700 rounded-md text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .txt / .md</span>
                <input
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={handleLoadSample}
                className="px-3 py-2 text-xs font-medium text-black dark:text-white underline hover:opacity-75 cursor-pointer"
              >
                Load Sample Case
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="import-body"
              className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
            >
              Reading Text
            </label>
            <textarea
              id="import-body"
              rows={8}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste the case opinion, statutory text, or essay paragraphs here..."
              className="w-full px-3 py-2.5 text-sm font-prose leading-relaxed bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus-visible:outline-2 focus-visible:outline-black dark:focus-visible:outline-white"
            />
          </div>

          {error && (
            <p className="text-xs text-black dark:text-white font-medium underline" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 rounded-md cursor-pointer"
            >
              Open in Reader
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
