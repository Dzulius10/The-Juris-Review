import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";

const MAX_FIRESTORE_MIRROR_BYTES = 6 * 1024 * 1024;
const CHUNK_BASE64_SIZE = 550_000;

interface CachedDiscussionFile {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  name: string;
}

const resolvedFileCache = new Map<string, CachedDiscussionFile>();
const inFlightFileFetches = new Map<string, Promise<CachedDiscussionFile>>();

export function extractDiscussionFileId(urlOrId?: string): string {
  const raw = (urlOrId || "").trim();
  if (!raw) return "";

  let base = raw;
  const pathMatch = raw.match(/\/api\/discussions\/files\/([^/?#]+)/i);
  if (pathMatch && pathMatch[1]) {
    base = pathMatch[1];
  } else if (raw.includes("/")) {
    const cleanPath = raw.split("?")[0].split("#")[0];
    base = cleanPath.split("/").pop() || "";
  }

  // Filenames look like "att-1732...-abc12.pdf" -> document ID is "att-1732...-abc12"
  const dotIdx = base.indexOf(".");
  const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  return stem.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const raw = String(reader.result || "");
      const commaIdx = raw.indexOf(",");
      resolve(commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw);
    };
    reader.onerror = () => reject(new Error("Failed to read file bytes."));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], {
    type: mimeType || "application/octet-stream",
  });
}

export async function mirrorFileToFirestore(input: {
  fileId: string;
  uploaderUid: string;
  blob: Blob;
  name: string;
  mimeType: string;
}): Promise<boolean> {
  const safeId = extractDiscussionFileId(input.fileId);
  if (!safeId || !input.uploaderUid) return false;

  const cleanMime =
    (input.mimeType || input.blob.type || "application/octet-stream")
      .split(";")[0]
      .trim()
      .slice(0, 120) || "application/octet-stream";
  const cleanName = (input.name || "attachment").trim().slice(0, 180) || "attachment";

  if (!resolvedFileCache.has(safeId)) {
    resolvedFileCache.set(safeId, {
      blob: input.blob,
      objectUrl: URL.createObjectURL(input.blob),
      mimeType: cleanMime,
      name: cleanName,
    });
  }

  if (input.blob.size === 0 || input.blob.size > MAX_FIRESTORE_MIRROR_BYTES) {
    return false;
  }

  try {
    const base64 = await blobToBase64(input.blob);
    if (!base64) return false;

    const rootRef = doc(db, "discussionFiles", safeId);

    if (base64.length <= CHUNK_BASE64_SIZE) {
      await setDoc(rootRef, {
        id: safeId,
        uploaderUid: input.uploaderUid,
        name: cleanName,
        mimeType: cleanMime,
        size: Math.max(1, Math.round(input.blob.size)),
        chunkCount: 0,
        inlineBase64: base64,
        createdAt: serverTimestamp(),
      });
      return true;
    }

    const chunks: string[] = [];
    for (let i = 0; i < base64.length; i += CHUNK_BASE64_SIZE) {
      chunks.push(base64.slice(i, i + CHUNK_BASE64_SIZE));
    }

    await setDoc(rootRef, {
      id: safeId,
      uploaderUid: input.uploaderUid,
      name: cleanName,
      mimeType: cleanMime,
      size: Math.max(1, Math.round(input.blob.size)),
      chunkCount: chunks.length,
      createdAt: serverTimestamp(),
    });

    // Write chunks in small batches of 8 to respect Firestore commit payload bounds
    for (let start = 0; start < chunks.length; start += 8) {
      const batch = writeBatch(db);
      const slice = chunks.slice(start, start + 8);
      slice.forEach((chunkData, offset) => {
        const idx = start + offset;
        const chunkRef = doc(db, "discussionFiles", safeId, "chunks", String(idx));
        batch.set(chunkRef, {
          id: String(idx),
          fileId: safeId,
          index: idx,
          data: chunkData,
        });
      });
      await batch.commit();
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchDiscussionFileFromFirestore(
  fileIdOrUrl: string,
  fallbackMime = "application/octet-stream"
): Promise<CachedDiscussionFile> {
  const safeId = extractDiscussionFileId(fileIdOrUrl);
  if (!safeId) {
    throw new Error("Attachment reference is missing.");
  }

  const cached = resolvedFileCache.get(safeId);
  if (cached) {
    return cached;
  }

  const existingPromise = inFlightFileFetches.get(safeId);
  if (existingPromise) {
    return existingPromise;
  }

  const loadPromise = (async (): Promise<CachedDiscussionFile> => {
    const retryDelaysMs = [0, 450, 900, 1600];
    let lastErrorMessage = "Attachment file is unavailable.";

    for (let attempt = 0; attempt < retryDelaysMs.length; attempt += 1) {
      if (retryDelaysMs[attempt] > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
      }

      const snap = await getDoc(doc(db, "discussionFiles", safeId));
      if (!snap.exists()) {
        lastErrorMessage = "Attachment file is unavailable.";
        continue;
      }

      const data = snap.data() as Record<string, unknown>;
      const mimeType =
        (typeof data.mimeType === "string" && data.mimeType.trim()) ||
        fallbackMime ||
        "application/octet-stream";
      const name =
        (typeof data.name === "string" && data.name.trim()) || "attachment";
      const chunkCount =
        typeof data.chunkCount === "number" ? Math.max(0, Math.round(data.chunkCount)) : 0;

      let fullBase64 = "";
      if (chunkCount === 0 && typeof data.inlineBase64 === "string") {
        fullBase64 = data.inlineBase64;
      } else if (chunkCount > 0) {
        const chunksSnap = await getDocs(
          query(
            collection(db, "discussionFiles", safeId, "chunks"),
            orderBy("index", "asc")
          )
        );
        if (chunksSnap.size < chunkCount && attempt < retryDelaysMs.length - 1) {
          lastErrorMessage = "Attachment chunks still syncing.";
          continue;
        }
        const parts: string[] = [];
        chunksSnap.forEach((cDoc) => {
          const cData = cDoc.data() as Record<string, unknown>;
          if (typeof cData.data === "string") {
            parts.push(cData.data);
          }
        });
        fullBase64 = parts.join("");
      }

      if (!fullBase64) {
        lastErrorMessage = "Attachment data is empty.";
        continue;
      }

      const blob = base64ToBlob(fullBase64, mimeType);
      const objectUrl = URL.createObjectURL(blob);
      const entry: CachedDiscussionFile = {
        blob,
        objectUrl,
        mimeType,
        name,
      };
      resolvedFileCache.set(safeId, entry);
      return entry;
    }

    throw new Error(lastErrorMessage);
  })();

  inFlightFileFetches.set(safeId, loadPromise);
  try {
    return await loadPromise;
  } finally {
    inFlightFileFetches.delete(safeId);
  }
}

export function getCachedDiscussionFile(
  fileIdOrUrl?: string
): CachedDiscussionFile | null {
  const safeId = extractDiscussionFileId(fileIdOrUrl);
  if (!safeId) return null;
  return resolvedFileCache.get(safeId) ?? null;
}

export function getCachedDiscussionFileUrl(fileIdOrUrl?: string): string | null {
  return getCachedDiscussionFile(fileIdOrUrl)?.objectUrl ?? null;
}
