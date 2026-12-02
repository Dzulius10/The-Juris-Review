import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Phone,
  PhoneOff,
  PictureInPicture2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { StudentProfile } from "../types/journal";
import { subscribeMemberDirectory } from "../firebase";

function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = String(Math.floor((safe % 3600) / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return hrs > 0 ? `${String(hrs).padStart(2, "0")}:${mins}:${secs}` : `${mins}:${secs}`;
}

export interface CallPeerInfo {
  peerId: string;
  uid: string;
  displayName: string;
  track: string;
  country: string;
  mode: "audio" | "video";
  muted: boolean;
  videoOff: boolean;
  p2pPeers?: string[];
}

interface DiscussionCallPanelProps {
  roomId: string;
  roomTitle: string;
  profile: StudentProfile;
  initialMode: "audio" | "video";
  isLargeGroupVoiceChat?: boolean;
  minimized?: boolean;
  onToggleMinimize?: () => void;
  onReturnToRoom?: () => void;
  onClose: () => void;
}

interface RemoteMediaEntry {
  peer: CallPeerInfo;
  stream: MediaStream | null;
  relayVideoUrl: string | null;
  iceState: string;
  relayAudioReceiving: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
  iceCandidatePoolSize: 4,
  bundlePolicy: "max-bundle",
};

function downsampleTo16k(
  samples: Float32Array,
  sourceSampleRate: number
): Float32Array {
  if (!sourceSampleRate || sourceSampleRate === 16000) return samples;
  const ratio = sourceSampleRate / 16000;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += samples[j];
      count += 1;
    }
    out[i] =
      count > 0 ? sum / count : samples[Math.min(start, samples.length - 1)];
  }
  return out;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

function VideoTile({
  stream,
  relayVideoUrl,
  relayAudioReceiving = false,
  muted = false,
  mirror = false,
  compact = false,
  audioOnlyCompact = false,
  fillContainer = false,
  containerClassName,
  hideOverlayLabel = false,
  hiddenAudioOnly = false,
  label,
  sublabel,
  isMicMuted,
  isVideoOff,
  iceState,
  onAudioAutoplayBlocked,
}: {
  stream: MediaStream | null;
  relayVideoUrl?: string | null;
  relayAudioReceiving?: boolean;
  muted?: boolean;
  mirror?: boolean;
  compact?: boolean;
  audioOnlyCompact?: boolean;
  fillContainer?: boolean;
  containerClassName?: string;
  hideOverlayLabel?: boolean;
  hiddenAudioOnly?: boolean;
  label: string;
  sublabel: string;
  isMicMuted: boolean;
  isVideoOff: boolean;
  iceState?: string;
  onAudioAutoplayBlocked?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [liveVideoTracks, setLiveVideoTracks] = useState(0);
  const [liveAudioTracks, setLiveAudioTracks] = useState(0);
  const [isNativePip, setIsNativePip] = useState(false);

  useEffect(() => {
    if (!stream) {
      setLiveVideoTracks(0);
      setLiveAudioTracks(0);
      return;
    }
    const sync = () => {
      setLiveVideoTracks(
        stream
          .getVideoTracks()
          .filter((t) => t.readyState === "live" && t.enabled).length
      );
      setLiveAudioTracks(
        stream.getAudioTracks().filter((t) => t.readyState === "live").length
      );
    };
    sync();
    stream.addEventListener("addtrack", sync);
    stream.addEventListener("removetrack", sync);
    const tracks = stream.getTracks();
    tracks.forEach((t) => {
      t.addEventListener("unmute", sync);
      t.addEventListener("mute", sync);
      t.addEventListener("ended", sync);
    });
    return () => {
      stream.removeEventListener("addtrack", sync);
      stream.removeEventListener("removetrack", sync);
      tracks.forEach((t) => {
        t.removeEventListener("unmute", sync);
        t.removeEventListener("mute", sync);
        t.removeEventListener("ended", sync);
      });
    };
  }, [stream]);

  const isP2pConnected =
    iceState === "connected" || iceState === "completed";
  const showDirectVideo =
    !isVideoOff &&
    liveVideoTracks > 0 &&
    (muted || isP2pConnected || !relayVideoUrl);
  const showRelayVideo =
    !showDirectVideo && !isVideoOff && Boolean(relayVideoUrl);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = showDirectVideo ? stream : null;
    if (showDirectVideo && stream) {
      void v.play().catch(() => {});
    }
    const onEnterPip = () => setIsNativePip(true);
    const onLeavePip = () => setIsNativePip(false);
    v.addEventListener("enterpictureinpicture", onEnterPip);
    v.addEventListener("leavepictureinpicture", onLeavePip);
    return () => {
      v.removeEventListener("enterpictureinpicture", onEnterPip);
      v.removeEventListener("leavepictureinpicture", onLeavePip);
    };
  }, [stream, showDirectVideo, liveVideoTracks]);

  useEffect(() => {
    const el = audioRef.current;
    if (muted || !el) return;
    el.srcObject = stream;
    // Mute the P2P <audio> tag only if relay is actively playing for this peer before P2P locks in
    el.muted = !isP2pConnected && relayAudioReceiving;
    if (stream && liveAudioTracks > 0) {
      void el.play().catch(() => {
        onAudioAutoplayBlocked?.();
      });
    }
  }, [
    stream,
    muted,
    liveAudioTracks,
    isP2pConnected,
    relayAudioReceiving,
    onAudioAutoplayBlocked,
  ]);

  const handleToggleNativePip = async () => {
    const v = videoRef.current;
    if (!v || typeof document === "undefined") return;
    try {
      if (document.pictureInPictureElement === v) {
        await document.exitPictureInPicture();
      } else if (
        document.pictureInPictureEnabled &&
        typeof v.requestPictureInPicture === "function"
      ) {
        await v.requestPictureInPicture();
      }
    } catch {
      // Ignore browser PiP rejection
    }
  };

  const canNativePip =
    showDirectVideo &&
    typeof document !== "undefined" &&
    Boolean(document.pictureInPictureEnabled);

  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  if (hiddenAudioOnly) {
    return !muted ? <audio ref={audioRef} autoPlay playsInline className="hidden" /> : null;
  }

  if (audioOnlyCompact && !showDirectVideo && !showRelayVideo) {
    return (
      <div className="relative overflow-hidden border border-neutral-800/90 bg-neutral-950 text-white rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 min-h-[48px]">
        {!muted && <audio ref={audioRef} autoPlay playsInline className="hidden" />}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white text-black font-display font-semibold text-[11px] flex items-center justify-center shrink-0">
            {initials || "TJR"}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{label}</p>
            <p className="text-[10px] font-mono text-neutral-400 truncate">
              {muted
                ? sublabel
                : isP2pConnected
                  ? "HD Voice"
                  : relayAudioReceiving
                    ? "Live Audio"
                    : "Connecting..."}
            </p>
          </div>
        </div>
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
            isMicMuted ? "bg-neutral-800 text-neutral-400" : "bg-white text-black"
          }`}
          title={isMicMuted ? "Microphone muted" : "Microphone active"}
        >
          {isMicMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-neutral-950 text-white flex flex-col items-center justify-center ${
        containerClassName
          ? containerClassName
          : fillContainer
            ? "w-full h-full"
            : compact
              ? "rounded-xl max-h-24 aspect-video border border-neutral-800/90"
              : "rounded-xl w-full aspect-video border border-neutral-800/90"
      }`}
    >
      {!muted && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {showDirectVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className={`w-full h-full object-cover ${mirror ? "-scale-x-100" : ""}`}
        />
      ) : showRelayVideo && relayVideoUrl ? (
        <img
          src={relayVideoUrl}
          alt={label}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className={`flex flex-col items-center justify-center text-center ${
            compact ? "gap-1 p-1.5" : "gap-1.5 p-2.5"
          }`}
        >
          <div
            className={`rounded-full bg-white text-black font-display font-semibold flex items-center justify-center ${
              compact ? "w-8 h-8 text-[11px]" : "w-11 h-11 text-sm"
            }`}
          >
            {initials || "TJR"}
          </div>
          {!compact && (
            <p className="text-[11px] font-medium text-neutral-300">
              {isVideoOff ? "Voice Only" : "Connecting Video..."}
            </p>
          )}
        </div>
      )}

      {!muted && !compact && !hideOverlayLabel && (
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 border border-neutral-700/80 text-[10px] font-mono text-neutral-200">
          {isP2pConnected
            ? "HD Direct"
            : relayVideoUrl || relayAudioReceiving
              ? "Live Relay"
              : "Connecting..."}
        </span>
      )}

      {canNativePip && !hideOverlayLabel && (
        <button
          type="button"
          onClick={() => void handleToggleNativePip()}
          title={
            isNativePip
              ? "Exit floating browser video"
              : "Pop out video (Picture-in-Picture)"
          }
          aria-label="Toggle Picture-in-Picture video"
          className={`absolute top-2 right-2 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
            compact ? "w-6 h-6" : "w-7 h-7"
          } ${
            isNativePip
              ? "bg-white text-black border-white"
              : "bg-black/80 border-neutral-700 text-neutral-200 hover:border-white hover:text-white"
          }`}
        >
          <PictureInPicture2 className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
        </button>
      )}

      {!hideOverlayLabel && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent flex items-center justify-between gap-2 ${
            compact ? "px-2 py-1.5" : "px-3 py-2"
          }`}
        >
          <div className="min-w-0">
            <p
              className={`font-semibold text-white truncate ${
                compact ? "text-[10px]" : "text-xs"
              }`}
            >
              {label}
            </p>
            {!compact && (
              <p className="text-[10px] font-mono text-neutral-300 truncate">
                {sublabel}
              </p>
            )}
          </div>
          <span
            className={`rounded-full flex items-center justify-center shrink-0 ${
              compact ? "w-5 h-5" : "w-6 h-6"
            } ${
              isMicMuted ? "bg-neutral-800 text-neutral-300" : "bg-white text-black"
            }`}
            title={isMicMuted ? "Microphone muted" : "Microphone active"}
          >
            {isMicMuted ? (
              <MicOff className={compact ? "w-2.5 h-2.5" : "w-3 h-3"} />
            ) : (
              <Mic className={compact ? "w-2.5 h-2.5" : "w-3 h-3"} />
            )}
          </span>
        </div>
      )}
    </div>
  );
}

async function getUserMediaWithTimeout(
  constraints: MediaStreamConstraints,
  timeoutMs = 7000
): Promise<MediaStream> {
  return Promise.race([
    navigator.mediaDevices.getUserMedia(constraints),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("MEDIA_TIMEOUT")), timeoutMs)
    ),
  ]);
}

export function DiscussionCallPanel({
  roomId,
  roomTitle,
  profile,
  initialMode,
  isLargeGroupVoiceChat = false,
  minimized = false,
  onToggleMinimize,
  onReturnToRoom,
  onClose,
}: DiscussionCallPanelProps) {
  const [callMode, setCallMode] = useState<"audio" | "video">(initialMode);
  const [isConnecting, setIsConnecting] = useState(true);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [duplicateAccountError, setDuplicateAccountError] = useState<
    string | null
  >(null);
  const [joinNonce, setJoinNonce] = useState(0);
  const [forceTakeoverNext, setForceTakeoverNext] = useState(false);

  const [listenOnly, setListenOnly] = useState(false);
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [addUserSearch, setAddUserSearch] = useState("");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [directoryMembers, setDirectoryMembers] = useState<Array<{ uid: string; displayName: string; lawLevel: string; country?: string; avatarUrl?: string }>>([]);
  const [ringingUids, setRingingUids] = useState<string[]>([]);

  useEffect(() => {
    if (!participantsOpen) return;
    const unsub = subscribeMemberDirectory(
      (items) => setDirectoryMembers(items),
      () => setDirectoryMembers([])
    );
    return () => unsub();
  }, [participantsOpen]);

  const handleRingUser = async (targetUid: string) => {
    setRingingUids((prev) => [...prev, targetUid]);
    try {
      await fetch("/api/calls/ring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId,
          roomTitle,
          mode: callMode,
          callerUid: profile.uid,
          callerName: profile.displayName,
          callerAvatarUrl: profile.avatarUrl,
          targetUids: [targetUid],
        }),
      });
    } catch {}
  };
  const [speakerActive, setSpeakerActive] = useState(true);
  const [videoOff, setVideoOff] = useState(initialMode === "audio");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<
    Record<string, RemoteMediaEntry>
  >({});
  const [callActiveTimeMs, setCallActiveTimeMs] = useState<number | null>(null);
  const [callSeconds, setCallSeconds] = useState<number>(0);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialModeRef = useRef(initialMode);
  const peerIdRef = useRef(
    `peer-${profile.uid.slice(0, 8)}-${Math.random().toString(36).slice(2, 7)}`
  );
  const transportModeRef = useRef<"ws" | "http">("ws");
  const terminatedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wsPingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollSeqRef = useRef(0);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const mountedRef = useRef(true);

  // Relay audio/video capture & playback refs
  const micMutedRef = useRef(false);
  const videoOffRef = useRef(initialMode === "audio");
  const callModeRef = useRef<"audio" | "video">(initialMode);
  const remotePeersRef = useRef<Record<string, RemoteMediaEntry>>({});
  const peerJoinedAtRef = useRef<Map<string, number>>(new Map());
  const lastRelayAudioAtRef = useRef<Map<string, number>>(new Map());
  const relayAudioCtxRef = useRef<AudioContext | null>(null);
  const relayProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const relaySilentGainRef = useRef<GainNode | null>(null);
  const relaySourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const relayPlayCtxRef = useRef<AudioContext | null>(null);
  const relayPlayNextRef = useRef<Map<string, number>>(new Map());
  const relayVideoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);

  micMutedRef.current = micMuted;
  videoOffRef.current = videoOff;
  callModeRef.current = callMode;
  remotePeersRef.current = remotePeers;

  const isPeerBidirectionalP2p = useCallback((entry: RemoteMediaEntry) => {
    const localConnected =
      entry.iceState === "connected" || entry.iceState === "completed";
    if (!localConnected) return false;
    // Wait until the remote peer also confirms P2P connectivity back to us before stopping relay!
    const remoteList = entry.peer.p2pPeers;
    if (Array.isArray(remoteList)) {
      return remoteList.includes(peerIdRef.current);
    }
    return false;
  }, []);

  const needsRelayForAnyPeer = useCallback((): boolean => {
    const entries = Object.values(remotePeersRef.current);
    if (entries.length === 0) return false;
    const now = Date.now();
    return entries.some((entry) => {
      if (isPeerBidirectionalP2p(entry)) return false;
      const joinedAt = peerJoinedAtRef.current.get(entry.peer.peerId) ?? now;
      return (
        entry.iceState === "failed" ||
        entry.iceState === "disconnected" ||
        now - joinedAt > 1500
      );
    });
  }, [isPeerBidirectionalP2p]);

  const stopRelayEngines = useCallback(() => {
    if (relayVideoTimerRef.current) {
      clearInterval(relayVideoTimerRef.current);
      relayVideoTimerRef.current = null;
    }
    if (relayProcessorRef.current) {
      try {
        relayProcessorRef.current.disconnect();
      } catch {
        // ignore
      }
      relayProcessorRef.current.onaudioprocess = null;
      relayProcessorRef.current = null;
    }
    if (relaySilentGainRef.current) {
      try {
        relaySilentGainRef.current.disconnect();
      } catch {
        // ignore
      }
      relaySilentGainRef.current = null;
    }
    if (relaySourceRef.current) {
      try {
        relaySourceRef.current.disconnect();
      } catch {
        // ignore
      }
      relaySourceRef.current = null;
    }
    if (relayAudioCtxRef.current) {
      void relayAudioCtxRef.current.close().catch(() => {});
      relayAudioCtxRef.current = null;
    }
    if (relayPlayCtxRef.current) {
      void relayPlayCtxRef.current.close().catch(() => {});
      relayPlayCtxRef.current = null;
    }
    relayPlayNextRef.current.clear();
    if (hiddenVideoRef.current) {
      hiddenVideoRef.current.srcObject = null;
      hiddenVideoRef.current = null;
    }
  }, []);

  const ensurePlaybackContextReady = useCallback(() => {
    try {
      if (
        !relayPlayCtxRef.current ||
        relayPlayCtxRef.current.state === "closed"
      ) {
        relayPlayCtxRef.current = new AudioContext();
      }
      if (relayPlayCtxRef.current.state === "suspended") {
        void relayPlayCtxRef.current
          .resume()
          .then(() => {
            if (relayPlayCtxRef.current?.state === "running") {
              setAudioAutoplayBlocked(false);
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore if AudioContext unavailable
    }
  }, []);

  const startRelayCaptureForStream = useCallback(
    (stream: MediaStream | null) => {
      if (relayProcessorRef.current) {
        try {
          relayProcessorRef.current.disconnect();
        } catch {
          // ignore
        }
        relayProcessorRef.current.onaudioprocess = null;
        relayProcessorRef.current = null;
      }
      if (relaySilentGainRef.current) {
        try {
          relaySilentGainRef.current.disconnect();
        } catch {
          // ignore
        }
        relaySilentGainRef.current = null;
      }
      if (relaySourceRef.current) {
        try {
          relaySourceRef.current.disconnect();
        } catch {
          // ignore
        }
        relaySourceRef.current = null;
      }

      if (stream && stream.getAudioTracks().length > 0) {
        try {
          const ctx =
            relayAudioCtxRef.current && relayAudioCtxRef.current.state !== "closed"
              ? relayAudioCtxRef.current
              : new AudioContext();
          relayAudioCtxRef.current = ctx;
          if (ctx.state === "suspended") {
            void ctx.resume().catch(() => {});
          }
          const src = ctx.createMediaStreamSource(stream);
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          const silent = ctx.createGain();
          silent.gain.value = 0;

          proc.onaudioprocess = (e) => {
            if (
              micMutedRef.current ||
              wsRef.current?.readyState !== WebSocket.OPEN ||
              !needsRelayForAnyPeer()
            ) {
              return;
            }
            const down = downsampleTo16k(
              e.inputBuffer.getChannelData(0),
              ctx.sampleRate
            );
            const b64 = pcmFloat32ToBase64(down);
            wsRef.current.send(
              JSON.stringify({ type: "relay-audio", data: b64 })
            );
          };

          src.connect(proc);
          proc.connect(silent);
          silent.connect(ctx.destination);
          relaySourceRef.current = src;
          relayProcessorRef.current = proc;
          relaySilentGainRef.current = silent;
        } catch {
          // AudioContext setup optional if direct P2P works
        }
      }

      if (!hiddenVideoRef.current) {
        const vid = document.createElement("video");
        vid.muted = true;
        vid.playsInline = true;
        vid.autoplay = true;
        hiddenVideoRef.current = vid;
      }
      hiddenVideoRef.current.srcObject = stream;
      if (stream && stream.getVideoTracks().length > 0) {
        void hiddenVideoRef.current.play().catch(() => {});
      }

      if (!relayVideoTimerRef.current) {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const ctx2d = canvas.getContext("2d");

        relayVideoTimerRef.current = setInterval(() => {
          const vid = hiddenVideoRef.current;
          if (
            !vid ||
            !ctx2d ||
            videoOffRef.current ||
            wsRef.current?.readyState !== WebSocket.OPEN ||
            !localStreamRef.current
              ?.getVideoTracks()
              .some((t) => t.enabled && t.readyState === "live") ||
            !needsRelayForAnyPeer() ||
            vid.readyState < 2
          ) {
            return;
          }
          try {
            ctx2d.drawImage(vid, 0, 0, 320, 240);
            const jpeg = canvas.toDataURL("image/jpeg", 0.55);
            wsRef.current.send(
              JSON.stringify({ type: "relay-video", data: jpeg })
            );
          } catch {
            // ignore draw error
          }
        }, 125);
      }
    },
    [needsRelayForAnyPeer]
  );

  const playRelayedAudioChunk = useCallback(
    (fromPeerId: string, base64Audio: string) => {
      const entry = remotePeersRef.current[fromPeerId];
      if (entry && isPeerBidirectionalP2p(entry)) {
        return;
      }

      lastRelayAudioAtRef.current.set(fromPeerId, Date.now());
      if (entry && !entry.relayAudioReceiving) {
        setRemotePeers((prev) => {
          const cur = prev[fromPeerId];
          if (!cur || cur.relayAudioReceiving) return prev;
          return {
            ...prev,
            [fromPeerId]: { ...cur, relayAudioReceiving: true },
          };
        });
      }

      if (
        !relayPlayCtxRef.current ||
        relayPlayCtxRef.current.state === "closed"
      ) {
        relayPlayCtxRef.current = new AudioContext();
      }
      const outCtx = relayPlayCtxRef.current;
      if (outCtx.state === "suspended") {
        void outCtx
          .resume()
          .then(() => {
            if (mountedRef.current) {
              setAudioAutoplayBlocked(outCtx.state !== "running");
            }
          })
          .catch(() => {
            if (mountedRef.current) setAudioAutoplayBlocked(true);
          });
        setAudioAutoplayBlocked(true);
        return;
      }

      const float32 = base64PcmToFloat32(base64Audio);
      if (float32.length === 0) return;

      const buffer = outCtx.createBuffer(1, float32.length, 16000);
      buffer.copyToChannel(float32, 0);

      const src = outCtx.createBufferSource();
      src.buffer = buffer;
      src.connect(outCtx.destination);

      const prevEnd = relayPlayNextRef.current.get(fromPeerId) ?? 0;
      const startTime = Math.max(outCtx.currentTime + 0.02, prevEnd);
      relayPlayNextRef.current.set(fromPeerId, startTime + buffer.duration);
      src.start(startTime);
    },
    [isPeerBidirectionalP2p]
  );

  const getConnectedPeerIds = useCallback((): string[] => {
    const ids: string[] = [];
    for (const [id, pc] of pcsRef.current.entries()) {
      if (
        pc.iceConnectionState === "connected" ||
        pc.iceConnectionState === "completed"
      ) {
        ids.push(id);
      }
    }
    return ids;
  }, []);

  const sendSignalPayload = useCallback(
    async (payload: Record<string, unknown>) => {
      if (
        transportModeRef.current === "ws" &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(JSON.stringify(payload));
        return;
      }

      const type = String(payload.type || "");
      if (type === "signal") {
        await fetch("/api/calls/signal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId,
            peerId: peerIdRef.current,
            targetPeerId: payload.targetPeerId,
            signal: payload.signal,
          }),
        }).catch(() => {});
      } else if (type === "media-state") {
        await fetch("/api/calls/media-state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId,
            peerId: peerIdRef.current,
            muted: payload.muted,
            videoOff: payload.videoOff,
            mode: payload.mode,
            p2pPeers: payload.p2pPeers,
          }),
        }).catch(() => {});
      }
    },
    [roomId]
  );

  const cleanupCall = useCallback(() => {
    terminatedRef.current = true;
    stopRelayEngines();

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (wsPingTimerRef.current) {
      clearInterval(wsPingTimerRef.current);
      wsPingTimerRef.current = null;
    }

    pcsRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore close error
      }
    });
    pcsRef.current.clear();
    remoteStreamsRef.current.clear();
    makingOfferRef.current.clear();
    pendingIceRef.current.clear();
    peerJoinedAtRef.current.clear();
    lastRelayAudioAtRef.current.clear();

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "leave" }));
        }
        wsRef.current.close();
      } catch {
        // ignore ws close
      }
      wsRef.current = null;
    } else if (transportModeRef.current === "http") {
      void fetch("/api/calls/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, peerId: peerIdRef.current }),
        keepalive: true,
      }).catch(() => {});
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  }, [roomId, stopRelayEngines]);

  const joinedRemotePeers = Object.values(remotePeers).filter(
    (entry) =>
      entry.peer.peerId !== peerIdRef.current &&
      (!profile.uid || entry.peer.uid !== profile.uid)
  );
  const hasJoinedParticipant =
    joinedRemotePeers.length > 0 && !isConnecting && !duplicateAccountError;

  useEffect(() => {
    if (!hasJoinedParticipant) {
      setCallActiveTimeMs(null);
      setCallSeconds(0);
      return;
    }
    const startMs = callActiveTimeMs ?? Date.now();
    if (!callActiveTimeMs) {
      setCallActiveTimeMs(startMs);
    }
    const timer = setInterval(() => {
      setCallSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [hasJoinedParticipant, callActiveTimeMs]);

  const createPeerConnection = useCallback(
    (targetPeer: CallPeerInfo, isInitiator: boolean) => {
      const existing = pcsRef.current.get(targetPeer.peerId);
      if (existing) return existing;

      if (!peerJoinedAtRef.current.has(targetPeer.peerId)) {
        peerJoinedAtRef.current.set(targetPeer.peerId, Date.now());
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcsRef.current.set(targetPeer.peerId, pc);

      if (isInitiator) {
        const stream = localStreamRef.current;
        const audioTracks = stream?.getAudioTracks() ?? [];
        const videoTracks = stream?.getVideoTracks() ?? [];

        if (audioTracks.length > 0 && stream) {
          for (const t of audioTracks) pc.addTrack(t, stream);
        } else {
          pc.addTransceiver("audio", { direction: "recvonly" });
        }

        if (videoTracks.length > 0 && stream) {
          for (const t of videoTracks) pc.addTrack(t, stream);
        } else {
          pc.addTransceiver("video", { direction: "recvonly" });
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignalPayload({
            type: "signal",
            roomId,
            targetPeerId: targetPeer.peerId,
            signal: { candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (event) => {
        if (!mountedRef.current) return;
        let combined = remoteStreamsRef.current.get(targetPeer.peerId);
        if (!combined) {
          combined = new MediaStream();
          remoteStreamsRef.current.set(targetPeer.peerId, combined);
        }
        for (const oldTrack of combined.getTracks()) {
          if (
            oldTrack.kind === event.track.kind &&
            oldTrack.id !== event.track.id
          ) {
            combined.removeTrack(oldTrack);
          }
        }
        if (!combined.getTracks().some((t) => t.id === event.track.id)) {
          combined.addTrack(event.track);
        }
        const snapshot = new MediaStream(combined.getTracks());
        setRemotePeers((prev) => ({
          ...prev,
          [targetPeer.peerId]: {
            peer: prev[targetPeer.peerId]?.peer ?? targetPeer,
            stream: snapshot,
            relayVideoUrl: prev[targetPeer.peerId]?.relayVideoUrl ?? null,
            iceState: pc.iceConnectionState,
            relayAudioReceiving:
              prev[targetPeer.peerId]?.relayAudioReceiving ?? false,
          },
        }));
      };

      const sendOfferToPeer = async (iceRestart = false) => {
        try {
          if (pc.signalingState !== "stable") return;
          makingOfferRef.current.set(targetPeer.peerId, true);
          const offer = await pc.createOffer(
            iceRestart ? { iceRestart: true } : undefined
          );
          await pc.setLocalDescription(offer);
          await sendSignalPayload({
            type: "signal",
            roomId,
            targetPeerId: targetPeer.peerId,
            signal: { sdp: pc.localDescription },
          });
        } catch {
          // Ignore transient negotiation failure
        } finally {
          makingOfferRef.current.set(targetPeer.peerId, false);
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (!mountedRef.current) return;
        const iceState = pc.iceConnectionState;
        setRemotePeers((prev) => {
          const entry = prev[targetPeer.peerId];
          if (!entry) return prev;
          return {
            ...prev,
            [targetPeer.peerId]: { ...entry, iceState },
          };
        });
        void sendSignalPayload({
          type: "media-state",
          muted: micMutedRef.current,
          videoOff: videoOffRef.current,
          mode: callModeRef.current,
          p2pPeers: getConnectedPeerIds(),
        });
        if (iceState === "failed" && peerIdRef.current < targetPeer.peerId) {
          void sendOfferToPeer(true);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "closed") {
          pcsRef.current.delete(targetPeer.peerId);
        }
      };

      if (isInitiator) {
        void sendOfferToPeer(false);
      }

      return pc;
    },
    [getConnectedPeerIds, roomId, sendSignalPayload]
  );

  const bindCalleeLocalTracks = useCallback(async (pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const audioTrack = stream.getAudioTracks()[0];
    const videoTrack = stream.getVideoTracks()[0];

    for (const tr of pc.getTransceivers()) {
      if (tr.receiver.track.kind === "audio" && audioTrack) {
        if (tr.sender.track !== audioTrack) {
          await tr.sender.replaceTrack(audioTrack);
        }
        tr.direction = "sendrecv";
      } else if (tr.receiver.track.kind === "video" && videoTrack) {
        if (tr.sender.track !== videoTrack) {
          await tr.sender.replaceTrack(videoTrack);
        }
        tr.direction = "sendrecv";
      }
    }
  }, []);

  const handleSignalingMessage = useCallback(
    async (data: {
      type?: string;
      error?: string;
      reason?: string;
      existingPeers?: CallPeerInfo[];
      peers?: CallPeerInfo[];
      peer?: CallPeerInfo;
      peerId?: string;
      fromPeerId?: string;
      data?: string;
      signal?: {
        sdp?: RTCSessionDescriptionInit;
        candidate?: RTCIceCandidateInit;
      };
    }) => {
      if (!mountedRef.current) return;

      if (data.type === "duplicate-account") {
        cleanupCall();
        setIsConnecting(false);
        setDuplicateAccountError(
          data.error ||
            "This account is already in this call on another device or browser tab."
        );
        return;
      }

      if (data.type === "room-full") {
        cleanupCall();
        setIsConnecting(false);
        setCallError(
          data.error ||
            "This call has reached the maximum capacity of 32 participants."
        );
        return;
      }

      if (data.type === "kicked") {
        cleanupCall();
        setIsConnecting(false);
        setCallError(
          data.reason ||
            "Your call session moved to another device signed in to this account."
        );
        return;
      }

      if (data.type === "relay-audio" && data.fromPeerId && data.data) {
        playRelayedAudioChunk(data.fromPeerId, data.data);
        return;
      }

      if (data.type === "relay-video" && data.fromPeerId && data.data) {
        const fromId = data.fromPeerId;
        const frameUrl = data.data;
        setRemotePeers((prev) => {
          const entry = prev[fromId];
          if (!entry) return prev;
          return {
            ...prev,
            [fromId]: { ...entry, relayVideoUrl: frameUrl },
          };
        });
        return;
      }

      if (data.type === "joined" && Array.isArray(data.existingPeers)) {
        for (const peer of data.existingPeers) {
          if (peer.peerId === peerIdRef.current) continue;
          if (!peerJoinedAtRef.current.has(peer.peerId)) {
            peerJoinedAtRef.current.set(peer.peerId, Date.now());
          }
          setRemotePeers((prev) => ({
            ...prev,
            [peer.peerId]: {
              peer,
              stream: prev[peer.peerId]?.stream ?? null,
              relayVideoUrl: prev[peer.peerId]?.relayVideoUrl ?? null,
              iceState: prev[peer.peerId]?.iceState ?? "new",
              relayAudioReceiving:
                prev[peer.peerId]?.relayAudioReceiving ?? false,
            },
          }));
          createPeerConnection(peer, true);
        }
      } else if (data.type === "peer-joined" && data.peer) {
        const joining = data.peer;
        if (joining.peerId === peerIdRef.current) return;
        peerJoinedAtRef.current.set(joining.peerId, Date.now());
        setRemotePeers((prev) => ({
          ...prev,
          [joining.peerId]: {
            peer: joining,
            stream: prev[joining.peerId]?.stream ?? null,
            relayVideoUrl: prev[joining.peerId]?.relayVideoUrl ?? null,
            iceState: prev[joining.peerId]?.iceState ?? "new",
            relayAudioReceiving:
              prev[joining.peerId]?.relayAudioReceiving ?? false,
          },
        }));
        createPeerConnection(joining, false);
      } else if (data.type === "room-state" && Array.isArray(data.peers)) {
        setRemotePeers((prev) => {
          const next: Record<string, RemoteMediaEntry> = {};
          const now = Date.now();
          for (const p of data.peers!) {
            if (p.peerId === peerIdRef.current) continue;
            if (!peerJoinedAtRef.current.has(p.peerId)) {
              peerJoinedAtRef.current.set(p.peerId, now);
            }
            const lastRelay = lastRelayAudioAtRef.current.get(p.peerId) ?? 0;
            next[p.peerId] = {
              peer: p,
              stream: prev[p.peerId]?.stream ?? null,
              relayVideoUrl: p.videoOff
                ? null
                : (prev[p.peerId]?.relayVideoUrl ?? null),
              iceState: prev[p.peerId]?.iceState ?? "new",
              relayAudioReceiving:
                !p.muted && now - lastRelay < 2000,
            };
          }
          return next;
        });
      } else if (data.type === "peer-left" && data.peerId) {
        const pc = pcsRef.current.get(data.peerId);
        if (pc) {
          pc.close();
          pcsRef.current.delete(data.peerId);
        }
        remoteStreamsRef.current.delete(data.peerId);
        relayPlayNextRef.current.delete(data.peerId);
        makingOfferRef.current.delete(data.peerId);
        pendingIceRef.current.delete(data.peerId);
        peerJoinedAtRef.current.delete(data.peerId);
        lastRelayAudioAtRef.current.delete(data.peerId);
        setRemotePeers((prev) => {
          const copy = { ...prev };
          delete copy[data.peerId!];
          return copy;
        });
      } else if (data.type === "signal" && data.fromPeerId && data.signal) {
        const fromId = data.fromPeerId;
        let pc = pcsRef.current.get(fromId);
        if (!pc) {
          pc = createPeerConnection(
            {
              peerId: fromId,
              uid: fromId,
              displayName: "Member",
              track: "LL.B.",
              country: "Worldwide",
              mode: "audio",
              muted: false,
              videoOff: true,
            },
            false
          );
        }

        if (data.signal.sdp) {
          const description = data.signal.sdp;
          const polite = peerIdRef.current < fromId;
          const offerCollision =
            description.type === "offer" &&
            (Boolean(makingOfferRef.current.get(fromId)) ||
              pc.signalingState !== "stable");

          if (offerCollision && !polite) {
            return;
          }

          if (offerCollision && pc.signalingState !== "stable") {
            await pc.setLocalDescription({ type: "rollback" });
          }

          await pc.setRemoteDescription(new RTCSessionDescription(description));
          const queued = pendingIceRef.current.get(fromId) ?? [];
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingIceRef.current.delete(fromId);

          if (description.type === "offer") {
            await bindCalleeLocalTracks(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignalPayload({
              type: "signal",
              roomId,
              targetPeerId: fromId,
              signal: { sdp: pc.localDescription },
            });
          }
        } else if (data.signal.candidate) {
          if (pc.remoteDescription) {
            await pc
              .addIceCandidate(new RTCIceCandidate(data.signal.candidate))
              .catch(() => {});
          } else {
            const arr = pendingIceRef.current.get(fromId) ?? [];
            arr.push(data.signal.candidate);
            pendingIceRef.current.set(fromId, arr);
          }
        }
      }
    },
    [
      bindCalleeLocalTracks,
      cleanupCall,
      createPeerConnection,
      playRelayedAudioChunk,
      roomId,
      sendSignalPayload,
    ]
  );

  useEffect(() => {
    mountedRef.current = true;
    terminatedRef.current = false;
    let active = true;

    // Preserve user click gesture synchronously for both playback & capture AudioContexts
    ensurePlaybackContextReady();
    try {
      if (
        !relayAudioCtxRef.current ||
        relayAudioCtxRef.current.state === "closed"
      ) {
        relayAudioCtxRef.current = new AudioContext();
      }
      if (relayAudioCtxRef.current.state === "suspended") {
        void relayAudioCtxRef.current.resume().catch(() => {});
      }
    } catch {
      // ignore AudioContext restriction
    }

    async function acquireBestEffortMedia(): Promise<{
      stream: MediaStream | null;
      notice: string | null;
      hasVideo: boolean;
      hasAudio: boolean;
    }> {
      if (!navigator.mediaDevices?.getUserMedia) {
        return {
          stream: null,
          notice:
            "Joined in listen-only mode (this browser context has no microphone API).",
          hasVideo: false,
          hasAudio: false,
        };
      }

      if (initialModeRef.current === "video") {
        try {
          const s = await getUserMediaWithTimeout({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              facingMode: "user",
            },
          });
          return { stream: s, notice: null, hasVideo: true, hasAudio: true };
        } catch {
          // Try audio-only fallback
        }
      }

      try {
        const s = await getUserMediaWithTimeout({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: false,
        });
        return {
          stream: s,
          notice:
            initialModeRef.current === "video"
              ? "Camera was unavailable — connected with voice audio."
              : null,
          hasVideo: false,
          hasAudio: true,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const denied =
          msg.toLowerCase().includes("denied") ||
          msg.toLowerCase().includes("notallowed");
        return {
          stream: null,
          notice: denied
            ? "Microphone permission was blocked — joined in listen-only mode. Click 'Enable Mic' after allowing access."
            : "No microphone detected — joined in listen-only mode so you can still hear others.",
          hasVideo: false,
          hasAudio: false,
        };
      }
    }

    async function startHttpSignalingFallback(
      joinBody: Record<string, unknown>
    ) {
      if (!active || !mountedRef.current || terminatedRef.current) return;
      transportModeRef.current = "http";
      if (wsPingTimerRef.current) {
        clearInterval(wsPingTimerRef.current);
        wsPingTimerRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      try {
        const res = await fetch("/api/calls/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(joinBody),
        });
        if (res.status === 409) {
          const conflict = (await res.json()) as { error?: string };
          await handleSignalingMessage({
            type: "duplicate-account",
            error: conflict.error,
          });
          return;
        }
        if (!res.ok) throw new Error(`Call room join failed (${res.status})`);
        const joinedData = (await res.json()) as {
          type?: string;
          existingPeers?: CallPeerInfo[];
        };
        if (!active || !mountedRef.current || terminatedRef.current) return;
        setIsConnecting(false);
        await handleSignalingMessage({
          type: "joined",
          existingPeers: joinedData.existingPeers ?? [],
        });

        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        pollTimerRef.current = setInterval(() => {
          if (!active || !mountedRef.current || terminatedRef.current) return;
          void fetch(
            `/api/calls/poll?roomId=${encodeURIComponent(roomId)}&peerId=${encodeURIComponent(peerIdRef.current)}&since=${pollSeqRef.current}`
          )
            .then((r) => (r.ok ? r.json() : null))
            .then(
              async (pollData: {
                events?: Array<Record<string, unknown>>;
                peers?: CallPeerInfo[];
                seq?: number;
              } | null) => {
                if (
                  !pollData ||
                  !active ||
                  !mountedRef.current ||
                  terminatedRef.current
                ) {
                  return;
                }
                if (typeof pollData.seq === "number") {
                  pollSeqRef.current = Math.max(
                    pollSeqRef.current,
                    pollData.seq
                  );
                }
                if (Array.isArray(pollData.events)) {
                  for (const ev of pollData.events) {
                    await handleSignalingMessage(ev as never);
                  }
                }
                if (Array.isArray(pollData.peers)) {
                  await handleSignalingMessage({
                    type: "room-state",
                    peers: pollData.peers,
                  });
                }
              }
            )
            .catch(() => {});
        }, 700);
      } catch (err) {
        if (!active || !mountedRef.current || terminatedRef.current) return;
        setIsConnecting(false);
        setCallError(
          err instanceof Error
            ? err.message
            : "Could not connect to the call signaling server."
        );
      }
    }

    async function startCall() {
      setIsConnecting(true);
      setCallError(null);
      setDuplicateAccountError(null);
      setCallNotice(null);

      const media = await acquireBestEffortMedia();
      if (!active || !mountedRef.current || terminatedRef.current) {
        media.stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (media.stream) {
        localStreamRef.current = media.stream;
        setLocalStream(media.stream);
        setListenOnly(false);
        setMicMuted(false);
        setVideoOff(!media.hasVideo);
        setCallMode(media.hasVideo ? "video" : "audio");
        startRelayCaptureForStream(media.stream);
      } else {
        localStreamRef.current = null;
        setLocalStream(null);
        setListenOnly(true);
        setMicMuted(true);
        setVideoOff(true);
        setCallMode("audio");
      }
      if (media.notice) {
        setCallNotice(media.notice);
      }

      const joinBody = {
        type: "join",
        roomId,
        peerId: peerIdRef.current,
        uid: profile.uid,
        displayName: profile.displayName,
        track: profile.lawLevel,
        country: profile.country || "Worldwide",
        mode: media.hasVideo ? "video" : "audio",
        muted: !media.hasAudio,
        videoOff: !media.hasVideo,
        forceTakeover: forceTakeoverNext,
      };
      if (forceTakeoverNext) {
        setForceTakeoverNext(false);
      }

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      let opened = false;
      let fellBack = false;

      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/calls`);
      wsRef.current = ws;
      transportModeRef.current = "ws";

      const connectTimeout = setTimeout(() => {
        if (
          !opened &&
          active &&
          mountedRef.current &&
          !fellBack &&
          !terminatedRef.current
        ) {
          fellBack = true;
          void startHttpSignalingFallback(joinBody);
        }
      }, 3500);

      ws.onopen = () => {
        if (
          !active ||
          !mountedRef.current ||
          fellBack ||
          terminatedRef.current
        ) {
          ws.close();
          return;
        }
        opened = true;
        clearTimeout(connectTimeout);
        setIsConnecting(false);
        ws.send(JSON.stringify(joinBody));
        wsPingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        if (!active || !mountedRef.current || terminatedRef.current) return;
        try {
          const data = JSON.parse(event.data as string);
          void handleSignalingMessage(data);
        } catch {
          // ignore malformed signaling packet
        }
      };

      ws.onerror = () => {
        clearTimeout(connectTimeout);
        if (
          !opened &&
          active &&
          mountedRef.current &&
          !fellBack &&
          !terminatedRef.current
        ) {
          fellBack = true;
          void startHttpSignalingFallback(joinBody);
        }
      };

      ws.onclose = () => {
        clearTimeout(connectTimeout);
        if (wsPingTimerRef.current) {
          clearInterval(wsPingTimerRef.current);
          wsPingTimerRef.current = null;
        }
        if (
          active &&
          mountedRef.current &&
          !fellBack &&
          !terminatedRef.current &&
          wsRef.current === ws
        ) {
          fellBack = true;
          void startHttpSignalingFallback(joinBody);
        }
      };
    }

    void startCall();

    return () => {
      active = false;
      mountedRef.current = false;
      cleanupCall();
    };
  }, [
    cleanupCall,
    ensurePlaybackContextReady,
    handleSignalingMessage,
    joinNonce,
    profile.country,
    profile.displayName,
    profile.lawLevel,
    profile.uid,
    roomId,
    startRelayCaptureForStream,
  ]);

  const enableMicInCall = async () => {
    ensurePlaybackContextReady();
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const micTrack = micStream.getAudioTracks()[0];
      if (!micTrack) return;

      if (!localStreamRef.current) {
        localStreamRef.current = micStream;
        setLocalStream(micStream);
      } else {
        localStreamRef.current.addTrack(micTrack);
        const updated = new MediaStream(localStreamRef.current.getTracks());
        localStreamRef.current = updated;
        setLocalStream(updated);
      }
      startRelayCaptureForStream(localStreamRef.current);
      setListenOnly(false);
      setMicMuted(false);
      setCallNotice(null);

      for (const [peerId, pc] of pcsRef.current.entries()) {
        const audioTransceiver = pc
          .getTransceivers()
          .find((tr) => tr.receiver.track.kind === "audio");
        if (audioTransceiver) {
          audioTransceiver.direction = "sendrecv";
          await audioTransceiver.sender.replaceTrack(micTrack);
        } else if (localStreamRef.current) {
          pc.addTrack(micTrack, localStreamRef.current);
        }
        if (pc.signalingState === "stable") {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendSignalPayload({
            type: "signal",
            roomId,
            targetPeerId: peerId,
            signal: { sdp: pc.localDescription },
          });
        }
      }

      await sendSignalPayload({
        type: "media-state",
        muted: false,
        videoOff,
        mode: callMode,
        p2pPeers: getConnectedPeerIds(),
      });
    } catch {
      setCallNotice(
        "Microphone is still blocked by browser permissions. Click the lock/camera icon in the browser address bar to allow Microphone."
      );
    }
  };

  const toggleMute = () => {
    ensurePlaybackContextReady();
    if (listenOnly) {
      void enableMicInCall();
      return;
    }
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    void sendSignalPayload({
      type: "media-state",
      muted: nextMuted,
      videoOff,
      mode: callMode,
      p2pPeers: getConnectedPeerIds(),
    });
  };

  const toggleSpeaker = () => {
    ensurePlaybackContextReady();
    setSpeakerActive((prev) => {
      const next = !prev;
      if (audioAutoplayBlocked && next) {
        unlockRemoteAudio();
      }
      return next;
    });
  };

  const replaceVideoTrackAcrossPeers = useCallback(
    async (nextTrack: MediaStreamTrack | null) => {
      for (const [peerId, pc] of pcsRef.current.entries()) {
        const videoTransceiver = pc
          .getTransceivers()
          .find(
            (tr) =>
              tr.receiver?.track?.kind === "video" ||
              tr.sender?.track?.kind === "video"
          );
        if (nextTrack) {
          if (videoTransceiver) {
            videoTransceiver.direction = "sendrecv";
            await videoTransceiver.sender.replaceTrack(nextTrack);
          } else if (localStreamRef.current) {
            pc.addTrack(nextTrack, localStreamRef.current);
          }
        } else if (videoTransceiver) {
          await videoTransceiver.sender.replaceTrack(null);
          videoTransceiver.direction = "recvonly";
        }
        if (pc.signalingState === "stable") {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendSignalPayload({
            type: "signal",
            roomId,
            targetPeerId: peerId,
            signal: { sdp: pc.localDescription },
          });
        }
      }
    },
    [roomId, sendSignalPayload]
  );

  const toggleCamera = async () => {
    ensurePlaybackContextReady();
    const existingVideoTracks = localStreamRef.current?.getVideoTracks() ?? [];

    if (existingVideoTracks.length === 0) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user",
          },
        });
        const camTrack = camStream.getVideoTracks()[0];
        if (!camTrack) return;

        if (!localStreamRef.current) {
          localStreamRef.current = new MediaStream([camTrack]);
        } else {
          localStreamRef.current.addTrack(camTrack);
        }
        const refreshed = new MediaStream(localStreamRef.current.getTracks());
        localStreamRef.current = refreshed;
        setLocalStream(refreshed);
        startRelayCaptureForStream(refreshed);
        setCallMode("video");
        setVideoOff(false);
        setCallNotice(null);

        await replaceVideoTrackAcrossPeers(camTrack);

        await sendSignalPayload({
          type: "media-state",
          muted: micMuted,
          videoOff: false,
          mode: "video",
          p2pPeers: getConnectedPeerIds(),
        });
      } catch {
        setCallError(
          "Could not turn on camera — please allow camera access in browser."
        );
      }
      return;
    }

    const nextOff = !videoOff;
    existingVideoTracks.forEach((t) => {
      t.enabled = !nextOff;
    });
    setVideoOff(nextOff);
    const nextMode = nextOff ? "audio" : "video";
    setCallMode(nextMode);
    void sendSignalPayload({
      type: "media-state",
      muted: micMuted,
      videoOff: nextOff,
      mode: nextMode,
      p2pPeers: getConnectedPeerIds(),
    });
  };



  const unlockRemoteAudio = () => {
    setAudioAutoplayBlocked(false);
    document.querySelectorAll("audio").forEach((el) => {
      void el.play().catch(() => {});
    });
    ensurePlaybackContextReady();
  };

  const handleMoveCallHere = () => {
    ensurePlaybackContextReady();
    setDuplicateAccountError(null);
    setForceTakeoverNext(true);
    setJoinNonce((n) => n + 1);
  };

  const handleHangUp = () => {
    try {
      sessionStorage.removeItem(`tjr_call_started_${roomId}`);
    } catch {
      // ignore storage errors
    }
    if (typeof document !== "undefined" && document.pictureInPictureElement) {
      void document.exitPictureInPicture().catch(() => {});
    }
    cleanupCall();
    onCloseRef.current();
  };

  // Universal Browser/OS Picture-in-Picture controller (works for Video, Screen Share, and Voice-Only calls)
  const osPipVideoRef = useRef<HTMLVideoElement | null>(null);
  const osPipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const osPipTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const osPipStreamRef = useRef<MediaStream | null>(null);
  const [osPipActive, setOsPipActive] = useState(false);

  const stopOsPipResources = useCallback(() => {
    if (osPipTimerRef.current) {
      clearInterval(osPipTimerRef.current);
      osPipTimerRef.current = null;
    }
    if (osPipStreamRef.current) {
      osPipStreamRef.current.getTracks().forEach((t) => t.stop());
      osPipStreamRef.current = null;
    }
    if (osPipVideoRef.current) {
      osPipVideoRef.current.srcObject = null;
    }
    setOsPipActive(false);
  }, []);

  useEffect(() => {
    const v = osPipVideoRef.current;
    if (!v) return;
    const onEnter = () => setOsPipActive(true);
    const onLeave = () => stopOsPipResources();
    v.addEventListener("enterpictureinpicture", onEnter);
    v.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      v.removeEventListener("enterpictureinpicture", onEnter);
      v.removeEventListener("leavepictureinpicture", onLeave);
      if (
        typeof document !== "undefined" &&
        document.pictureInPictureElement === v
      ) {
        void document.exitPictureInPicture().catch(() => {});
      }
      stopOsPipResources();
    };
  }, [stopOsPipResources]);

  const callSecondsRef = useRef(0);
  callSecondsRef.current = callSeconds;
  const remotePeersRefObj = useRef(remotePeers);
  remotePeersRefObj.current = remotePeers;
  micMutedRef.current = micMuted;

  const toggleOsPictureInPicture = async () => {
    if (typeof document === "undefined") return;
    const v = osPipVideoRef.current;
    if (!v || !document.pictureInPictureEnabled || typeof v.requestPictureInPicture !== "function") {
      // Fall back cleanly to in-app floating PiP if browser blocks native Picture-in-Picture
      onToggleMinimize?.();
      return;
    }

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        stopOsPipResources();
        return;
      }

      // Prefer a live remote video stream or local camera video stream if available;
      // otherwise render a crisp monochrome live HUD via Canvas so voice calls also get native OS PiP.
      const remoteWithVideo = Object.values(remotePeersRefObj.current).find(
        (r) =>
          r.stream &&
          !r.peer.videoOff &&
          r.stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled)
      );
      const localHasLiveVideo =
        localStream &&
        !videoOff &&
        localStream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled);

      const activeVideoTrack = remoteWithVideo?.stream
        ?.getVideoTracks()
        .find((t) => t.readyState === "live" && t.enabled) ||
        (localHasLiveVideo
          ? localStream?.getVideoTracks().find((t) => t.readyState === "live" && t.enabled)
          : undefined);

      if (activeVideoTrack) {
        const cloned = activeVideoTrack.clone();
        const stream = new MediaStream([cloned]);
        osPipStreamRef.current = stream;
        v.srcObject = stream;
      } else {
        let canvas = osPipCanvasRef.current;
        if (!canvas) {
          canvas = document.createElement("canvas");
          canvas.width = 480;
          canvas.height = 270;
          osPipCanvasRef.current = canvas;
        }
        const ctx = canvas.getContext("2d");
        const drawHud = () => {
          if (!ctx || !canvas) return;
          const totalSec = callSecondsRef.current;
          const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
          const ss = String(totalSec % 60).padStart(2, "0");
          const activeEntries = Object.values(remotePeersRefObj.current).filter(
            (entry) =>
              entry.peer.peerId !== peerIdRef.current &&
              (!profile.uid || entry.peer.uid !== profile.uid)
          );
          const count = activeEntries.length + 1;

          ctx.fillStyle = "#080808";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.strokeStyle = "#262626";
          ctx.lineWidth = 2;
          ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(canvas.width / 2, 92, 34, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#000000";
          ctx.font = "700 22px system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const initials = (roomTitle || "TJR")
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? "")
            .join("") || "TJR";
          ctx.fillText(initials, canvas.width / 2, 93);

          ctx.fillStyle = "#ffffff";
          ctx.font = "600 18px system-ui, -apple-system, sans-serif";
          const safeTitle =
            roomTitle.length > 32 ? `${roomTitle.slice(0, 31)}…` : roomTitle;
          ctx.fillText(safeTitle, canvas.width / 2, 154);

          ctx.fillStyle = "#a3a3a3";
          ctx.font = "500 14px ui-monospace, SFMono-Regular, monospace";
          const micTxt = micMutedRef.current ? "MUTED" : "MIC ON";
          const statusHud =
            activeEntries.length > 0 ? `${mm}:${ss} · ${count} IN ROOM` : "CALLING";
          ctx.fillText(
            `LIVE CALL · ${statusHud} · ${micTxt}`,
            canvas.width / 2,
            188
          );
        };
        drawHud();
        const stream = canvas.captureStream(2);
        osPipStreamRef.current = stream;
        v.srcObject = stream;
        osPipTimerRef.current = setInterval(drawHud, 500);
      }

      await v.play();
      await v.requestPictureInPicture();
      setOsPipActive(true);
    } catch {
      stopOsPipResources();
      onToggleMinimize?.();
    }
  };

  const canUseOsPip =
    typeof document !== "undefined" && Boolean(document.pictureInPictureEnabled);

  const remoteList = joinedRemotePeers;
  const durationLabel = hasJoinedParticipant
    ? formatCallDuration(callSeconds)
    : isConnecting
      ? "Connecting..."
      : "Calling...";
  const participantCount = remoteList.length + (duplicateAccountError ? 0 : 1);
  const hasAnyVideoActive =
    !videoOff ||
    callMode === "video" ||
    remoteList.some((r) => !r.peer.videoOff || Boolean(r.relayVideoUrl));

  if (minimized) {
    return (
      <div className="fixed bottom-6 right-4 sm:right-6 z-[95] max-w-sm rounded-2xl bg-neutral-900/95 backdrop-blur-xl border border-neutral-700 shadow-2xl p-2.5 flex items-center justify-between gap-3 cursor-pointer hover:border-white transition-all select-none">
        <video
          ref={osPipVideoRef}
          muted
          playsInline
          autoPlay
          className="sr-only pointer-events-none w-1 h-1"
        />
        {/* Keep remote P2P/relay audio active while call is minimized */}
        <div className="sr-only pointer-events-none" aria-hidden="true">
          {remoteList.map(({ peer, stream, relayVideoUrl, iceState, relayAudioReceiving }) => (
            <VideoTile
              key={`min-audio-${peer.peerId}`}
              hiddenAudioOnly
              stream={stream}
              relayVideoUrl={relayVideoUrl}
              relayAudioReceiving={relayAudioReceiving}
              label={peer.displayName}
              sublabel={peer.track}
              isMicMuted={peer.muted}
              isVideoOff={peer.videoOff}
              iceState={iceState}
              onAudioAutoplayBlocked={() => setAudioAutoplayBlocked(true)}
            />
          ))}
        </div>

        <div
          className="flex items-center gap-2.5 min-w-0 flex-1"
          onClick={() => (onReturnToRoom || onToggleMinimize)?.()}
        >
          <div className="w-9 h-9 rounded-full bg-neutral-800 text-white font-display font-semibold text-xs flex items-center justify-center shrink-0 border border-neutral-700">
            {hasAnyVideoActive ? (
              <Video className="w-4 h-4 text-emerald-400" />
            ) : (
              <Phone className="w-4 h-4 text-emerald-400" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{roomTitle}</p>
            <p
              className={`text-[10px] font-mono flex items-center gap-1 ${
                hasJoinedParticipant ? "text-emerald-400" : "text-neutral-300"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                  hasJoinedParticipant ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <span>{durationLabel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleMute();
            }}
            title={micMuted ? "Unmute Mic" : "Mute Mic"}
            aria-label={micMuted ? "Unmute Mic" : "Mute Mic"}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center border cursor-pointer transition-colors ${
              micMuted
                ? "bg-white text-black border-white"
                : "bg-neutral-800 border-neutral-700 text-white hover:border-white"
            }`}
          >
            {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              (onReturnToRoom || onToggleMinimize)?.();
            }}
            title="Expand to Fullscreen"
            aria-label="Expand call"
            className="w-8 h-8 rounded-full border border-neutral-700 bg-neutral-800 text-white hover:border-white inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleHangUp();
            }}
            title="End Call"
            aria-label="End Call"
            className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 text-white inline-flex items-center justify-center cursor-pointer transition-colors shadow-md"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] w-full h-[100dvh] bg-neutral-950 text-white flex flex-col justify-between overflow-hidden select-none">
      {/* Hidden backing video for universal OS/Browser Picture-in-Picture */}
      <video
        ref={osPipVideoRef}
        muted
        playsInline
        autoPlay
        className="sr-only pointer-events-none w-1 h-1"
      />

      {/* TOP HEADER: Matching WhatsApp Call Screen */}
      <header className="relative z-30 pt-safe px-4 py-3 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 via-black/40 to-transparent">
        {onToggleMinimize ? (
          <button
            type="button"
            onClick={onToggleMinimize}
            title="Minimize call"
            aria-label="Minimize call"
            className="w-10 h-10 rounded-full bg-neutral-900/70 hover:bg-neutral-800 text-white backdrop-blur-md flex items-center justify-center cursor-pointer transition-transform active:scale-95 shadow-md shrink-0"
          >
            <ChevronDown className="w-6 h-6" />
          </button>
        ) : (
          <div className="w-10 h-10 shrink-0" />
        )}

        <div className="min-w-0 flex-1 text-center space-y-0.5">
          <h1 className="text-base sm:text-lg font-semibold text-white tracking-tight truncate max-w-[240px] sm:max-w-md mx-auto">
            {roomTitle}
          </h1>
          <div className="flex items-center justify-center gap-1.5 text-xs text-neutral-300 font-medium">
            <Lock className="w-3 h-3 text-neutral-400 shrink-0" />
            <span>End-to-end encrypted</span>
            <span className="text-neutral-500">·</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                hasJoinedParticipant ? "text-emerald-400" : "text-neutral-300"
              }`}
            >
              {durationLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setMoreMenuOpen(false);
            setAddUserSearch("");
            setParticipantsOpen((p) => !p);
          }}
          title="Add people to call"
          aria-label="Add people to call"
          className="w-10 h-10 rounded-full bg-neutral-900/70 hover:bg-neutral-800 text-white backdrop-blur-md flex items-center justify-center cursor-pointer transition-transform active:scale-95 shadow-md relative shrink-0"
        >
          <UserPlus className="w-5 h-5" />
        </button>
      </header>

      {/* NOTICES & ALERTS (Encrypted Banner, Blocked Audio Banner, Duplicate Account Banner) */}
      <div className="relative z-30 px-4 space-y-2 max-w-xl mx-auto w-full">
        {duplicateAccountError && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-700 backdrop-blur-md text-xs text-white space-y-2 shadow-2xl"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Account Already In Call Elsewhere</p>
                <p className="text-neutral-300 leading-relaxed">{duplicateAccountError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMoveCallHere}
                className="px-3 py-1 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200"
              >
                Move Call Here
              </button>
              <button
                type="button"
                onClick={handleHangUp}
                className="px-3 py-1 rounded-full border border-neutral-600 text-neutral-200 text-xs font-medium hover:border-white"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {audioAutoplayBlocked && !duplicateAccountError && (
          <div className="p-3 rounded-2xl bg-neutral-900/90 border border-white/60 backdrop-blur-md text-xs text-white flex items-center justify-between gap-3 shadow-2xl">
            <span className="inline-flex items-center gap-2">
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>Tap to enable incoming audio</span>
            </span>
            <button
              type="button"
              onClick={unlockRemoteAudio}
              className="px-3 py-1 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200"
            >
              Unmute Audio
            </button>
          </div>
        )}

        {callError && !duplicateAccountError && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-700 backdrop-blur-md text-xs text-white flex items-center justify-between gap-2 shadow-2xl"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{callError}</span>
            </span>
            <button
              type="button"
              onClick={handleHangUp}
              className="px-3 py-1 rounded-full border border-neutral-600 text-xs hover:border-white"
            >
              Close
            </button>
          </div>
        )}
      </div>

      {/* CENTER MEDIA: WhatsApp Edge-to-Edge Layout */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center">
        {isConnecting ? (
          <div className="flex flex-col items-center justify-center gap-3 text-neutral-300">
            <div className="w-20 h-20 rounded-full border border-neutral-700 bg-neutral-900 flex items-center justify-center animate-pulse">
              <Loader2 className="w-8 h-8 animate-spin text-white" />
            </div>
            <p className="text-sm font-medium">{durationLabel}</p>
          </div>
        ) : hasAnyVideoActive ? (
          /* VIDEO CALL VIEW */
          remoteList.length === 1 ? (
            /* 1-on-1 Video: Fullscreen remote stream + Corner PiP for local stream */
            <div className="absolute inset-0 w-full h-full bg-black">
              <VideoTile
                key={remoteList[0].peer.peerId}
                fillContainer
                stream={remoteList[0].stream}
                relayVideoUrl={remoteList[0].relayVideoUrl}
                relayAudioReceiving={remoteList[0].relayAudioReceiving}
                label={remoteList[0].peer.displayName}
                sublabel={`${remoteList[0].peer.track} · ${remoteList[0].peer.country}`}
                isMicMuted={remoteList[0].peer.muted}
                isVideoOff={remoteList[0].peer.videoOff}
                iceState={remoteList[0].iceState}
                onAudioAutoplayBlocked={() => setAudioAutoplayBlocked(true)}
              />
              {/* Local Floating PiP in Corner */}
              <div className="absolute top-4 right-4 w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-black z-20">
                <VideoTile
                  fillContainer
                  hideOverlayLabel
                  stream={localStream}
                  muted
                  mirror
                  label={`${profile.displayName} (You)`}
                  sublabel={profile.lawLevel}
                  isMicMuted={micMuted}
                  isVideoOff={videoOff}
                />
              </div>
            </div>
          ) : remoteList.length === 0 ? (
            /* User alone / waiting for answer: Fullscreen Local Camera like WhatsApp */
            <div className="absolute inset-0 w-full h-full bg-black">
              {!videoOff && localStream ? (
                <VideoTile
                  fillContainer
                  hideOverlayLabel
                  stream={localStream}
                  muted
                  mirror
                  label={`${profile.displayName} (You)`}
                  sublabel={profile.lawLevel}
                  isMicMuted={micMuted}
                  isVideoOff={videoOff}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-neutral-900 via-neutral-950 to-black p-6">
                  <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full border-2 border-neutral-700 bg-neutral-900 text-white font-display text-4xl font-semibold flex items-center justify-center shadow-2xl">
                    {profile.displayName?.slice(0, 2).toUpperCase() || "JR"}
                  </div>
                  <div className="text-center space-y-1">
                    <p className="text-lg font-semibold text-white">Camera is Off</p>
                    <p className="text-xs text-neutral-400">Waiting for other participants to join...</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Multi-party video grid */
            <div className="w-full h-full max-w-5xl mx-auto p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 items-center justify-center overflow-y-auto">
              <VideoTile
                stream={localStream}
                muted
                mirror
                label={`${profile.displayName} (You)`}
                sublabel={`${profile.lawLevel} · ${profile.country || "Worldwide"}`}
                isMicMuted={micMuted}
                isVideoOff={videoOff}
              />
              {remoteList.map(({ peer, stream, relayVideoUrl, iceState, relayAudioReceiving }) => (
                <VideoTile
                  key={peer.peerId}
                  stream={stream}
                  relayVideoUrl={relayVideoUrl}
                  relayAudioReceiving={relayAudioReceiving}
                  label={peer.displayName}
                  sublabel={`${peer.track} · ${peer.country}`}
                  isMicMuted={peer.muted}
                  isVideoOff={peer.videoOff}
                  iceState={iceState}
                  onAudioAutoplayBlocked={() => setAudioAutoplayBlocked(true)}
                />
              ))}
            </div>
          )
        ) : (
          /* VOICE CALL VIEW */
          <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-6 bg-gradient-to-b from-neutral-900 via-neutral-950 to-black p-6">
            <div className="relative">
              {/* Speaking pulse wave */}
              <div className="absolute -inset-3 rounded-full border-2 border-emerald-400/30 animate-ping pointer-events-none" />
              <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full border-2 border-neutral-700 bg-neutral-900 text-white font-display text-4xl sm:text-5xl font-semibold flex items-center justify-center shadow-2xl relative z-10">
                {remoteList[0]?.peer.displayName?.slice(0, 2).toUpperCase() ||
                  roomTitle.slice(0, 2).toUpperCase() ||
                  "JR"}
              </div>
            </div>

            <div className="text-center space-y-2 relative z-10 max-w-sm px-4">
              <h2 className="text-2xl font-bold tracking-tight text-white">{roomTitle}</h2>
              <p className="text-sm text-neutral-400">
                {remoteList.length > 0
                  ? remoteList.map((r) => r.peer.displayName).join(", ")
                  : "Calling · Waiting for others to join..."}
              </p>
            </div>

            {/* Hidden audio sinks for remote peers */}
            <div className="sr-only pointer-events-none" aria-hidden="true">
              {remoteList.map(({ peer, stream, relayVideoUrl, iceState, relayAudioReceiving }) => (
                <VideoTile
                  key={`voice-tile-${peer.peerId}`}
                  hiddenAudioOnly
                  stream={stream}
                  relayVideoUrl={relayVideoUrl}
                  relayAudioReceiving={relayAudioReceiving}
                  label={peer.displayName}
                  sublabel={peer.track}
                  isMicMuted={peer.muted}
                  isVideoOff={peer.videoOff}
                  iceState={iceState}
                  onAudioAutoplayBlocked={() => setAudioAutoplayBlocked(true)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM FLOATING CONTROL DOCK: Exact 5-button WhatsApp bar */}
      <footer className="relative z-30 pb-safe pb-8 px-4 flex flex-col items-center gap-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
        <div className="inline-flex items-center justify-center rounded-full bg-neutral-900/90 backdrop-blur-2xl border border-neutral-800/90 px-5 sm:px-7 py-3 gap-4 sm:gap-6 shadow-2xl">
          {/* 1. More Menu Toggle */}
          <button
            type="button"
            onClick={() => setMoreMenuOpen((o) => !o)}
            title="More Options"
            aria-label="More call options"
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-neutral-800/90 hover:bg-neutral-700 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {/* 2. Speaker Toggle */}
          <button
            type="button"
            onClick={toggleSpeaker}
            title={speakerActive ? "Speaker (On)" : "Speaker (Off)"}
            aria-label={speakerActive ? "Speaker on" : "Speaker off"}
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              speakerActive
                ? "bg-white text-black hover:bg-neutral-200 shadow-md"
                : "bg-neutral-800/90 hover:bg-neutral-700 text-white"
            }`}
          >
            {speakerActive ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5" />
            )}
          </button>

          {/* 3. Camera Toggle (hidden in Voice Chat mode) */}
          {!isLargeGroupVoiceChat && (
            <button
              type="button"
              onClick={() => void toggleCamera()}
              title={videoOff ? "Turn Video On" : "Turn Video Off"}
              aria-label={videoOff ? "Turn Video On" : "Turn Video Off"}
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                videoOff
                  ? "bg-neutral-800/90 hover:bg-neutral-700 text-neutral-400 border border-neutral-700"
                  : "bg-neutral-800/90 hover:bg-neutral-700 text-white"
              }`}
            >
              {videoOff ? (
                <VideoOff className="w-5 h-5" />
              ) : (
                <Video className="w-5 h-5" />
              )}
            </button>
          )}

          {/* 4. Mic Toggle */}
          <button
            type="button"
            onClick={toggleMute}
            title={micMuted ? "Unmute Microphone" : "Mute Microphone"}
            aria-label={micMuted ? "Unmute Microphone" : "Mute Microphone"}
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              micMuted
                ? "bg-white text-black hover:bg-neutral-200 shadow-md"
                : "bg-neutral-800/90 hover:bg-neutral-700 text-white"
            }`}
          >
            {micMuted ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>

          {/* 5. End Call Button */}
          <button
            type="button"
            onClick={handleHangUp}
            title="End Call"
            aria-label="End Call"
            className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-2xl active:scale-90 cursor-pointer transition-transform"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>

        {micMuted && (
          <p className="text-[11px] font-mono text-neutral-400">Microphone Muted</p>
        )}
      </footer>

      {/* ADD PEOPLE PICKER (UserPlus button — shows other users to invite, no participant count) */}
      {participantsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setParticipantsOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[75vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 shrink-0">
              <h3 className="font-semibold text-white text-sm">
                Add People to Call
              </h3>
              <button
                type="button"
                onClick={() => setParticipantsOpen(false)}
                aria-label="Close add people"
                className="w-8 h-8 rounded-full bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={addUserSearch}
              onChange={(e) => setAddUserSearch(e.target.value)}
              placeholder="Search users by name or country..."
              className="w-full px-3.5 py-2 rounded-full bg-neutral-950 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white shrink-0"
            />

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
              {(() => {
                const q = addUserSearch.trim().toLowerCase();
                const candidates = directoryMembers.filter(
                  (m) =>
                    m.uid !== profile.uid &&
                    !remoteList.some((r) => r.peer.uid === m.uid) &&
                    (!q ||
                      m.displayName.toLowerCase().includes(q) ||
                      (m.country || "").toLowerCase().includes(q) ||
                      (m.lawLevel || "").toLowerCase().includes(q))
                );
                if (candidates.length === 0) {
                  return (
                    <p className="py-6 text-center text-xs text-neutral-400">
                      {q
                        ? "No matching users found to invite."
                        : "All available users are already on this call."}
                    </p>
                  );
                }
                return candidates.map((member) => {
                  const isRinging = ringingUids.includes(member.uid);
                  return (
                    <div
                      key={member.uid}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-medium text-white truncate">
                          {member.displayName}
                        </p>
                        <p className="text-[10px] text-neutral-400 truncate">
                          {member.lawLevel}
                          {member.country ? ` · ${member.country}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isRinging}
                        onClick={() => void handleRingUser(member.uid)}
                        className="px-3.5 py-1.5 rounded-full bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {isRinging ? "Ringing..." : "Invite"}
                      </button>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MORE CALL OPTIONS SHEET (MoreHorizontal button — active call participants & PiP) */}
      {moreMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMoreMenuOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-semibold text-white text-sm">
                Call Participants ({participantCount})
              </h3>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="Close call options"
                className="w-8 h-8 rounded-full bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border border-neutral-800">
                <div>
                  <p className="text-xs font-semibold text-white">
                    {profile.displayName} (You)
                  </p>
                  <p className="text-[10px] text-neutral-400">
                    {profile.lawLevel} · {profile.country || "Worldwide"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      micMuted ? "bg-neutral-800 text-neutral-400" : "bg-white text-black"
                    }`}
                  >
                    {micMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  </span>
                  {!videoOff && !isLargeGroupVoiceChat && (
                    <span className="w-6 h-6 rounded-full bg-neutral-800 text-white flex items-center justify-center">
                      <Video className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </div>

              {remoteList.map(({ peer }) => (
                <div
                  key={`sheet-${peer.peerId}`}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border border-neutral-800"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{peer.displayName}</p>
                    <p className="text-[10px] text-neutral-400">
                      {peer.track} · {peer.country}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        peer.muted ? "bg-neutral-800 text-neutral-400" : "bg-white text-black"
                      }`}
                    >
                      {peer.muted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                    </span>
                    {!peer.videoOff && !isLargeGroupVoiceChat && (
                      <span className="w-6 h-6 rounded-full bg-neutral-800 text-white flex items-center justify-center">
                        <Video className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canUseOsPip && (
              <button
                type="button"
                onClick={() => void toggleOsPictureInPicture()}
                className="w-full py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <PictureInPicture2 className="w-4 h-4" />
                <span>Pop out Picture-in-Picture window</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
