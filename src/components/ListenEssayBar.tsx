import React, { useEffect, useMemo, useRef, useState } from "react";
import { Headphones, Pause, Play, Square, Volume2 } from "lucide-react";
import { JournalArticle } from "../types/journal";

interface ListenEssayBarProps {
  article: JournalArticle;
}

const SPEEDS = [1, 1.25, 1.5] as const;

export const ListenEssayBar: React.FC<ListenEssayBarProps> = ({ article }) => {
  const [supported] = useState(
    () => typeof window !== "undefined" && "speechSynthesis" in window
  );
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [chunkIndex, setChunkIndex] = useState(0);

  const chunks = useMemo(() => {
    const items: string[] = [
      `${article.title}. ${article.subtitle}. By ${article.author}.`,
    ];
    for (const section of article.sections) {
      items.push(`${section.heading}.`);
      for (const p of section.paragraphs) {
        if (p.trim()) items.push(p.trim());
      }
    }
    return items;
  }, [article]);

  const activeSpeed = SPEEDS[speedIndex];
  const chunkRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef<number>(activeSpeed);

  useEffect(() => {
    speedRef.current = activeSpeed;
  }, [activeSpeed]);

  const stopPlayback = () => {
    playingRef.current = false;
    setPlaying(false);
    setPaused(false);
    setChunkIndex(0);
    chunkRef.current = 0;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [article.id]);

  const speakFromIndex = (idx: number, rate: number) => {
    if (!supported || idx >= chunks.length) {
      stopPlayback();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(chunks[idx]);
    utterance.rate = rate;
    utterance.onend = () => {
      if (!playingRef.current) return;
      const next = idx + 1;
      if (next < chunks.length) {
        chunkRef.current = next;
        setChunkIndex(next);
        speakFromIndex(next, speedRef.current);
      } else {
        stopPlayback();
      }
    };
    utterance.onerror = () => {
      playingRef.current = false;
      setPlaying(false);
      setPaused(false);
    };
    window.speechSynthesis.speak(utterance);
  };

  const handleTogglePlay = () => {
    if (!supported) return;
    if (playing && !paused) {
      window.speechSynthesis.pause();
      setPaused(true);
      return;
    }
    if (playing && paused) {
      window.speechSynthesis.resume();
      setPaused(false);
      return;
    }
    playingRef.current = true;
    setPlaying(true);
    setPaused(false);
    speakFromIndex(chunkRef.current, speedRef.current);
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIndex + 1) % SPEEDS.length;
    setSpeedIndex(nextIdx);
    const nextRate = SPEEDS[nextIdx];
    speedRef.current = nextRate;
    if (playing && !paused) {
      speakFromIndex(chunkRef.current, nextRate);
    }
  };

  if (!supported) return null;

  const progressPct =
    chunks.length > 0
      ? Math.min(100, Math.round(((chunkIndex + (playing ? 1 : 0)) / chunks.length) * 100))
      : 0;

  return (
    <div className="my-5 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={playing && !paused ? "Pause essay audio" : "Listen to essay"}
          className="w-9 h-9 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0 hover:opacity-85 cursor-pointer"
        >
          {playing && !paused ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white">
            <Headphones className="w-3.5 h-3.5 shrink-0" />
            <span>
              {playing
                ? paused
                  ? "Essay Audio Paused"
                  : "Listening to Essay"
                : "Listen to Essay"}
            </span>
          </div>
          <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
            {playing
              ? `Passage ${chunkIndex + 1} of ${chunks.length} · ${progressPct}%`
              : `Audio read-aloud · ~${article.readTimeMinutes} min`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleCycleSpeed}
          aria-label="Change narration speed"
          className="px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono font-semibold text-black dark:text-white hover:border-black dark:hover:border-white cursor-pointer tabular-nums"
        >
          {activeSpeed}×
        </button>
        {playing && (
          <button
            type="button"
            onClick={stopPlayback}
            aria-label="Stop narration"
            className="w-8 h-8 rounded-full border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        )}
        {!playing && (
          <Volume2 className="w-4 h-4 text-neutral-400 hidden sm:block" />
        )}
      </div>
    </div>
  );
};
