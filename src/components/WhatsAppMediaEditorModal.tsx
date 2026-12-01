import { PointerEvent, useEffect, useRef, useState } from "react";
import {
  Check,
  Crop,
  Download,
  FileText,
  Film,
  ImagePlus,
  Loader2,
  Pencil,
  RotateCcw,
  RotateCw,
  Send,
  Smile,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { DiscussionAttachment } from "../types/journal";

export interface MediaEditorTextOverlay {
  id: string;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
}

export interface MediaEditorEmojiStamp {
  id: string;
  emoji: string;
  xPct: number;
  yPct: number;
}

export interface MediaEditorStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export interface MediaEditorCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EditableMediaDraft {
  id: string;
  file?: File;
  existingAttachment?: DiscussionAttachment;
  kind: "image" | "video" | "file";
  name: string;
  mimeType: string;
  originalPreviewUrl: string;
  rotatedPreviewUrl: string;
  previewUrl: string;
  size: number;
  viewOnce: boolean;
  hdQuality: boolean;
  rotationDeg: number;
  aspectPreset: "original" | "free" | "1:1" | "4:3" | "16:9";
  cropRect: MediaEditorCropRect;
  strokes: MediaEditorStroke[];
  texts: MediaEditorTextOverlay[];
  stickers: MediaEditorEmojiStamp[];
}

export interface EditedMediaOutputItem {
  id: string;
  file?: File;
  existingAttachment?: DiscussionAttachment;
  kind: "image" | "video" | "file";
  name: string;
  mimeType: string;
  size: number;
  viewOnce: boolean;
}

interface WhatsAppMediaEditorModalProps {
  open: boolean;
  initialFiles?: File[];
  initialAttachment?: DiscussionAttachment | null;
  initialCaption?: string;
  roomTitle: string;
  maxItems?: number;
  submitting?: boolean;
  onClose: () => void;
  onQueueOnly?: (items: EditedMediaOutputItem[], caption: string) => Promise<void> | void;
  onSend: (items: EditedMediaOutputItem[], caption: string) => Promise<void> | void;
}

const DEFAULT_CROP_RECT: MediaEditorCropRect = { x: 0, y: 0, w: 1, h: 1 };

const PEN_COLORS = [
  "#ffffff",
  "#ef4444",
  "#facc15",
  "#22c55e",
  "#38bdf8",
  "#a855f7",
  "#000000",
];

const EDITOR_STICKER_EMOJIS = [
  "⚖️",
  "🏛️",
  "📜",
  "🎓",
  "🔥",
  "❤️",
  "😂",
  "👏",
  "💯",
  "🚨",
  "👀",
  "✨",
];

function isCropActive(rect: MediaEditorCropRect): boolean {
  return (
    rect.x > 0.005 ||
    rect.y > 0.005 ||
    rect.w < 0.995 ||
    rect.h < 0.995
  );
}

function clampCropRect(rect: MediaEditorCropRect): MediaEditorCropRect {
  const w = Math.max(0.15, Math.min(1, rect.w));
  const h = Math.max(0.15, Math.min(1, rect.h));
  const x = Math.max(0, Math.min(1 - w, rect.x));
  const y = Math.max(0, Math.min(1 - h, rect.y));
  return { x, y, w, h };
}

function inferKindFromFileOrMime(
  mimeType: string,
  name: string
): "image" | "video" | "file" {
  const m = (mimeType || "").toLowerCase();
  const n = (name || "").toLowerCase();
  if (m.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|avif)$/.test(n)) {
    return "image";
  }
  if (m.startsWith("video/") || /\.(mp4|webm|mov|m4v|mkv)$/.test(n)) {
    return "video";
  }
  return "file";
}

function createDraftFromFile(file: File): EditableMediaDraft {
  const mimeType = file.type || "application/octet-stream";
  const kind = inferKindFromFileOrMime(mimeType, file.name);
  const previewUrl =
    kind === "image" || kind === "video" ? URL.createObjectURL(file) : "";
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    kind,
    name: file.name,
    mimeType,
    originalPreviewUrl: previewUrl,
    rotatedPreviewUrl: previewUrl,
    previewUrl,
    size: file.size,
    viewOnce: false,
    hdQuality: true,
    rotationDeg: 0,
    aspectPreset: "original",
    cropRect: { ...DEFAULT_CROP_RECT },
    strokes: [],
    texts: [],
    stickers: [],
  };
}

function createDraftFromAttachment(att: DiscussionAttachment): EditableMediaDraft {
  const kind =
    att.kind === "image" || att.kind === "video" ? att.kind : "file";
  return {
    id: att.id,
    existingAttachment: att,
    kind,
    name: att.name,
    mimeType: att.mimeType,
    originalPreviewUrl: att.url,
    rotatedPreviewUrl: att.url,
    previewUrl: att.url,
    size: att.size,
    viewOnce: Boolean(att.viewOnce),
    hdQuality: true,
    rotationDeg: 0,
    aspectPreset: "original",
    cropRect: { ...DEFAULT_CROP_RECT },
    strokes: [],
    texts: [],
    stickers: [],
  };
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not load image for editing."));
    el.src = src;
  });
}

async function renderTransformedPreviewUrl(
  originalUrl: string,
  rotationDeg: number,
  cropRect?: MediaEditorCropRect
): Promise<{ url: string; width: number; height: number }> {
  const img = await loadImageElement(originalUrl);
  const natW = Math.max(1, img.naturalWidth || img.width || 1);
  const natH = Math.max(1, img.naturalHeight || img.height || 1);
  const rotQuarter = ((rotationDeg % 360) + 360) % 360;
  const swapped = rotQuarter === 90 || rotQuarter === 270;
  const rotW = swapped ? natH : natW;
  const rotH = swapped ? natW : natH;

  const rotCanvas = document.createElement("canvas");
  rotCanvas.width = rotW;
  rotCanvas.height = rotH;
  const rCtx = rotCanvas.getContext("2d");
  if (!rCtx) {
    throw new Error("Canvas rendering unavailable.");
  }
  rCtx.translate(rotW / 2, rotH / 2);
  rCtx.rotate((rotQuarter * Math.PI) / 180);
  rCtx.drawImage(img, -natW / 2, -natH / 2, natW, natH);

  const safeCrop = cropRect ? clampCropRect(cropRect) : DEFAULT_CROP_RECT;
  const sx = Math.max(0, Math.round(safeCrop.x * rotW));
  const sy = Math.max(0, Math.round(safeCrop.y * rotH));
  const sw = Math.max(1, Math.min(rotW - sx, Math.round(safeCrop.w * rotW)));
  const sh = Math.max(1, Math.min(rotH - sy, Math.round(safeCrop.h * rotH)));

  const maxPreviewDim = 1440;
  const scale = Math.min(1, maxPreviewDim / Math.max(sw, sh));
  const outW = Math.max(1, Math.round(sw * scale));
  const outH = Math.max(1, Math.round(sh * scale));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const oCtx = outCanvas.getContext("2d");
  if (!oCtx) {
    throw new Error("Canvas rendering unavailable.");
  }
  oCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

  const blob = await new Promise<Blob | null>((resolve) =>
    outCanvas.toBlob(resolve, "image/jpeg", 0.9)
  );
  if (!blob) {
    return { url: originalUrl, width: outW, height: outH };
  }
  return {
    url: URL.createObjectURL(blob),
    width: outW,
    height: outH,
  };
}

async function bakeEditedImageToFile(
  draft: EditableMediaDraft
): Promise<{ file?: File; mimeType: string; name: string; size: number }> {
  const cropped = isCropActive(draft.cropRect);
  const hasEdits =
    draft.rotationDeg % 360 !== 0 ||
    cropped ||
    draft.aspectPreset !== "original" ||
    draft.strokes.length > 0 ||
    draft.texts.length > 0 ||
    draft.stickers.length > 0 ||
    !draft.hdQuality;

  if (!hasEdits) {
    return {
      file: draft.file,
      mimeType: draft.mimeType,
      name: draft.name,
      size: draft.size,
    };
  }

  const img = await loadImageElement(draft.originalPreviewUrl);
  const natW = Math.max(1, img.naturalWidth || img.width || 1);
  const natH = Math.max(1, img.naturalHeight || img.height || 1);

  const rotQuarter = ((draft.rotationDeg % 360) + 360) % 360;
  const swapped = rotQuarter === 90 || rotQuarter === 270;
  const rotW = swapped ? natH : natW;
  const rotH = swapped ? natW : natH;

  // Step 1: Rotate original image into intermediate canvas
  const rotCanvas = document.createElement("canvas");
  rotCanvas.width = rotW;
  rotCanvas.height = rotH;
  const rCtx = rotCanvas.getContext("2d");
  if (!rCtx) {
    throw new Error("Canvas rendering unavailable.");
  }
  rCtx.translate(rotW / 2, rotH / 2);
  rCtx.rotate((rotQuarter * Math.PI) / 180);
  rCtx.drawImage(img, -natW / 2, -natH / 2, natW, natH);

  // Step 2: Compute crop rect on rotated canvas
  const safeCrop = clampCropRect(draft.cropRect);
  const sx = Math.max(0, Math.round(safeCrop.x * rotW));
  const sy = Math.max(0, Math.round(safeCrop.y * rotH));
  const cropW = Math.max(1, Math.min(rotW - sx, Math.round(safeCrop.w * rotW)));
  const cropH = Math.max(1, Math.min(rotH - sy, Math.round(safeCrop.h * rotH)));

  const maxDim = draft.hdQuality ? 1920 : 1080;
  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas rendering unavailable.");
  }
  ctx.drawImage(rotCanvas, sx, sy, cropW, cropH, 0, 0, outW, outH);

  // Step 3: Draw freehand strokes
  for (const stroke of draft.strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(2, (stroke.width / 360) * Math.min(outW, outH));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    stroke.points.forEach((pt, idx) => {
      const px = pt.x * outW;
      const py = pt.y * outH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (stroke.points.length === 1) {
      const p0 = stroke.points[0];
      ctx.lineTo(p0.x * outW + 0.5, p0.y * outH + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Step 4: Draw emoji stamps
  for (const stk of draft.stickers) {
    ctx.save();
    const fontSize = Math.max(28, Math.round(Math.min(outW, outH) * 0.12));
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stk.emoji, (stk.xPct / 100) * outW, (stk.yPct / 100) * outH);
    ctx.restore();
  }

  // Step 5: Draw text overlays
  for (const txt of draft.texts) {
    if (!txt.text.trim()) continue;
    ctx.save();
    const fontSize = Math.max(18, Math.round(Math.min(outW, outH) * 0.065));
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const x = (txt.xPct / 100) * outW;
    const y = (txt.yPct / 100) * outH;
    ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
    ctx.strokeStyle = txt.color === "#000000" ? "#ffffff" : "rgba(0,0,0,0.8)";
    ctx.strokeText(txt.text, x, y);
    ctx.fillStyle = txt.color;
    ctx.fillText(txt.text, x, y);
    ctx.restore();
  }

  const outMime = "image/jpeg";
  const quality = draft.hdQuality ? 0.92 : 0.78;
  const blob = await new Promise<Blob | null>((resolve) =>
    outCanvas.toBlob(resolve, outMime, quality)
  );
  if (!blob) {
    return {
      file: draft.file,
      mimeType: draft.mimeType,
      name: draft.name,
      size: draft.size,
    };
  }
  const baseName = draft.name.replace(/\.[^.]+$/, "") || "edited-photo";
  const nextName = `${baseName}-edited.jpg`;
  const bakedFile = new File([blob], nextName, { type: outMime });
  return {
    file: bakedFile,
    mimeType: outMime,
    name: nextName,
    size: bakedFile.size,
  };
}

type CropDragMode = "move" | "nw" | "ne" | "sw" | "se";

export function WhatsAppMediaEditorModal({
  open,
  initialFiles,
  initialAttachment,
  initialCaption = "",
  roomTitle,
  maxItems = 4,
  submitting = false,
  onClose,
  onQueueOnly,
  onSend,
}: WhatsAppMediaEditorModalProps) {
  const [drafts, setDrafts] = useState<EditableMediaDraft[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [caption, setCaption] = useState(initialCaption);
  const [activeTool, setActiveTool] = useState<
    "none" | "crop" | "sticker" | "text" | "draw"
  >("none");
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [textInput, setTextInput] = useState("");
  const [textColor, setTextColor] = useState(PEN_COLORS[0]);
  const [processingSend, setProcessingSend] = useState(false);
  const [applyingCrop, setApplyingCrop] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedOverlay, setSelectedOverlay] = useState<{
    type: "sticker" | "text";
    id: string;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const activeStrokeRef = useRef<MediaEditorStroke | null>(null);
  const draggingItemRef = useRef<{
    type: "text" | "sticker";
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const cropDragRef = useRef<{
    mode: CropDragMode;
    startPt: { x: number; y: number };
    startRect: MediaEditorCropRect;
  } | null>(null);
  const createdBlobUrlsRef = useRef<Set<string>>(new Set());
  const [liveStroke, setLiveStroke] = useState<MediaEditorStroke | null>(null);

  useEffect(() => {
    if (!open) return;
    const initial: EditableMediaDraft[] = [];
    if (initialFiles && initialFiles.length > 0) {
      for (const f of initialFiles.slice(0, maxItems)) {
        const d = createDraftFromFile(f);
        if (d.originalPreviewUrl.startsWith("blob:")) {
          createdBlobUrlsRef.current.add(d.originalPreviewUrl);
        }
        initial.push(d);
      }
    } else if (initialAttachment) {
      initial.push(createDraftFromAttachment(initialAttachment));
    }
    setDrafts(initial);
    setActiveIdx(0);
    setCaption(initialCaption);
    setActiveTool("none");
    setTextInput("");
    setSelectedOverlay(null);
    setLocalError(null);
    setLiveStroke(null);
    activeStrokeRef.current = null;
    cropDragRef.current = null;

    return () => {
      createdBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdBlobUrlsRef.current.clear();
    };
  }, [open, initialFiles, initialAttachment, initialCaption, maxItems]);

  if (!open || drafts.length === 0) return null;

  const current = drafts[Math.min(activeIdx, drafts.length - 1)];
  const isImage = current.kind === "image";
  const isVideo = current.kind === "video";
  const canViewOnce = isImage || isVideo;
  const busy = submitting || processingSend || applyingCrop;

  const updateCurrentDraft = (
    updater: (prev: EditableMediaDraft) => EditableMediaDraft
  ) => {
    setDrafts((prev) =>
      prev.map((item, idx) => (idx === activeIdx ? updater(item) : item))
    );
  };

  const trackBlobUrl = (url: string) => {
    if (url.startsWith("blob:")) {
      createdBlobUrlsRef.current.add(url);
    }
  };

  const syncCropAndRotationPreview = async (
    draftSnapshot: EditableMediaDraft,
    nextRotationDeg: number,
    nextCropRect: MediaEditorCropRect
  ) => {
    setApplyingCrop(true);
    try {
      const rotatedRes =
        nextRotationDeg % 360 !== 0
          ? await renderTransformedPreviewUrl(
              draftSnapshot.originalPreviewUrl,
              nextRotationDeg
            )
          : { url: draftSnapshot.originalPreviewUrl, width: 0, height: 0 };
      if (rotatedRes.url !== draftSnapshot.originalPreviewUrl) {
        trackBlobUrl(rotatedRes.url);
      }

      let croppedUrl = rotatedRes.url;
      if (isCropActive(nextCropRect)) {
        const cropRes = await renderTransformedPreviewUrl(
          draftSnapshot.originalPreviewUrl,
          nextRotationDeg,
          nextCropRect
        );
        croppedUrl = cropRes.url;
        trackBlobUrl(croppedUrl);
      }

      setDrafts((prev) =>
        prev.map((item) =>
          item.id === draftSnapshot.id
            ? {
                ...item,
                rotationDeg: nextRotationDeg,
                cropRect: nextCropRect,
                rotatedPreviewUrl: rotatedRes.url,
                previewUrl: croppedUrl,
              }
            : item
        )
      );
    } catch {
      setLocalError("Could not update crop preview.");
    } finally {
      setApplyingCrop(false);
    }
  };

  const applyAspectPresetCropRect = (
    preset: "original" | "free" | "1:1" | "4:3" | "16:9"
  ) => {
    if (preset === "original") {
      updateCurrentDraft((prev) => ({
        ...prev,
        aspectPreset: "original",
        cropRect: { ...DEFAULT_CROP_RECT },
      }));
      return;
    }
    if (preset === "free") {
      updateCurrentDraft((prev) => ({
        ...prev,
        aspectPreset: "free",
        cropRect: isCropActive(prev.cropRect)
          ? prev.cropRect
          : { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
      }));
      return;
    }
    const imgEl = imgRef.current;
    const natW = Math.max(1, imgEl?.naturalWidth || 100);
    const natH = Math.max(1, imgEl?.naturalHeight || 100);
    const imgRatio = natW / natH;
    const targetRatio =
      preset === "1:1" ? 1 : preset === "4:3" ? 4 / 3 : 16 / 9;

    let wNorm = 1;
    let hNorm = 1;
    if (imgRatio > targetRatio) {
      wNorm = Math.max(0.2, Math.min(1, targetRatio / imgRatio));
      hNorm = 1;
    } else {
      wNorm = 1;
      hNorm = Math.max(0.2, Math.min(1, imgRatio / targetRatio));
    }
    // Leave slight visual inset so handles are effortless to grab on mobile
    wNorm = Math.min(1, wNorm * 0.92);
    hNorm = Math.min(1, hNorm * 0.92);
    updateCurrentDraft((prev) => ({
      ...prev,
      aspectPreset: preset,
      cropRect: clampCropRect({
        x: (1 - wNorm) / 2,
        y: (1 - hNorm) / 2,
        w: wNorm,
        h: hNorm,
      }),
    }));
  };

  const handleToggleCropTool = async () => {
    if (!isImage) return;
    if (activeTool === "crop") {
      await syncCropAndRotationPreview(
        current,
        current.rotationDeg,
        current.cropRect
      );
      setActiveTool("none");
    } else {
      setSelectedOverlay(null);
      if (
        current.rotationDeg % 360 !== 0 &&
        current.rotatedPreviewUrl === current.originalPreviewUrl
      ) {
        await syncCropAndRotationPreview(
          current,
          current.rotationDeg,
          current.cropRect
        );
      }
      setActiveTool("crop");
    }
  };

  const handleSwitchTool = async (
    nextTool: "sticker" | "text" | "draw"
  ) => {
    if (activeTool === "crop") {
      await syncCropAndRotationPreview(
        current,
        current.rotationDeg,
        current.cropRect
      );
    }
    setSelectedOverlay(null);
    setActiveTool((prev) => (prev === nextTool ? "none" : nextTool));
  };

  const handleAddMoreFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, maxItems - drafts.length);
    if (remaining === 0) {
      setLocalError(`Up to ${maxItems} attachments allowed per message.`);
      return;
    }
    const added = Array.from(files).slice(0, remaining).map((f) => {
      const d = createDraftFromFile(f);
      if (d.originalPreviewUrl.startsWith("blob:")) {
        trackBlobUrl(d.originalPreviewUrl);
      }
      return d;
    });
    setDrafts((prev) => {
      const next = [...prev, ...added];
      setActiveIdx(next.length - 1);
      return next;
    });
    setActiveTool("none");
    setLocalError(null);
  };

  const handleRemoveDraft = (idx: number) => {
    if (drafts.length <= 1) {
      onClose();
      return;
    }
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
    setActiveIdx((prev) => Math.max(0, Math.min(prev, drafts.length - 2)));
    setActiveTool("none");
    setSelectedOverlay(null);
  };

  const normalizeStageCoords = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 0.5, y: 0.5 };
    }
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const startCropDrag = (
    e: PointerEvent<HTMLElement>,
    mode: CropDragMode
  ) => {
    e.preventDefault();
    e.stopPropagation();
    stageRef.current?.setPointerCapture?.(e.pointerId);
    cropDragRef.current = {
      mode,
      startPt: normalizeStageCoords(e.clientX, e.clientY),
      startRect: { ...current.cropRect },
    };
  };

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (activeTool === "draw" && isImage) {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      const pt = normalizeStageCoords(e.clientX, e.clientY);
      const stroke: MediaEditorStroke = {
        color: penColor,
        width: 5,
        points: [pt],
      };
      activeStrokeRef.current = stroke;
      setLiveStroke(stroke);
      return;
    }
    if (activeTool !== "crop") {
      setSelectedOverlay(null);
    }
  };

  const handleStagePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (cropDragRef.current && activeTool === "crop") {
      const pt = normalizeStageCoords(e.clientX, e.clientY);
      const drag = cropDragRef.current;
      const dx = pt.x - drag.startPt.x;
      const dy = pt.y - drag.startPt.y;
      const r = drag.startRect;
      const minSize = 0.16;

      let next: MediaEditorCropRect = { ...r };
      if (drag.mode === "move") {
        next.x = Math.max(0, Math.min(1 - r.w, r.x + dx));
        next.y = Math.max(0, Math.min(1 - r.h, r.y + dy));
      } else if (drag.mode === "nw") {
        const right = r.x + r.w;
        const bottom = r.y + r.h;
        const nx = Math.max(0, Math.min(right - minSize, r.x + dx));
        const ny = Math.max(0, Math.min(bottom - minSize, r.y + dy));
        next = { x: nx, y: ny, w: right - nx, h: bottom - ny };
      } else if (drag.mode === "ne") {
        const bottom = r.y + r.h;
        const ny = Math.max(0, Math.min(bottom - minSize, r.y + dy));
        const nw = Math.max(minSize, Math.min(1 - r.x, r.w + dx));
        next = { x: r.x, y: ny, w: nw, h: bottom - ny };
      } else if (drag.mode === "sw") {
        const right = r.x + r.w;
        const nx = Math.max(0, Math.min(right - minSize, r.x + dx));
        const nh = Math.max(minSize, Math.min(1 - r.y, r.h + dy));
        next = { x: nx, y: r.y, w: right - nx, h: nh };
      } else if (drag.mode === "se") {
        const nw = Math.max(minSize, Math.min(1 - r.x, r.w + dx));
        const nh = Math.max(minSize, Math.min(1 - r.y, r.h + dy));
        next = { x: r.x, y: r.y, w: nw, h: nh };
      }

      updateCurrentDraft((prev) => ({
        ...prev,
        aspectPreset: drag.mode === "move" ? prev.aspectPreset : "free",
        cropRect: next,
      }));
      return;
    }

    if (draggingItemRef.current) {
      const pt = normalizeStageCoords(e.clientX, e.clientY);
      const dragging = draggingItemRef.current;
      const nextX = Math.max(4, Math.min(96, pt.x * 100 - dragging.offsetX));
      const nextY = Math.max(4, Math.min(96, pt.y * 100 - dragging.offsetY));
      updateCurrentDraft((prev) =>
        dragging.type === "text"
          ? {
              ...prev,
              texts: prev.texts.map((t) =>
                t.id === dragging.id
                  ? { ...t, xPct: nextX, yPct: nextY }
                  : t
              ),
            }
          : {
              ...prev,
              stickers: prev.stickers.map((s) =>
                s.id === dragging.id
                  ? { ...s, xPct: nextX, yPct: nextY }
                  : s
              ),
            }
      );
      return;
    }

    if (activeTool === "draw" && activeStrokeRef.current) {
      const pt = normalizeStageCoords(e.clientX, e.clientY);
      const updated: MediaEditorStroke = {
        ...activeStrokeRef.current,
        points: [...activeStrokeRef.current.points, pt],
      };
      activeStrokeRef.current = updated;
      setLiveStroke(updated);
    }
  };

  const handleStagePointerUp = () => {
    cropDragRef.current = null;
    draggingItemRef.current = null;
    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      setLiveStroke(null);
      updateCurrentDraft((prev) => ({
        ...prev,
        strokes: [...prev.strokes, finished],
      }));
    }
  };

  const handleAddTextOverlay = () => {
    const clean = textInput.trim();
    if (!clean || !isImage) return;
    const id = `txt-${Date.now()}`;
    updateCurrentDraft((prev) => ({
      ...prev,
      texts: [
        ...prev.texts,
        {
          id,
          text: clean.slice(0, 60),
          color: textColor,
          xPct: 50,
          yPct: 48,
        },
      ],
    }));
    setSelectedOverlay({ type: "text", id });
    setTextInput("");
    setActiveTool("none");
  };

  const handleAddEmojiStamp = (emoji: string) => {
    if (!isImage) return;
    const id = `emp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    updateCurrentDraft((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        {
          id,
          emoji,
          xPct: 50,
          yPct: 45,
        },
      ],
    }));
    setSelectedOverlay({ type: "sticker", id });
    setActiveTool("none");
  };

  const handleDownloadCurrent = async () => {
    try {
      if (isImage) {
        const baked = await bakeEditedImageToFile(current);
        const url = baked.file
          ? URL.createObjectURL(baked.file)
          : current.previewUrl;
        const a = document.createElement("a");
        a.href = url;
        a.download = baked.name || "edited-photo.jpg";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (baked.file) URL.revokeObjectURL(url);
      } else if (current.previewUrl) {
        const a = document.createElement("a");
        a.href = current.previewUrl;
        a.download = current.name || "attachment";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch {
      setLocalError("Unable to export preview locally.");
    }
  };

  const buildOutputsAndRun = async (mode: "send" | "queue") => {
    if (busy) return;
    setProcessingSend(true);
    setLocalError(null);
    try {
      const outputs: EditedMediaOutputItem[] = [];
      for (const item of drafts) {
        if (item.kind === "image") {
          const baked = await bakeEditedImageToFile(item);
          const isEditedExisting =
            item.existingAttachment &&
            baked.file &&
            baked.file !== item.file;
          outputs.push({
            id: item.id,
            file: baked.file,
            existingAttachment: isEditedExisting
              ? undefined
              : item.existingAttachment,
            kind: "image",
            name: baked.name,
            mimeType: baked.mimeType,
            size: baked.size,
            viewOnce: item.viewOnce,
          });
        } else {
          outputs.push({
            id: item.id,
            file: item.file,
            existingAttachment: item.existingAttachment,
            kind: item.kind,
            name: item.name,
            mimeType: item.mimeType,
            size: item.size,
            viewOnce: item.kind === "video" ? item.viewOnce : false,
          });
        }
      }
      if (mode === "queue" && onQueueOnly) {
        await onQueueOnly(outputs, caption.trim());
      } else {
        await onSend(outputs, caption.trim());
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Could not prepare attachments."
      );
    } finally {
      setProcessingSend(false);
    }
  };

  const stageImageSrc =
    activeTool === "crop"
      ? current.rotatedPreviewUrl || current.originalPreviewUrl
      : current.previewUrl;

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Edit attachment before sending"
    >
      <input
        ref={addMoreInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md,.csv,.ppt,.pptx,.xls,.xlsx,.rtf,.zip"
        className="hidden"
        onChange={(e) => {
          handleAddMoreFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Top WhatsApp Circular Controls Bar */}
      <div className="px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Discard and close editor"
          className="w-10 h-10 rounded-full bg-neutral-900/90 border border-neutral-800 hover:border-white text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
          {(isImage || isVideo) && (
            <button
              type="button"
              onClick={() => void handleDownloadCurrent()}
              aria-label="Save copy"
              title="Download preview"
              className="w-10 h-10 rounded-full bg-neutral-900/90 border border-neutral-800 hover:border-white text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
          )}

          {isImage && (
            <>
              <button
                type="button"
                onClick={() =>
                  updateCurrentDraft((prev) => ({
                    ...prev,
                    hdQuality: !prev.hdQuality,
                  }))
                }
                aria-label={current.hdQuality ? "HD Quality On" : "Standard Quality"}
                title={current.hdQuality ? "HD Quality (1920px)" : "Standard Quality (1080px)"}
                className={`h-10 px-3 rounded-full border text-xs font-bold tracking-wider flex items-center justify-center cursor-pointer transition-colors ${
                  current.hdQuality
                    ? "bg-white text-black border-white"
                    : "bg-neutral-900/90 border-neutral-800 text-neutral-300 hover:border-white"
                }`}
              >
                HD
              </button>

              <button
                type="button"
                onClick={() => void handleToggleCropTool()}
                disabled={applyingCrop}
                aria-label="Crop and rotate"
                title="Crop & Rotate"
                className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                  activeTool === "crop"
                    ? "bg-white text-black border-white"
                    : "bg-neutral-900/90 border-neutral-800 text-white hover:border-white"
                }`}
              >
                <Crop className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleSwitchTool("sticker")}
                aria-label="Add emoji sticker"
                title="Stickers"
                className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                  activeTool === "sticker"
                    ? "bg-white text-black border-white"
                    : "bg-neutral-900/90 border-neutral-800 text-white hover:border-white"
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleSwitchTool("text")}
                aria-label="Add text overlay"
                title="Add text overlay (Aa)"
                className={`w-10 h-10 rounded-full border font-bold text-sm flex items-center justify-center cursor-pointer transition-colors ${
                  activeTool === "text"
                    ? "bg-white text-black border-white"
                    : "bg-neutral-900/90 border-neutral-800 text-white hover:border-white"
                }`}
              >
                Aa
              </button>

              <button
                type="button"
                onClick={() => void handleSwitchTool("draw")}
                aria-label="Draw on photo"
                title="Draw"
                className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                  activeTool === "draw"
                    ? "bg-white text-black border-white"
                    : "bg-neutral-900/90 border-neutral-800 text-white hover:border-white"
                }`}
              >
                <Pencil className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Contextual Secondary Sub-Toolbar */}
      {isImage && activeTool === "crop" && (
        <div className="px-3 sm:px-4 pb-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 z-20 shrink-0">
          <button
            type="button"
            disabled={applyingCrop}
            onClick={() => {
              const nextRot = (current.rotationDeg + 90) % 360;
              void syncCropAndRotationPreview(current, nextRot, { ...DEFAULT_CROP_RECT });
            }}
            className="px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-700 hover:border-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Rotate</span>
          </button>
          {(["original", "free", "1:1", "4:3", "16:9"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyAspectPresetCropRect(preset)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer capitalize ${
                current.aspectPreset === preset
                  ? "bg-white text-black border-white font-semibold"
                  : "bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white"
              }`}
            >
              {preset}
            </button>
          ))}
          <button
            type="button"
            disabled={applyingCrop}
            onClick={() => {
              updateCurrentDraft((prev) => ({
                ...prev,
                rotationDeg: 0,
                aspectPreset: "original",
                cropRect: { ...DEFAULT_CROP_RECT },
                rotatedPreviewUrl: prev.originalPreviewUrl,
                previewUrl: prev.originalPreviewUrl,
              }));
            }}
            className="px-2.5 py-1.5 rounded-full bg-neutral-900 border border-neutral-700 hover:border-white text-xs text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={applyingCrop}
            onClick={() => void handleToggleCropTool()}
            className="px-3.5 py-1.5 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      )}

      {isImage && activeTool === "draw" && (
        <div className="px-4 pb-2 flex flex-wrap items-center justify-center gap-2 z-20 shrink-0">
          {PEN_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setPenColor(c)}
              aria-label={`Select color ${c}`}
              className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                penColor === c ? "border-white scale-115" : "border-neutral-600"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
          <button
            type="button"
            onClick={() =>
              updateCurrentDraft((prev) => ({
                ...prev,
                strokes: prev.strokes.slice(0, -1),
              }))
            }
            disabled={current.strokes.length === 0}
            className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-700 text-xs text-neutral-200 hover:border-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {isImage && activeTool === "sticker" && (
        <div className="px-4 pb-2 flex flex-wrap items-center justify-center gap-1.5 z-20 shrink-0">
          {EDITOR_STICKER_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => handleAddEmojiStamp(em)}
              className="w-9 h-9 rounded-full bg-neutral-900 border border-neutral-800 hover:border-white text-lg flex items-center justify-center cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {isImage && activeTool === "text" && (
        <div className="px-4 pb-2 flex flex-wrap items-center justify-center gap-2 z-20 shrink-0">
          <div className="flex items-center gap-1.5 bg-neutral-900 border border-neutral-700 rounded-full px-3 py-1">
            <Type className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddTextOverlay();
                }
              }}
              placeholder="Type text to place on photo..."
              maxLength={60}
              autoFocus
              className="bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none w-44 sm:w-56"
            />
          </div>
          <div className="flex items-center gap-1">
            {PEN_COLORS.slice(0, 5).map((c) => (
              <button
                key={`txt-col-${c}`}
                type="button"
                onClick={() => setTextColor(c)}
                className={`w-5 h-5 rounded-full border cursor-pointer ${
                  textColor === c ? "border-white scale-110" : "border-neutral-600"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={handleAddTextOverlay}
            disabled={!textInput.trim()}
            className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
          >
            Place
          </button>
        </div>
      )}

      {/* Main Media Preview Canvas */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-3 py-2 overflow-hidden relative">
        {isImage ? (
          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            className={`relative max-w-full max-h-full overflow-hidden rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-center touch-none ${
              activeTool === "draw" ? "cursor-crosshair" : ""
            }`}
          >
            <img
              ref={imgRef}
              src={stageImageSrc}
              alt={current.name}
              draggable={false}
              className="max-h-[58vh] max-w-full object-contain block"
            />

            {/* Interactive WhatsApp-Style Crop Box Overlay */}
            {activeTool === "crop" && (
              <>
                {/* Darkened outer scrim using 4 strips */}
                <div
                  className="absolute left-0 top-0 right-0 bg-black/60 pointer-events-none"
                  style={{ height: `${current.cropRect.y * 100}%` }}
                />
                <div
                  className="absolute left-0 right-0 bottom-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${(current.cropRect.y + current.cropRect.h) * 100}%`,
                  }}
                />
                <div
                  className="absolute left-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${current.cropRect.y * 100}%`,
                    height: `${current.cropRect.h * 100}%`,
                    width: `${current.cropRect.x * 100}%`,
                  }}
                />
                <div
                  className="absolute right-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${current.cropRect.y * 100}%`,
                    height: `${current.cropRect.h * 100}%`,
                    left: `${(current.cropRect.x + current.cropRect.w) * 100}%`,
                  }}
                />

                {/* Active Draggable Crop Frame with Rule-of-Thirds & 4 Corner Handles */}
                <div
                  onPointerDown={(e) => startCropDrag(e, "move")}
                  style={{
                    left: `${current.cropRect.x * 100}%`,
                    top: `${current.cropRect.y * 100}%`,
                    width: `${current.cropRect.w * 100}%`,
                    height: `${current.cropRect.h * 100}%`,
                  }}
                  className="absolute border-2 border-white cursor-move touch-none"
                >
                  {/* Rule of thirds gridlines */}
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/35 pointer-events-none" />

                  {/* 4 Corner Handles */}
                  <button
                    type="button"
                    aria-label="Resize crop top left"
                    onPointerDown={(e) => startCropDrag(e, "nw")}
                    className="absolute -top-2.5 -left-2.5 w-6 h-6 flex items-start justify-start cursor-nwse-resize touch-none"
                  >
                    <span className="w-4 h-4 border-t-[3px] border-l-[3px] border-white rounded-tl-xs" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop top right"
                    onPointerDown={(e) => startCropDrag(e, "ne")}
                    className="absolute -top-2.5 -right-2.5 w-6 h-6 flex items-start justify-end cursor-nesw-resize touch-none"
                  >
                    <span className="w-4 h-4 border-t-[3px] border-r-[3px] border-white rounded-tr-xs" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop bottom left"
                    onPointerDown={(e) => startCropDrag(e, "sw")}
                    className="absolute -bottom-2.5 -left-2.5 w-6 h-6 flex items-end justify-start cursor-nesw-resize touch-none"
                  >
                    <span className="w-4 h-4 border-b-[3px] border-l-[3px] border-white rounded-bl-xs" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop bottom right"
                    onPointerDown={(e) => startCropDrag(e, "se")}
                    className="absolute -bottom-2.5 -right-2.5 w-6 h-6 flex items-end justify-end cursor-nwse-resize touch-none"
                  >
                    <span className="w-4 h-4 border-b-[3px] border-r-[3px] border-white rounded-br-xs" />
                  </button>
                </div>
              </>
            )}

            {/* Vector Overlay for Freehand Strokes */}
            {activeTool !== "crop" &&
              (current.strokes.length > 0 || liveStroke) && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {[...current.strokes, ...(liveStroke ? [liveStroke] : [])].map(
                    (stroke, idx) => (
                      <polyline
                        key={`stroke-${idx}`}
                        fill="none"
                        stroke={stroke.color}
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={stroke.points
                          .map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`)
                          .join(" ")}
                      />
                    )
                  )}
                </svg>
              )}

            {/* Draggable Emoji Stamps (with tap-to-select & delete handle) */}
            {activeTool !== "crop" &&
              current.stickers.map((stk) => {
                const isSelected =
                  selectedOverlay?.type === "sticker" &&
                  selectedOverlay.id === stk.id;
                return (
                  <div
                    key={stk.id}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      stageRef.current?.setPointerCapture?.(e.pointerId);
                      setSelectedOverlay({ type: "sticker", id: stk.id });
                      const pt = normalizeStageCoords(e.clientX, e.clientY);
                      draggingItemRef.current = {
                        type: "sticker",
                        id: stk.id,
                        offsetX: pt.x * 100 - stk.xPct,
                        offsetY: pt.y * 100 - stk.yPct,
                      };
                    }}
                    onDoubleClick={() =>
                      updateCurrentDraft((prev) => ({
                        ...prev,
                        stickers: prev.stickers.filter((s) => s.id !== stk.id),
                      }))
                    }
                    title="Drag to move · Tap × or double-tap to remove"
                    style={{
                      left: `${stk.xPct}%`,
                      top: `${stk.yPct}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 p-2 rounded-xl cursor-grab active:cursor-grabbing select-none touch-none ${
                      isSelected ? "border border-dashed border-white bg-black/35" : ""
                    }`}
                  >
                    <span className="text-4xl drop-shadow-lg block leading-none">
                      {stk.emoji}
                    </span>
                    {isSelected && (
                      <button
                        type="button"
                        aria-label="Remove sticker"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOverlay(null);
                          updateCurrentDraft((prev) => ({
                            ...prev,
                            stickers: prev.stickers.filter((s) => s.id !== stk.id),
                          }));
                        }}
                        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white text-black flex items-center justify-center shadow-md cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

            {/* Draggable Text Overlays (with tap-to-select & delete handle) */}
            {activeTool !== "crop" &&
              current.texts.map((txt) => {
                const isSelected =
                  selectedOverlay?.type === "text" &&
                  selectedOverlay.id === txt.id;
                return (
                  <div
                    key={txt.id}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      stageRef.current?.setPointerCapture?.(e.pointerId);
                      setSelectedOverlay({ type: "text", id: txt.id });
                      const pt = normalizeStageCoords(e.clientX, e.clientY);
                      draggingItemRef.current = {
                        type: "text",
                        id: txt.id,
                        offsetX: pt.x * 100 - txt.xPct,
                        offsetY: pt.y * 100 - txt.yPct,
                      };
                    }}
                    onDoubleClick={() =>
                      updateCurrentDraft((prev) => ({
                        ...prev,
                        texts: prev.texts.filter((t) => t.id !== txt.id),
                      }))
                    }
                    title="Drag to move · Tap × or double-tap to remove"
                    style={{
                      left: `${txt.xPct}%`,
                      top: `${txt.yPct}%`,
                      color: txt.color,
                      textShadow:
                        txt.color === "#000000"
                          ? "0 1px 4px rgba(255,255,255,0.9)"
                          : "0 2px 6px rgba(0,0,0,0.95)",
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-2 rounded-lg bg-black/25 font-bold text-base sm:text-xl whitespace-nowrap cursor-grab active:cursor-grabbing select-none touch-none ${
                      isSelected ? "border border-dashed border-white" : ""
                    }`}
                  >
                    {txt.text}
                    {isSelected && (
                      <button
                        type="button"
                        aria-label="Remove text overlay"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOverlay(null);
                          updateCurrentDraft((prev) => ({
                            ...prev,
                            texts: prev.texts.filter((t) => t.id !== txt.id),
                          }));
                        }}
                        className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-white text-black flex items-center justify-center shadow-md cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        ) : isVideo ? (
          <div className="w-full max-w-xl rounded-2xl overflow-hidden bg-neutral-950 border border-neutral-800 flex flex-col items-center">
            <video
              src={current.previewUrl}
              controls
              playsInline
              className="w-full max-h-[55vh] bg-black"
            />
            <div className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-neutral-300 border-t border-neutral-900">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Film className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{current.name}</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                {(current.size / (1024 * 1024)).toFixed(1)} MB
              </span>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md rounded-2xl bg-neutral-900 border border-neutral-800 p-6 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-black border border-neutral-800 text-white flex items-center justify-center mx-auto">
              <FileText className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="media-editor-filename"
                className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400"
              >
                Edit Attachment Name
              </label>
              <input
                id="media-editor-filename"
                type="text"
                value={current.name}
                onChange={(e) =>
                  updateCurrentDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl bg-black border border-neutral-700 text-xs text-white text-center focus:outline-none focus:border-white"
              />
            </div>
            <p className="text-[11px] font-mono text-neutral-400">
              {current.mimeType} · {(current.size / 1024).toFixed(1)} KB
            </p>
          </div>
        )}
      </div>

      {/* Multi-Attachment Strip */}
      {drafts.length > 1 && (
        <div className="px-4 py-1.5 flex items-center justify-center gap-2 overflow-x-auto shrink-0">
          {drafts.map((item, idx) => (
            <div
              key={item.id}
              className={`relative group rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                idx === activeIdx
                  ? "border-white scale-105"
                  : "border-neutral-800 opacity-70 hover:opacity-100"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveIdx(idx);
                  setActiveTool("none");
                  setSelectedOverlay(null);
                }}
                className="w-12 h-12 bg-neutral-900 flex items-center justify-center cursor-pointer"
              >
                {item.kind === "image" ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                ) : item.kind === "video" ? (
                  <Film className="w-5 h-5 text-white" />
                ) : (
                  <FileText className="w-5 h-5 text-white" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleRemoveDraft(idx)}
                aria-label={`Remove ${item.name}`}
                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {localError && (
        <p className="text-center text-xs text-red-400 px-4 pb-1 shrink-0">
          {localError}
        </p>
      )}

      {canViewOnce && current.viewOnce && (
        <p className="text-center text-[11px] font-medium text-neutral-300 px-4 pb-1 shrink-0">
          Photo/video set to view once — recipient can open it 1 time.
        </p>
      )}

      {/* WhatsApp Caption Bar + View-Once (1) Toggle */}
      <div className="px-3 sm:px-5 pt-1 pb-2 shrink-0">
        <div className="max-w-2xl mx-auto rounded-full bg-neutral-900 border border-neutral-800 px-2.5 py-1.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => addMoreInputRef.current?.click()}
            disabled={busy || drafts.length >= maxItems}
            aria-label="Add another attachment"
            title="Add more media"
            className="w-9 h-9 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800 disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <ImagePlus className="w-5 h-5" />
          </button>

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add a caption..."
            className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-neutral-400 focus:outline-none py-1"
          />

          {canViewOnce && (
            <button
              type="button"
              onClick={() =>
                updateCurrentDraft((prev) => ({
                  ...prev,
                  viewOnce: !prev.viewOnce,
                }))
              }
              aria-label={
                current.viewOnce ? "Disable view once" : "Set to view once"
              }
              aria-pressed={current.viewOnce}
              title={
                current.viewOnce
                  ? "View once enabled (tap to turn off)"
                  : "Set to view once (1)"
              }
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-all ${
                current.viewOnce
                  ? "bg-white text-black font-bold ring-2 ring-white/40"
                  : "border border-dashed border-neutral-500 text-neutral-200 hover:border-white"
              }`}
            >
              <span className="text-xs font-mono font-bold leading-none">1</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Recipient Pill + Queue/Send Controls */}
      <div className="px-3 sm:px-5 pb-4 pt-1 shrink-0">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-3.5 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-200 truncate max-w-[220px] sm:max-w-xs">
              {roomTitle}
            </span>
            {onQueueOnly && (
              <button
                type="button"
                onClick={() => void buildOutputsAndRun("queue")}
                disabled={busy}
                title="Save edits back to draft composer"
                className="px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-700 hover:border-white text-xs font-medium text-neutral-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Keep in draft</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void buildOutputsAndRun("send")}
            disabled={busy}
            aria-label="Send edited attachments"
            className="w-12 h-12 rounded-full bg-white text-black hover:bg-neutral-200 disabled:opacity-50 flex items-center justify-center cursor-pointer shrink-0 shadow-xl transition-transform active:scale-95"
          >
            {busy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5 ml-0.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
