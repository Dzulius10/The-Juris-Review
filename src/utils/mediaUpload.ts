export interface UploadedMediaResult {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: "image" | "video";
  url: string;
}

const MAX_MEDIA_BYTES = 50 * 1024 * 1024;

export function isValidSavedMediaUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return true;
  return (
    clean.startsWith("https://") ||
    /^\/api\/(media|discussions)\/files\/[a-zA-Z0-9._-]+$/.test(clean)
  );
}

export async function uploadEditorialMedia(
  file: File
): Promise<UploadedMediaResult> {
  if (file.size === 0) {
    throw new Error("The selected file is empty.");
  }
  if (file.size > MAX_MEDIA_BYTES) {
    throw new Error("Media file must be 50 MB or smaller.");
  }

  const isPicture =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(file.name);
  const isVideo =
    file.type.startsWith("video/") ||
    /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name);

  if (!isPicture && !isVideo) {
    throw new Error(
      "Please select a picture (PNG, JPG, WebP, GIF) or video (MP4, WebM, MOV)."
    );
  }

  const res = await fetch("/api/media/upload", {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-file-name": encodeURIComponent(file.name || "media"),
    },
    body: file,
  });

  const data = (await res.json().catch(() => ({}))) as UploadedMediaResult & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Unable to upload media file.");
  }
  return data;
}
