import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Quote, X } from "lucide-react";
import { JournalArticle } from "../types/journal";

interface QuoteCardModalProps {
  open: boolean;
  quoteText: string;
  article: JournalArticle;
  onClose: () => void;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export const QuoteCardModal: React.FC<QuoteCardModalProps> = ({
  open,
  quoteText,
  article,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !quoteText.trim()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = 1080;
    const height = 1080;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Dark monochrome editorial card
    ctx.fillStyle = "#080808";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "#262626";
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, width - 96, height - 96);

    // Top masthead
    ctx.fillStyle = "#A3A3A3";
    ctx.font = "600 22px monospace";
    ctx.fillText("THE JURIS REVIEW · EDITORIAL EXCERPT", 96, 128);

    ctx.strokeStyle = "#262626";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, 158);
    ctx.lineTo(width - 96, 158);
    ctx.stroke();

    // Big opening quote mark
    ctx.fillStyle = "#525252";
    ctx.font = "700 96px Georgia, serif";
    ctx.fillText("“", 90, 265);

    // Quote text
    const trimmedQuote =
      quoteText.trim().length > 420
        ? `${quoteText.trim().slice(0, 417)}…`
        : quoteText.trim();
    ctx.fillStyle = "#FFFFFF";
    const fontSize = trimmedQuote.length > 260 ? 34 : trimmedQuote.length > 150 ? 40 : 48;
    ctx.font = `400 ${fontSize}px Georgia, serif`;
    const lines = wrapCanvasLines(ctx, trimmedQuote, width - 192).slice(0, 11);
    const lineHeight = Math.round(fontSize * 1.42);
    let y = 305;
    for (const line of lines) {
      ctx.fillText(line, 96, y);
      y += lineHeight;
    }

    // Bottom divider & essay metadata
    ctx.strokeStyle = "#262626";
    ctx.beginPath();
    ctx.moveTo(96, height - 230);
    ctx.lineTo(width - 96, height - 230);
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 28px Georgia, serif";
    const titleLines = wrapCanvasLines(ctx, article.title, width - 192).slice(0, 2);
    let metaY = height - 180;
    for (const tl of titleLines) {
      ctx.fillText(tl, 96, metaY);
      metaY += 36;
    }

    ctx.fillStyle = "#A3A3A3";
    ctx.font = "500 22px monospace";
    ctx.fillText(
      `${article.author} · ${article.citation || article.subject}`,
      96,
      height - 92
    );

    try {
      setDataUrl(canvas.toDataURL("image/png"));
    } catch {
      setDataUrl("");
    }
  }, [open, quoteText, article]);

  if (!open) return null;

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${article.id}-quote.png`;
    a.click();
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(
        `“${quoteText.trim()}”\n— ${article.title}, ${article.author} (${article.citation})`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create quote image"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Quote className="w-4 h-4 text-white" />
            <h3 className="font-display text-base font-semibold">
              Editorial Quote Card
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quote card modal"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <canvas ref={canvasRef} className="hidden" />
          {dataUrl && (
            <div className="rounded-xl overflow-hidden border border-neutral-800 bg-black">
              <img
                src={dataUrl}
                alt="Editorial Quote Card Preview"
                className="w-full h-auto block"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="min-h-[38px] px-4 py-2 rounded-full border border-neutral-700 text-neutral-200 hover:border-white hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied Citation" : "Copy Quote"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!dataUrl}
              className="min-h-[38px] px-4 py-2 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
