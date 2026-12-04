import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  Hand,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
} from "lucide-react";

interface LiveTranscriptTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
}

function downsampleTo16k(
  samples: Float32Array,
  sourceSampleRate: number
): Float32Array {
  if (!sourceSampleRate || sourceSampleRate === 16000) {
    return samples;
  }
  const ratio = sourceSampleRate / 16000;
  const outputLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += samples[j];
      count += 1;
    }
    result[i] = count > 0 ? sum / count : samples[Math.min(start, samples.length - 1)];
  }
  return result;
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

const LIVE_SAMPLE_PROMPTS = [
  {
    category: "Everyday Question",
    prompt: "Help me organize a productive morning routine for today.",
  },
  {
    category: "General Knowledge",
    prompt: "Explain how blockchain or cloud computing works in simple terms.",
  },
  {
    category: "Legal Study",
    prompt: "Give me a quick 2-minute breakdown of Separation of Powers.",
  },
  {
    category: "Case Analysis",
    prompt: "Quiz me orally with one constitutional law hypothetical question.",
  },
];

export function LiveVoicePanel() {
  const [status, setStatus] = useState<"idle" | "connecting" | "live">("idle");
  const [micMuted, setMicMuted] = useState(false);
  const [echoGuard, setEchoGuard] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<LiveTranscriptTurn[]>([]);
  const [textInput, setTextInput] = useState("");
  const [aiSpeaking, setAiSpeaking] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const micMutedRef = useRef(false);
  const echoGuardRef = useRef(true);
  const echoGuardUntilMsRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  micMutedRef.current = micMuted;
  echoGuardRef.current = echoGuard;

  const stopQueuedOutputAudio = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore stop error
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    echoGuardUntilMsRef.current = 0;
    setAiSpeaking(false);
  }, []);

  const stopSession = useCallback(() => {
    stopQueuedOutputAudio();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore
      }
      silentGainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    echoGuardUntilMsRef.current = 0;
    setStatus("idle");
    setAiSpeaking(false);
  }, [stopQueuedOutputAudio]);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns]);

  const schedulePcmPlayback = useCallback((base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    const float32 = base64PcmToFloat32(base64Audio);
    if (float32.length === 0) return;

    const audioBuffer = outCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const startTime = Math.max(outCtx.currentTime + 0.02, nextStartTimeRef.current);
    const endTime = startTime + audioBuffer.duration;
    nextStartTimeRef.current = endTime;

    // Keep mic muted against speaker feedback during AI playback + 550ms room tail
    const remainingPlaybackMs = Math.max(0, (endTime - outCtx.currentTime) * 1000);
    echoGuardUntilMsRef.current = Math.max(
      echoGuardUntilMsRef.current,
      performance.now() + remainingPlaybackMs + 550
    );

    activeSourcesRef.current.add(source);
    setAiSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        echoGuardUntilMsRef.current = Math.max(
          echoGuardUntilMsRef.current,
          performance.now() + 450
        );
        setAiSpeaking(false);
      }
    };

    source.start(startTime);
  }, []);

  const appendTranscript = useCallback((role: "user" | "assistant", text: string) => {
    const clean = text;
    if (!clean.trim()) return;
    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text}${clean}` },
        ];
      }
      return [
        ...prev,
        {
          id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role,
          text: clean,
        },
      ];
    });
  }, []);

  const startLiveSession = async (initialPrompt?: string) => {
    if (status !== "idle") return;
    setError(null);
    setStatus("connecting");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Your browser does not support live microphone capture."
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        const silentGain = inputCtx.createGain();
        silentGain.gain.value = 0;

        processorRef.current = processor;
        silentGainRef.current = silentGain;

        processor.onaudioprocess = (e) => {
          if (micMutedRef.current || ws.readyState !== WebSocket.OPEN) return;

          // Prevent AI from hearing its own speaker playback when Echo Guard is enabled
          if (
            echoGuardRef.current &&
            (activeSourcesRef.current.size > 0 ||
              performance.now() < echoGuardUntilMsRef.current)
          ) {
            return;
          }

          const rawChannel = e.inputBuffer.getChannelData(0);
          const downsampled = downsampleTo16k(rawChannel, inputCtx.sampleRate);
          const base64 = pcmFloat32ToBase64(downsampled);
          ws.send(JSON.stringify({ audio: base64 }));
        };

        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
          };
          if (msg.ready) {
            setStatus("live");
            if (initialPrompt && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ text: initialPrompt }));
              appendTranscript("user", initialPrompt);
            }
          }
          if (msg.error) {
            setError(msg.error);
          }
          if (msg.interrupted) {
            stopQueuedOutputAudio();
          }
          if (msg.inputTranscript) {
            const inEchoWindow =
              echoGuardRef.current &&
              (activeSourcesRef.current.size > 0 ||
                performance.now() < echoGuardUntilMsRef.current);
            if (!inEchoWindow) {
              appendTranscript("user", msg.inputTranscript);
            }
          }
          if (msg.outputTranscript) {
            appendTranscript("assistant", msg.outputTranscript);
          }
          if (msg.audio) {
            schedulePcmPlayback(msg.audio);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setError("Live voice connection encountered a network error.");
        stopSession();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          stopSession();
        }
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("denied") || msg.toLowerCase().includes("notallowed")) {
        setError("Please click Allow for your microphone to start a live voice conversation.");
      } else {
        setError(msg || "Unable to start Live Voice conversation.");
      }
      stopSession();
    }
  };

  const handleInterruptAndSpeak = () => {
    stopQueuedOutputAudio();
    setMicMuted(false);
  };

  const sendLiveTextPrompt = (clean: string) => {
    if (!clean.trim()) return;
    if (status === "idle") {
      void startLiveSession(clean.trim());
      return;
    }
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    stopQueuedOutputAudio();
    wsRef.current.send(JSON.stringify({ text: clean.trim() }));
    appendTranscript("user", clean.trim());
  };

  const handleSendTextTurn = (e: FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return;
    sendLiveTextPrompt(clean);
    setTextInput("");
  };

  return (
    <div className="flex flex-col flex-1 justify-between p-4 sm:p-6 lg:p-7 space-y-6 bg-black text-white rounded-b-xl">
      <div className="space-y-6">
        {/* Acoustic Stage */}
        <div className="relative overflow-hidden p-6 sm:p-8 rounded-2xl border border-neutral-800/90 bg-neutral-950/90 text-center space-y-5">
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            {status === "live" && (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full border border-white/25 transition-transform duration-300 ${
                    aiSpeaking ? "scale-140 opacity-50" : "scale-115 opacity-25"
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full border border-white/15 transition-transform duration-500 ${
                    aiSpeaking ? "scale-165 opacity-30" : "scale-125 opacity-10"
                  }`}
                />
              </>
            )}
            <div
              className={`relative w-20 h-20 rounded-full flex items-center justify-center border transition-all duration-200 ${
                status === "live"
                  ? aiSpeaking
                    ? "bg-white text-black border-white scale-105 shadow-[0_0_40px_rgba(255,255,255,0.18)]"
                    : "bg-white text-black border-white shadow-[0_0_24px_rgba(255,255,255,0.1)]"
                  : "bg-black text-white border-neutral-700"
              }`}
            >
              {status === "connecting" ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : aiSpeaking ? (
                <Volume2 className="w-7 h-7" />
              ) : (
                <AudioLines className="w-7 h-7" />
              )}
            </div>
          </div>

          <div className="space-y-2 max-w-xl mx-auto">
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-neutral-400">
              {status === "live"
                ? echoGuard
                  ? "Live AI Voice · Echo Guard Active"
                  : "Live AI Voice · Headphones Mode"
                : "Real-Time AI Voice Desk · General & Legal"}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
              {status === "idle"
                ? "Speak Naturally About Any Topic"
                : status === "connecting"
                  ? "Establishing Live AI Voice Session..."
                  : aiSpeaking
                    ? "TJR Voice Assistant is Speaking"
                    : micMuted
                      ? "Microphone Paused"
                      : "Listening — Ask Anything"}
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed max-w-lg mx-auto">
              Ask everyday life questions, general knowledge, study planning, or
              constitutional and case-law questions in real time. Speaker Echo Guard
              prevents feedback automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {status === "idle" ? (
              <button
                type="button"
                onClick={() => void startLiveSession()}
                className="min-h-[44px] px-7 py-2.5 rounded-full bg-white text-black text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer hover:bg-neutral-200 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                <AudioLines className="w-4 h-4 shrink-0" />
                <span>Start AI Voice Session</span>
              </button>
            ) : (
              <>
                {aiSpeaking && echoGuard && (
                  <button
                    type="button"
                    onClick={handleInterruptAndSpeak}
                    className="min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold bg-white text-black border border-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-neutral-200 active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                  >
                    <Hand className="w-3.5 h-3.5 shrink-0" />
                    <span>Interrupt &amp; Speak</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMicMuted((prev) => !prev)}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition-all whitespace-nowrap shrink-0 ${
                    micMuted
                      ? "bg-white text-black border-white"
                      : "bg-black text-white border-neutral-700 hover:border-white"
                  }`}
                >
                  {micMuted ? (
                    <MicOff className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{micMuted ? "Unmute Mic" : "Mute Mic"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEchoGuard((prev) => !prev)}
                  title={
                    echoGuard
                      ? "Speaker Echo Guard active: pauses mic while AI speaks so speakers don't echo back"
                      : "Headphones mode: mic stays open continuously"
                  }
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition-all whitespace-nowrap shrink-0 ${
                    echoGuard
                      ? "bg-black text-white border-neutral-700 hover:border-white"
                      : "bg-white text-black border-white"
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>{echoGuard ? "Echo Guard On" : "Headphones On"}</span>
                </button>

                <button
                  type="button"
                  onClick={stopSession}
                  className="min-h-[44px] px-5 py-2 rounded-full text-xs font-semibold bg-red-600 hover:bg-red-500 text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5 shrink-0 fill-current" />
                  <span>End Session</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Starter Topic Deck */}
        {turns.length === 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span className="font-mono uppercase tracking-wider">
                Tap a Topic to Begin
              </span>
              <span className="hidden sm:inline text-neutral-500">
                Starts AI voice session &amp; asks immediately
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {LIVE_SAMPLE_PROMPTS.map((item, idx) => (
                <button
                  key={item.category}
                  type="button"
                  disabled={status === "connecting"}
                  onClick={() => sendLiveTextPrompt(item.prompt)}
                  className="group min-h-[72px] text-left p-4 rounded-xl border border-neutral-800 bg-neutral-950/70 hover:bg-neutral-900/70 hover:border-neutral-600 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
                    <span className="tabular-nums">
                      0{idx + 1} · {item.category}
                    </span>
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity text-white">
                      Ask →
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-neutral-100 leading-snug">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 text-xs text-white bg-neutral-950 border border-neutral-700 p-4 rounded-xl"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-neutral-200" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* Live Dialogue Transcript */}
        {turns.length > 0 && (
          <div className="border border-neutral-800 rounded-xl p-4 sm:p-5 space-y-3 max-h-[320px] overflow-y-auto bg-neutral-950/60">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`text-xs sm:text-sm leading-relaxed p-3.5 rounded-xl ${
                  turn.role === "user"
                    ? "bg-white text-black ml-6 sm:ml-14"
                    : "bg-black border border-neutral-800 mr-4 sm:mr-14 text-neutral-100"
                }`}
              >
                <p className="text-[10px] font-mono uppercase tracking-wider opacity-65 mb-1">
                  {turn.role === "user" ? "You · Spoken" : "TJR Live Voice"}
                </p>
                <p className="font-prose">{turn.text}</p>
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>
        )}
      </div>

      {status === "live" && (
        <form
          onSubmit={handleSendTextTurn}
          className="flex items-center gap-2.5 pt-4 border-t border-neutral-800"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Or type a message into the active AI voice session..."
            className="flex-1 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm bg-neutral-950 border border-neutral-800 focus:border-white rounded-xl text-white placeholder:text-neutral-500 focus:outline-none transition-colors"
          />
          <button
            type="submit"
            disabled={!textInput.trim()}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer hover:bg-neutral-200 active:scale-[0.98] transition-all shrink-0 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>Send</span>
          </button>
        </form>
      )}
    </div>
  );
}
