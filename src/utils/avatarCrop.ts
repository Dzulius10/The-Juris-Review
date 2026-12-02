const MAX_AVATAR_DATA_URL_LEN = 55_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unsupported or corrupted image file."));
    img.src = src;
  });
}

export async function cropAvatarToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a PNG, JPG, or WebP picture.");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Profile picture must be under 15 MB.");
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);
  const srcW = img.naturalWidth || img.width || 160;
  const srcH = img.naturalHeight || img.height || 160;
  const side = Math.max(1, Math.min(srcW, srcH));
  const sx = Math.max(0, Math.floor((srcW - side) / 2));
  const sy = Math.max(0, Math.floor((srcH - side) / 2));

  const attempts: Array<{ size: number; quality: number }> = [
    { size: 160, quality: 0.82 },
    { size: 160, quality: 0.7 },
    { size: 128, quality: 0.68 },
    { size: 96, quality: 0.62 },
    { size: 64, quality: 0.55 },
    { size: 48, quality: 0.5 },
  ];

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    if (
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawDataUrl) &&
      rawDataUrl.length <= MAX_AVATAR_DATA_URL_LEN
    ) {
      return rawDataUrl;
    }
    throw new Error("Image processing is unavailable in this browser.");
  }

  for (const { size, quality } of attempts) {
    canvas.width = size;
    canvas.height = size;
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    const out = canvas.toDataURL("image/jpeg", quality);
    if (out.length <= MAX_AVATAR_DATA_URL_LEN) {
      return out;
    }
  }

  throw new Error("Picture is too detailed to compress. Please choose another photo.");
}

const MAX_NOTICE_DATA_URL_LEN = 175_000;

export async function compressNoticeImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
    throw new Error("Please select a PNG, JPG, WebP, or GIF picture.");
  }
  if (file.size > 16 * 1024 * 1024) {
    throw new Error("Directive picture must be under 16 MB.");
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawDataUrl) &&
    rawDataUrl.length <= MAX_NOTICE_DATA_URL_LEN
  ) {
    return rawDataUrl;
  }

  const img = await loadImage(rawDataUrl);
  const srcW = img.naturalWidth || img.width || 960;
  const srcH = img.naturalHeight || img.height || 540;

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1024, quality: 0.84 },
    { maxDim: 920, quality: 0.78 },
    { maxDim: 800, quality: 0.72 },
    { maxDim: 680, quality: 0.68 },
    { maxDim: 560, quality: 0.62 },
    { maxDim: 440, quality: 0.56 },
    { maxDim: 340, quality: 0.5 },
  ];

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Image processing is unavailable in this browser.");
  }

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, width, height);
    const out = canvas.toDataURL("image/jpeg", quality);
    if (out.length <= MAX_NOTICE_DATA_URL_LEN) {
      return out;
    }
  }

  throw new Error("Picture is too detailed to compress. Please choose a simpler photo.");
}

