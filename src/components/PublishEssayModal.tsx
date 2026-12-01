import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  Clock,
  Crown,
  ImagePlus,
  Loader2,
  Send,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { BOOTSTRAP_FOUNDER_EMAILS } from "../firebase";
import {
  ArticleMediaItem,
  EditorialColumn,
  EssaySubmission,
  JournalArticle,
  LegalSubject,
  StudentProfile,
} from "../types/journal";
import {
  isValidSavedMediaUrl,
  uploadEditorialMedia,
} from "../utils/mediaUpload";
import { combineRawTextAndAuthorities } from "../utils/articleText";
import { SocialPlatformId } from "../utils/socialSyndication";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";
import { SocialSyndicationPanel } from "./SocialSyndicationPanel";

interface PublishEssayModalProps {
  isOpen: boolean;
  profile: StudentProfile | null;
  mySubmissions?: EssaySubmission[];
  onClose: () => void;
  onPublish: (input: {
    orderedByFounder: string;
    title: string;
    subtitle: string;
    author: string;
    affiliation: string;
    citation: string;
    subject: Exclude<LegalSubject, "My Readings">;
    column: EditorialColumn;
    featuredTier: "lead" | "featured" | "archive";
    abstract: string;
    syllabusTakeaway: string;
    rawText: string;
    image: string;
    imageCaption?: string;
    video?: string;
    videoCaption?: string;
    mediaImages?: ArticleMediaItem[];
    mediaVideos?: ArticleMediaItem[];
  }) => Promise<JournalArticle | null | void>;
  onOpenPublishedArticle?: (articleId: string) => void;
  onDeleteSubmission?: (submissionId: string) => Promise<void>;
  onMarkPlatformShared?: (
    articleId: string,
    platformId: SocialPlatformId
  ) => Promise<void> | void;
}

const COLUMN_OPTIONS: EditorialColumn[] = [
  "Guest Writers' Monday",
  "Opinion Corner",
  "Constitutional & Rights",
  "Law, Tech & Practice",
  "Casebook & Notes",
];

const SUBJECT_OPTIONS: Array<Exclude<LegalSubject, "My Readings">> = [
  "Constitutional Law",
  "Legal Education",
  "Tech & Privacy",
  "Administrative Law",
  "Contracts",
  "Criminal Procedure",
  "Jurisprudence",
];

const FOUNDER_ORDER_PRESETS = [
  "Any TJR Founder (Editorial Desk Review)",
  ...Array.from(BOOTSTRAP_FOUNDER_EMAILS).map(
    (email) => `Founder · ${email}`
  ),
];

export function PublishEssayModal({
  isOpen,
  profile,
  mySubmissions = [],
  onClose,
  onPublish,
  onOpenPublishedArticle,
  onDeleteSubmission,
  onMarkPlatformShared,
}: PublishEssayModalProps) {
  const isFounder = profile?.role === "founder";

  const [viewMode, setViewMode] = useState<"compose" | "submissions">("compose");
  const [orderedByFounder, setOrderedByFounder] = useState(
    FOUNDER_ORDER_PRESETS[0]
  );
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [author, setAuthor] = useState(profile?.displayName ?? "");
  const [affiliation, setAffiliation] = useState(
    profile?.lawLevel ?? "The Juris Review Collective"
  );
  const [citation, setCitation] = useState("4 Juris Rev. (2026)");
  const [column, setColumn] = useState<EditorialColumn>("Guest Writers' Monday");
  const [subject, setSubject] =
    useState<Exclude<LegalSubject, "My Readings">>("Constitutional Law");
  const [featuredTier, setFeaturedTier] = useState<
    "lead" | "featured" | "archive"
  >("featured");
  const [abstract, setAbstract] = useState("");
  const [syllabusTakeaway, setSyllabusTakeaway] = useState("");
  const [image, setImage] = useState("");
  const [imageCaption, setImageCaption] = useState("");
  const [video, setVideo] = useState("");
  const [videoCaption, setVideoCaption] = useState("");
  const [mediaImages, setMediaImages] = useState<ArticleMediaItem[]>([]);
  const [mediaVideos, setMediaVideos] = useState<ArticleMediaItem[]>([]);
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [rawText, setRawText] = useState("");
  const [authoritiesCited, setAuthoritiesCited] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [publishedArticle, setPublishedArticle] =
    useState<JournalArticle | null>(null);
  const [pendingDeleteSub, setPendingDeleteSub] = useState<EssaySubmission | null>(null);
  const [deletingSub, setDeletingSub] = useState(false);
  const [deleteSubError, setDeleteSubError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && profile) {
      setAuthor((prev) => prev || profile.displayName || "");
      setAffiliation((prev) =>
        prev === "The Juris Review Collective" || !prev
          ? profile.lawLevel || "The Juris Review Collective"
          : prev
      );
      setError(null);
      setSubmittedNotice(null);
      setPublishedArticle(null);
      setViewMode("compose");
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(txt|md)$/i, ""));
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
        setError(null);
      }
    };
    reader.readAsText(file);
  };

  const handleUploadPictureFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setUploadingPicture(true);
    setError(null);
    try {
      for (const file of files) {
        const uploaded = await uploadEditorialMedia(file);
        if (uploaded.kind !== "image") {
          throw new Error(`"${file.name}" is not a picture file.`);
        }
        setImage((prev) => {
          if (!prev.trim()) {
            return uploaded.url;
          }
          setMediaImages((gallery) =>
            gallery.length >= 6
              ? gallery
              : [...gallery, { url: uploaded.url, caption: file.name }]
          );
          return prev;
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to upload picture."
      );
    } finally {
      setUploadingPicture(false);
    }
  };

  const handleUploadVideoFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setUploadingVideo(true);
    setError(null);
    try {
      for (const file of files) {
        const uploaded = await uploadEditorialMedia(file);
        if (uploaded.kind !== "video") {
          throw new Error(`"${file.name}" is not a video file.`);
        }
        setVideo((prev) => {
          if (!prev.trim()) {
            return uploaded.url;
          }
          setMediaVideos((extra) =>
            extra.length >= 3
              ? extra
              : [...extra, { url: uploaded.url, caption: file.name }]
          );
          return prev;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload video.");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedNotice(null);

    if (title.trim().length < 3) {
      setError("Please enter an essay title (at least 3 characters).");
      return;
    }
    if (rawText.trim().length < 10) {
      setError(
        "Please write or paste your full essay body (at least 10 characters)."
      );
      return;
    }
    const cleanImage = image.trim();
    if (cleanImage && !isValidSavedMediaUrl(cleanImage)) {
      setError(
        "Cover picture must be uploaded here or use an https:// link."
      );
      return;
    }
    const cleanVideo = video.trim();
    if (cleanVideo && !isValidSavedMediaUrl(cleanVideo)) {
      setError("Video must be uploaded here or use an https:// link.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await onPublish({
        orderedByFounder: isFounder
          ? `Founder · ${profile?.displayName || profile?.email || "TJR"}`
          : orderedByFounder,
        title: title.trim(),
        subtitle: subtitle.trim(),
        author: author.trim() || profile?.displayName || "TJR Contributor",
        affiliation: affiliation.trim() || "The Juris Review Contributor",
        citation: citation.trim() || "TJR Digital Publication",
        subject,
        column,
        featuredTier,
        abstract: abstract.trim(),
        syllabusTakeaway: syllabusTakeaway.trim(),
        rawText: combineRawTextAndAuthorities(rawText, authoritiesCited),
        image: cleanImage,
        imageCaption: imageCaption.trim(),
        video: cleanVideo,
        videoCaption: videoCaption.trim(),
        mediaImages,
        mediaVideos,
      });

      setTitle("");
      setSubtitle("");
      setAbstract("");
      setSyllabusTakeaway("");
      setImage("");
      setImageCaption("");
      setVideo("");
      setVideoCaption("");
      setMediaImages([]);
      setMediaVideos([]);
      setRawText("");
      setAuthoritiesCited("");

      if (isFounder && created) {
        setPublishedArticle(created);
      } else if (!isFounder) {
        setSubmittedNotice(
          "Your essay (with any uploaded pictures or videos) has been submitted! Once any Founder approves it in the Founder Desk, it goes live on The Juris Review and can be shared across all social media pages."
        );
        setViewMode("submissions");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit essay right now. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-essay-title"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              The Juris Review ·{" "}
              {publishedArticle
                ? "Published & Social Ready"
                : isFounder
                  ? "Founder Direct Publishing"
                  : "Submit Under Founder Order"}
            </p>
            <h2
              id="publish-essay-title"
              className="font-display text-xl font-semibold text-black dark:text-white"
            >
              {publishedArticle
                ? "Essay Published Live"
                : isFounder
                  ? "Publish Essay to The Juris Review"
                  : "Post Your Essay Under Any Founder’s Order"}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isFounder && !publishedArticle && (
              <div className="inline-flex rounded-full border border-neutral-300 dark:border-neutral-700 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("compose")}
                  className={`px-3 py-1 rounded-full font-medium cursor-pointer ${
                    viewMode === "compose"
                      ? "bg-black text-white dark:bg-white dark:text-black"
                      : "text-neutral-600 dark:text-neutral-400"
                  }`}
                >
                  Write Essay
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("submissions")}
                  className={`px-3 py-1 rounded-full font-medium cursor-pointer tabular-nums ${
                    viewMode === "submissions"
                      ? "bg-black text-white dark:bg-white dark:text-black"
                      : "text-neutral-600 dark:text-neutral-400"
                  }`}
                >
                  My Submissions ({mySubmissions.length})
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close publish dialog"
              className="p-2 text-neutral-500 hover:text-black dark:hover:text-white rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {publishedArticle ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="p-4 rounded-xl border border-black dark:border-white bg-neutral-50 dark:bg-neutral-950 flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0">
                <Check className="w-4 h-4" />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-black dark:text-white">
                  “{publishedArticle.title}” is now live on The Juris Review
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Every channel below prepares the exact formatted essay announcement, direct essay link, and attached pictures or videos so it appears across all TJR social media pages.
                </p>
              </div>
            </div>

            <SocialSyndicationPanel
              article={publishedArticle}
              compact
              onMarkPlatformShared={(platformId) =>
                onMarkPlatformShared?.(publishedArticle.id, platformId)
              }
            />

            <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPublishedArticle(null)}
                className="px-4 py-2 text-xs sm:text-sm font-medium border border-neutral-300 dark:border-neutral-700 text-black dark:text-white rounded-full cursor-pointer hover:border-black dark:hover:border-white"
              >
                Publish Another
              </button>
              {onOpenPublishedArticle && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPublishedArticle(publishedArticle.id);
                    onClose();
                  }}
                  className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-black dark:bg-white dark:text-black rounded-full hover:opacity-85 cursor-pointer"
                >
                  Read Live Essay
                </button>
              )}
            </div>
          </div>
        ) : viewMode === "submissions" && !isFounder ? (
          <div className="p-6 space-y-4 overflow-y-auto">
            {submittedNotice && (
              <div className="p-3.5 rounded-lg border border-black dark:border-white bg-neutral-50 dark:bg-neutral-950 text-xs flex items-start gap-2.5 text-black dark:text-white">
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submittedNotice}</span>
              </div>
            )}

            {mySubmissions.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg space-y-2">
                <p className="text-sm font-medium text-black dark:text-white">
                  You haven&apos;t submitted any essays yet
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Switch to Write Essay to submit an article for approval by any
                  of the Founders.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {mySubmissions.map((sub) => (
                  <article
                    key={sub.id}
                    className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold inline-flex items-center gap-1 ${
                              sub.status === "approved"
                                ? "bg-black text-white dark:bg-white dark:text-black"
                                : sub.status === "declined"
                                  ? "border border-neutral-400 text-neutral-600 dark:text-neutral-400"
                                  : "border border-black dark:border-white text-black dark:text-white"
                            }`}
                          >
                            {sub.status === "approved" ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Approved &amp; Published</span>
                              </>
                            ) : sub.status === "declined" ? (
                              <span>Returned</span>
                            ) : (
                              <>
                                <Clock className="w-3 h-3" />
                                <span>Awaiting Founder Order</span>
                              </>
                            )}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                            {sub.column} · {sub.createdAtLabel}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-black dark:text-white">
                          {sub.title}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          Requested Order: {sub.orderedByFounder}
                        </p>
                        {sub.reviewNote && (
                          <p className="text-xs text-black dark:text-white italic">
                            Founder Note: {sub.reviewNote}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {sub.status === "approved" &&
                          sub.publishedArticleId &&
                          onOpenPublishedArticle && (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenPublishedArticle(sub.publishedArticleId!);
                                onClose();
                              }}
                              className="px-3 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold cursor-pointer"
                            >
                              Read Live Essay
                            </button>
                          )}
                        {onDeleteSubmission && sub.status !== "approved" && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteSubError(null);
                              setPendingDeleteSub(sub);
                            }}
                            title="Delete submission"
                            aria-label={`Delete submission ${sub.title}`}
                            className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
            <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-700 dark:text-neutral-300 flex items-start gap-2.5">
              <Crown className="w-4 h-4 shrink-0 mt-0.5 text-black dark:text-white" />
              <span>
                {isFounder
                  ? "As a verified Founder, essays you publish here go live immediately with uploadable pictures & videos and one-click distribution across all 7 TJR social pages."
                  : "Anyone can post an essay with pictures & videos for editorial review. Choose any Founder’s order below — once approved, it publishes live and can be shared across TJR’s social media pages."}
              </span>
            </div>

            {!isFounder && (
              <div>
                <label
                  htmlFor="pub-founder-order"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Submitting Under Order of Which Founder?
                </label>
                <select
                  id="pub-founder-order"
                  value={orderedByFounder}
                  onChange={(e) => setOrderedByFounder(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                >
                  {FOUNDER_ORDER_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="pub-title"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Essay Title *
                </label>
                <input
                  id="pub-title"
                  type="text"
                  required
                  maxLength={300}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Executive Power and Constitutional Restraint in Modern Jurisprudence"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="pub-subtitle"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Subtitle / Standfirst (Optional)
                </label>
                <input
                  id="pub-subtitle"
                  type="text"
                  maxLength={300}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="A concise deck introducing the central thesis..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="pub-author"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Author Name *
                </label>
                <input
                  id="pub-author"
                  type="text"
                  required
                  maxLength={160}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Writer's full name"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="pub-affiliation"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Faculty / Chamber / Track *
                </label>
                <input
                  id="pub-affiliation"
                  type="text"
                  required
                  maxLength={160}
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  placeholder="e.g. Faculty of Law · TJR Contributor"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="pub-column"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Editorial Desk
                </label>
                <select
                  id="pub-column"
                  value={column}
                  onChange={(e) => setColumn(e.target.value as EditorialColumn)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                >
                  {COLUMN_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pub-subject"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Subject Tag
                </label>
                <select
                  id="pub-subject"
                  value={subject}
                  onChange={(e) =>
                    setSubject(
                      e.target.value as Exclude<LegalSubject, "My Readings">
                    )
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                >
                  {SUBJECT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pub-tier"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Requested Placement
                </label>
                <select
                  id="pub-tier"
                  value={featuredTier}
                  onChange={(e) =>
                    setFeaturedTier(
                      e.target.value as "lead" | "featured" | "archive"
                    )
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                >
                  <option value="featured">Featured Essay (Current Issue)</option>
                  <option value="lead">Lead Front-Page Feature</option>
                  <option value="archive">Issue Archive</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pub-citation"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Citation / Volume
                </label>
                <input
                  id="pub-citation"
                  type="text"
                  maxLength={200}
                  value={citation}
                  onChange={(e) => setCitation(e.target.value)}
                  placeholder="e.g. 4 Juris Rev. 12 (2026)"
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              {/* Pictures & Videos Upload Section */}
              <div className="sm:col-span-2 p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-black dark:text-white">
                      Pictures &amp; Videos (Upload or Paste Links)
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Attach editorial pictures (PNG, JPG, WebP) and videos (MP4, WebM, MOV up to 50 MB).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer">
                      {uploadingPicture ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingPicture ? "Uploading..." : "Upload Picture(s)"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPicture}
                        onChange={(e) => void handleUploadPictureFiles(e)}
                        className="sr-only"
                      />
                    </label>

                    <label className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer">
                      {uploadingVideo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Video className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingVideo ? "Uploading..." : "Upload Video(s)"}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.m4v"
                        multiple
                        disabled={uploadingVideo}
                        onChange={(e) => void handleUploadVideoFiles(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {/* Cover Picture URL + Caption + Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pub-image"
                      className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      Cover Picture URL (Auto-filled on upload or https://)
                    </label>
                    <input
                      id="pub-image"
                      type="text"
                      maxLength={500}
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      placeholder="/api/media/files/... or https://..."
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pub-image-caption"
                      className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      Picture Caption (Optional)
                    </label>
                    <input
                      id="pub-image-caption"
                      type="text"
                      maxLength={240}
                      value={imageCaption}
                      onChange={(e) => setImageCaption(e.target.value)}
                      placeholder="Photo credit or courtroom figure..."
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                </div>

                {(image || mediaImages.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {image && (
                      <div className="relative w-24 h-20 rounded-md overflow-hidden border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black">
                        <img
                          src={image}
                          alt="Cover preview"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setImage("")}
                          aria-label="Remove cover picture"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {mediaImages.map((item, idx) => (
                      <div
                        key={`${item.url}-${idx}`}
                        className="relative w-24 h-20 rounded-md overflow-hidden border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                      >
                        <img
                          src={item.url}
                          alt={item.caption ?? `Picture ${idx + 2}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setMediaImages((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="Remove picture"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Featured Video URL + Caption + Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <div>
                    <label
                      htmlFor="pub-video"
                      className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      Featured Video URL (Auto-filled on upload or https://)
                    </label>
                    <input
                      id="pub-video"
                      type="text"
                      maxLength={500}
                      value={video}
                      onChange={(e) => setVideo(e.target.value)}
                      placeholder="/api/media/files/... or https://..."
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pub-video-caption"
                      className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      Video Caption (Optional)
                    </label>
                    <input
                      id="pub-video-caption"
                      type="text"
                      maxLength={240}
                      value={videoCaption}
                      onChange={(e) => setVideoCaption(e.target.value)}
                      placeholder="Brief lecture or commentary note..."
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                </div>

                {(video || mediaVideos.length > 0) && (
                  <div className="flex flex-wrap gap-3">
                    {video && (
                      <div className="relative w-52 rounded-md overflow-hidden border border-neutral-300 dark:border-neutral-700 bg-black">
                        <video
                          src={video}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full h-28 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setVideo("")}
                          aria-label="Remove featured video"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {mediaVideos.map((vid, idx) => (
                      <div
                        key={`${vid.url}-${idx}`}
                        className="relative w-52 rounded-md overflow-hidden border border-neutral-300 dark:border-neutral-700 bg-black"
                      >
                        <video
                          src={vid.url}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full h-28 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setMediaVideos((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="Remove attached video"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="pub-abstract"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Abstract / Summary (Optional — auto-extracted from opening if
                  left blank)
                </label>
                <textarea
                  id="pub-abstract"
                  rows={2}
                  maxLength={2000}
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                  placeholder="Short overview shown on the editorial card..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="pub-body"
                    className="block text-xs font-medium text-neutral-800 dark:text-neutral-200"
                  >
                    Full Essay Text * (Use headings like &ldquo;I.
                    Introduction&rdquo; separated by blank lines)
                  </label>
                  <label className="px-2.5 py-1 text-[11px] font-medium border border-neutral-300 dark:border-neutral-700 rounded-md text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer inline-flex items-center gap-1 shrink-0">
                    <Upload className="w-3 h-3" />
                    <span>Load .txt / .md</span>
                    <input
                      type="file"
                      accept=".txt,.md,text/plain,text/markdown"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                <textarea
                  id="pub-body"
                  required
                  rows={9}
                  maxLength={60000}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={
                    "I. Introduction\n\nWrite or paste the full text of your essay here...\n\nII. Doctrinal Analysis\n\nSeparate paragraphs and headings with blank lines."
                  }
                  className="w-full px-3.5 py-2.5 text-sm font-prose leading-relaxed bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="pub-authorities"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Authorities Cited / Footnotes (Optional — one citation per line; parsed into interactive footnotes)
                </label>
                <textarea
                  id="pub-authorities"
                  rows={3}
                  maxLength={12000}
                  value={authoritiesCited}
                  onChange={(e) => setAuthoritiesCited(e.target.value)}
                  placeholder={
                    "Marbury v. Madison, 5 U.S. (1 Cranch) 137 (1803) — Establishing judicial review of legislative acts.\n1999 Constitution of the Federal Republic of Nigeria, s. 36 — Right to fair hearing."
                  }
                  className="w-full px-3.5 py-2 text-xs font-mono leading-relaxed bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="pub-takeaway"
                  className="block text-xs font-medium text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Reader Takeaway / Key Note (Optional)
                </label>
                <input
                  id="pub-takeaway"
                  type="text"
                  maxLength={2000}
                  value={syllabusTakeaway}
                  onChange={(e) => setSyllabusTakeaway(e.target.value)}
                  placeholder="Key takeaway for readers exploring this essay..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs text-black dark:text-white"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 rounded-full cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingPicture || uploadingVideo}
                className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-black hover:opacity-85 dark:bg-white dark:text-black rounded-full inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isFounder ? "Publishing..." : "Submitting..."}</span>
                  </>
                ) : isFounder ? (
                  <>
                    <BookOpenCheck className="w-4 h-4" />
                    <span>Publish Essay Now</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit for Founder Order</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      <ConfirmDeletionDialog
        open={Boolean(pendingDeleteSub)}
        title="Delete Manuscript Submission?"
        itemLabel={pendingDeleteSub?.title}
        description="This essay submission will be permanently withdrawn and removed from the editorial queue."
        confirmLabel="Delete Submission"
        loading={deletingSub}
        error={deleteSubError}
        onCancel={() => {
          if (!deletingSub) {
            setPendingDeleteSub(null);
            setDeleteSubError(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteSub || !onDeleteSubmission) return;
          setDeletingSub(true);
          setDeleteSubError(null);
          try {
            await onDeleteSubmission(pendingDeleteSub.id);
            setPendingDeleteSub(null);
          } catch (err) {
            setDeleteSubError(
              err instanceof Error ? err.message : "Unable to delete submission."
            );
          } finally {
            setDeletingSub(false);
          }
        }}
      />
    </div>
  );
}
