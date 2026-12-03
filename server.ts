import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = "gemini-4-hydrogen";
const FAST_MODEL_NAME = "gemini-3.1-flash-lite";
const FALLBACK_MODEL_NAME = "gemini-4-hydrogen";
const LIVE_VOICE_MODEL = "gemini-3.8-live";
const ALLOWED_CHAT_MODELS = new Set([
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
]);

const DISCUSSION_UPLOADS_DIR = path.resolve(__dirname, "uploads/discussions");
const EDITORIAL_UPLOADS_DIR = path.resolve(__dirname, "uploads/editorial");
const AI_GENERATED_DIR = path.resolve(__dirname, "uploads/ai-generated");
fs.mkdirSync(DISCUSSION_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(EDITORIAL_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(AI_GENERATED_DIR, { recursive: true });

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isRateLimitedError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.toLowerCase().includes("rate limit") ||
    raw.toLowerCase().includes("quota")
  );
}

function isModelUnsupportedOrNotFoundError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    raw.includes("404") ||
    raw.includes("NOT_FOUND") ||
    lower.includes("is not found for api version") ||
    lower.includes("not supported for generatecontent")
  );
}

function isTransientOrRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    isRateLimitedError(err) ||
    raw.includes("503") ||
    raw.includes("502") ||
    raw.includes("504") ||
    raw.includes("UNAVAILABLE") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("fetch failed") ||
    lower.includes("econnreset") ||
    lower.includes("etimedout") ||
    lower.includes("timed out") ||
    lower.includes("aborted") ||
    lower.includes("aborterror") ||
    lower.includes("socket hang up")
  );
}

function extractRetryDelayMs(err: unknown): number {
  const raw = err instanceof Error ? err.message : String(err);
  const match = raw.match(/retry(?:Delay| in)\s*[:=]?\s*"?(\d+(?:\.\d+)?)s/i);
  if (match) {
    const parsedMs = Math.ceil(Number(match[1]) * 1000);
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(parsedMs, 3500);
    }
  }
  return 0;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isInvalidArgumentError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    raw.includes("400") ||
    raw.includes("INVALID_ARGUMENT") ||
    lower.includes("invalid argument") ||
    lower.includes("thinking")
  );
}

function isTimeoutOrAbortError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    raw.includes("AbortError") ||
    lower.includes("aborted") ||
    raw.includes("ETIMEDOUT") ||
    lower.includes("timed out") ||
    raw.includes("TIMEOUT")
  );
}

function buildConfigForModel(
  model: string,
  config?: Record<string, unknown>,
  stripTools = false,
  stripThinking = false
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(config ?? {}) };
  if (stripTools) {
    delete next.tools;
  }
  if (stripThinking) {
    delete next.thinkingConfig;
  } else if (!next.thinkingConfig) {
    if (model === "gemini-3.1-flash-lite") {
      next.thinkingConfig = {
        thinkingLevel: ThinkingLevel.MINIMAL,
      };
    } else if (model === "gemini-4-hydrogen") {
      next.thinkingConfig = {
        thinkingLevel: ThinkingLevel.LOW,
      };
    }
  }
  return next;
}

type GenerateParams = Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">;
type StreamParams = Omit<Parameters<GoogleGenAI["models"]["generateContentStream"]>[0], "model">;

async function generateWithFallback(
  ai: GoogleGenAI,
  params: GenerateParams,
  preferredModel = FAST_MODEL_NAME,
  perAttemptTimeoutMs = 18000
) {
  const secondary =
    preferredModel === FAST_MODEL_NAME ? MODEL_NAME : FAST_MODEL_NAME;
  const hasTools = Boolean((params.config as Record<string, unknown> | undefined)?.tools);
  const attempts: Array<{ model: string; stripTools: boolean; stripThinking: boolean }> = [
    { model: preferredModel, stripTools: false, stripThinking: false },
    { model: secondary, stripTools: hasTools, stripThinking: false },
    { model: FAST_MODEL_NAME, stripTools: true, stripThinking: true },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (i > 0 && isRateLimitedError(lastErr)) {
      const hintDelay = extractRetryDelayMs(lastErr);
      await sleep(Math.min(250, Math.max(120, hintDelay)));
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), perAttemptTimeoutMs);
    try {
      const baseConfig = (params.config as Record<string, unknown> | undefined) ?? {};
      const result = await Promise.race([
        ai.models.generateContent({
          model: attempt.model,
          ...params,
          config: buildConfigForModel(
            attempt.model,
            { ...baseConfig, abortSignal: ac.signal },
            attempt.stripTools,
            attempt.stripThinking
          ) as GenerateParams["config"],
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("ETIMEDOUT: AI request timed out")), perAttemptTimeoutMs + 300)
        ),
      ]);
      clearTimeout(timer);
      return result;
    } catch (err) {
      clearTimeout(timer);
      ac.abort();
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(`generateWithFallback attempt ${i + 1} (${attempt.model}) failed:`, errMsg.slice(0, 220));
      const canRetry =
        isTimeoutOrAbortError(err) ||
        isTransientOrRateLimitError(err) ||
        isModelUnsupportedOrNotFoundError(err) ||
        isInvalidArgumentError(err);
      if (!canRetry) {
        throw err;
      }
    }
  }
  throw lastErr;
}

type ProbedStream<T> = {
  iterator: AsyncIterator<T>;
  firstResult: IteratorResult<T>;
  abort: () => void;
};

async function probeStreamWithFallback(
  ai: GoogleGenAI,
  params: StreamParams,
  options?: {
    allowToolStripFallback?: boolean;
    preferredModel?: string;
    firstChunkTimeoutMs?: number;
  }
): Promise<ProbedStream<Awaited<ReturnType<GoogleGenAI["models"]["generateContentStream"]>> extends AsyncIterable<infer C> ? C : never>> {
  const allowStrip = options?.allowToolStripFallback ?? true;
  const firstChunkTimeoutMs = options?.firstChunkTimeoutMs ?? 12000;
  const primary =
    options?.preferredModel && ALLOWED_CHAT_MODELS.has(options.preferredModel)
      ? options.preferredModel
      : FAST_MODEL_NAME;
  const secondary =
    primary === FAST_MODEL_NAME ? MODEL_NAME : FAST_MODEL_NAME;
  const hasTools = Boolean((params.config as Record<string, unknown> | undefined)?.tools);

  const attempts: Array<{ model: string; stripTools: boolean; stripThinking: boolean }> = [
    { model: primary, stripTools: false, stripThinking: false },
    {
      model: secondary,
      stripTools: allowStrip && hasTools,
      stripThinking: false,
    },
    {
      model: FAST_MODEL_NAME,
      stripTools: true,
      stripThinking: true,
    },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (i > 0 && isRateLimitedError(lastErr)) {
      const hintDelay = extractRetryDelayMs(lastErr);
      await sleep(Math.min(250, Math.max(120, hintDelay)));
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), firstChunkTimeoutMs);
    try {
      const baseConfig = (params.config as Record<string, unknown> | undefined) ?? {};
      const stream = await Promise.race([
        ai.models.generateContentStream({
          model: attempt.model,
          ...params,
          config: buildConfigForModel(
            attempt.model,
            { ...baseConfig, abortSignal: ac.signal },
            attempt.stripTools,
            attempt.stripThinking
          ) as StreamParams["config"],
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("STREAM_OPEN_TIMEOUT")), firstChunkTimeoutMs)
        ),
      ]);
      const iterator = stream[Symbol.asyncIterator]();
      const firstResult = await Promise.race([
        iterator.next(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("STREAM_FIRST_CHUNK_TIMEOUT")), firstChunkTimeoutMs)
        ),
      ]);
      clearTimeout(timer);
      return {
        iterator,
        firstResult,
        abort: () => ac.abort(),
      };
    } catch (err) {
      clearTimeout(timer);
      ac.abort();
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `Stream attempt ${i + 1} (${attempt.model}, stripTools=${attempt.stripTools}, stripThinking=${attempt.stripThinking}) failed:`,
        errMsg.slice(0, 220)
      );
      const canRetry =
        isTimeoutOrAbortError(err) ||
        isTransientOrRateLimitError(err) ||
        isModelUnsupportedOrNotFoundError(err) ||
        isInvalidArgumentError(err);
      if (!canRetry) {
        throw err;
      }
    }
  }
  throw lastErr;
}

function initSseStream(req: Request, res: Response): { cleanup: () => void; isClosed: () => boolean } {
  let closed = false;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(`: connected\n\n`);

  const keepalive = setInterval(() => {
    if (!closed && !res.writableEnded) {
      res.write(`: keepalive\n\n`);
    }
  }, 3000);

  const onClose = () => {
    closed = true;
    clearInterval(keepalive);
  };
  res.on("close", onClose);

  return {
    isClosed: () => closed || res.writableEnded,
    cleanup: () => {
      clearInterval(keepalive);
      res.off("close", onClose);
    },
  };
}

function formatGeminiError(err: unknown): { status: number; message: string; code?: string } {
  const raw = err instanceof Error ? err.message : String(err);
  console.error("Gemini API Error:", raw.slice(0, 400));
  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return { status: 503, message: raw, code: "MISSING_KEY" };
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.",
      code: "KEY_REJECTED",
    };
  }
  if (isRateLimitedError(err)) {
    return {
      status: 429,
      message:
        "Gemini API free-tier quota is currently exhausted. Wait a moment and retry, or switch to a billing-enabled API key in Settings > Secrets for higher limits.",
      code: "QUOTA_EXHAUSTED",
    };
  }
  if (isTransientOrRateLimitError(err)) {
    return {
      status: 503,
      message: "The AI study assistant is momentarily busy. Please tap Retry.",
      code: "TEMPORARY_UNAVAILABLE",
    };
  }
  return {
    status: 500,
    message: raw || "Unable to reach the study assistant right now.",
  };
}

interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

interface UploadedImageInput {
  mimeType?: string;
  data?: string;
}

function sanitizeMediaInputs(
  items?: UploadedImageInput[],
  allowVideo = false,
  allowDocsAndAudio = false
): Array<{ mimeType: string; data: string }> {
  if (!Array.isArray(items)) return [];
  const clean: Array<{ mimeType: string; data: string }> = [];
  for (const item of items.slice(0, 6)) {
    const mimeType =
      typeof item?.mimeType === "string"
        ? item.mimeType.split(";")[0].trim().toLowerCase()
        : "";
    const data = typeof item?.data === "string" ? item.data.trim() : "";
    const isImage = /^image\/(png|jpeg|jpg|webp|gif)$/.test(mimeType);
    const isVideo =
      allowVideo &&
      /^video\/(mp4|webm|quicktime|ogg|x-m4v)$/.test(mimeType);
    const isPdf = allowDocsAndAudio && mimeType === "application/pdf";
    const isAudio =
      allowDocsAndAudio &&
      /^audio\/(mpeg|mp3|wav|ogg|webm|mp4|aac|x-m4a)$/.test(mimeType);
    if (!isImage && !isVideo && !isPdf && !isAudio) continue;
    const maxLen = isVideo ? 24_000_000 : isPdf || isAudio ? 16_000_000 : 8_000_000;
    if (!data || data.length > maxLen) continue;
    clean.push({
      mimeType:
        mimeType === "image/jpg"
          ? "image/jpeg"
          : mimeType === "video/x-m4v"
            ? "video/mp4"
            : mimeType === "audio/mp3"
              ? "audio/mpeg"
              : mimeType === "audio/x-m4a"
                ? "audio/mp4"
                : mimeType,
      data,
    });
  }
  return clean;
}

function sanitizeImageInputs(images?: UploadedImageInput[]) {
  return sanitizeMediaInputs(images, false);
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".ogv": "video/ogg",
  ".ogg": "video/ogg",
  ".oga": "audio/ogg",
  ".weba": "audio/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".rtf": "application/rtf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
  ".svg": "image/svg+xml; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function toPdfAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/\u00A7/g, "s.")
    .replace(/[^\x20-\x7E]/g, " ");
}

function escapePdfLiteral(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapPdfLines(text: string, maxChars: number): Array<{ text: string; heading: boolean }> {
  const out: Array<{ text: string; heading: boolean }> = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trimEnd();
    if (!trimmed.trim()) {
      out.push({ text: "", heading: false });
      continue;
    }
    const isHeading =
      /^#{1,4}\s+/.test(trimmed) ||
      (/^[A-Z0-9 .:-]{4,72}$/.test(trimmed.trim()) && /[A-Z]/.test(trimmed));
    const clean = toPdfAscii(trimmed.replace(/^#{1,4}\s+/, "").replace(/\*\*(.*?)\*\*/g, "$1"));
    const words = clean.split(/\s+/);
    let current = "";
    const limit = isHeading ? Math.max(40, maxChars - 10) : maxChars;
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= limit) {
        current += ` ${w}`;
      } else {
        out.push({ text: current, heading: isHeading });
        current = w;
      }
    }
    if (current) {
      out.push({ text: current, heading: isHeading });
    }
  }
  return out;
}

function buildPdfBuffer(title: string, bodyText: string): Buffer {
  const lines: Array<{ text: string; size: number; font: "F1" | "F2"; gap: number }> = [
    { text: toPdfAscii(title).slice(0, 90), size: 15, font: "F2", gap: 22 },
    { text: `The Juris Review · Generated ${new Date().toISOString().slice(0, 10)}`, size: 9, font: "F1", gap: 18 },
  ];
  for (const row of wrapPdfLines(bodyText, 84)) {
    if (!row.text) {
      lines.push({ text: "", size: 10, font: "F1", gap: 9 });
    } else if (row.heading) {
      lines.push({ text: row.text, size: 12, font: "F2", gap: 17 });
    } else {
      lines.push({ text: row.text, size: 10, font: "F1", gap: 14 });
    }
  }

  const pages: Array<typeof lines> = [];
  let currentPage: typeof lines = [];
  let y = 748;
  for (const item of lines) {
    if (y - item.gap < 54 && currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [];
      y = 748;
    }
    currentPage.push(item);
    y -= item.gap;
  }
  if (currentPage.length > 0) pages.push(currentPage);
  if (pages.length === 0) pages.push([{ text: title, size: 12, font: "F2", gap: 16 }]);

  // Objects: 1 Catalog, 2 Pages, 3 Font Regular, 4 Font Bold, then pairs of (Page, Content)
  const objects: string[] = [];
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const pageObjIds = pages.map((_, idx) => 5 + idx * 2);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`);
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  pages.forEach((pageLines, pageIdx) => {
    const pageObjId = 5 + pageIdx * 2;
    const contentObjId = pageObjId + 1;
    let stream = "BT\n";
    let cursorY = 748;
    for (const row of pageLines) {
      if (row.text) {
        stream += `/${row.font} ${row.size} Tf\n1 0 0 1 54 ${cursorY} Tm\n(${escapePdfLiteral(row.text)}) Tj\n`;
      }
      cursorY -= row.gap;
    }
    stream += `/F1 8 Tf\n1 0 0 1 54 32 Tm\n(Page ${pageIdx + 1} of ${pages.length}) Tj\nET\n`;
    const streamLen = Buffer.byteLength(stream, "latin1");
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${streamLen} >>\nstream\n${stream}endstream\nendobj\n`
    );
  });

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets: number[] = [0];
  let byteLen = chunks[0].length;
  for (const objStr of objects) {
    offsets.push(byteLen);
    const buf = Buffer.from(objStr, "latin1");
    chunks.push(buf);
    byteLen += buf.length;
  }
  const xrefStart = byteLen;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(chunks);
}

function buildWordDocHtml(title: string, bodyText: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const htmlBody = bodyText
    .split(/\r?\n\r?\n+/)
    .map((block) => {
      const t = block.trim();
      if (!t) return "";
      if (/^#{1,3}\s+/.test(t)) {
        return `<h2>${esc(t.replace(/^#{1,3}\s+/, ""))}</h2>`;
      }
      return `<p>${esc(t).replace(/\r?\n/g, "<br/>")}</p>`;
    })
    .filter(Boolean)
    .join("\n");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"/><title>${esc(title)}</title>
<style>
body { font-family: Georgia, "Times New Roman", serif; line-height: 1.65; color: #111; max-width: 720px; margin: 40px auto; }
h1 { font-size: 20pt; border-bottom: 1px solid #333; padding-bottom: 6px; margin-bottom: 8px; }
h2 { font-size: 13pt; margin-top: 18px; margin-bottom: 6px; }
.meta { font-size: 9.5pt; color: #555; margin-bottom: 20px; }
p { font-size: 11pt; margin: 0 0 10px 0; }
</style></head>
<body>
<h1>${esc(title)}</h1>
<div class="meta">Generated by The Juris Review · ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</div>
${htmlBody}
</body></html>`;
}

async function startServer() {
  const app = express();

  // Binary upload route for discussion pictures, videos, voice notes, and files (registered before express.json)
  app.post(
    "/api/discussions/upload",
    express.raw({ type: "*/*", limit: "35mb" }),
    (req: Request, res: Response) => {
      try {
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buffer.length === 0) {
          res.status(400).json({ error: "Empty file payload." });
          return;
        }
        if (buffer.length > 32 * 1024 * 1024) {
          res.status(413).json({ error: "File exceeds 32 MB limit." });
          return;
        }

        const rawNameHeader = req.headers["x-file-name"];
        const decodedName =
          typeof rawNameHeader === "string"
            ? decodeURIComponent(rawNameHeader)
            : "attachment";
        const safeOriginalName =
          path.basename(decodedName).replace(/[^\w.\- ()]/g, "_").slice(0, 140) ||
          "attachment";

        let ext = path.extname(safeOriginalName).toLowerCase();
        const headerMime =
          typeof req.headers["content-type"] === "string"
            ? req.headers["content-type"].split(";")[0].trim().toLowerCase()
            : "";

        if (!ext || !EXTENSION_MIME_MAP[ext]) {
          if (headerMime === "image/png") ext = ".png";
          else if (headerMime === "image/jpeg") ext = ".jpg";
          else if (headerMime === "image/webp") ext = ".webp";
          else if (headerMime === "image/gif") ext = ".gif";
          else if (headerMime === "video/mp4") ext = ".mp4";
          else if (headerMime === "video/webm") ext = ".webm";
          else if (headerMime === "video/quicktime") ext = ".mov";
          else if (headerMime === "audio/webm") ext = ".weba";
          else if (headerMime === "audio/ogg") ext = ".oga";
          else if (headerMime === "audio/mpeg" || headerMime === "audio/mp3") ext = ".mp3";
          else if (headerMime === "audio/wav") ext = ".wav";
          else if (headerMime === "audio/mp4" || headerMime === "audio/x-m4a") ext = ".m4a";
          else if (headerMime === "audio/aac") ext = ".aac";
          else if (headerMime === "application/pdf") ext = ".pdf";
          else if (headerMime === "text/plain") ext = ".txt";
        } else if (ext === ".webm" && headerMime.startsWith("audio/")) {
          ext = ".weba";
        } else if (ext === ".ogg" && headerMime.startsWith("audio/")) {
          ext = ".oga";
        }

        if (!ext || !EXTENSION_MIME_MAP[ext]) {
          res.status(400).json({
            error:
              "Unsupported file type. Allowed: images, videos (MP4/WebM/MOV), voice notes (WebM/OGG/MP3/M4A/WAV), PDFs, Office docs, and text files.",
          });
          return;
        }

        const mimeType =
          headerMime && headerMime !== "application/octet-stream"
            ? headerMime
            : EXTENSION_MIME_MAP[ext].split(";")[0];

        const kind: "image" | "video" | "audio" | "file" = mimeType.startsWith("image/")
          ? "image"
          : mimeType.startsWith("video/")
            ? "video"
            : mimeType.startsWith("audio/")
              ? "audio"
              : "file";

        const fileId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const storedFilename = `${fileId}${ext}`;
        const destPath = path.join(DISCUSSION_UPLOADS_DIR, storedFilename);
        fs.writeFileSync(destPath, buffer);

        res.json({
          id: fileId,
          name: safeOriginalName,
          mimeType,
          size: buffer.length,
          kind,
          url: `/api/discussions/files/${storedFilename}`,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Failed to save uploaded file.",
        });
      }
    }
  );

  app.get("/api/discussions/files/:filename", (req: Request, res: Response) => {
    const safeName = path.basename(String(req.params.filename || ""));
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).send("Invalid filename");
      return;
    }
    const targetPath = path.join(DISCUSSION_UPLOADS_DIR, safeName);
    if (!fs.existsSync(targetPath)) {
      res.status(404).send("File not found");
      return;
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = EXTENSION_MIME_MAP[ext] || "application/octet-stream";
    const forceDownload =
      req.query.download === "1" || req.query.download === "true";
    const requestedNameRaw =
      typeof req.query.name === "string"
        ? path.basename(req.query.name).trim()
        : "";
    const downloadName =
      (requestedNameRaw || safeName).replace(/[\r\n"]/g, "_").slice(0, 140) ||
      safeName;
    const asciiDownloadName = downloadName.replace(/[^\x20-\x7E]/g, "_") || safeName;
    const isInline =
      !forceDownload &&
      (contentType.startsWith("image/") ||
        contentType.startsWith("video/") ||
        contentType.startsWith("audio/") ||
        contentType === "application/pdf");

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-transform");
    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `${isInline ? "inline" : "attachment"}; filename="${asciiDownloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`
    );
    res.sendFile(targetPath);
  });

  // Binary upload route for published/submitted essay pictures and videos (up to 50 MB)
  app.post(
    "/api/media/upload",
    express.raw({ type: "*/*", limit: "52mb" }),
    (req: Request, res: Response) => {
      try {
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buffer.length === 0) {
          res.status(400).json({ error: "Empty media file." });
          return;
        }
        if (buffer.length > 50 * 1024 * 1024) {
          res.status(413).json({ error: "File exceeds 50 MB limit." });
          return;
        }

        const rawNameHeader = req.headers["x-file-name"];
        const decodedName =
          typeof rawNameHeader === "string"
            ? decodeURIComponent(rawNameHeader)
            : "media";
        const safeOriginalName =
          path.basename(decodedName).replace(/[^\w.\- ()]/g, "_").slice(0, 140) ||
          "media";

        let ext = path.extname(safeOriginalName).toLowerCase();
        const headerMime =
          typeof req.headers["content-type"] === "string"
            ? req.headers["content-type"].split(";")[0].trim().toLowerCase()
            : "";

        if (!ext || !EXTENSION_MIME_MAP[ext]) {
          if (headerMime === "image/png") ext = ".png";
          else if (headerMime === "image/jpeg") ext = ".jpg";
          else if (headerMime === "image/webp") ext = ".webp";
          else if (headerMime === "image/gif") ext = ".gif";
          else if (headerMime === "video/mp4") ext = ".mp4";
          else if (headerMime === "video/webm") ext = ".webm";
          else if (headerMime === "video/quicktime") ext = ".mov";
          else if (headerMime === "video/ogg") ext = ".ogv";
        }

        const allowedEditorialExts = new Set([
          ".png",
          ".jpg",
          ".jpeg",
          ".webp",
          ".gif",
          ".mp4",
          ".webm",
          ".mov",
          ".m4v",
          ".ogv",
          ".ogg",
        ]);
        if (!ext || !allowedEditorialExts.has(ext)) {
          res.status(400).json({
            error:
              "Unsupported media format. Upload PNG, JPG, WebP, GIF pictures or MP4, WebM, MOV videos.",
          });
          return;
        }

        const mimeType =
          headerMime && headerMime !== "application/octet-stream"
            ? headerMime
            : EXTENSION_MIME_MAP[ext].split(";")[0];

        const kind: "image" | "video" = mimeType.startsWith("video/")
          ? "video"
          : "image";

        const fileId = `med-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const storedFilename = `${fileId}${ext}`;
        const destPath = path.join(EDITORIAL_UPLOADS_DIR, storedFilename);
        fs.writeFileSync(destPath, buffer);

        res.json({
          id: fileId,
          name: safeOriginalName,
          mimeType,
          size: buffer.length,
          kind,
          url: `/api/media/files/${storedFilename}`,
        });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error ? err.message : "Failed to save uploaded media.",
        });
      }
    }
  );

  app.get("/api/media/files/:filename", (req: Request, res: Response) => {
    const safeName = path.basename(String(req.params.filename || ""));
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).send("Invalid filename");
      return;
    }
    const targetPath = path.join(EDITORIAL_UPLOADS_DIR, safeName);
    if (!fs.existsSync(targetPath)) {
      res.status(404).send("Media not found");
      return;
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = EXTENSION_MIME_MAP[ext] || "application/octet-stream";
    const forceDownload =
      req.query.download === "1" || req.query.download === "true";
    const requestedNameRaw =
      typeof req.query.name === "string"
        ? path.basename(req.query.name).trim()
        : "";
    const downloadName =
      (requestedNameRaw || safeName).replace(/[\r\n"]/g, "_").slice(0, 140) ||
      safeName;
    const asciiDownloadName = downloadName.replace(/[^\x20-\x7E]/g, "_") || safeName;

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-transform");
    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `${forceDownload ? "attachment" : "inline"}; filename="${asciiDownloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`
    );
    res.sendFile(targetPath);
  });

  app.use(express.json({ limit: "35mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    );
    res.json({ ok: true, aiConfigured: hasKey });
  });

  app.get("/api/tjr/feed", async (_req: Request, res: Response) => {
    try {
      const [substackRes, mediumRes] = await Promise.allSettled([
        fetch("https://thejurisreview.substack.com/feed", {
          headers: { "User-Agent": "TheJurisReview-Reader/1.0" },
          signal: AbortSignal.timeout(8000),
        }),
        fetch("https://medium.com/feed/@thejurisreview", {
          headers: { "User-Agent": "TheJurisReview-Reader/1.0" },
          signal: AbortSignal.timeout(8000),
        }),
      ]);

      const decodeEntities = (str: string) =>
        str
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&#8217;|&#039;|&apos;/g, "’")
          .replace(/&#8216;/g, "‘")
          .replace(/&#8220;/g, "“")
          .replace(/&#8221;/g, "”")
          .replace(/&#8212;/g, "—")
          .replace(/&#8211;/g, "–")
          .replace(/&nbsp;/g, " ")
          .replace(/\s+/g, " ")
          .trim();

      const getTag = (block: string, tag: string) => {
        const match = block.match(
          new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`)
        );
        return match ? decodeEntities(match[1].replace(/<[^>]+>/g, "")) : "";
      };

      const inferSubject = (title: string): string => {
        const t = title.toLowerCase();
        if (
          /\b(ai|artificial intelligence)\b/.test(t) ||
          t.includes("privacy") ||
          t.includes("software") ||
          t.includes("social media")
        ) {
          return "Tech & Privacy";
        }
        if (
          t.includes("lawyers") ||
          t.includes("learning") ||
          t.includes("practice") ||
          t.includes("exams")
        ) {
          return "Legal Education";
        }
        if (
          t.includes("constitutional") ||
          t.includes("students") ||
          t.includes("hair") ||
          t.includes("free") ||
          t.includes("say") ||
          t.includes("elections")
        ) {
          return "Constitutional Law";
        }
        return "Jurisprudence";
      };

      const inferAuthor = (subtitle: string): string => {
        const guestMatch = subtitle.match(/Guest\s+(?:Writer(?:'s|’s)?\s*(?:Article)?)\s*:\s*(.+)/i);
        if (guestMatch && guestMatch[1]) {
          return guestMatch[1].trim();
        }
        return "The Juris Review Editorial";
      };

      const inferColumn = (
        title: string,
        subtitle: string,
        subject: string
      ):
        | "Guest Writers' Monday"
        | "Opinion Corner"
        | "Constitutional & Rights"
        | "Law, Tech & Practice" => {
        const sub = subtitle.toLowerCase();
        const t = title.toLowerCase();
        if (/guest\s+writer/.test(sub) || /guest\s+writer/.test(t)) {
          return "Guest Writers' Monday";
        }
        if (
          subject === "Tech & Privacy" ||
          subject === "Legal Education" ||
          /\b(ai|software|learning|practice|exams|lawyers)\b/.test(t)
        ) {
          return "Law, Tech & Practice";
        }
        if (
          subject === "Constitutional Law" ||
          /\b(electoral|political|rights|free|expression|privacy|students|hair)\b/.test(t)
        ) {
          return "Constitutional & Rights";
        }
        return "Opinion Corner";
      };

      const extractPostImage = (item: string, rawHtml: string): string => {
        const contentImgs = [...rawHtml.matchAll(/<img[^>]+src="([^"]+)"/gi)]
          .map((m) => decodeEntities(m[1]))
          .filter(
            (url) =>
              url.startsWith("http") &&
              !url.includes("medium.com/_/stat") &&
              !url.includes("pixel")
          );
        if (contentImgs.length > 0) {
          return contentImgs[0];
        }

        const encMatch = item.match(/<enclosure[^>]+url="([^"]+)"/i);
        if (encMatch?.[1]) {
          return decodeEntities(encMatch[1]);
        }

        const mediaMatch = item.match(/<media:content[^>]+url="([^"]+)"/i);
        if (mediaMatch?.[1]) {
          return decodeEntities(mediaMatch[1]);
        }

        return "/pwa-512x512.png";
      };

      const parseRssItems = (xml: string, platform: "Substack" | "Medium") => {
        const rawItems = xml.split("<item>").slice(1);
        return rawItems.map((item, idx) => {
          const title = getTag(item, "title");
          const subtitle = getTag(item, "description");
          const link = getTag(item, "link");
          const pubDateRaw = getTag(item, "pubDate");
          const pubDateObj = pubDateRaw ? new Date(pubDateRaw) : new Date();
          const publishedDate = Number.isNaN(pubDateObj.getTime())
            ? "2026"
            : pubDateObj.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              });

          const contentMatch = item.match(
            /<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/
          );
          const rawHtml = contentMatch ? contentMatch[1] : "";

          const blocks = [...rawHtml.matchAll(/<(p|h[1-4]|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi)]
            .map((m) => ({
              tag: m[1].toLowerCase(),
              text: decodeEntities(m[2].replace(/<[^>]+>/g, "")),
            }))
            .filter(
              (b) =>
                b.text.length > 12 &&
                !/^(Credit:|Image source:)/i.test(b.text)
            );

          const sections: Array<{ id: string; heading: string; paragraphs: string[] }> = [];
          let currentHeading = "I. Editorial Essay";
          let currentParas: string[] = [];

          for (const b of blocks) {
            const isHeading =
              b.tag.startsWith("h") ||
              (b.text.length < 90 && b.text === b.text.toUpperCase() && /[A-Z]/.test(b.text));
            if (isHeading) {
              if (currentParas.length > 0) {
                sections.push({
                  id: `tjr-sec-${sections.length + 1}`,
                  heading: currentHeading,
                  paragraphs: currentParas,
                });
                currentParas = [];
              }
              currentHeading = b.text;
            } else {
              currentParas.push(b.text);
            }
          }
          if (currentParas.length > 0) {
            sections.push({
              id: `tjr-sec-${sections.length + 1}`,
              heading: currentHeading,
              paragraphs: currentParas,
            });
          }

          const totalWords = blocks.reduce((acc, b) => acc + b.text.split(/\s+/).length, 0);
          const readTimeMinutes = Math.max(3, Math.round(totalWords / 210));
          const slug =
            link.split("/p/")[1]?.split("?")[0] ||
            link.split("/").pop()?.split("?")[0] ||
            `tjr-post-${idx}`;
          const firstPara = sections[0]?.paragraphs[0] ?? subtitle;
          const abstract =
            firstPara.length > 230 ? `${firstPara.slice(0, 227).trim()}...` : firstPara;

          const subject = inferSubject(title);
          const column = inferColumn(title, subtitle, subject);
          const realImage = extractPostImage(item, rawHtml);

          return {
            id: `${platform.toLowerCase()}-${slug}`,
            volume: `TJR ${platform}`,
            issue: "Channel Edition",
            publishedDate,
            subject,
            column,
            citation: `TJR · ${column} (${publishedDate})`,
            title,
            subtitle:
              subtitle && subtitle.length < 180
                ? subtitle
                : `Published by The Juris Review on ${platform}`,
            author: inferAuthor(subtitle),
            affiliation: "The Juris Review · Legal Writing & Review",
            readTimeMinutes,
            featuredTier: idx === 0 ? "lead" : idx <= 3 ? "featured" : "archive",
            image: realImage,
            sourceUrl: link,
            sourcePlatform: platform,
            abstract,
            syllabusTakeaway:
              "Shared across The Juris Review channels (WhatsApp, Substack & Medium). Use the Study Companion to generate an IRAC brief, test seminar comprehension, or highlight passages for analysis.",
            sections:
              sections.length > 0
                ? sections
                : [
                    {
                      id: "tjr-sec-1",
                      heading: "I. Essay",
                      paragraphs: [subtitle || title],
                    },
                  ],
            footnotes: [],
          };
        });
      };

      const substackPosts =
        substackRes.status === "fulfilled" && substackRes.value.ok
          ? parseRssItems(await substackRes.value.text(), "Substack")
          : [];

      const mediumPosts =
        mediumRes.status === "fulfilled" && mediumRes.value.ok
          ? parseRssItems(await mediumRes.value.text(), "Medium")
          : [];

      const seenTitles = new Set(
        substackPosts.map((p) => p.title.toLowerCase().replace(/[^a-z0-9]/g, ""))
      );
      const uniqueMediumPosts = mediumPosts
        .filter((p) => {
          const norm = p.title.toLowerCase().replace(/[^a-z0-9]/g, "");
          if (seenTitles.has(norm)) return false;
          seenTitles.add(norm);
          return true;
        })
        .map((p) => ({ ...p, featuredTier: "archive" as const }));

      const articles = [...substackPosts, ...uniqueMediumPosts];
      if (articles.length === 0) {
        res.status(502).json({ error: "Unable to reach The Juris Review publication feeds." });
        return;
      }

      res.json({
        publication: {
          name: "The Juris Review",
          tagline: "Legal Writing & Review",
          substackUrl: "https://thejurisreview.substack.com",
          mediumUrl: "https://medium.com/@thejurisreview",
          youtubeUrl: "https://www.youtube.com/@TheJurisReview",
          whatsappUrl: "https://whatsapp.com/channel/0029VbCk9Jr35fM27tSmly0g",
          instagramUrl: "https://www.instagram.com/thejurisreview/",
          tiktokUrl: "https://www.tiktok.com/@thejurisreview",
          linkedinUrl:
            "https://www.linkedin.com/search/results/companies/?keywords=The%20Juris%20Review",
        },
        articles,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Unable to sync publication feed.",
      });
    }
  });

  app.post("/api/ai/explain", async (req: Request, res: Response) => {
    try {
      const { selection, articleTitle, articleCitation, articleExcerpt } = req.body as {
        selection?: string;
        articleTitle?: string;
        articleCitation?: string;
        articleExcerpt?: string;
      };

      if (!selection || !selection.trim()) {
        res.status(400).json({ error: "Please select or provide a passage to explain." });
        return;
      }

      const ai = getGeminiClient();
      const response = await generateWithFallback(ai, {
        contents: [
          `Article: ${articleTitle ?? "Legal Reading"} (${articleCitation ?? "Student Archive"})`,
          articleExcerpt ? `Surrounding Context:\n${articleExcerpt.slice(0, 2500)}` : "",
          `Selected Passage / Term:\n"${selection.trim().slice(0, 1500)}"`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        config: {
          systemInstruction:
            "You are a law school professor assisting a student reading The Juris Review. Explain the selected passage or legal term clearly, accurately, and concisely in plain English while preserving doctrinal rigor. Provide: (1) a clear explanation of what the passage means, (2) up to 4 key legal terms or Latin maxims involved with brief definitions, and (3) why this passage matters doctrinally or in an exam/seminar setting.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanation: {
                type: Type.STRING,
                description: "Clear student-oriented explanation in 2-4 crisp sentences.",
              },
              doctrinalSignificance: {
                type: Type.STRING,
                description: "Why this point matters in doctrine, precedent, or exam analysis.",
              },
              keyTerms: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    definition: { type: Type.STRING },
                  },
                  required: ["term", "definition"],
                },
              },
            },
            required: ["explanation", "doctrinalSignificance", "keyTerms"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/ai/summarize", async (req: Request, res: Response) => {
    try {
      const { title, citation, subject, text, focus } = req.body as {
        title?: string;
        citation?: string;
        subject?: string;
        text?: string;
        focus?: string;
      };

      const cleanText = typeof text === "string" ? text.trim() : "";
      if (!cleanText || cleanText.length < 25) {
        res.status(400).json({
          error:
            "Please provide at least a short paragraph of legal text to summarize.",
        });
        return;
      }

      const ai = getGeminiClient();
      const promptParts = [
        `Document Title: ${title?.trim() || "Legal Text"}`,
        citation?.trim() ? `Citation / Reference: ${citation.trim()}` : "",
        subject?.trim() ? `Area of Law: ${subject.trim()}` : "",
        focus?.trim() ? `Student Focus: ${focus.trim()}` : "",
        `Source Legal Text:\n${cleanText.slice(0, 75000)}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const response = await generateWithFallback(
        ai,
        {
          contents: promptParts,
          config: {
            maxOutputTokens: 1600,
            systemInstruction:
              "You are an expert legal editor and law tutor for The Juris Review. Distill lengthy judgments, statutes, contracts, or scholarly articles into a crisp, easy-to-understand plain-English summary strictly grounded in the provided text. Highlight the essential key points and distinct legal arguments or counter-arguments without inventing facts outside the source.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                plainSummary: {
                  type: Type.STRING,
                  description:
                    "Brief, easy-to-understand overview of what the legal text is about and what was decided or argued (3-5 crisp sentences).",
                },
                keyPoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    "4 to 7 bulleted key points, rules, statutory provisions, or factual holdings.",
                },
                legalArguments: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      sideOrTheme: {
                        type: Type.STRING,
                        description:
                          "Short label for the party, court view, or doctrinal argument (e.g. 'Majority Holding', 'Appellant Argument', 'Constitutional Rationale').",
                      },
                      argument: {
                        type: Type.STRING,
                        description:
                          "Clear explanation of that legal argument or reasoning.",
                      },
                    },
                    required: ["sideOrTheme", "argument"],
                  },
                  description: "2 to 5 core legal arguments raised or analyzed in the text.",
                },
                bottomLineTakeaway: {
                  type: Type.STRING,
                  description:
                    "One clear sentence summarizing the exam or practice takeaway.",
                },
              },
              required: [
                "plainSummary",
                "keyPoints",
                "legalArguments",
                "bottomLineTakeaway",
              ],
            },
          },
        },
        FAST_MODEL_NAME
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  app.post("/api/ai/irac", async (req: Request, res: Response) => {
    try {
      const { title, citation, subject, fullText } = req.body as {
        title?: string;
        citation?: string;
        subject?: string;
        fullText?: string;
      };

      if (!fullText || !fullText.trim()) {
        res.status(400).json({ error: "Article text is required to generate an IRAC brief." });
        return;
      }

      const ai = getGeminiClient();
      const response = await generateWithFallback(ai, {
        contents: `Title: ${title ?? "Untitled"}\nCitation: ${citation ?? "N/A"}\nSubject: ${subject ?? "Law"}\n\nText:\n${fullText.slice(0, 60000)}`,
        config: {
          systemInstruction:
            "You are a law school academic tutor helping a student prepare a seminar case brief from a reading in The Juris Review. Produce a rigorous, exam-ready IRAC brief grounded strictly in the provided text.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              issue: {
                type: Type.STRING,
                description: "The central legal question or doctrinal tension framed crisply.",
              },
              rule: {
                type: Type.STRING,
                description: "The governing legal standard, constitutional/statutory rule, or principle.",
              },
              application: {
                type: Type.STRING,
                description: "How the court or author applies the rule to the facts, tensions, or policy considerations.",
              },
              conclusion: {
                type: Type.STRING,
                description: "The holding, normative takeaway, or doctrinal synthesis.",
              },
              keyPrecedents: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Up to 5 key authorities, cases, or statutes referenced in the text.",
              },
            },
            required: ["issue", "rule", "application", "conclusion", "keyPrecedents"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  app.post("/api/ai/quiz", async (req: Request, res: Response) => {
    try {
      const { title, citation, fullText } = req.body as {
        title?: string;
        citation?: string;
        fullText?: string;
      };

      if (!fullText || !fullText.trim()) {
        res.status(400).json({ error: "Article text is required to generate seminar questions." });
        return;
      }

      const ai = getGeminiClient();
      const response = await generateWithFallback(ai, {
        contents: `Title: ${title ?? "Untitled"}\nCitation: ${citation ?? "N/A"}\n\nText:\n${fullText.slice(0, 60000)}`,
        config: {
          systemInstruction:
            "You are a law professor writing 4 seminar comprehension and issue-spotting multiple-choice questions for students who just read this text in The Juris Review. Ensure every question tests genuine doctrinal understanding rather than trivial memorization, and provide a concise explanation citing the relevant reasoning in the text.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ["id", "prompt", "options", "correctIndex", "explanation"],
                },
              },
            },
            required: ["questions"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  app.post("/api/ai/chat", async (req: Request, res: Response) => {
    let sse: ReturnType<typeof initSseStream> | null = null;
    try {
      const { title, citation, fullText, history, message, images } = req.body as {
        title?: string;
        citation?: string;
        fullText?: string;
        history?: ChatHistoryTurn[];
        message?: string;
        images?: UploadedImageInput[];
      };

      const validImages = sanitizeImageInputs(images);
      const trimmedMessage = (message ?? "").trim();

      if (!trimmedMessage && validImages.length === 0) {
        res.status(400).json({ error: "Please enter a question or attach a picture for the tutor." });
        return;
      }

      const ai = getGeminiClient();
      sse = initSseStream(req, res);

      const transcript = (history ?? [])
        .slice(-40)
        .map((turn) => `${turn.role === "user" ? "Student" : "Tutor"}: ${turn.content}`)
        .join("\n\n");

      const prompt = [
        `Reading: ${title ?? "Untitled"} (${citation ?? "The Juris Review"})`,
        fullText ? `Source Excerpt:\n${fullText.slice(0, 60000)}` : "",
        transcript ? `Conversation So Far:\n${transcript}` : "",
        `Student Question: ${trimmedMessage || "Please analyze and explain the uploaded picture(s) in connection with this reading."}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const contents: StreamParams["contents"] =
        validImages.length > 0
          ? {
              parts: [
                ...validImages.map((img) => ({
                  inlineData: { mimeType: img.mimeType, data: img.data },
                })),
                { text: prompt },
              ],
            }
          : prompt;

      const probed = await probeStreamWithFallback(
        ai,
        {
          contents,
          config: {
            systemInstruction:
              "You are the Socratic Study Tutor for The Juris Review (TJR). Answer directly from sentence one with zero filler preamble. Handle everyday questions warmly and briefly, and help law students master the assigned reading by grounding legal answers in the provided text, citing sections or precedents when relevant. When the student uploads pictures, read every detail accurately and integrate it immediately.",
          },
        },
        { preferredModel: FAST_MODEL_NAME, firstChunkTimeoutMs: 12000 }
      );

      if (!probed.firstResult.done && !sse.isClosed()) {
        const t = probed.firstResult.value.text;
        if (t) {
          res.write(`data: ${JSON.stringify({ text: t })}\n\n`);
        }
        while (!sse.isClosed()) {
          const next = await probed.iterator.next();
          if (next.done) break;
          const text = next.value.text;
          if (text) {
            res.write(`data: ${JSON.stringify({ text })}\n\n`);
          }
        }
      }

      if (!sse.isClosed()) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(status).json({ error: message, code });
      } else if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: message, code })}\n\n`);
        res.end();
      }
    } finally {
      sse?.cleanup();
    }
  });

  app.post("/api/ai/transcribe", async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== "string" || audioBase64.length < 16) {
        res.status(400).json({ error: "Please record a brief voice message to transcribe." });
        return;
      }

      const ai = getGeminiClient();
      const safeMime = (mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
      const contents = [
        {
          inlineData: {
            mimeType: safeMime,
            data: audioBase64,
          },
        },
        {
          text: "Transcribe the spoken words accurately with proper punctuation. Preserve legal terminology, Latin maxims, statutes, and case names accurately. Return only the clean transcript text without extra commentary.",
        },
      ];

      const response = await generateWithFallback(ai, { contents }, FAST_MODEL_NAME);

      const transcript = (response.text ?? "").trim();
      res.json({ transcript });
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  app.get("/api/ai/files/:filename", (req: Request, res: Response) => {
    const safeName = path.basename(String(req.params.filename || ""));
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).send("Invalid filename");
      return;
    }
    const targetPath = path.join(AI_GENERATED_DIR, safeName);
    if (!fs.existsSync(targetPath)) {
      res.status(404).send("Generated file not found");
      return;
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = EXTENSION_MIME_MAP[ext] || "application/octet-stream";
    const forceDownload =
      req.query.download === "1" || req.query.download === "true";
    const requestedNameRaw =
      typeof req.query.name === "string"
        ? path.basename(req.query.name).trim()
        : "";
    const downloadName =
      (requestedNameRaw || safeName).replace(/[\r\n"]/g, "_").slice(0, 140) ||
      safeName;
    const asciiDownloadName = downloadName.replace(/[^\x20-\x7E]/g, "_") || safeName;
    const isInline =
      !forceDownload &&
      (contentType.startsWith("image/") ||
        contentType === "application/pdf" ||
        contentType.startsWith("text/plain"));

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-transform");
    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `${isInline ? "inline" : "attachment"}; filename="${asciiDownloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`
    );
    res.sendFile(targetPath);
  });

  app.post("/api/ai/generate-file", async (req: Request, res: Response) => {
    try {
      const { prompt, format, articleContext, history } = req.body as {
        prompt?: string;
        format?: "auto" | "pdf" | "doc" | "md" | "csv" | "txt" | "html" | "json";
        articleContext?: { title?: string; citation?: string; text?: string } | null;
        history?: ChatHistoryTurn[];
      };

      const cleanPrompt = (prompt ?? "").trim();
      if (!cleanPrompt) {
        res.status(400).json({ error: "Please describe the file or document you want to generate." });
        return;
      }

      let resolvedFormat = format && format !== "auto" ? format : "";
      if (!resolvedFormat) {
        if (/\b(csv|spreadsheet|excel|table|columns)\b/i.test(cleanPrompt)) resolvedFormat = "csv";
        else if (/\b(word|docx|\.doc)\b/i.test(cleanPrompt)) resolvedFormat = "doc";
        else if (/\b(markdown|\.md)\b/i.test(cleanPrompt)) resolvedFormat = "md";
        else if (/\b(html|webpage|web page)\b/i.test(cleanPrompt)) resolvedFormat = "html";
        else if (/\b(json|dataset)\b/i.test(cleanPrompt)) resolvedFormat = "json";
        else if (/\b(txt|plain text)\b/i.test(cleanPrompt)) resolvedFormat = "txt";
        else resolvedFormat = "pdf";
      }

      const transcript = (history ?? [])
        .slice(-10)
        .map((t) => `${t.role === "user" ? "Student" : "Assistant"}: ${t.content}`)
        .join("\n\n");
      const contextSnippet = articleContext?.text
        ? `Attached Reading: ${articleContext.title ?? "TJR"} (${articleContext.citation ?? ""})\n${articleContext.text.slice(0, 16000)}`
        : "";

      const ai = getGeminiClient();
      const response = await generateWithFallback(
        ai,
        {
          contents: [
            contextSnippet,
            transcript ? `Recent Context:\n${transcript}` : "",
            `Target File Format: .${resolvedFormat}\nRequest: ${cleanPrompt}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
          config: {
            systemInstruction:
              `You generate complete, well-structured, ready-to-download files in format .${resolvedFormat}. For PDF/DOC/MD/TXT, write thorough, clearly organized content with headings and accurate legal/general substance (never fabricate citations). For CSV, output valid RFC-4180 CSV with a header row and clean rows. For HTML, output a complete standalone styled HTML5 document. For JSON, output valid pretty-printed JSON. Return JSON matching the schema.`,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: "Document or file title." },
                filenameSlug: { type: Type.STRING, description: "Kebab-case filename without extension." },
                summary: { type: Type.STRING, description: "Brief 1-2 sentence overview of the generated file." },
                content: { type: Type.STRING, description: `Complete file contents ready to export as .${resolvedFormat}.` },
              },
              required: ["title", "filenameSlug", "summary", "content"],
            },
          },
        },
        FAST_MODEL_NAME
      );

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        title?: string;
        filenameSlug?: string;
        summary?: string;
        content?: string;
      };

      const docTitle = (parsed.title || cleanPrompt).trim().slice(0, 140);
      const rawContent = (parsed.content || "").trim();
      if (!rawContent) {
        throw new Error("Generated file content was empty.");
      }

      const safeSlug =
        (parsed.filenameSlug || docTitle)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 48) || "tjr-document";

      const fileId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const ext = `.${resolvedFormat}`;
      const storedName = `${fileId}-${safeSlug}${ext}`;
      const destPath = path.join(AI_GENERATED_DIR, storedName);

      let outBuffer: Buffer;
      let mimeType: string;
      if (resolvedFormat === "pdf") {
        outBuffer = buildPdfBuffer(docTitle, rawContent);
        mimeType = "application/pdf";
      } else if (resolvedFormat === "doc") {
        outBuffer = Buffer.from(buildWordDocHtml(docTitle, rawContent), "utf8");
        mimeType = "application/msword";
      } else if (resolvedFormat === "csv") {
        outBuffer = Buffer.from(`\uFEFF${rawContent}`, "utf8");
        mimeType = "text/csv; charset=utf-8";
      } else if (resolvedFormat === "html") {
        outBuffer = Buffer.from(rawContent, "utf8");
        mimeType = "text/html; charset=utf-8";
      } else if (resolvedFormat === "json") {
        outBuffer = Buffer.from(rawContent, "utf8");
        mimeType = "application/json; charset=utf-8";
      } else if (resolvedFormat === "md") {
        outBuffer = Buffer.from(rawContent, "utf8");
        mimeType = "text/markdown; charset=utf-8";
      } else {
        outBuffer = Buffer.from(rawContent, "utf8");
        mimeType = "text/plain; charset=utf-8";
      }

      fs.writeFileSync(destPath, outBuffer);

      res.json({
        id: fileId,
        name: `${safeSlug}${ext}`,
        title: docTitle,
        summary: (parsed.summary || "Generated downloadable document.").trim().slice(0, 280),
        format: resolvedFormat,
        mimeType: mimeType.split(";")[0],
        size: outBuffer.length,
        url: `/api/ai/files/${storedName}`,
        previewText: rawContent.slice(0, 900),
      });
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      res.status(status).json({ error: message, code });
    }
  });

  app.post("/api/ai/ask", async (req: Request, res: Response) => {
    let sse: ReturnType<typeof initSseStream> | null = null;
    try {
      const {
        message,
        history,
        articleContext,
        researchMode,
        modelTier,
        chatbotRole,
        concise,
        useWebSearch,
        deepThink,
        images,
        documentTexts,
      } = req.body as {
        message?: string;
        history?: ChatHistoryTurn[];
        articleContext?: { title?: string; citation?: string; text?: string } | null;
        researchMode?: "research" | "chat";
        modelTier?: string;
        chatbotRole?: "research" | "chat" | "tutor" | "advocate";
        concise?: boolean;
        useWebSearch?: boolean;
        deepThink?: boolean;
        images?: UploadedImageInput[];
        documentTexts?: Array<{ name?: string; text?: string }>;
      };

      const validImages = sanitizeMediaInputs(images, true, true);
      const validDocs = Array.isArray(documentTexts)
        ? documentTexts
            .slice(0, 4)
            .map((d) => ({
              name: String(d?.name || "Document").slice(0, 120),
              text: String(d?.text || "").trim().slice(0, 40000),
            }))
            .filter((d) => Boolean(d.text))
        : [];
      const trimmedMsg = (message ?? "").trim();

      if (!trimmedMsg && validImages.length === 0 && validDocs.length === 0) {
        res
          .status(400)
          .json({ error: "Please enter a prompt or attach a file, image, video, or audio clip." });
        return;
      }

      const ai = getGeminiClient();
      const baseModel =
        modelTier && ALLOWED_CHAT_MODELS.has(modelTier) ? modelTier : FAST_MODEL_NAME;
      const selectedModel = deepThink ? MODEL_NAME : baseModel;
      const effectiveMsg =
        trimmedMsg ||
        "Please examine the attached file(s), image(s), video(s), or audio carefully, extract key points, and provide a clear, accurate response.";
      const looksCasual =
        validImages.length === 0 &&
        validDocs.length === 0 &&
        effectiveMsg.length < 55 &&
        /^(hi|hello|hey|how are (you|u)|good (morning|afternoon|evening)|thanks|thank you|yo|sup|what'?s up)/i.test(
          effectiveMsg
        );
      const hasUrlInPrompt = /https?:\/\/[^\s]+/i.test(effectiveMsg);
      const isResearchMode = researchMode !== "chat" && !looksCasual;
      const needsLiveWebSearch =
        Boolean(useWebSearch) ||
        hasUrlInPrompt ||
        (isResearchMode &&
          !looksCasual &&
          /\b(breaking news|latest news|today'?s news|current price|stock price|weather forecast|search the web|search web|browse web|look up online)\b/i.test(
            effectiveMsg
          ));

      const transcript = (history ?? [])
        .slice(-24)
        .map((turn) => `${turn.role === "user" ? "User" : "Gemini"}: ${turn.content}`)
        .join("\n\n");

      const contextBlock = articleContext?.text
        ? `Attached Reading Context: ${articleContext.title ?? "TJR Reading"} (${articleContext.citation ?? "TJR"})\n${articleContext.text.slice(0, 60000)}`
        : "";

      const docsBlock =
        validDocs.length > 0
          ? validDocs
              .map((d) => `Attached Document [${d.name}]:\n${d.text}`)
              .join("\n\n")
          : "";

      const prompt = [
        contextBlock,
        docsBlock,
        transcript ? `Conversation So Far:\n${transcript}` : "",
        `User Message: ${effectiveMsg}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const contents: StreamParams["contents"] =
        validImages.length > 0
          ? {
              parts: [
                ...validImages.map((img) => ({
                  inlineData: { mimeType: img.mimeType, data: img.data },
                })),
                { text: prompt },
              ],
            }
          : prompt;

      const roleDirective =
        chatbotRole === "tutor"
          ? "Adopt the role of a crisp Socratic Law Professor: explain clearly, highlight exam traps, and end with one sharp question if helpful."
          : chatbotRole === "advocate"
            ? "Adopt the role of an Appellate Counsel: present the winning argument first, followed by strongest counter-arguments and distinguishing authority."
            : "";

      const speedDirective = deepThink
        ? "Provide thorough, step-by-step, high-precision reasoning grounded in verified authorities or attached context. Do not add fluff preambles."
        : concise !== false
          ? "SPEED & BREVITY RULE: Start with the direct answer on the very first line. Avoid filler preambles. Use clean markdown headings, bullet lists, and fenced code blocks when helpful."
          : "Lead directly with the answer without filler preambles, then provide clear structured analysis with clean markdown formatting.";

      const systemInstruction = isResearchMode
        ? `${speedDirective} ${roleDirective ? roleDirective + " " : ""}You are Gemini inside The Juris Review. Answer both everyday questions and legal research questions (Nigerian, UK, US, Commonwealth, comparative law, coding, writing, analysis, math, and uploaded PDFs/images/videos/audio) accurately. Cite statutes and authorities carefully without fabricating citations.`
        : `${speedDirective} ${roleDirective ? roleDirective + " " : ""}You are Gemini inside The Juris Review — a helpful, multimodal AI assistant for everyday questions, writing, code, documents, images, video, audio, and study.`;

      sse = initSseStream(req, res);

      const sourceMap = new Map<string, { title: string; url: string }>();
      let streamedAnyText = false;
      let usedSearch = false;

      const emitChunk = (chunk: {
        text?: string;
        candidates?: Array<{
          groundingMetadata?: {
            groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
          };
        }>;
      }) => {
        const text = chunk.text;
        if (text) {
          streamedAnyText = true;
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
        const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const g of groundingChunks) {
            const url = g?.web?.uri;
            if (url && !sourceMap.has(url)) {
              sourceMap.set(url, {
                url,
                title: g.web?.title || url,
              });
            }
          }
        }
      };

      const thinkingOverride = deepThink
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
        : {};

      if (needsLiveWebSearch && !sse.isClosed()) {
        const searchTools: Array<Record<string, unknown>> = [{ googleSearch: {} }];
        if (hasUrlInPrompt) {
          searchTools.push({ urlContext: {} });
        }
        const searchAc = new AbortController();
        const searchTimer = setTimeout(() => searchAc.abort(), 12000);
        try {
          const searchStream = await Promise.race([
            ai.models.generateContentStream({
              model: selectedModel,
              contents,
              config: buildConfigForModel(selectedModel, {
                systemInstruction,
                tools: searchTools,
                abortSignal: searchAc.signal,
                ...thinkingOverride,
              }) as StreamParams["config"],
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("SEARCH_TIMEOUT")), 12000)
            ),
          ]);

          const iterator = searchStream[Symbol.asyncIterator]();
          const firstResult = await Promise.race([
            iterator.next(),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("SEARCH_FIRST_CHUNK_TIMEOUT")), 12000)
            ),
          ]);
          clearTimeout(searchTimer);

          if (!firstResult.done && !sse.isClosed()) {
            usedSearch = true;
            emitChunk(firstResult.value);
            while (!sse.isClosed()) {
              const next = await Promise.race([
                iterator.next(),
                new Promise<never>((_, reject) =>
                  setTimeout(() => reject(new Error("SEARCH_CHUNK_TIMEOUT")), 15000)
                ),
              ]);
              if (next.done) break;
              emitChunk(next.value);
            }
          }
        } catch (searchErr) {
          clearTimeout(searchTimer);
          searchAc.abort();
          console.warn(
            "Web search/URL grounding skipped or timed out, streaming direct answer:",
            searchErr instanceof Error ? searchErr.message : String(searchErr)
          );
        }
      }

      let primaryStreamErr: unknown = null;
      if (!streamedAnyText && !sse.isClosed()) {
        let probed: Awaited<ReturnType<typeof probeStreamWithFallback>> | null = null;
        try {
          probed = await probeStreamWithFallback(
            ai,
            {
              contents,
              config: {
                systemInstruction,
                ...thinkingOverride,
              },
            },
            {
              allowToolStripFallback: true,
              preferredModel: selectedModel,
              firstChunkTimeoutMs: 12000,
            }
          );

          const { iterator, firstResult } = probed;
          if (!firstResult.done && !sse.isClosed()) {
            emitChunk(firstResult.value);
            while (!sse.isClosed()) {
              const next = await iterator.next();
              if (next.done) break;
              emitChunk(next.value);
            }
          }
        } catch (streamErr) {
          probed?.abort();
          primaryStreamErr = streamErr;
          console.warn(
            "Primary Gemini stream failed or yielded no text, attempting non-streaming recovery:",
            streamErr instanceof Error ? streamErr.message : String(streamErr)
          );
        }
      }

      if (!streamedAnyText && !sse.isClosed()) {
        try {
          const recovery = await generateWithFallback(
            ai,
            {
              contents,
              config: {
                systemInstruction,
              },
            },
            selectedModel
          );
          const fallbackText = (recovery.text ?? "").trim();
          if (fallbackText) {
            streamedAnyText = true;
            res.write(`data: ${JSON.stringify({ text: fallbackText })}\n\n`);
          }
        } catch (recoveryErr) {
          if (!primaryStreamErr) primaryStreamErr = recoveryErr;
        }
      }

      if (!streamedAnyText && !sse.isClosed()) {
        const formatted = formatGeminiError(
          primaryStreamErr || new Error("Gemini returned an empty response. Please try again.")
        );
        res.write(
          `data: ${JSON.stringify({ error: formatted.message, code: formatted.code })}\n\n`
        );
        res.end();
        return;
      }

      if (!sse.isClosed()) {
        if (sourceMap.size > 0) {
          res.write(
            `data: ${JSON.stringify({ sources: Array.from(sourceMap.values()).slice(0, 8) })}\n\n`
          );
        }
        res.write(
          `data: ${JSON.stringify({
            done: true,
            usedSearch: usedSearch || sourceMap.size > 0,
            usedDeepThink: Boolean(deepThink),
          })}\n\n`
        );
        res.end();
      }
    } catch (err) {
      const { status, message, code } = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(status).json({ error: message, code });
      } else if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: message, code })}\n\n`);
        res.end();
      }
    } finally {
      sse?.cleanup();
    }
  });

  // 1) Real-time Peer Voice & Video Call Signaling Server (/ws/calls + HTTP fallback /api/calls/*)
  interface QueuedCallEvent {
    seq: number;
    payload: Record<string, unknown>;
  }

  interface CallPeerRecord {
    peerId: string;
    uid: string;
    displayName: string;
    track: string;
    country: string;
    mode: "audio" | "video";
    muted: boolean;
    videoOff: boolean;
    p2pPeers: string[];
    ws: WebSocket | null;
    lastSeenMs: number;
    events: QueuedCallEvent[];
  }

  interface IncomingCallInvite {
    callId: string;
    roomId: string;
    roomKind: "private" | "public" | "chamber";
    roomTitle: string;
    mode: "audio" | "video";
    callerUid: string;
    callerName: string;
    callerAvatarUrl?: string;
    targetUids: string[];
    declinedUids: string[];
    answeredUids: string[];
    createdAtMs: number;
  }

  const callRooms = new Map<string, Map<string, CallPeerRecord>>();
  const roomWatchers = new Map<string, Set<WebSocket>>();
  const userCallSockets = new Map<string, Set<WebSocket>>();
  const activeCallInvites = new Map<string, IncomingCallInvite>();
  const callWss = new WebSocketServer({ noServer: true });
  let nextEventSeq = 1;

  const sendToUserSockets = (uid: string, payloadObj: Record<string, unknown>) => {
    const sockets = userCallSockets.get(uid);
    if (!sockets || sockets.size === 0) return;
    const raw = JSON.stringify(payloadObj);
    for (const sock of sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
      }
    }
  };

  const getIncomingInvitesForUid = (uid: string): IncomingCallInvite[] => {
    const now = Date.now();
    const result: IncomingCallInvite[] = [];
    for (const [roomId, inv] of activeCallInvites.entries()) {
      if (now - inv.createdAtMs > 55_000) {
        activeCallInvites.delete(roomId);
        continue;
      }
      if (
        inv.callerUid !== uid &&
        inv.targetUids.includes(uid) &&
        !inv.declinedUids.includes(uid) &&
        !inv.answeredUids.includes(uid)
      ) {
        result.push(inv);
      }
    }
    return result;
  };

  const cancelInviteForRoom = (roomId: string) => {
    const inv = activeCallInvites.get(roomId);
    if (!inv) return;
    activeCallInvites.delete(roomId);
    for (const uid of inv.targetUids) {
      sendToUserSockets(uid, {
        type: "call-ended",
        roomId,
        callId: inv.callId,
      });
    }
  };

  const upsertAndRingInvite = (input: {
    callId?: string;
    roomId: string;
    roomKind?: "private" | "public" | "chamber";
    roomTitle?: string;
    mode?: "audio" | "video";
    callerUid: string;
    callerName?: string;
    callerAvatarUrl?: string;
    targetUids: string[];
  }): IncomingCallInvite | null => {
    const cleanTargets = Array.from(
      new Set(
        (input.targetUids || [])
          .map((u) => String(u || "").trim())
          .filter((u) => u && u !== input.callerUid)
      )
    ).slice(0, 100);
    if (cleanTargets.length === 0) return null;

    const invite: IncomingCallInvite = {
      callId: String(input.callId || `call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      roomId: String(input.roomId),
      roomKind:
        input.roomKind === "private" || input.roomKind === "chamber"
          ? input.roomKind
          : "public",
      roomTitle: String(input.roomTitle || "Legal Call").slice(0, 120),
      mode: input.mode === "video" ? "video" : "audio",
      callerUid: String(input.callerUid),
      callerName: String(input.callerName || "Colleague").slice(0, 80),
      ...(input.callerAvatarUrl
        ? { callerAvatarUrl: String(input.callerAvatarUrl).slice(0, 400) }
        : {}),
      targetUids: cleanTargets,
      declinedUids: [],
      answeredUids: [],
      createdAtMs: Date.now(),
    };
    activeCallInvites.set(invite.roomId, invite);
    for (const targetUid of cleanTargets) {
      sendToUserSockets(targetUid, {
        type: "incoming-call",
        invite,
      });
    }
    return invite;
  };

  const serializeRoomPeers = (roomId: string) => {
    const room = callRooms.get(roomId);
    if (!room) return [];
    const now = Date.now();
    for (const [peerId, p] of Array.from(room.entries())) {
      const deadWs = p.ws !== null && p.ws.readyState !== WebSocket.OPEN;
      const staleHttp = p.ws === null && now - p.lastSeenMs > 15000;
      if (deadWs || staleHttp) {
        room.delete(peerId);
      }
    }
    if (room.size === 0) {
      callRooms.delete(roomId);
      return [];
    }
    return Array.from(room.values()).map((p) => ({
      peerId: p.peerId,
      uid: p.uid,
      displayName: p.displayName,
      track: p.track,
      country: p.country,
      mode: p.mode,
      muted: p.muted,
      videoOff: p.videoOff,
      p2pPeers: p.p2pPeers,
    }));
  };

  const deliverToPeer = (peer: CallPeerRecord, payloadObj: Record<string, unknown>) => {
    if (peer.ws && peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(JSON.stringify(payloadObj));
    } else {
      peer.events.push({ seq: nextEventSeq++, payload: payloadObj });
      if (peer.events.length > 200) {
        peer.events.splice(0, peer.events.length - 200);
      }
    }
  };

  const broadcastRoomState = (roomId: string) => {
    const stateObj = {
      type: "room-state",
      roomId,
      peers: serializeRoomPeers(roomId),
    };
    const stateJson = JSON.stringify(stateObj);
    const room = callRooms.get(roomId);
    if (room) {
      for (const peer of room.values()) {
        deliverToPeer(peer, stateObj);
      }
    }
    const watchers = roomWatchers.get(roomId);
    if (watchers) {
      for (const w of watchers) {
        if (w.readyState === WebSocket.OPEN) {
          w.send(stateJson);
        }
      }
    }
  };

  const removePeerFromRoom = (roomId: string, peerId: string) => {
    const room = callRooms.get(roomId);
    if (!room || !room.has(peerId)) return;
    room.delete(peerId);
    const leaveObj = {
      type: "peer-left",
      roomId,
      peerId,
    };
    for (const p of room.values()) {
      deliverToPeer(p, leaveObj);
    }
    if (room.size === 0) {
      callRooms.delete(roomId);
      cancelInviteForRoom(roomId);
    }
    broadcastRoomState(roomId);
  };

  const joinPeerToRoom = (params: {
    roomId: string;
    peerId: string;
    uid?: string;
    displayName?: string;
    track?: string;
    country?: string;
    mode?: "audio" | "video";
    muted?: boolean;
    videoOff?: boolean;
    forceTakeover?: boolean;
    ws: WebSocket | null;
  }): { duplicateAccount?: boolean; roomFull?: boolean; error?: string; existingPeers: ReturnType<typeof serializeRoomPeers> } => {
    const { roomId, peerId } = params;
    let room = callRooms.get(roomId);
    if (!room) {
      room = new Map();
      callRooms.set(roomId, room);
    }

    if (!room.has(peerId) && room.size >= 32) {
      return {
        roomFull: true,
        error: "This call has reached the maximum capacity of 32 participants.",
        existingPeers: serializeRoomPeers(roomId),
      };
    }

    if (room.has(peerId)) {
      room.delete(peerId);
    }

    const normalizedUid = String(params.uid || "").trim().slice(0, 128);
    const now = Date.now();
    if (normalizedUid) {
      for (const [otherId, otherPeer] of Array.from(room.entries())) {
        if (otherId === peerId || otherPeer.uid !== normalizedUid) continue;
        const staleWs = otherPeer.ws && otherPeer.ws.readyState !== WebSocket.OPEN;
        const staleHttp = !otherPeer.ws && now - otherPeer.lastSeenMs > 12000;
        if (staleWs || staleHttp) {
          removePeerFromRoom(roomId, otherId);
          room = callRooms.get(roomId);
          if (!room) {
            room = new Map();
            callRooms.set(roomId, room);
          }
          continue;
        }
        if (!params.forceTakeover) {
          return {
            duplicateAccount: true,
            error:
              "This account is already in this call on another device or browser tab. Close the other session or tap 'Move Call Here' to switch devices.",
            existingPeers: serializeRoomPeers(roomId),
          };
        }
        deliverToPeer(otherPeer, {
          type: "kicked",
          roomId,
          reason: "Your call was moved to another device signed in to this account.",
        });
        if (otherPeer.ws && otherPeer.ws.readyState === WebSocket.OPEN) {
          try {
            otherPeer.ws.close(4001, "Moved to another device");
          } catch {
            // ignore close
          }
        }
        removePeerFromRoom(roomId, otherId);
        room = callRooms.get(roomId);
        if (!room) {
          room = new Map();
          callRooms.set(roomId, room);
        }
      }
    }

    const existingPeers = serializeRoomPeers(roomId);
    const peerRecord: CallPeerRecord = {
      peerId,
      uid: normalizedUid || peerId,
      displayName: String(params.displayName || "Member").slice(0, 80),
      track: String(params.track || "LL.B.").slice(0, 60),
      country: String(params.country || "Worldwide").slice(0, 60),
      mode: params.mode === "video" ? "video" : "audio",
      muted: Boolean(params.muted),
      videoOff: Boolean(params.videoOff),
      p2pPeers: [],
      ws: params.ws,
      lastSeenMs: Date.now(),
      events: [],
    };
    room.set(peerId, peerRecord);

    const joinedEvent = {
      type: "joined",
      roomId,
      peerId,
      existingPeers,
    };
    if (params.ws && params.ws.readyState === WebSocket.OPEN) {
      params.ws.send(JSON.stringify(joinedEvent));
    }

    const peerJoinedEvent = {
      type: "peer-joined",
      roomId,
      peer: {
        peerId: peerRecord.peerId,
        uid: peerRecord.uid,
        displayName: peerRecord.displayName,
        track: peerRecord.track,
        country: peerRecord.country,
        mode: peerRecord.mode,
        muted: peerRecord.muted,
        videoOff: peerRecord.videoOff,
        p2pPeers: peerRecord.p2pPeers,
      },
    };
    for (const [otherId, otherPeer] of room.entries()) {
      if (otherId !== peerId) {
        deliverToPeer(otherPeer, peerJoinedEvent);
      }
    }
    broadcastRoomState(roomId);
    return { existingPeers };
  };

  // Prune stale HTTP-polled peers & ping active WS call clients every 15s
  const wsAliveMap = new WeakMap<WebSocket, boolean>();
  const callHeartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const [roomId, inv] of activeCallInvites.entries()) {
      if (now - inv.createdAtMs > 55_000) {
        cancelInviteForRoom(roomId);
      }
    }
    for (const [roomId, room] of callRooms.entries()) {
      for (const [peerId, peer] of room.entries()) {
        if (!peer.ws && now - peer.lastSeenMs > 25000) {
          removePeerFromRoom(roomId, peerId);
        }
      }
    }
    for (const client of callWss.clients) {
      if (wsAliveMap.get(client) === false) {
        client.terminate();
        continue;
      }
      wsAliveMap.set(client, false);
      try {
        client.ping();
      } catch {
        // ignore ping error
      }
    }
  }, 15000);
  callWss.on("close", () => clearInterval(callHeartbeatTimer));

  // HTTP signaling endpoints (registered BEFORE Vite middleware / static catch-all!)
  app.get("/api/calls/room/:roomId", (req: Request, res: Response) => {
    const roomId = String(req.params.roomId || "");
    res.json({ roomId, peers: serializeRoomPeers(roomId) });
  });

  app.post("/api/calls/join", (req: Request, res: Response) => {
    const body = req.body as {
      roomId?: string;
      peerId?: string;
      uid?: string;
      displayName?: string;
      track?: string;
      country?: string;
      mode?: "audio" | "video";
      muted?: boolean;
      videoOff?: boolean;
      forceTakeover?: boolean;
    };
    if (!body.roomId || !body.peerId) {
      res.status(400).json({ error: "roomId and peerId are required." });
      return;
    }
    const result = joinPeerToRoom({
      roomId: body.roomId,
      peerId: body.peerId,
      uid: body.uid,
      displayName: body.displayName,
      track: body.track,
      country: body.country,
      mode: body.mode,
      muted: body.muted,
      videoOff: body.videoOff,
      forceTakeover: Boolean(body.forceTakeover),
      ws: null,
    });
    if (result.duplicateAccount) {
      res.status(409).json({
        type: "duplicate-account",
        error: result.error,
        existingPeers: result.existingPeers,
      });
      return;
    }
    if (result.roomFull) {
      res.status(429).json({
        type: "room-full",
        error: result.error,
        existingPeers: result.existingPeers,
      });
      return;
    }
    res.json({
      type: "joined",
      roomId: body.roomId,
      peerId: body.peerId,
      existingPeers: result.existingPeers,
    });
  });

  app.post("/api/calls/signal", (req: Request, res: Response) => {
    const body = req.body as {
      roomId?: string;
      peerId?: string;
      targetPeerId?: string;
      signal?: unknown;
    };
    if (!body.roomId || !body.peerId || !body.targetPeerId || !body.signal) {
      res.status(400).json({ error: "Invalid call signal." });
      return;
    }
    const room = callRooms.get(body.roomId);
    const sender = room?.get(body.peerId);
    if (sender) sender.lastSeenMs = Date.now();
    const target = room?.get(body.targetPeerId);
    if (target) {
      deliverToPeer(target, {
        type: "signal",
        roomId: body.roomId,
        fromPeerId: body.peerId,
        signal: body.signal,
      });
    }
    res.json({ ok: true });
  });

  app.post("/api/calls/media-state", (req: Request, res: Response) => {
    const body = req.body as {
      roomId?: string;
      peerId?: string;
      muted?: boolean;
      videoOff?: boolean;
      mode?: "audio" | "video";
      p2pPeers?: string[];
    };
    if (!body.roomId || !body.peerId) {
      res.status(400).json({ error: "roomId and peerId required." });
      return;
    }
    const peer = callRooms.get(body.roomId)?.get(body.peerId);
    if (peer) {
      peer.lastSeenMs = Date.now();
      if (typeof body.muted === "boolean") peer.muted = body.muted;
      if (typeof body.videoOff === "boolean") peer.videoOff = body.videoOff;
      if (body.mode === "audio" || body.mode === "video") peer.mode = body.mode;
      if (Array.isArray(body.p2pPeers)) {
        peer.p2pPeers = body.p2pPeers.slice(0, 32).map((id) => String(id));
      }
      broadcastRoomState(body.roomId);
    }
    res.json({ ok: true });
  });

  app.post("/api/calls/leave", (req: Request, res: Response) => {
    const body = req.body as { roomId?: string; peerId?: string };
    if (body.roomId && body.peerId) {
      removePeerFromRoom(body.roomId, body.peerId);
    }
    res.json({ ok: true });
  });

  app.get("/api/calls/poll", (req: Request, res: Response) => {
    const roomId = String(req.query.roomId || "");
    const peerId = String(req.query.peerId || "");
    const since = Number(req.query.since || 0);
    if (!roomId || !peerId) {
      res.status(400).json({ error: "roomId and peerId required." });
      return;
    }
    const peer = callRooms.get(roomId)?.get(peerId);
    if (!peer) {
      res.json({ events: [], peers: serializeRoomPeers(roomId), seq: since });
      return;
    }
    peer.lastSeenMs = Date.now();
    const fresh = peer.events.filter((e) => e.seq > since);
    const maxSeq = fresh.length > 0 ? fresh[fresh.length - 1].seq : since;
    peer.events = [];
    res.json({
      events: fresh.map((e) => e.payload),
      peers: serializeRoomPeers(roomId),
      seq: maxSeq,
    });
  });

  app.post("/api/calls/ring", (req: Request, res: Response) => {
    const body = req.body as {
      callId?: string;
      roomId?: string;
      roomKind?: "private" | "public" | "chamber";
      roomTitle?: string;
      mode?: "audio" | "video";
      callerUid?: string;
      callerName?: string;
      callerAvatarUrl?: string;
      targetUids?: string[];
    };
    if (!body.roomId || !body.callerUid || !Array.isArray(body.targetUids)) {
      res.status(400).json({ error: "roomId, callerUid, and targetUids required." });
      return;
    }
    const invite = upsertAndRingInvite({
      callId: body.callId,
      roomId: body.roomId,
      roomKind: body.roomKind,
      roomTitle: body.roomTitle,
      mode: body.mode,
      callerUid: body.callerUid,
      callerName: body.callerName,
      callerAvatarUrl: body.callerAvatarUrl,
      targetUids: body.targetUids,
    });
    res.json({ ok: true, invite });
  });

  app.get("/api/calls/incoming", (req: Request, res: Response) => {
    const uid = String(req.query.uid || "").trim();
    if (!uid) {
      res.json({ invites: [] });
      return;
    }
    res.json({ invites: getIncomingInvitesForUid(uid) });
  });

  app.post("/api/calls/respond", (req: Request, res: Response) => {
    const body = req.body as {
      roomId?: string;
      uid?: string;
      action?: "answer" | "decline" | "cancel";
    };
    if (!body.roomId || !body.action) {
      res.status(400).json({ error: "roomId and action required." });
      return;
    }
    const inv = activeCallInvites.get(body.roomId);
    if (body.action === "cancel") {
      if (!inv || !body.uid || inv.callerUid === body.uid) {
        cancelInviteForRoom(body.roomId);
      }
      res.json({ ok: true });
      return;
    }
    if (inv && body.uid) {
      if (body.action === "answer") {
        if (!inv.answeredUids.includes(body.uid)) inv.answeredUids.push(body.uid);
        sendToUserSockets(body.uid, { type: "call-ended", roomId: inv.roomId, callId: inv.callId });
      } else if (body.action === "decline") {
        if (!inv.declinedUids.includes(body.uid)) inv.declinedUids.push(body.uid);
        sendToUserSockets(body.uid, { type: "call-ended", roomId: inv.roomId, callId: inv.callId });
        sendToUserSockets(inv.callerUid, {
          type: "call-declined",
          roomId: inv.roomId,
          byUid: body.uid,
        });
      }
    }
    res.json({ ok: true });
  });

  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "Requested API endpoint or file was not found." });
  });

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    process.env.DISABLE_HMR = "true";
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      plugins: [
        {
          name: "disable-hmr-client-ws",
          transform(code, id) {
            if (id.replace(/\\/g, "/").endsWith("/vite/dist/client/client.mjs")) {
              return code
                .replace(
                  "transport.connect(createHMRHandler(handleMessage));",
                  "/* HMR WebSocket connection disabled */"
                )
                .replace(
                  "setupForwardConsoleHandler(transport, forwardConsole);",
                  "/* Forward console disabled */"
                )
                .replace(
                  'else throw new SendBeforeConnectError("send was called before connect");',
                  "else return;"
                )
                .replace(
                  'else throw new SendBeforeConnectError("invoke was called before connect");',
                  "else return;"
                );
            }
          },
        },
      ],
      appType: "spa",
    });
    app.get("/@vite-plugin-pwa/pwa-entry-point-loaded", (_req: Request, res: Response) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.send("/* PWA dev entry disabled when HMR is off */\nexport {};\n");
    });
    app.use(vite.middlewares);
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`The Juris Review running at http://localhost:${PORT}`);
  });
  httpServer.requestTimeout = 0;
  httpServer.headersTimeout = 120000;
  httpServer.keepAliveTimeout = 65000;

  callWss.on("connection", (ws: WebSocket) => {
    wsAliveMap.set(ws, true);
    ws.on("pong", () => wsAliveMap.set(ws, true));

    let joinedRoomId: string | null = null;
    let joinedPeerId: string | null = null;
    let watchedRoomId: string | null = null;
    let registeredUid: string | null = null;

    const unregisterUser = () => {
      if (registeredUid) {
        const set = userCallSockets.get(registeredUid);
        set?.delete(ws);
        if (set && set.size === 0) {
          userCallSockets.delete(registeredUid);
        }
        registeredUid = null;
      }
    };

    const leaveActiveRoom = () => {
      if (joinedRoomId && joinedPeerId) {
        removePeerFromRoom(joinedRoomId, joinedPeerId);
        joinedRoomId = null;
        joinedPeerId = null;
      }
    };

    const unwatchRoom = () => {
      if (watchedRoomId) {
        const set = roomWatchers.get(watchedRoomId);
        set?.delete(ws);
        if (set && set.size === 0) {
          roomWatchers.delete(watchedRoomId);
        }
        watchedRoomId = null;
      }
    };

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          roomId?: string;
          roomKind?: "private" | "public" | "chamber";
          roomTitle?: string;
          peerId?: string;
          targetPeerId?: string;
          uid?: string;
          callId?: string;
          callerUid?: string;
          callerName?: string;
          callerAvatarUrl?: string;
          targetUids?: string[];
          displayName?: string;
          track?: string;
          country?: string;
          mode?: "audio" | "video";
          muted?: boolean;
          videoOff?: boolean;
          forceTakeover?: boolean;
          p2pPeers?: string[];
          signal?: unknown;
        };

        if (msg.type === "ping") {
          wsAliveMap.set(ws, true);
          return;
        }

        if (msg.type === "register-user" && msg.uid) {
          unregisterUser();
          registeredUid = String(msg.uid).trim().slice(0, 128);
          if (registeredUid) {
            let set = userCallSockets.get(registeredUid);
            if (!set) {
              set = new Set();
              userCallSockets.set(registeredUid, set);
            }
            set.add(ws);
            const pending = getIncomingInvitesForUid(registeredUid);
            if (pending.length > 0 && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "incoming-calls", invites: pending }));
            }
          }
          return;
        }

        if (msg.type === "ring-call" && msg.roomId && msg.callerUid && Array.isArray(msg.targetUids)) {
          upsertAndRingInvite({
            callId: msg.callId,
            roomId: msg.roomId,
            roomKind: msg.roomKind,
            roomTitle: msg.roomTitle,
            mode: msg.mode,
            callerUid: msg.callerUid,
            callerName: msg.callerName,
            callerAvatarUrl: msg.callerAvatarUrl,
            targetUids: msg.targetUids,
          });
          return;
        }

        if (msg.type === "cancel-ring" && msg.roomId) {
          const inv = activeCallInvites.get(msg.roomId);
          if (!inv || !msg.uid || inv.callerUid === msg.uid) {
            cancelInviteForRoom(msg.roomId);
          }
          return;
        }

        if ((msg.type === "answer-call" || msg.type === "decline-call") && msg.roomId && msg.uid) {
          const inv = activeCallInvites.get(msg.roomId);
          if (inv) {
            if (msg.type === "answer-call") {
              if (!inv.answeredUids.includes(msg.uid)) inv.answeredUids.push(msg.uid);
              sendToUserSockets(msg.uid, { type: "call-ended", roomId: inv.roomId, callId: inv.callId });
            } else {
              if (!inv.declinedUids.includes(msg.uid)) inv.declinedUids.push(msg.uid);
              sendToUserSockets(msg.uid, { type: "call-ended", roomId: inv.roomId, callId: inv.callId });
              sendToUserSockets(inv.callerUid, {
                type: "call-declined",
                roomId: inv.roomId,
                byUid: msg.uid,
              });
            }
          }
          return;
        }

        if (msg.type === "watch" && msg.roomId) {
          unwatchRoom();
          watchedRoomId = msg.roomId;
          let set = roomWatchers.get(watchedRoomId);
          if (!set) {
            set = new Set();
            roomWatchers.set(watchedRoomId, set);
          }
          set.add(ws);
          ws.send(
            JSON.stringify({
              type: "room-state",
              roomId: watchedRoomId,
              peers: serializeRoomPeers(watchedRoomId),
            })
          );
          return;
        }

        if (msg.type === "join" && msg.roomId && msg.peerId) {
          leaveActiveRoom();
          const result = joinPeerToRoom({
            roomId: msg.roomId,
            peerId: msg.peerId,
            uid: msg.uid,
            displayName: msg.displayName,
            track: msg.track,
            country: msg.country,
            mode: msg.mode,
            muted: msg.muted,
            videoOff: msg.videoOff,
            forceTakeover: Boolean(msg.forceTakeover),
            ws,
          });
          if (result.duplicateAccount) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: "duplicate-account",
                  roomId: msg.roomId,
                  error: result.error,
                })
              );
            }
            return;
          }
          if (result.roomFull) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: "room-full",
                  roomId: msg.roomId,
                  error: result.error,
                })
              );
            }
            return;
          }
          joinedRoomId = msg.roomId;
          joinedPeerId = msg.peerId;
          return;
        }

        if (msg.type === "media-state" && joinedRoomId && joinedPeerId) {
          const room = callRooms.get(joinedRoomId);
          const peer = room?.get(joinedPeerId);
          if (peer) {
            peer.lastSeenMs = Date.now();
            if (typeof msg.muted === "boolean") peer.muted = msg.muted;
            if (typeof msg.videoOff === "boolean") peer.videoOff = msg.videoOff;
            if (msg.mode === "audio" || msg.mode === "video") peer.mode = msg.mode;
            if (Array.isArray(msg.p2pPeers)) {
              peer.p2pPeers = msg.p2pPeers.slice(0, 32).map((id) => String(id));
            }
            broadcastRoomState(joinedRoomId);
          }
          return;
        }

        if (msg.type === "signal" && joinedRoomId && joinedPeerId && msg.targetPeerId) {
          const room = callRooms.get(joinedRoomId);
          const target = room?.get(msg.targetPeerId);
          if (target) {
            deliverToPeer(target, {
              type: "signal",
              roomId: joinedRoomId,
              fromPeerId: joinedPeerId,
              signal: msg.signal,
            });
          }
          return;
        }

        if (
          (msg.type === "relay-audio" || msg.type === "relay-video") &&
          joinedRoomId &&
          joinedPeerId
        ) {
          const room = callRooms.get(joinedRoomId);
          if (room) {
            const rawRelay = JSON.stringify({
              type: msg.type,
              roomId: joinedRoomId,
              fromPeerId: joinedPeerId,
              data: (msg as { data?: string }).data,
            });
            for (const [otherId, otherPeer] of room.entries()) {
              if (
                otherId !== joinedPeerId &&
                otherPeer.ws &&
                otherPeer.ws.readyState === WebSocket.OPEN
              ) {
                otherPeer.ws.send(rawRelay);
              }
            }
          }
          return;
        }

        if (msg.type === "leave") {
          leaveActiveRoom();
        }
      } catch {
        // Ignore malformed signaling frame
      }
    });

    ws.on("close", () => {
      leaveActiveRoom();
      unwatchRoom();
      unregisterUser();
    });
  });

  // 2) Real-Time Gemini Live API Voice Conversation Bridge (/ws/live using gemini-3.8-live)
  const liveWss = new WebSocketServer({ noServer: true });
  liveWss.on("connection", async (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error:
              "GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.",
          })
        );
        clientWs.close();
      }
      return;
    }

    const connectLive = async (apiVersion: "v1beta" | "v1alpha") => {
      const liveAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          apiVersion,
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
      return liveAi.live.connect({
        model: LIVE_VOICE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            "You are The Juris Review (TJR) Live Voice Assistant and Study Partner. Answer ALL questions naturally and helpfully in real-time spoken conversation—whether normal everyday questions (daily planning, general knowledge, tech, science, writing, lifestyle, casual conversation, or personal advice) OR legal and jurisprudence topics (constitutional law, Nigerian & common law, IRAC case analysis, and exam prep). Do not refuse ordinary non-legal questions or force casual conversations back to law. Keep your voice warm, concise, clear, and conversational.",
        },
        callbacks: {
          onopen: () => {
            // Wait until connectLive resolves (setupComplete + liveSession assigned) before signaling ready
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err) => {
            const errObj = err as {
              message?: string;
              error?: { message?: string };
            };
            const detail =
              errObj?.error?.message ||
              errObj?.message ||
              (err instanceof Error ? err.message : "") ||
              "Live voice connection encountered an error.";
            console.error(`Gemini Live API (${apiVersion}) onerror:`, detail);
            if (liveSession && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ error: detail }));
            }
          },
          onclose: (ev) => {
            const closeEv = ev as { code?: number; reason?: string };
            if (closeEv?.reason) {
              console.warn(`Gemini Live API (${apiVersion}) closed:`, closeEv.code, closeEv.reason);
            }
            if (liveSession && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    };

    try {
      try {
        liveSession = await connectLive("v1beta");
      } catch (firstErr) {
        console.warn("Live v1beta failed, trying v1alpha:", firstErr instanceof Error ? firstErr.message : firstErr);
        liveSession = await connectLive("v1alpha");
      }
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, model: LIVE_VOICE_MODEL }));
      }
    } catch (err) {
      const { message } = formatGeminiError(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: message }));
        clientWs.close();
      }
      return;
    }

    clientWs.on("message", (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          audio?: string;
          video?: string;
          text?: string;
        };
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.video) {
          liveSession.sendRealtimeInput({
            video: { data: msg.video, mimeType: "image/jpeg" },
          });
        } else if (msg.text && msg.text.trim()) {
          liveSession.sendRealtimeInput({ text: msg.text.trim() });
        }
      } catch {
        // Ignore malformed live frame
      }
    });

    clientWs.on("close", () => {
      try {
        liveSession?.close();
      } catch {
        // Ignore cleanup close
      }
      liveSession = null;
    });
  });

  httpServer.on("upgrade", (req, socket, head) => {
    try {
      const pathname = new URL(
        req.url || "/",
        `http://${req.headers.host || "localhost"}`
      ).pathname;
      if (pathname === "/ws/calls") {
        callWss.handleUpgrade(req, socket, head, (ws) => {
          callWss.emit("connection", ws, req);
        });
      } else if (pathname === "/ws/live") {
        liveWss.handleUpgrade(req, socket, head, (ws) => {
          liveWss.emit("connection", ws, req);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
