/**
 * Cross-browser & iframe-safe attachment downloader.
 * Forces server-side Content-Disposition: attachment via ?download=1&name=...
 * and streams into a local Blob ObjectURL so sandboxed iframes & mobile WebViews
 * save the file cleanly instead of opening inline or failing silently.
 */
import {
  extractDiscussionFileId,
  fetchDiscussionFileFromFirestore,
} from "./discussionFileStore";

export function buildDownloadUrl(rawUrl: string, filename?: string): string {
  const cleanUrl = (rawUrl || "").trim();
  if (!cleanUrl) return "";
  if (cleanUrl.startsWith("data:") || cleanUrl.startsWith("blob:")) {
    return cleanUrl;
  }

  try {
    const base =
      typeof window !== "undefined" ? window.location.origin : "http://localhost";
    const parsed = new URL(cleanUrl, base);
    parsed.searchParams.set("download", "1");
    if (filename && filename.trim()) {
      parsed.searchParams.set("name", filename.trim());
    }
    if (cleanUrl.startsWith("/")) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    const sep = cleanUrl.includes("?") ? "&" : "?";
    const namePart =
      filename && filename.trim()
        ? `&name=${encodeURIComponent(filename.trim())}`
        : "";
    return `${cleanUrl}${sep}download=1${namePart}`;
  }
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.rel = "noopener noreferrer";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function decodeDataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Invalid attachment data.");
  }
  const header = dataUrl.slice(5, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const isBase64 = /;base64/i.test(header);
  const mimeType =
    header.replace(/;base64/i, "").split(";")[0].trim() ||
    "application/octet-stream";

  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mimeType });
  }

  const binaryStr = atob(body);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function downloadTextAsFile(
  content: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8"
): void {
  const safeName = (filename || "document.txt").trim() || "document.txt";
  const blob = new Blob([content], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  triggerAnchorDownload(blobUrl, safeName);
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 30000);
}

export async function downloadAttachment(
  rawUrl: string,
  filename: string,
  fallbackFileId?: string
): Promise<void> {
  const cleanUrl = (rawUrl || "").trim();
  const safeName = (filename || "attachment").trim() || "attachment";
  const resolvedFallbackId =
    (fallbackFileId && extractDiscussionFileId(fallbackFileId)) ||
    (cleanUrl.includes("/api/discussions/files/")
      ? extractDiscussionFileId(cleanUrl)
      : "");

  if (!cleanUrl && !resolvedFallbackId) {
    throw new Error("Attachment link is missing.");
  }

  if (cleanUrl.startsWith("blob:")) {
    triggerAnchorDownload(cleanUrl, safeName);
    return;
  }

  if (cleanUrl.startsWith("data:")) {
    const blob = decodeDataUrlToBlob(cleanUrl);
    const blobUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(blobUrl, safeName);
    window.setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 30000);
    return;
  }

  const downloadUrl = cleanUrl ? buildDownloadUrl(cleanUrl, safeName) : "";
  const isSameOrigin =
    cleanUrl.startsWith("/") ||
    (typeof window !== "undefined" &&
      Boolean(downloadUrl) &&
      downloadUrl.startsWith(window.location.origin));

  try {
    if (downloadUrl) {
      const res = await fetch(downloadUrl, {
        credentials: isSameOrigin ? "same-origin" : "omit",
      });

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const expectsHtml = /\.(html?|doc)$/i.test(safeName);
      if (res.ok && (!contentType.includes("text/html") || expectsHtml)) {
        const blob = await res.blob();
        if (blob.size > 0) {
          const blobUrl = URL.createObjectURL(blob);
          triggerAnchorDownload(blobUrl, safeName);
          window.setTimeout(() => {
            URL.revokeObjectURL(blobUrl);
          }, 30000);
          return;
        }
      }
    }

    if (resolvedFallbackId) {
      const mirrored = await fetchDiscussionFileFromFirestore(resolvedFallbackId);
      triggerAnchorDownload(mirrored.objectUrl, safeName);
      return;
    }

    throw new Error(`Unable to download "${safeName}" from server.`);
  } catch (err) {
    if (resolvedFallbackId) {
      try {
        const mirrored = await fetchDiscussionFileFromFirestore(resolvedFallbackId);
        triggerAnchorDownload(mirrored.objectUrl, safeName);
        return;
      } catch {
        // Fall through to original error
      }
    }
    if (!isSameOrigin && downloadUrl) {
      triggerAnchorDownload(downloadUrl, safeName);
      return;
    }
    throw err instanceof Error
      ? err
      : new Error(`Failed to download "${safeName}".`);
  }
}
