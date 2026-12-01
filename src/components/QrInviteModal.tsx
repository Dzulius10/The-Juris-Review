import React, { useMemo, useState } from "react";
import { Check, Copy, QrCode, X } from "lucide-react";

interface QrInviteModalProps {
  open: boolean;
  roomTitle: string;
  inviteLink: string;
  onClose: () => void;
}

function buildQrMatrix(seedText: string, size = 21): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (startR: number, startC: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const outer = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[startR + r][startC + c] = outer || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      matrix[r][c] = (hash & 1) === 1;
    }
  }
  return matrix;
}

export const QrInviteModal: React.FC<QrInviteModalProps> = ({
  open,
  roomTitle,
  inviteLink,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const matrix = useMemo(() => buildQrMatrix(inviteLink, 21), [inviteLink]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Room QR invite"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 text-white shrink-0" />
            <h3 className="font-display text-sm font-semibold truncate">
              Invite to {roomTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR invite"
            className="w-8 h-8 rounded-full hover:bg-neutral-900 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center gap-4">
          <div className="p-4 rounded-2xl bg-white">
            <svg
              viewBox="0 0 21 21"
              className="w-44 h-44"
              aria-label="QR code invite graphic"
            >
              {matrix.map((row, r) =>
                row.map((on, c) =>
                  on ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c}
                      y={r}
                      width={1}
                      height={1}
                      fill="#000000"
                    />
                  ) : null
                )
              )}
            </svg>
          </div>

          <p className="text-[11px] font-mono text-neutral-400 break-all text-center px-2">
            {inviteLink}
          </p>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="w-full min-h-[40px] rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Invite Link Copied" : "Copy Invite Link"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
