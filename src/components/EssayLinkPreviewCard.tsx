import { ArrowUpRight, BookOpen, Clock, Quote, X } from "lucide-react";
import { DiscussionAttachmentEssayMeta, JournalArticle } from "../types/journal";

interface EssayLinkPreviewCardProps {
  meta?: DiscussionAttachmentEssayMeta;
  article?: JournalArticle;
  quotedText?: string;
  compact?: boolean;
  isOwnBubble?: boolean;
  onOpenArticle: (articleId: string, quoteSnippet?: string) => void;
  onDismiss?: () => void;
}

export function EssayLinkPreviewCard({
  meta,
  article,
  quotedText,
  compact = false,
  isOwnBubble = false,
  onOpenArticle,
  onDismiss,
}: EssayLinkPreviewCardProps) {
  const articleId = meta?.articleId || article?.id;
  if (!articleId) return null;

  const title = meta?.title || article?.title || "The Juris Review Essay";
  const author = meta?.author || article?.author || "TJR Editorial";
  const subject = meta?.subject || article?.column || article?.subject || "Legal Essay";
  const readTimeMinutes = meta?.readTimeMinutes || article?.readTimeMinutes || 5;
  const abstract = meta?.abstract || article?.abstract || article?.subtitle || "";
  const activeQuote = quotedText ?? meta?.quotedText;
  const isQuoteCard = Boolean(activeQuote);

  return (
    <div
      className={`rounded-xl border transition-colors text-left overflow-hidden ${
        compact
          ? "bg-neutral-900/95 border-neutral-700"
          : isOwnBubble
            ? "bg-black/45 border-white/20 hover:border-white/45"
            : "bg-black/60 border-neutral-700/80 hover:border-white/45"
      } ${compact ? "p-2.5" : "p-3"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-black text-[10px] font-mono uppercase tracking-wider font-semibold shrink-0">
            {isQuoteCard ? (
              <Quote className="w-2.5 h-2.5" />
            ) : (
              <BookOpen className="w-2.5 h-2.5" />
            )}
            <span>{isQuoteCard ? "Quoted Passage" : subject}</span>
          </span>
          {!isQuoteCard && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-neutral-400 tabular-nums shrink-0">
              <Clock className="w-2.5 h-2.5" />
              <span>{readTimeMinutes} min read</span>
            </span>
          )}
          {isQuoteCard && (
            <span className="text-[10px] font-mono text-neutral-400 truncate">
              {subject}
            </span>
          )}
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Remove essay preview"
            className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className={compact ? "mt-1.5 space-y-1" : "mt-2 space-y-1.5"}>
        <h4 className="font-display text-sm font-semibold text-white leading-snug line-clamp-2">
          {title}
        </h4>

        <p className="text-[11px] font-mono text-neutral-400 truncate">
          By {author}
          {isQuoteCard ? ` · ${readTimeMinutes} min read` : ""}
        </p>

        {activeQuote ? (
          <blockquote className="mt-1.5 pl-2.5 border-l-2 border-white/75 text-xs font-prose italic text-neutral-200 leading-relaxed line-clamp-4">
            “{activeQuote}”
          </blockquote>
        ) : abstract ? (
          <p className="text-xs text-neutral-300 leading-relaxed line-clamp-2">
            {abstract}
          </p>
        ) : null}
      </div>

      {!compact && (
        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
            The Juris Review
          </span>
          <button
            type="button"
            onClick={() => onOpenArticle(articleId, activeQuote)}
            className="min-h-[30px] px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 active:scale-[0.97] inline-flex items-center gap-1 cursor-pointer transition-all"
          >
            <span>{isQuoteCard ? "Jump to Passage" : "Read Essay"}</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
