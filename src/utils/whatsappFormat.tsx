import React from "react";

interface WhatsAppFormattedTextProps {
  text: string;
  highlightQuery?: string;
  onOpenEssayLink?: (articleId: string, quotedText?: string) => void;
  onMentionClick?: (handle: string) => void;
}

function renderSearchHighlightedPlain(
  text: string,
  highlightQuery?: string
): React.ReactNode {
  const q = (highlightQuery ?? "").trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let idx = lowerText.indexOf(lowerQ, cursor);
  let keyIdx = 0;
  while (idx !== -1) {
    if (idx > cursor) {
      parts.push(text.slice(cursor, idx));
    }
    parts.push(
      <mark
        key={`hl-${keyIdx++}`}
        className="bg-white text-black px-0.5 rounded-xs font-semibold"
      >
        {text.slice(idx, idx + q.length)}
      </mark>
    );
    cursor = idx + q.length;
    idx = lowerText.indexOf(lowerQ, cursor);
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts.length > 0 ? parts : text;
}

function parseEssayHashUrl(rawUrl: string): { articleId: string; quote?: string } | null {
  try {
    const urlObj = new URL(rawUrl, typeof window !== "undefined" ? window.location.origin : "https://jurisreview.local");
    const essayId = urlObj.searchParams.get("essay");
    if (essayId) {
      const q = urlObj.searchParams.get("quote") ?? undefined;
      return { articleId: essayId, quote: q };
    }
    if (urlObj.hash.includes("essay=")) {
      const hashParams = new URLSearchParams(urlObj.hash.replace(/^#/, ""));
      const hashEssay = hashParams.get("essay");
      if (hashEssay) {
        return {
          articleId: hashEssay,
          quote: hashParams.get("quote") ?? undefined,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function tokenizeInline(
  line: string,
  options: {
    highlightQuery?: string;
    onOpenEssayLink?: (articleId: string, quotedText?: string) => void;
    onMentionClick?: (handle: string) => void;
  },
  keyPrefix: string
): React.ReactNode[] {
  // Ordered regex for inline WhatsApp formatting, URLs, and @mentions
  const tokenRegex =
    /(https?:\/\/[^\s<>()]+)|(`[^`\n]+`)|(\*[^*\n]+\*)|(_[^_\n]+_)|(~[^~\n]+~)|(@[a-zA-Z0-9_.-]{2,32})/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-t-${k++}`}>
          {renderSearchHighlightedPlain(
            line.slice(lastIndex, match.index),
            options.highlightQuery
          )}
        </React.Fragment>
      );
    }
    const token = match[0];

    if (match[1]) {
      // URL token
      const cleanUrl = token.replace(/[),.!?;:]+$/, "");
      const trailingPunct = token.slice(cleanUrl.length);
      const essayTarget = parseEssayHashUrl(cleanUrl);
      if (essayTarget && options.onOpenEssayLink) {
        nodes.push(
          <button
            key={`${keyPrefix}-u-${k++}`}
            type="button"
            onClick={() =>
              options.onOpenEssayLink?.(essayTarget.articleId, essayTarget.quote)
            }
            className="underline decoration-dotted underline-offset-2 font-medium hover:opacity-80 cursor-pointer text-left break-all"
          >
            {cleanUrl}
          </button>
        );
      } else {
        nodes.push(
          <a
            key={`${keyPrefix}-a-${k++}`}
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-dotted underline-offset-2 hover:opacity-80 break-all"
          >
            {cleanUrl}
          </a>
        );
      }
      if (trailingPunct) {
        nodes.push(trailingPunct);
      }
    } else if (match[2]) {
      // `monospace`
      nodes.push(
        <code
          key={`${keyPrefix}-c-${k++}`}
          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-black/25 border border-white/15"
        >
          {renderSearchHighlightedPlain(token.slice(1, -1), options.highlightQuery)}
        </code>
      );
    } else if (match[3]) {
      // *bold*
      nodes.push(
        <strong key={`${keyPrefix}-b-${k++}`} className="font-semibold">
          {renderSearchHighlightedPlain(token.slice(1, -1), options.highlightQuery)}
        </strong>
      );
    } else if (match[4]) {
      // _italic_
      nodes.push(
        <em key={`${keyPrefix}-i-${k++}`} className="italic">
          {renderSearchHighlightedPlain(token.slice(1, -1), options.highlightQuery)}
        </em>
      );
    } else if (match[5]) {
      // ~strikethrough~
      nodes.push(
        <del key={`${keyPrefix}-s-${k++}`} className="line-through opacity-75">
          {renderSearchHighlightedPlain(token.slice(1, -1), options.highlightQuery)}
        </del>
      );
    } else if (match[6]) {
      // @mention
      const handle = token.slice(1);
      nodes.push(
        <button
          key={`${keyPrefix}-m-${k++}`}
          type="button"
          onClick={() => options.onMentionClick?.(handle)}
          className="font-semibold text-white bg-white/10 hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors"
        >
          {token}
        </button>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(
      <React.Fragment key={`${keyPrefix}-end-${k++}`}>
        {renderSearchHighlightedPlain(line.slice(lastIndex), options.highlightQuery)}
      </React.Fragment>
    );
  }

  return nodes;
}

export const WhatsAppFormattedText: React.FC<WhatsAppFormattedTextProps> = ({
  text,
  highlightQuery,
  onOpenEssayLink,
  onMentionClick,
}) => {
  const rawLines = text.split(/\r?\n/);

  return (
    <div className="space-y-1">
      {rawLines.map((line, lineIdx) => {
        const isQuote = line.startsWith("> ") || line === ">";
        const content = isQuote ? line.slice(1).trimStart() : line;
        const inlineNodes = tokenizeInline(
          content,
          { highlightQuery, onOpenEssayLink, onMentionClick },
          `ln-${lineIdx}`
        );

        if (isQuote) {
          return (
            <blockquote
              key={`q-${lineIdx}`}
              className="pl-2.5 border-l-2 border-neutral-400/70 text-neutral-300 italic text-[13px] leading-relaxed"
            >
              {inlineNodes.length > 0 ? inlineNodes : "\u00A0"}
            </blockquote>
          );
        }

        if (!line.trim()) {
          return <div key={`sp-${lineIdx}`} className="h-1" aria-hidden="true" />;
        }

        return (
          <p key={`p-${lineIdx}`} className="leading-relaxed">
            {inlineNodes}
          </p>
        );
      })}
    </div>
  );
};
