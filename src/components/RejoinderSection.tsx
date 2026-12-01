import React, { useEffect, useState } from "react";
import { BookOpen, FilePlus2, Link2, Trash2 } from "lucide-react";
import { DiscussionReplyStance, JournalArticle } from "../types/journal";

interface RejoinderEntry {
  id: string;
  authorName: string;
  title: string;
  body: string;
  stance?: DiscussionReplyStance;
  linkedArticleId?: string;
  createdAtLabel: string;
}

const STANCE_OPTIONS: Array<{ id: DiscussionReplyStance; label: string }> = [
  { id: "perspective", label: "Perspective" },
  { id: "counterpoint", label: "Counterpoint" },
  { id: "question", label: "Question" },
];

function getStanceLabel(stance?: DiscussionReplyStance): string | null {
  if (!stance) return null;
  return STANCE_OPTIONS.find((s) => s.id === stance)?.label ?? null;
}

interface RejoinderSectionProps {
  articleId: string;
  allArticles: JournalArticle[];
  onOpenArticle?: (articleId: string) => void;
}

const STORAGE_PREFIX = "tjr_rejoinders_v1_";

export const RejoinderSection: React.FC<RejoinderSectionProps> = ({
  articleId,
  allArticles,
  onOpenArticle,
}) => {
  const [rejoinders, setRejoinders] = useState<RejoinderEntry[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [body, setBody] = useState("");
  const [stance, setStance] = useState<DiscussionReplyStance | undefined>(undefined);
  const [linkedArticleId, setLinkedArticleId] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${articleId}`);
      if (!raw) {
        setRejoinders([]);
        return;
      }
      const parsed = JSON.parse(raw);
      setRejoinders(Array.isArray(parsed) ? parsed : []);
    } catch {
      setRejoinders([]);
    }
  }, [articleId]);

  const persist = (next: RejoinderEntry[]) => {
    setRejoinders(next);
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${articleId}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim() && !linkedArticleId) return;
    const entry: RejoinderEntry = {
      id: `rej-${Date.now()}`,
      title: title.trim() || "Reader Rejoinder",
      authorName: authorName.trim() || "Subscriber Counsel",
      body: body.trim(),
      ...(stance ? { stance } : {}),
      ...(linkedArticleId ? { linkedArticleId } : {}),
      createdAtLabel: new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    };
    persist([entry, ...rejoinders]);
    setTitle("");
    setAuthorName("");
    setBody("");
    setStance(undefined);
    setLinkedArticleId("");
    setComposerOpen(false);
  };

  const linkableArticles = allArticles.filter((a) => a.id !== articleId);

  return (
    <section
      aria-label="Response and rejoinder essays"
      className="mt-8 p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-4 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Scholarly Exchange
          </p>
          <h3 className="font-display text-lg font-semibold text-black dark:text-white mt-0.5">
            Response &amp; Rejoinder Essays
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setComposerOpen((v) => !v)}
          className="min-h-[36px] px-3.5 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 hover:border-black dark:hover:border-white text-xs font-semibold text-black dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span>{composerOpen ? "Cancel" : "Write / Link Rejoinder"}</span>
        </button>
      </div>

      {composerOpen && (
        <form
          onSubmit={handleAdd}
          className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black space-y-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mr-1">
              Stance:
            </span>
            {STANCE_OPTIONS.map((opt) => {
              const active = stance === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStance((prev) => (prev === opt.id ? undefined : opt.id))}
                  aria-pressed={active}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${
                    active
                      ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white font-semibold"
                      : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-black dark:hover:border-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rejoinder title (e.g., Dissenting Note on Jurisdiction)"
              className="px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
            />
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Author / contributor name"
              className="px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
            />
          </div>
          {linkableArticles.length > 0 && (
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-1">
                Link Existing Journal Essay (Optional)
              </label>
              <select
                value={linkedArticleId}
                onChange={(e) => setLinkedArticleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-black dark:text-white focus:outline-none"
              >
                <option value="">None (original note only)</option>
                {linkableArticles.slice(0, 40).map((art) => (
                  <option key={art.id} value={art.id}>
                    {art.title} — {art.author}
                  </option>
                ))}
              </select>
            </div>
          )}
          <textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a brief rejoinder argument, doctrinal critique, or response…"
            className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white resize-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[36px] px-4 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 cursor-pointer"
            >
              Publish Rejoinder
            </button>
          </div>
        </form>
      )}

      {rejoinders.length === 0 ? (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          No rejoinders linked yet. Contribute a reply note or cross-reference another essay in the review.
        </p>
      ) : (
        <div className="space-y-3">
          {rejoinders.map((item) => {
            const linked = item.linkedArticleId
              ? allArticles.find((a) => a.id === item.linkedArticleId)
              : undefined;
            const stanceLabel = getStanceLabel(item.stance);
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display text-sm font-semibold text-black dark:text-white">
                        {item.title}
                      </h4>
                      {stanceLabel && (
                        <span className="px-2 py-0.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-[10px] font-mono uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                          {stanceLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {item.authorName} · {item.createdAtLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      persist(rejoinders.filter((r) => r.id !== item.id))
                    }
                    aria-label="Remove rejoinder"
                    className="p-1 text-neutral-400 hover:text-red-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {item.body && (
                  <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-wrap">
                    {item.body}
                  </p>
                )}
                {linked && (
                  <button
                    type="button"
                    onClick={() => onOpenArticle?.(linked.id)}
                    className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white underline underline-offset-4 hover:opacity-80 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Read Linked Essay: {linked.title}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

