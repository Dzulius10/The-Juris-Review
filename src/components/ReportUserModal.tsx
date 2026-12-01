import { FormEvent, useState } from "react";
import { Flag, Loader2, ShieldAlert, X } from "lucide-react";
import { ReportReason } from "../types/journal";

export interface ReportTargetInfo {
  uid: string;
  displayName: string;
  contextRoomId?: string;
  contextMessageId?: string;
}

interface ReportUserModalProps {
  target: ReportTargetInfo | null;
  alreadyBlocked?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    targetUid: string;
    targetName: string;
    reason: ReportReason;
    details: string;
    alsoBlock: boolean;
    contextRoomId?: string;
    contextMessageId?: string;
  }) => Promise<void>;
}

const REPORT_REASONS: Array<{ value: ReportReason; label: string; desc: string }> = [
  {
    value: "harassment",
    label: "Harassment or personal attacks",
    desc: "Targeted insults, intimidation, or abusive remarks.",
  },
  {
    value: "spam",
    label: "Spam or unsolicited promotion",
    desc: "Repetitive flooding, ads, or irrelevant links.",
  },
  {
    value: "hate_speech",
    label: "Hate speech or discrimination",
    desc: "Slurs, dehumanizing language, or discriminatory abuse.",
  },
  {
    value: "inappropriate_content",
    label: "Inappropriate or harmful media",
    desc: "Explicit, graphic, or disruptive material.",
  },
  {
    value: "impersonation",
    label: "Impersonation or false identity",
    desc: "Pretending to be another scholar, counsel, or Founder.",
  },
  {
    value: "scam_fraud",
    label: "Scam or fraudulent solicitation",
    desc: "Phishing links or deceptive financial requests.",
  },
  {
    value: "other",
    label: "Other conduct violation",
    desc: "Other violation of The Juris Review standards.",
  },
];

export function ReportUserModal({
  target,
  alreadyBlocked = false,
  onClose,
  onSubmit,
}: ReportUserModalProps) {
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(!alreadyBlocked);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!target) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        targetUid: target.uid,
        targetName: target.displayName,
        reason,
        details: details.trim(),
        alsoBlock: !alreadyBlocked && alsoBlock,
        contextRoomId: target.contextRoomId,
        contextMessageId: target.contextMessageId,
      });
      setDetails("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit user report."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-user-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-white"
      >
        <div className="px-5 py-4 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-400">
                Safety Report
              </p>
              <h2
                id="report-user-modal-title"
                className="font-display text-base font-semibold text-white truncate"
              >
                Report {target.displayName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close report dialog"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="rounded-xl bg-neutral-900/70 border border-neutral-800 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-neutral-300 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" />
            <span>
              Your identity stays confidential. Accounts reported more than 5 times within a
              7-day period are automatically restricted for 8 hours.
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-neutral-200">
              Select a reason
            </p>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    reason === opt.value
                      ? "border-white bg-neutral-900"
                      : "border-neutral-800 bg-black/50 hover:border-neutral-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === opt.value}
                    onChange={() => setReason(opt.value)}
                    className="mt-0.5 accent-white cursor-pointer"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{opt.label}</p>
                    <p className="text-[11px] text-neutral-400">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="report-details-input"
              className="block text-xs font-medium text-neutral-300 mb-1.5"
            >
              Additional context (optional)
            </label>
            <textarea
              id="report-details-input"
              rows={2}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Briefly describe what happened..."
              className="w-full px-3 py-2 text-xs rounded-xl bg-neutral-900 border border-neutral-800 text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
            />
          </div>

          {!alreadyBlocked && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-neutral-900 border border-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="w-4 h-4 accent-white rounded cursor-pointer"
              />
              <span className="text-xs text-neutral-200">
                Also block <strong className="text-white">{target.displayName}</strong> and hide their messages
              </span>
            </label>
          )}

          {error && (
            <p
              role="alert"
              className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 min-h-[40px] rounded-full border border-neutral-800 text-xs font-medium text-neutral-300 hover:border-neutral-600 cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 min-h-[40px] rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Flag className="w-3.5 h-3.5" />
                  <span>Submit Report</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
