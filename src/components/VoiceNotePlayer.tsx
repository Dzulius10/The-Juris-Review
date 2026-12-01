import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Mic, Pause, Play } from "lucide-react";
import { DiscussionAttachment } from "../types/journal";
import {
  extractDiscussionFileId,
  fetchDiscussionFileFromFirestore,
  getCachedDiscussionFile,
} from "../utils/discussionFileStore";

interface VoiceNotePlayerProps {
  attachment: DiscussionAttachment;
  isOwn?: boolean;
  hideDownload?: boolean;
  onPlaybackEnded?: () => void;
}

const SPEED_OPTIONS = [1, 1.5, 2] as const;

function formatAudioSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function buildFallbackWaveform(seedStr: string, count = 28): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    hash = Math.imul(hash ^ (i + 7), 2246822519);
    const norm = Math.abs(hash % 74) + 20;
    bars.push(norm);
  }
  return bars;
}

function resampleWaveform(
  peaks: number[] | undefined,
  seedStr: string,
  count = 28
): number[] {
  if (!Array.isArray(peaks) || peaks.length === 0) {
    return buildFallbackWaveform(seedStr, count);
  }
  if (peaks.length === count) return peaks;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const srcIdx = Math.min(
      peaks.length - 1,
      Math.floor((i / count) * peaks.length)
    );
    out.push(Math.max(14, Math.min(100, Math.round(peaks[srcIdx] || 20))));
  }
  return out;
}

async function decodeBlobDurationSeconds(blob: Blob): Promise<number | null> {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const buf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
      return decoded.duration;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}

function waitForAudioReady(audio: HTMLAudioElement, timeoutMs = 2500): Promise<void> {
  if (audio.readyState >= 1) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const cleanup = () => {
      audio.removeEventListener("canplay", onReady);
      audio.removeEventListener("loadeddata", onReady);
      audio.removeEventListener("loadedmetadata", onReady);
      audio.removeEventListener("error", onReady);
      window.clearTimeout(timer);
    };
    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const timer = window.setTimeout(onReady, timeoutMs);
    audio.addEventListener("canplay", onReady);
    audio.addEventListener("loadeddata", onReady);
    audio.addEventListener("loadedmetadata", onReady);
    audio.addEventListener("error", onReady);
  });
}

export function VoiceNotePlayer({
  attachment,
  isOwn = false,
  hideDownload = false,
  onPlaybackEnded,
}: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ownedBlobUrlRef = useRef<string | null>(null);
  const resolvedBlobRef = useRef<Blob | null>(null);
  const loadedSourceUrlRef = useRef<string>("");
  const usingMirroredBlobRef = useRef(false);
  const playRequestTokenRef = useRef(0);
  const pendingSeekSecRef = useRef<number | null>(null);
  const durationProbedRef = useRef(false);
  const onPlaybackEndedRef = useRef(onPlaybackEnded);
  onPlaybackEndedRef.current = onPlaybackEnded;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(attachment.durationSec || 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const bars = useMemo(
    () =>
      resampleWaveform(
        attachment.waveform,
        attachment.id || attachment.name,
        28
      ),
    [attachment.waveform, attachment.id, attachment.name]
  );

  const playbackRate = SPEED_OPTIONS[speedIdx];

  const candidateFileIds = useMemo(() => {
    const ids = [
      extractDiscussionFileId(attachment.url),
      extractDiscussionFileId(attachment.id),
      attachment.id,
    ].filter((v): v is string => Boolean(v && v.trim()));
    return Array.from(new Set(ids));
  }, [attachment.id, attachment.url]);

  const setAudioSource = useCallback((nextUrl: string) => {
    const audio = audioRef.current;
    if (!audio || !nextUrl) return;
    if (loadedSourceUrlRef.current === nextUrl && !audio.error) {
      return;
    }
    loadedSourceUrlRef.current = nextUrl;
    audio.src = nextUrl;
    audio.load();
  }, []);

  // Reset player state cleanly whenever the underlying attachment changes
  useEffect(() => {
    playRequestTokenRef.current += 1;
    usingMirroredBlobRef.current = false;
    pendingSeekSecRef.current = null;
    durationProbedRef.current = false;
    resolvedBlobRef.current = null;
    if (ownedBlobUrlRef.current) {
      URL.revokeObjectURL(ownedBlobUrlRef.current);
      ownedBlobUrlRef.current = null;
    }

    let initialUrl = attachment.url || "";
    for (const cid of candidateFileIds) {
      const cached = getCachedDiscussionFile(cid);
      if (cached) {
        initialUrl = cached.objectUrl;
        resolvedBlobRef.current = cached.blob;
        usingMirroredBlobRef.current = true;
        break;
      }
    }

    setIsPlaying(false);
    setIsLoading(false);
    setPlaybackError(null);
    setCurrentTime(0);
    setDuration(attachment.durationSec || 0);

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      if (initialUrl) {
        loadedSourceUrlRef.current = initialUrl;
        audio.src = initialUrl;
        audio.preload = "metadata";
        audio.load();
      } else {
        loadedSourceUrlRef.current = "";
        audio.removeAttribute("src");
      }
    } else {
      loadedSourceUrlRef.current = "";
    }
  }, [attachment.id, attachment.url, attachment.durationSec, candidateFileIds]);

  useEffect(() => {
    return () => {
      if (ownedBlobUrlRef.current) {
        URL.revokeObjectURL(ownedBlobUrlRef.current);
        ownedBlobUrlRef.current = null;
      }
    };
  }, []);

  // Ensure only one voice note plays at a time across the chat feed
  useEffect(() => {
    const onOtherVoiceNotePlay = (event: Event) => {
      const custom = event as CustomEvent<{ id?: string }>;
      if (custom.detail?.id && custom.detail.id !== attachment.id) {
        const audio = audioRef.current;
        if (audio && !audio.paused) {
          audio.pause();
        }
      }
    };
    window.addEventListener("tjr-voicenote-play", onOtherVoiceNotePlay);
    return () => {
      window.removeEventListener("tjr-voicenote-play", onOtherVoiceNotePlay);
    };
  }, [attachment.id]);

  // Keep native audio element events synced with React UI state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const syncDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };

    const handleLoadedMetadata = () => {
      syncDuration();
      audio.playbackRate = playbackRate;
      if (pendingSeekSecRef.current !== null) {
        const target = pendingSeekSecRef.current;
        pendingSeekSecRef.current = null;
        try {
          audio.currentTime = target;
          setCurrentTime(target);
        } catch {
          // Ignore seek errors on unbuffered streams
        }
      }
      if (
        (!Number.isFinite(audio.duration) || audio.duration <= 0) &&
        resolvedBlobRef.current &&
        !durationProbedRef.current
      ) {
        durationProbedRef.current = true;
        void decodeBlobDurationSeconds(resolvedBlobRef.current).then((decoded) => {
          if (decoded && decoded > 0) {
            setDuration(decoded);
          }
        });
      }
    };
    const handleDurationChange = () => {
      syncDuration();
    };
    const handleTimeUpdate = () => {
      const t = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      setCurrentTime(t);
      syncDuration();
    };
    const handleCanPlay = () => {
      setIsLoading(false);
      setPlaybackError(null);
    };
    const handleWaiting = () => {
      if (!audio.paused) {
        setIsLoading(true);
      }
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setIsLoading(false);
      setCurrentTime(0);
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      onPlaybackEndedRef.current?.();
    };
    const handlePause = () => {
      setIsPlaying(false);
      setIsLoading(false);
    };
    const handlePlay = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setPlaybackError(null);
      audio.playbackRate = playbackRate;
      window.dispatchEvent(
        new CustomEvent("tjr-voicenote-play", { detail: { id: attachment.id } })
      );
    };
    const handleError = () => {
      setIsPlaying(false);
      setIsLoading(false);
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("durationchange", handleDurationChange);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("canplay", handleCanPlay);
    audio.addEventListener("playing", handleCanPlay);
    audio.addEventListener("waiting", handleWaiting);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("durationchange", handleDurationChange);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("canplay", handleCanPlay);
      audio.removeEventListener("playing", handleCanPlay);
      audio.removeEventListener("waiting", handleWaiting);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("error", handleError);
    };
  }, [attachment.id, playbackRate]);

  const loadVoiceBlob = useCallback(async (): Promise<{
    blob: Blob;
    objectUrl: string;
  }> => {
    for (const cid of candidateFileIds) {
      const cached = getCachedDiscussionFile(cid);
      if (cached) {
        resolvedBlobRef.current = cached.blob;
        return { blob: cached.blob, objectUrl: cached.objectUrl };
      }
    }

    if (resolvedBlobRef.current && ownedBlobUrlRef.current) {
      return {
        blob: resolvedBlobRef.current,
        objectUrl: ownedBlobUrlRef.current,
      };
    }

    if (attachment.url) {
      try {
        const res = await fetch(attachment.url);
        const ct = (res.headers.get("content-type") || "").toLowerCase();
        if (res.ok && !ct.includes("text/html")) {
          const rawBlob = await res.blob();
          if (rawBlob && rawBlob.size > 0) {
            const mime =
              (rawBlob.type &&
              rawBlob.type !== "application/octet-stream" &&
              !rawBlob.type.includes("text/html")
                ? rawBlob.type
                : attachment.mimeType) || "audio/webm";
            const typedBlob = new Blob([rawBlob], { type: mime });
            if (ownedBlobUrlRef.current) {
              URL.revokeObjectURL(ownedBlobUrlRef.current);
            }
            const objectUrl = URL.createObjectURL(typedBlob);
            ownedBlobUrlRef.current = objectUrl;
            resolvedBlobRef.current = typedBlob;
            return { blob: typedBlob, objectUrl };
          }
        }
      } catch {
        // Fall through cleanly to cross-instance Firestore mirror
      }
    }

    for (const cid of candidateFileIds) {
      try {
        const mirrored = await fetchDiscussionFileFromFirestore(
          cid,
          attachment.mimeType || "audio/webm"
        );
        resolvedBlobRef.current = mirrored.blob;
        return { blob: mirrored.blob, objectUrl: mirrored.objectUrl };
      } catch {
        // Try next candidate ID
      }
    }

    throw new Error("Voice note audio could not be loaded.");
  }, [attachment.mimeType, attachment.url, candidateFileIds]);

  const resolvePlayableSourceAndPlay = async (
    audio: HTMLAudioElement,
    requestToken: number
  ) => {
    usingMirroredBlobRef.current = true;
    const { blob, objectUrl } = await loadVoiceBlob();
    if (requestToken !== playRequestTokenRef.current) return;

    // Recover exact finite duration if MediaRecorder WebM lacked header duration
    if (!duration || !Number.isFinite(duration)) {
      const decodedDur = await decodeBlobDurationSeconds(blob);
      if (decodedDur && decodedDur > 0 && requestToken === playRequestTokenRef.current) {
        setDuration(decodedDur);
      }
    }

    setAudioSource(objectUrl);
    await waitForAudioReady(audio);
    if (requestToken !== playRequestTokenRef.current) return;

    if (audio.ended) {
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    audio.playbackRate = playbackRate;
    await audio.play();
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying || !audio.paused) {
      playRequestTokenRef.current += 1;
      audio.pause();
      return;
    }

    const requestToken = ++playRequestTokenRef.current;
    setPlaybackError(null);
    setIsLoading(true);

    try {
      const currentSrc = loadedSourceUrlRef.current || audio.currentSrc || audio.src;
      if (!currentSrc || audio.error) {
        await resolvePlayableSourceAndPlay(audio, requestToken);
        return;
      }

      if (
        audio.ended ||
        (effectiveDuration > 0 && audio.currentTime >= effectiveDuration - 0.2)
      ) {
        try {
          audio.currentTime = 0;
          setCurrentTime(0);
        } catch {
          // ignore
        }
      }
      audio.playbackRate = playbackRate;
      try {
        await audio.play();
        if (
          (!Number.isFinite(audio.duration) || audio.duration <= 0) &&
          !durationProbedRef.current
        ) {
          durationProbedRef.current = true;
          void loadVoiceBlob()
            .then(({ blob }) => decodeBlobDurationSeconds(blob))
            .then((decoded) => {
              if (decoded && decoded > 0 && mountedCheck()) {
                setDuration(decoded);
              }
            })
            .catch(() => {});
        }
        return;
      } catch {
        if (!usingMirroredBlobRef.current) {
          await resolvePlayableSourceAndPlay(audio, requestToken);
          return;
        }
        throw new Error("Audio could not be decoded in this browser.");
      }
    } catch (err) {
      if (requestToken !== playRequestTokenRef.current) {
        setIsLoading(false);
        return;
      }
      if (!usingMirroredBlobRef.current) {
        try {
          await resolvePlayableSourceAndPlay(audio, requestToken);
          return;
        } catch (fallbackErr) {
          if (requestToken !== playRequestTokenRef.current) return;
          setIsPlaying(false);
          setIsLoading(false);
          setPlaybackError(
            fallbackErr instanceof Error && fallbackErr.message
              ? fallbackErr.message
              : "Could not play voice note in this browser."
          );
          return;
        }
      }
      if (err instanceof DOMException && err.name === "AbortError") {
        setIsPlaying(false);
        setIsLoading(false);
        return;
      }
      setIsPlaying(false);
      setIsLoading(false);
      setPlaybackError(
        "Audio could not be decoded in this browser."
      );
    }

    function mountedCheck() {
      return audioRef.current !== null;
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[nextIdx];
    }
  };

  const handleSeekBar = (barIndex: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const finiteAudioDuration =
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const effective = finiteAudioDuration || duration || attachment.durationSec || 0;
    if (!effective || effective <= 0) return;
    const ratio = (barIndex + 0.5) / bars.length;
    const targetTime = Math.max(0, Math.min(effective, ratio * effective));
    if (audio.readyState < 1) {
      pendingSeekSecRef.current = targetTime;
      setCurrentTime(targetTime);
      return;
    }
    try {
      audio.currentTime = targetTime;
      setCurrentTime(targetTime);
    } catch {
      pendingSeekSecRef.current = targetTime;
      setCurrentTime(targetTime);
    }
  };

  const effectiveDuration = duration > 0 ? duration : attachment.durationSec || 0;
  const progressRatio =
    effectiveDuration > 0
      ? Math.min(1, Math.max(0, currentTime / effectiveDuration))
      : 0;
  const activeBarCount = Math.round(progressRatio * bars.length);

  return (
    <div
      className={`rounded-2xl border p-3 w-full max-w-[300px] sm:max-w-sm space-y-2 ${
        isOwn
          ? "bg-black/90 border-neutral-700"
          : "bg-neutral-950 border-neutral-800"
      }`}
    >
      <audio ref={audioRef} preload="metadata" playsInline className="hidden" />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
          className="w-10 h-10 rounded-full bg-white text-black hover:bg-neutral-200 active:scale-[0.95] flex items-center justify-center shrink-0 cursor-pointer transition-all"
        >
          {isLoading && !isPlaying ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div
            className="h-7 flex items-center gap-[3px]"
            role="group"
            aria-label="Voice note waveform"
          >
            {bars.map((peak, idx) => {
              const filled = idx < activeBarCount;
              return (
                <button
                  key={`${attachment.id}-bar-${idx}`}
                  type="button"
                  onClick={() => handleSeekBar(idx)}
                  aria-label={`Jump to ${Math.round(((idx + 1) / bars.length) * 100)}%`}
                  className="flex-1 h-full flex items-center justify-center cursor-pointer group focus:outline-none"
                >
                  <span
                    className={`w-full rounded-full transition-colors ${
                      filled
                        ? "bg-white"
                        : "bg-neutral-700 group-hover:bg-neutral-500"
                    }`}
                    style={{ height: `${Math.max(16, Math.min(100, peak))}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-neutral-400">
            <span className="inline-flex items-center gap-1">
              <Mic className="w-3 h-3 shrink-0 text-neutral-300" />
              <span>
                {isPlaying || currentTime > 0
                  ? `${formatAudioSeconds(currentTime)} / ${formatAudioSeconds(effectiveDuration)}`
                  : effectiveDuration > 0
                    ? formatAudioSeconds(effectiveDuration)
                    : "Voice note"}
              </span>
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCycleSpeed}
                title="Playback speed"
                aria-label={`Playback speed ${playbackRate}x`}
                className="px-2.5 py-0.5 rounded-full border border-neutral-700 bg-black text-neutral-200 hover:border-white hover:text-white cursor-pointer transition-colors text-[10px] font-mono"
              >
                {playbackRate}×
              </button>
            </div>
          </div>
        </div>
      </div>

      {playbackError && (
        <p className="text-[11px] text-amber-300 pt-1">{playbackError}</p>
      )}
    </div>
  );
}
