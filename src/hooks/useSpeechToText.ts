import { useCallback, useEffect, useRef, useState } from "react";
import { fetchWithNetworkRetry, formatClientAiError } from "../utils/aiFetch";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

interface UseSpeechToTextOptions {
  onTranscript: (text: string) => void;
}

export function formatSpeechDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function useSpeechToText({ onTranscript }: UseSpeechToTextOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [micBlocked, setMicBlocked] = useState(false);
  const [engineMode, setEngineMode] = useState<"browser" | "server" | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastDurationSeconds, setLastDurationSeconds] = useState(0);

  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);
  const webSpeechDisabledRef = useRef(false);
  const latestInterimRef = useRef("");
  const manualStopRef = useRef(false);
  const cancelRequestedRef = useRef(false);
  const stopSafetyTimerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const recordingStartedAtRef = useRef<number>(0);

  const isBrowserSpeechSupported = Boolean(getSpeechRecognitionCtor());

  const finalizeElapsedDuration = useCallback(() => {
    if (recordingStartedAtRef.current > 0) {
      const computed = Math.max(
        1,
        elapsedRef.current,
        Math.round((Date.now() - recordingStartedAtRef.current) / 1000)
      );
      setLastDurationSeconds(computed);
      recordingStartedAtRef.current = 0;
    }
  }, []);

  const clearStopSafetyTimer = useCallback(() => {
    if (stopSafetyTimerRef.current !== null) {
      window.clearTimeout(stopSafetyTimerRef.current);
      stopSafetyTimerRef.current = null;
    }
  }, []);

  const cleanupMediaRecorder = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  }, []);

  useEffect(() => {
    if (!isListening) {
      return;
    }
    const interval = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);
      setLastDurationSeconds(elapsedRef.current);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isListening]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearStopSafetyTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore abort cleanup error
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop cleanup error
        }
      }
      cleanupMediaRecorder();
    };
  }, [cleanupMediaRecorder, clearStopSafetyTimer]);

  const sendAudioBlobToTranscribe = useCallback(async (blob: Blob, mime: string) => {
    if (!mountedRef.current || cancelRequestedRef.current) return;
    if (blob.size < 300) {
      return;
    }
    setIsTranscribing(true);
    setSpeechError(null);
    try {
      const buffer = await blob.arrayBuffer();
      const audioBase64 = arrayBufferToBase64(buffer);
      const response = await fetchWithNetworkRetry(
        "/api/ai/transcribe",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audioBase64, mimeType: mime }),
        },
        2
      );
      const data = (await response.json().catch(() => ({}))) as {
        transcript?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Unable to transcribe audio.");
      }
      if (mountedRef.current && !cancelRequestedRef.current && data.transcript?.trim()) {
        onTranscriptRef.current(data.transcript.trim());
      } else if (mountedRef.current && !cancelRequestedRef.current) {
        setSpeechError("No speech detected in the recording. Please try speaking clearly.");
      }
    } catch (err) {
      if (mountedRef.current && !cancelRequestedRef.current) {
        setSpeechError(
          formatClientAiError(err, "Could not transcribe voice recording.")
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsTranscribing(false);
        setEngineMode(null);
      }
    }
  }, []);

  const transcribeAudioFile = useCallback(
    async (file: File) => {
      if (isTranscribing) return;
      if (file.size > 14 * 1024 * 1024) {
        setSpeechError("Audio file is too large (max 14 MB). Please choose a shorter recording.");
        return;
      }
      cancelRequestedRef.current = false;
      const mime = (file.type && file.type.startsWith("audio/")) ? file.type : "audio/mp4";
      setMicBlocked(false);
      await sendAudioBlobToTranscribe(file, mime);
    },
    [isTranscribing, sendAudioBlobToTranscribe]
  );

  const startServerRecorder = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicBlocked(true);
      setSpeechError(
        "Live microphone capture is unavailable in this browser. Use Audio File upload to transcribe a voice note without browser mic permission."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || cancelRequestedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
      ];
      const supportedMime =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || "";

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const mime = recorder.mimeType || supportedMime || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: mime });
        cleanupMediaRecorder();
        finalizeElapsedDuration();

        if (!mountedRef.current) return;
        setIsListening(false);
        setInterimText("");

        if (cancelRequestedRef.current) {
          setEngineMode(null);
          return;
        }

        await sendAudioBlobToTranscribe(blob, mime);
      };

      recorder.start();
      elapsedRef.current = 0;
      recordingStartedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setLastDurationSeconds(0);
      setMicBlocked(false);
      setEngineMode("server");
      setIsListening(true);
      setSpeechError(null);
    } catch (err) {
      cleanupMediaRecorder();
      const raw = err instanceof Error ? err.message : String(err);
      const lower = raw.toLowerCase();
      setMicBlocked(true);
      if (lower.includes("denied") || lower.includes("notallowed") || lower.includes("permission")) {
        setSpeechError(
          "Your browser blocked live mic access (browsers require clicking Allow for live recording). Tap Upload Audio below to dictate without browser mic permission."
        );
      } else if (lower.includes("notfound") || lower.includes("device")) {
        setSpeechError(
          "No microphone device detected. Tap Upload Audio below to attach a voice memo or audio recording instead."
        );
      } else {
        setSpeechError(
          "Live mic could not start in this browser. Tap Upload Audio below to dictate from a voice note."
        );
      }
      setIsListening(false);
      setEngineMode(null);
    }
  }, [cleanupMediaRecorder, finalizeElapsedDuration, sendAudioBlobToTranscribe]);

  const startListening = useCallback(() => {
    if (isListening || isTranscribing) return;
    clearStopSafetyTimer();
    setSpeechError(null);
    setInterimText("");
    latestInterimRef.current = "";
    manualStopRef.current = false;
    cancelRequestedRef.current = false;
    elapsedRef.current = 0;
    recordingStartedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setLastDurationSeconds(0);
    setMicBlocked(false);

    const SpeechCtor = !webSpeechDisabledRef.current
      ? getSpeechRecognitionCtor()
      : null;

    if (!SpeechCtor) {
      void startServerRecorder();
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || "en-US";
      let receivedAnyResult = false;
      const startedAt = Date.now();

      recognition.onresult = (event) => {
        if (cancelRequestedRef.current) return;
        receivedAnyResult = true;
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalChunk += text + " ";
          } else {
            interimChunk += text;
          }
        }
        const cleanInterim = interimChunk.trim();
        latestInterimRef.current = cleanInterim;
        if (mountedRef.current) {
          setInterimText(cleanInterim);
          if (finalChunk.trim()) {
            onTranscriptRef.current(finalChunk.trim());
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech") {
          return;
        }
        if (manualStopRef.current || cancelRequestedRef.current) {
          return;
        }
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          clearStopSafetyTimer();
          recognitionRef.current = null;
          if (mountedRef.current) {
            setIsListening(false);
            setInterimText("");
            latestInterimRef.current = "";
            setEngineMode(null);
            // Try server recorder too in case only speech API was blocked, otherwise sets clean error
            void startServerRecorder();
          }
          return;
        }
        // Automatically fall back to MediaRecorder + Gemini Transcribe if Web Speech fails or is restricted
        webSpeechDisabledRef.current = true;
        try {
          recognition.abort();
        } catch {
          // ignore
        }
        clearStopSafetyTimer();
        recognitionRef.current = null;
        if (mountedRef.current) {
          setIsListening(false);
          setInterimText("");
          latestInterimRef.current = "";
          void startServerRecorder();
        }
      };

      recognition.onend = () => {
        clearStopSafetyTimer();
        const elapsed = Date.now() - startedAt;
        if (
          !manualStopRef.current &&
          !cancelRequestedRef.current &&
          !receivedAnyResult &&
          elapsed < 900 &&
          recognitionRef.current === recognition
        ) {
          // Browser speech service closed silently right away (common in iframes) — fall back to MediaRecorder
          webSpeechDisabledRef.current = true;
          recognitionRef.current = null;
          if (mountedRef.current) {
            setIsListening(false);
            setInterimText("");
            latestInterimRef.current = "";
            void startServerRecorder();
          }
          return;
        }
        recognitionRef.current = null;
        finalizeElapsedDuration();
        if (!cancelRequestedRef.current && latestInterimRef.current) {
          const leftover = latestInterimRef.current;
          latestInterimRef.current = "";
          onTranscriptRef.current(leftover);
        } else {
          latestInterimRef.current = "";
        }
        if (mountedRef.current) {
          setIsListening(false);
          setInterimText("");
          setEngineMode(null);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setEngineMode("browser");
      setIsListening(true);
    } catch {
      webSpeechDisabledRef.current = true;
      void startServerRecorder();
    }
  }, [
    clearStopSafetyTimer,
    finalizeElapsedDuration,
    isListening,
    isTranscribing,
    startServerRecorder,
  ]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    cancelRequestedRef.current = false;
    if (recognitionRef.current) {
      const activeRec = recognitionRef.current;
      try {
        activeRec.stop();
      } catch {
        // ignore
      }
      // Guarantee completion even if browser fails to fire onend after stop()
      clearStopSafetyTimer();
      stopSafetyTimerRef.current = window.setTimeout(() => {
        if (recognitionRef.current === activeRec) {
          recognitionRef.current = null;
          finalizeElapsedDuration();
          if (latestInterimRef.current) {
            const leftover = latestInterimRef.current;
            latestInterimRef.current = "";
            onTranscriptRef.current(leftover);
          }
          if (mountedRef.current) {
            setIsListening(false);
            setInterimText("");
            setEngineMode(null);
          }
        }
      }, 350);
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMediaRecorder();
        setIsListening(false);
        setEngineMode(null);
      }
    }
  }, [cleanupMediaRecorder, clearStopSafetyTimer, finalizeElapsedDuration]);

  const cancelListening = useCallback(() => {
    cancelRequestedRef.current = true;
    manualStopRef.current = true;
    latestInterimRef.current = "";
    clearStopSafetyTimer();
    if (recognitionRef.current) {
      const activeRec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        activeRec.abort();
      } catch {
        // ignore
      }
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMediaRecorder();
      }
    } else {
      cleanupMediaRecorder();
    }
    setIsListening(false);
    setInterimText("");
    setEngineMode(null);
  }, [cleanupMediaRecorder, clearStopSafetyTimer]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    isListening,
    isTranscribing,
    interimText,
    speechError,
    micBlocked,
    engineMode,
    elapsedSeconds,
    lastDurationSeconds,
    isBrowserSpeechSupported,
    clearSpeechError: () => {
      setSpeechError(null);
      setMicBlocked(false);
    },
    transcribeAudioFile,
    startListening,
    stopListening,
    cancelListening,
    toggleListening,
  };
}
