import { ChatImageAttachment } from "../types/journal";

const MAX_DIMENSION = 1400;
const JPEG_QUALITY = 0.84;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error(`Unable to read ${file.name}.`));
      }
    };
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unsupported image format."));
    img.src = src;
  });
}

async function compressImageFile(file: File): Promise<ChatImageAttachment> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const rawMime = file.type && file.type.startsWith("image/") ? file.type : "image/jpeg";

  // Keep small PNG/JPEG/WebP files crisp without re-encoding
  if (file.size <= 450 * 1024 && /^image\/(png|jpeg|webp)$/i.test(rawMime)) {
    return {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || "Uploaded image",
      mimeType: rawMime,
      dataUrl: rawDataUrl,
    };
  }

  try {
    const img = await loadImageElement(rawDataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error("Empty image dimensions.");
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas unavailable.");
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outMime = "image/jpeg";
    const outDataUrl = canvas.toDataURL(outMime, JPEG_QUALITY);
    return {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || "Uploaded image",
      mimeType: outMime,
      dataUrl: outDataUrl,
    };
  } catch {
    return {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || "Uploaded image",
      mimeType: /^image\/(png|jpeg|webp|gif)$/i.test(rawMime) ? rawMime : "image/jpeg",
      dataUrl: rawDataUrl,
    };
  }
}

export async function prepareImageAttachments(
  files: FileList | File[],
  existingCount = 0,
  maxTotal = 4
): Promise<{ attachments: ChatImageAttachment[]; warning: string | null }> {
  const list = Array.from(files);
  const mediaFiles = list.filter(
    (f) =>
      f.type.startsWith("image/") ||
      f.type.startsWith("video/") ||
      /\.(png|jpe?g|webp|gif|bmp|heic|heif|mp4|webm|mov|m4v|ogv|ogg)$/i.test(
        f.name
      )
  );

  if (mediaFiles.length === 0) {
    return {
      attachments: [],
      warning:
        "Please choose a picture (PNG, JPG, WebP) or video (MP4, WebM, MOV).",
    };
  }

  const remainingSlots = Math.max(0, maxTotal - existingCount);
  if (remainingSlots === 0) {
    return {
      attachments: [],
      warning: `You can attach up to ${maxTotal} pictures or videos per question.`,
    };
  }

  const selected = mediaFiles.slice(0, remainingSlots);
  const attachments: ChatImageAttachment[] = [];
  const skippedNotes: string[] = [];

  for (const file of selected) {
    const isVideo =
      file.type.startsWith("video/") ||
      /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name);
    if (isVideo) {
      if (file.size > 16 * 1024 * 1024) {
        skippedNotes.push(`${file.name} exceeds 16 MB AI video limit`);
        continue;
      }
      const rawDataUrl = await readFileAsDataUrl(file);
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "mp4";
      const fallbackMime =
        ext === "webm"
          ? "video/webm"
          : ext === "mov"
            ? "video/quicktime"
            : ext === "ogv" || ext === "ogg"
              ? "video/ogg"
              : "video/mp4";
      attachments.push({
        id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name || "Uploaded video",
        mimeType: file.type.startsWith("video/") ? file.type : fallbackMime,
        dataUrl: rawDataUrl,
      });
    } else {
      attachments.push(await compressImageFile(file));
    }
  }

  const warningParts: string[] = [];
  if (mediaFiles.length > remainingSlots) {
    warningParts.push(
      `Attached ${selected.length} item(s) (maximum ${maxTotal} per message).`
    );
  }
  if (skippedNotes.length > 0) {
    warningParts.push(skippedNotes.join(". "));
  }

  return {
    attachments,
    warning: warningParts.length > 0 ? warningParts.join(" ") : null,
  };
}

export function extractBase64FromDataUrl(
  dataUrl: string
): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return {
    mimeType: match[1],
    data: match[2],
  };
}
