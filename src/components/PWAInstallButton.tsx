import { useState } from "react";
import { Check, Copy, Download, Laptop, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  onActionComplete?: () => void;
}

export function PWAInstallButton({
  compact = false,
  fullWidth = false,
  onActionComplete,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const currentUrl =
    typeof window !== "undefined" ? window.location.origin : "";

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onActionComplete?.();
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard might be restricted in some preview contexts
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Install The Juris Review as an app on your phone, tablet, or laptop"
        className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-black dark:text-white hover:border-black dark:hover:border-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          fullWidth
            ? "w-full py-2.5 px-4 text-xs font-medium"
            : compact
            ? "h-9 px-3 text-xs font-medium"
            : "h-9 px-3.5 text-xs font-medium"
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isInstallable ? "Install App" : "Get App"}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-app-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black p-6 space-y-5 shadow-xl text-black dark:text-white">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="The Juris Review app icon"
                  className="w-10 h-10 rounded-lg border border-neutral-200 dark:border-neutral-800 object-cover shrink-0"
                />
                <div>
                  <h2
                    id="install-app-modal-title"
                    className="font-display text-lg font-semibold"
                  >
                    Install The Juris Review
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Works on Phone, Tablet &amp; Laptop
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="p-3.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 space-y-2 text-xs leading-relaxed">
                <p className="font-semibold">
                  Open outside the preview frame to install
                </p>
                <p className="text-neutral-600 dark:text-neutral-400">
                  Browsers only show the native app install prompt when you open
                  the app directly in its own browser tab (not embedded inside
                  the editor). Copy the Shared App URL below and open it in
                  Chrome, Edge, or Safari:
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    readOnly
                    value={currentUrl}
                    aria-label="App URL"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-mono bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="px-2.5 py-1.5 rounded bg-black text-white dark:bg-white dark:text-black text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3 text-xs leading-relaxed">
              <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>
                    {isIOS
                      ? "iPhone / iPad (Safari)"
                      : "Android / iOS Phone & Tablet"}
                  </span>
                </div>
                {isIOS ? (
                  <p className="text-neutral-600 dark:text-neutral-400">
                    1. Open the Shared App URL in <strong>Safari</strong>.<br />
                    2. Tap the <strong>Share</strong> icon (square with arrow),
                    then tap <strong>Add to Home Screen</strong>.
                  </p>
                ) : (
                  <p className="text-neutral-600 dark:text-neutral-400">
                    <strong>Android (Chrome):</strong> Tap the{" "}
                    <strong>⋮ menu</strong> → <strong>Install app</strong> (or{" "}
                    <em>Add to Home screen</em>).
                    <br />
                    <strong>iPhone / iPad (Safari):</strong> Tap{" "}
                    <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <Laptop className="w-4 h-4 shrink-0" />
                  <span>Laptop / Desktop (Chrome or Edge)</span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-400">
                  Open the Shared App URL in Chrome or Edge, then click the{" "}
                  <strong>Install icon</strong> on the right side of the
                  address bar (or Menu → <strong>Install The Juris Review</strong>).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-medium cursor-pointer hover:opacity-85"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
