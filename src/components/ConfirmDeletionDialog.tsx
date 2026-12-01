import { ReactNode, useEffect } from "react";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

interface ConfirmDeletionDialogProps {
  open: boolean;
  title: string;
  eyebrow?: string;
  description?: string;
  itemLabel?: string;
  confirmLabel?: string;
  loadingLabel?: string;
  cancelLabel?: string;
  icon?: ReactNode;
  confirmIcon?: ReactNode;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDeletionDialog({
  open,
  title,
  eyebrow = "Confirm Deletion",
  description,
  itemLabel,
  confirmLabel = "Delete",
  loadingLabel = "Deleting...",
  cancelLabel = "Cancel",
  icon,
  confirmIcon,
  loading = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDeletionDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-deletion-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-deletion-title"
          onClick={() => {
            if (!loading) onCancel();
          }}
        >
          <motion.div
            key="confirm-deletion-card"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-neutral-900">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0 text-white">
                  {icon ?? <AlertTriangle className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-400">
                    {eyebrow}
                  </p>
                  <h2
                    id="confirm-deletion-title"
                    className="font-display text-lg font-semibold text-white leading-snug mt-0.5"
                  >
                    {title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                aria-label="Close confirmation dialog"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3">
              {itemLabel && (
                <div className="px-3.5 py-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800">
                  <p className="text-xs font-medium text-neutral-200 line-clamp-2 break-words">
                    {itemLabel}
                  </p>
                </div>
              )}

              {description && (
                <p className="text-xs text-neutral-400 leading-relaxed">
                  {description}
                </p>
              )}

              {error && (
                <p className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}
            </div>

            <div className="px-5 pb-5 pt-1 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="min-h-[40px] px-4 rounded-xl border border-neutral-800 bg-neutral-900 hover:border-neutral-600 text-xs font-medium text-neutral-200 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onConfirm()}
                className="min-h-[40px] px-4 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{loadingLabel}</span>
                  </>
                ) : (
                  <>
                    {confirmIcon ?? <Trash2 className="w-3.5 h-3.5" />}
                    <span>{confirmLabel}</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
