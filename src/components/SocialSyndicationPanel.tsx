import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Share2,
  Video,
} from "lucide-react";
import { JournalArticle } from "../types/journal";
import { downloadAttachment } from "../utils/downloadFile";
import {
  buildPlatformPostCopy,
  formatAllPlatformsBundle,
  getArticleShareUrl,
  SOCIAL_PLATFORM_SPECS,
  SocialPlatformId,
} from "../utils/socialSyndication";

interface SocialSyndicationPanelProps {
  article: JournalArticle;
  onMarkPlatformShared?: (platformId: SocialPlatformId) => Promise<void> | void;
  compact?: boolean;
}

export function SocialSyndicationPanel({
  article,
  onMarkPlatformShared,
  compact = false,
}: SocialSyndicationPanelProps) {
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);
  const [downloadingAsset, setDownloadingAsset] = useState<"image" | "video" | null>(null);

  const shareUrl = getArticleShareUrl(article.id);
  const recordedShared = new Set(article.sharedPlatforms ?? []);

  const copyTextSafely = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPlatform(tag);
      setTimeout(() => setCopiedPlatform(null), 2400);
    } catch {
      // Clipboard may be blocked in strict environments; fallback still opens platform link
      setCopiedPlatform(tag);
      setTimeout(() => setCopiedPlatform(null), 2400);
    }
  };

  const handlePlatformTrigger = (
    platformId: SocialPlatformId,
    e?: React.MouseEvent
  ) => {
    const postCopy = buildPlatformPostCopy(article, platformId);
    void copyTextSafely(postCopy, platformId);
    if (onMarkPlatformShared) {
      void onMarkPlatformShared(platformId);
    }
    if (e) {
      // Anchor default navigation handles opening the social page in new tab
    }
  };

  const handleNativeShare = async () => {
    const summaryText = buildPlatformPostCopy(article, "whatsapp");
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${article.title} — The Juris Review`,
          text: summaryText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copying bundle
      }
    }
    await copyTextSafely(formatAllPlatformsBundle(article), "all");
  };

  return (
    <section
      aria-label="Social media publishing & distribution"
      className={`rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 ${
        compact ? "p-4 space-y-3" : "p-5 space-y-4"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            The Juris Review · Multi-Platform Distribution
          </p>
          <h3 className="font-display text-base sm:text-lg font-semibold text-black dark:text-white">
            Publish &amp; Share Across TJR Social Pages
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Selecting any channel copies the formatted essay post &amp; direct link and opens the TJR social page to publish immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="px-3.5 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>
              {copiedPlatform === "all"
                ? `All ${SOCIAL_PLATFORM_SPECS.length} Platform Posts Copied`
                : `Copy All ${SOCIAL_PLATFORM_SPECS.length} Social Posts`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void copyTextSafely(shareUrl, "link")}
            className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedPlatform === "link" ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedPlatform === "link" ? "Link Copied" : "Copy Essay Link"}</span>
          </button>
        </div>
      </div>

      {/* Downloadable Media Shortcuts when Picture or Video is Attached */}
      {(article.image || article.video) && (
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Attached Assets Ready for Social Upload:
          </span>
          {article.image && (
            <button
              type="button"
              disabled={downloadingAsset === "image"}
              onClick={() => {
                setDownloadingAsset("image");
                void downloadAttachment(
                  article.image!,
                  `tjr-${article.id}-cover`
                )
                  .catch(() => {})
                  .finally(() => setDownloadingAsset(null));
              }}
              aria-label="Download essay picture"
              title="Save picture"
              className="px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {downloadingAsset === "image" ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Download className="w-3 h-3" />
              )}
              <span>Save Picture</span>
            </button>
          )}
          {article.video && (
            <button
              type="button"
              disabled={downloadingAsset === "video"}
              onClick={() => {
                setDownloadingAsset("video");
                void downloadAttachment(
                  article.video!,
                  `tjr-${article.id}-video`
                )
                  .catch(() => {})
                  .finally(() => setDownloadingAsset(null));
              }}
              aria-label="Download essay video"
              title="Save video"
              className="px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {downloadingAsset === "video" ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Video className="w-3 h-3" />
              )}
              <span>Save Video</span>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SOCIAL_PLATFORM_SPECS.map((spec) => {
          const postCopy = buildPlatformPostCopy(article, spec.id);
          const href = spec.composeUrl(article, shareUrl, postCopy);
          const isCopiedNow = copiedPlatform === spec.id;
          const wasShared = recordedShared.has(spec.id);

          return (
            <div
              key={spec.id}
              className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-black dark:text-white truncate">
                    {spec.name}
                  </p>
                  <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                    {spec.handle}
                  </p>
                </div>
                {wasShared && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold text-black dark:text-white shrink-0">
                    <Check className="w-3 h-3" />
                    <span>Posted</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handlePlatformTrigger(spec.id, e)}
                  className="flex-1 px-2.5 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-[11px] font-medium hover:opacity-85 inline-flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <span>
                    {isCopiedNow ? "Copied & Opening" : spec.actionLabel}
                  </span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>

                <a
                  href={spec.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Visit TJR ${spec.name} page`}
                  aria-label={`Visit TJR ${spec.name} page`}
                  className="w-7 h-7 rounded-full border border-neutral-300 dark:border-neutral-700 hover:border-black dark:hover:border-white inline-flex items-center justify-center text-neutral-600 dark:text-neutral-300 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
