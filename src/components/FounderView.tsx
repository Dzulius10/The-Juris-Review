import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Clock,
  Crown,
  Globe,
  ImagePlus,
  Loader2,
  Mail,
  Megaphone,
  MessageSquare,
  Pencil,
  PenTool,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Share2,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  approveEssaySubmission,
  BOOTSTRAP_FOUNDER_EMAILS,
  createFounderNotice,
  declineEssaySubmission,
  deleteEssaySubmission,
  deleteFounderNotice,
  deleteRoleGrant,
  markEssaySharedPlatform,
  subscribeAllEssaySubmissions,
  subscribeAllUsersForFounder,
  subscribeFounderNotices,
  subscribeRoleGrants,
  subscribeUserEssaySubmissions,
  updateFounderNotice,
  upsertRoleGrant,
} from "../firebase";
import {
  AppUserDirectoryEntry,
  EssaySubmission,
  FounderNotice,
  JournalArticle,
  RoleGrantEntry,
  StudentProfile,
} from "../types/journal";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";
import { MemberAvatar } from "./MemberAvatar";
import { SocialSyndicationPanel } from "./SocialSyndicationPanel";
import { AppNavTab } from "./TopBar";
import { compressNoticeImageToDataUrl } from "../utils/avatarCrop";

interface FounderViewProps {
  profile: StudentProfile;
  articlesCount: number;
  publishedArticles: JournalArticle[];
  onBack: () => void;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenPublishEssay: () => void;
  onOpenArticle: (articleId: string) => void;
  onDeletePublishedEssay: (articleId: string) => Promise<void>;
  onStartPrivateChat?: (target: AppUserDirectoryEntry) => Promise<void> | void;
}

export function FounderView({
  profile,
  articlesCount,
  publishedArticles,
  onBack,
  onSelectTab,
  onOpenPublishEssay,
  onOpenArticle,
  onDeletePublishedEssay,
  onStartPrivateChat,
}: FounderViewProps) {
  const isFounder = profile.role === "founder";
  const [grants, setGrants] = useState<RoleGrantEntry[]>([]);
  const [loadingGrants, setLoadingGrants] = useState(isFounder);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [grantSuccess, setGrantSuccess] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newRole, setNewRole] = useState<"member" | "founder">("member");
  const [savingGrant, setSavingGrant] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkEmails, setBulkEmails] = useState("");
  const [bulkRole, setBulkRole] = useState<"member" | "founder">("member");
  const [savingBulk, setSavingBulk] = useState(false);

  const [registryFilter, setRegistryFilter] = useState<"all" | "founder" | "member">(
    "all"
  );
  const [registrySearch, setRegistrySearch] = useState("");

  // Founder Notices
  const [notices, setNotices] = useState<FounderNotice[]>([]);
  const [loadingNotices, setLoadingNotices] = useState(true);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeImageUrl, setNoticeImageUrl] = useState("");
  const [noticeImageCaption, setNoticeImageCaption] = useState("");
  const [uploadingNoticeImage, setUploadingNoticeImage] = useState(false);
  const [noticePriority, setNoticePriority] = useState<"standard" | "urgent">(
    "standard"
  );
  const [savingNotice, setSavingNotice] = useState(false);
  const [noticeError, setNoticeError] = useState<string | null>(null);
  const noticeImageInputRef = useRef<HTMLInputElement>(null);

  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [editNoticeTitle, setEditNoticeTitle] = useState("");
  const [editNoticeBody, setEditNoticeBody] = useState("");
  const [editNoticePriority, setEditNoticePriority] = useState<"standard" | "urgent">("standard");
  const [editNoticeImageUrl, setEditNoticeImageUrl] = useState("");
  const [editNoticeImageCaption, setEditNoticeImageCaption] = useState("");
  const [uploadingEditNoticeImage, setUploadingEditNoticeImage] = useState(false);
  const [savingEditNotice, setSavingEditNotice] = useState(false);
  const [editNoticeError, setEditNoticeError] = useState<string | null>(null);
  const [brokenNoticeImages, setBrokenNoticeImages] = useState<Record<string, boolean>>({});
  const editNoticeImageInputRef = useRef<HTMLInputElement>(null);

  // Contributor Essay Submissions awaiting Founder Order
  const [submissions, setSubmissions] = useState<EssaySubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(true);
  const [expandedSubmissionId, setExpandedSubmissionId] = useState<string | null>(
    null
  );
  const [processingSubmissionId, setProcessingSubmissionId] = useState<
    string | null
  >(null);
  const [submissionActionError, setSubmissionActionError] = useState<
    string | null
  >(null);
  const [socialSyndicateId, setSocialSyndicateId] = useState<string | null>(
    null
  );

  // All registered app users directory (Founder-only live roster)
  const [allUsers, setAllUsers] = useState<AppUserDirectoryEntry[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userRoleFilter, setUserRoleFilter] = useState<
    "all" | "founder" | "member" | "reader"
  >("all");
  const [userSearch, setUserSearch] = useState("");
  const [confirmingUserUid, setConfirmingUserUid] = useState<string | null>(null);
  const [startingChatUid, setStartingChatUid] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "grant"; entry: RoleGrantEntry }
    | { kind: "notice"; notice: FounderNotice }
    | { kind: "submission"; submission: EssaySubmission }
    | { kind: "essay"; essay: JournalArticle }
    | null
  >(null);
  const [deletingConfirm, setDeletingConfirm] = useState(false);
  const [deleteConfirmError, setDeleteConfirmError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingNotices(true);
    const unsubNotices = subscribeFounderNotices(
      (items) => {
        setNotices(items);
        setLoadingNotices(false);
      },
      (err) => {
        setNoticeError(err.message || "Unable to load Founder notices.");
        setLoadingNotices(false);
      }
    );

    if (!isFounder) {
      setGrants([]);
      setLoadingGrants(false);
      setGrantError(null);
      setAllUsers([]);
      setLoadingUsers(false);
      setUsersError(null);
      setLoadingSubmissions(true);
      setSubmissionActionError(null);
      const unsubOwnSubmissions = subscribeUserEssaySubmissions(
        profile.uid,
        (items) => {
          setSubmissions(items);
          setLoadingSubmissions(false);
        },
        (err) => {
          setSubmissionActionError(
            err.message || "Unable to load your essay submissions."
          );
          setLoadingSubmissions(false);
        }
      );
      return () => {
        unsubNotices();
        unsubOwnSubmissions();
      };
    }

    setLoadingGrants(true);
    setGrantError(null);
    const unsubGrants = subscribeRoleGrants(
      (entries) => {
        setGrants(entries);
        setLoadingGrants(false);
      },
      (err) => {
        setGrantError(err.message || "Unable to load confirmed Gmail roster.");
        setLoadingGrants(false);
      }
    );

    setLoadingSubmissions(true);
    setSubmissionActionError(null);
    const unsubSubmissions = subscribeAllEssaySubmissions(
      (items) => {
        setSubmissions(items);
        setLoadingSubmissions(false);
      },
      (err) => {
        setSubmissionActionError(
          err.message || "Unable to load essay submissions queue."
        );
        setLoadingSubmissions(false);
      }
    );

    setLoadingUsers(true);
    setUsersError(null);
    const unsubUsers = subscribeAllUsersForFounder(
      (usersList) => {
        setAllUsers(usersList);
        setLoadingUsers(false);
      },
      (err) => {
        setUsersError(err.message || "Unable to load registered app users.");
        setLoadingUsers(false);
      }
    );

    return () => {
      unsubGrants();
      unsubNotices();
      unsubSubmissions();
      unsubUsers();
    };
  }, [isFounder, profile.uid]);

  const founderCount = useMemo(() => {
    const dynamicFounders = grants.filter((g) => g.role === "founder").length;
    const bootstrapNotInDynamic = Array.from(BOOTSTRAP_FOUNDER_EMAILS).filter(
      (e) => !grants.some((g) => g.email.toLowerCase() === e)
    ).length;
    return dynamicFounders + bootstrapNotInDynamic;
  }, [grants]);

  const memberCount = useMemo(
    () => grants.filter((g) => g.role === "member").length,
    [grants]
  );

  const filteredGrants = useMemo(() => {
    const q = registrySearch.trim().toLowerCase();
    return grants.filter((g) => {
      if (registryFilter !== "all" && g.role !== registryFilter) return false;
      if (!q) return true;
      return (
        g.email.toLowerCase().includes(q) || g.label.toLowerCase().includes(q)
      );
    });
  }, [grants, registryFilter, registrySearch]);

  const filteredAppUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.lawLevel.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q)
      );
    });
  }, [allUsers, userRoleFilter, userSearch]);

  const handleQuickConfirmMember = async (target: AppUserDirectoryEntry) => {
    if (!target.email) return;
    setUsersError(null);
    setConfirmingUserUid(target.uid);
    try {
      await upsertRoleGrant({
        email: target.email,
        role: "member",
        label: target.displayName,
        addedByUid: profile.uid,
        addedByEmail: profile.email,
      });
      setGrantSuccess(
        `Confirmed ${target.displayName} (${target.email}) as a TJR Member. Their role updates on next sign-in or refresh.`
      );
    } catch (err) {
      setUsersError(
        err instanceof Error ? err.message : "Could not confirm user as Member."
      );
    } finally {
      setConfirmingUserUid(null);
    }
  };

  const handleLaunchPrivateChat = async (target: AppUserDirectoryEntry) => {
    if (!onStartPrivateChat) return;
    setUsersError(null);
    setStartingChatUid(target.uid);
    try {
      await onStartPrivateChat(target);
    } catch (err) {
      setUsersError(
        err instanceof Error ? err.message : "Could not open private chat."
      );
    } finally {
      setStartingChatUid(null);
    }
  };

  const handleAddSingleGrant = async (e: FormEvent) => {
    e.preventDefault();
    setGrantError(null);
    setGrantSuccess(null);
    setSavingGrant(true);
    try {
      await upsertRoleGrant({
        email: newEmail.trim(),
        role: newRole,
        label: newLabel.trim(),
        addedByUid: profile.uid,
        addedByEmail: profile.email,
      });
      setGrantSuccess(
        `Confirmed ${newEmail.trim().toLowerCase()} as a verified ${newRole === "founder" ? "Founder" : "TJR Member"}.`
      );
      setNewEmail("");
      setNewLabel("");
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : "Could not save email authorization."
      );
    } finally {
      setSavingGrant(false);
    }
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setGrantError(null);
    setGrantSuccess(null);

    const tokens = Array.from(
      new Set(
        bulkEmails
          .split(/[\s,;]+/)
          .map((t) => t.trim().toLowerCase())
          .filter((t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t))
      )
    );

    if (tokens.length === 0) {
      setGrantError("Paste at least one valid Gmail/email address.");
      return;
    }

    setSavingBulk(true);
    try {
      for (const emailAddr of tokens.slice(0, 50)) {
        await upsertRoleGrant({
          email: emailAddr,
          role: bulkRole,
          addedByUid: profile.uid,
          addedByEmail: profile.email,
        });
      }
      setGrantSuccess(
        `Confirmed ${Math.min(tokens.length, 50)} ${bulkRole === "founder" ? "Founder" : "Member"} address(es). They can now log in immediately.`
      );
      setBulkEmails("");
      setBulkOpen(false);
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : "Bulk confirmation encountered an error."
      );
    } finally {
      setSavingBulk(false);
    }
  };

  const handleToggleRole = async (entry: RoleGrantEntry) => {
    setGrantError(null);
    setGrantSuccess(null);
    const nextRole = entry.role === "founder" ? "member" : "founder";
    try {
      await upsertRoleGrant({
        email: entry.email,
        role: nextRole,
        label: entry.label,
        addedByUid: profile.uid,
        addedByEmail: profile.email,
      });
      setGrantSuccess(
        `Updated ${entry.email} to ${nextRole === "founder" ? "Founder" : "TJR Member"}.`
      );
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : "Unable to update role."
      );
    }
  };

  const handleDeleteGrant = async (entry: RoleGrantEntry) => {
    setGrantError(null);
    setGrantSuccess(null);
    try {
      await deleteRoleGrant(entry.id);
      setGrantSuccess(`Removed ${entry.email} from confirmed list.`);
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : "Unable to remove entry."
      );
    }
  };

  const handleUploadNoticeImage = async (file: File | undefined) => {
    if (!file) return;
    setNoticeError(null);
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
      setNoticeError("Choose a PNG, JPG, WebP, or GIF picture for the bulletin.");
      return;
    }
    setUploadingNoticeImage(true);
    try {
      const compressedDataUrl = await compressNoticeImageToDataUrl(file);
      setNoticeImageUrl(compressedDataUrl);
    } catch (err) {
      setNoticeError(
        err instanceof Error ? err.message : "Unable to process bulletin picture."
      );
    } finally {
      setUploadingNoticeImage(false);
    }
  };

  const handleUploadEditNoticeImage = async (file: File | undefined) => {
    if (!file) return;
    setEditNoticeError(null);
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
      setEditNoticeError("Choose a PNG, JPG, WebP, or GIF picture for the directive.");
      return;
    }
    setUploadingEditNoticeImage(true);
    try {
      const compressedDataUrl = await compressNoticeImageToDataUrl(file);
      setEditNoticeImageUrl(compressedDataUrl);
    } catch (err) {
      setEditNoticeError(
        err instanceof Error ? err.message : "Unable to process directive picture."
      );
    } finally {
      setUploadingEditNoticeImage(false);
    }
  };

  const handleStartEditNotice = (notice: FounderNotice) => {
    setEditNoticeError(null);
    setEditingNoticeId(notice.id);
    setEditNoticeTitle(notice.title);
    setEditNoticeBody(notice.body);
    setEditNoticePriority(notice.priority);
    setEditNoticeImageUrl(notice.image ?? "");
    setEditNoticeImageCaption(notice.imageCaption ?? "");
  };

  const handleCancelEditNotice = () => {
    setEditingNoticeId(null);
    setEditNoticeError(null);
  };

  const handleSaveEditNotice = async (e: FormEvent, noticeId: string) => {
    e.preventDefault();
    setEditNoticeError(null);
    if (editNoticeTitle.trim().length < 3 || !editNoticeBody.trim()) {
      setEditNoticeError("Enter a directive title and message.");
      return;
    }
    const cleanImg = editNoticeImageUrl.trim();
    if (
      cleanImg &&
      !cleanImg.startsWith("data:image/") &&
      !cleanImg.startsWith("https://") &&
      !cleanImg.startsWith("/assets/")
    ) {
      setEditNoticeError("Upload a picture or enter a valid https:// image URL.");
      return;
    }
    setSavingEditNotice(true);
    try {
      await updateFounderNotice({
        noticeId,
        title: editNoticeTitle.trim(),
        body: editNoticeBody.trim(),
        priority: editNoticePriority,
        image: cleanImg,
        imageCaption: cleanImg ? editNoticeImageCaption.trim() : "",
      });
      setBrokenNoticeImages((prev) => {
        const next = { ...prev };
        delete next[noticeId];
        return next;
      });
      setEditingNoticeId(null);
    } catch (err) {
      setEditNoticeError(
        err instanceof Error ? err.message : "Unable to update Founder directive."
      );
    } finally {
      setSavingEditNotice(false);
    }
  };

  const handlePublishNotice = async (e: FormEvent) => {
    e.preventDefault();
    setNoticeError(null);
    if (noticeTitle.trim().length < 3 || !noticeBody.trim()) {
      setNoticeError("Enter a notice title and message.");
      return;
    }
    const cleanImg = noticeImageUrl.trim();
    if (
      cleanImg &&
      !cleanImg.startsWith("data:image/") &&
      !cleanImg.startsWith("https://") &&
      !cleanImg.startsWith("/assets/")
    ) {
      setNoticeError("Upload a picture or enter a valid https:// image URL.");
      return;
    }
    setSavingNotice(true);
    try {
      await createFounderNotice({
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
        priority: noticePriority,
        ...(cleanImg ? { image: cleanImg } : {}),
        ...(cleanImg && noticeImageCaption.trim()
          ? { imageCaption: noticeImageCaption.trim() }
          : {}),
        authorUid: profile.uid,
        authorName: profile.displayName,
      });
      setNoticeTitle("");
      setNoticeBody("");
      setNoticeImageUrl("");
      setNoticeImageCaption("");
      setNoticePriority("standard");
    } catch (err) {
      setNoticeError(
        err instanceof Error ? err.message : "Unable to publish Founder notice."
      );
    } finally {
      setSavingNotice(false);
    }
  };

  const handleApproveSubmission = async (
    sub: EssaySubmission,
    tierOverride?: "lead" | "featured" | "archive"
  ) => {
    setSubmissionActionError(null);
    setProcessingSubmissionId(sub.id);
    try {
      await approveEssaySubmission({
        submission: sub,
        founderProfile: profile,
        featuredTierOverride: tierOverride,
      });
    } catch (err) {
      setSubmissionActionError(
        err instanceof Error
          ? err.message
          : "Unable to approve submission."
      );
    } finally {
      setProcessingSubmissionId(null);
    }
  };

  const handleDeclineSubmission = async (sub: EssaySubmission) => {
    setSubmissionActionError(null);
    setProcessingSubmissionId(sub.id);
    try {
      await declineEssaySubmission({
        submissionId: sub.id,
        founderProfile: profile,
      });
    } catch (err) {
      setSubmissionActionError(
        err instanceof Error
          ? err.message
          : "Unable to decline submission."
      );
    } finally {
      setProcessingSubmissionId(null);
    }
  };

  const pendingSubmissions = useMemo(
    () => submissions.filter((s) => s.status === "pending"),
    [submissions]
  );

  return (
    <div className="min-h-screen">
      {/* Utility Bar */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Front Page</span>
            </button>
            <span className="hidden sm:inline text-neutral-300 dark:text-neutral-700">
              |
            </span>
            <span className="hidden sm:inline text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate">
              THE JURIS REVIEW · {isFounder ? "FOUNDERS’ CHAMBER" : "VERIFIED MEMBER DESK"}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPublishEssay}
              className="px-3.5 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Publish Essay</span>
            </button>
            {isFounder && (
              <button
                type="button"
                onClick={() => onSelectTab("users")}
                className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">App Users</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectTab("discussions")}
              className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chamber &amp; Chats</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Founder / Member Welcome Header */}
        <section className="p-6 sm:p-8 rounded-xl border border-black dark:border-white bg-black text-white dark:bg-white dark:text-black flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 dark:bg-black/10 text-[11px] font-mono uppercase tracking-wider font-semibold">
              {isFounder ? (
                <Crown className="w-3.5 h-3.5" />
              ) : (
                <Award className="w-3.5 h-3.5" />
              )}
              <span>
                {isFounder ? "Verified Founder Desk" : "Verified Member Desk"}
              </span>
            </div>
            <div className="flex items-center gap-3.5">
              <MemberAvatar
                name={profile.displayName}
                avatarUrl={profile.avatarUrl}
                size="lg"
                className="border-white/30 dark:border-black/25"
              />
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight">
                Welcome, {profile.displayName}
              </h1>
            </div>
            <p className="text-xs sm:text-sm opacity-85 leading-relaxed">
              {isFounder ? (
                <>
                  Publish essays straight to The Juris Review, review every user
                  active in the app, manage confirmed <strong>Founder</strong> and{" "}
                  <strong>Member</strong> Gmail addresses, and issue official
                  editorial directives.
                </>
              ) : (
                <>
                  Publish essays straight to The Juris Review, track your
                  submitted manuscripts, read official Founder directives, and
                  collaborate with peers in Chamber &amp; Chats.
                </>
              )}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenPublishEssay}
                className="px-4 py-2 rounded-full bg-white text-black dark:bg-black dark:text-white text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Publish New Essay</span>
              </button>
            </div>
          </div>

          {isFounder ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {allUsers.length}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">App Users</p>
              </div>
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {founderCount}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">Founders</p>
              </div>
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {memberCount}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">Members</p>
              </div>
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {articlesCount}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">Essays</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 shrink-0">
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {publishedArticles.filter((e) => e.authorUid === profile.uid).length}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">My Essays</p>
              </div>
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {submissions.length}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">Manuscripts</p>
              </div>
              <div className="p-3.5 rounded-lg bg-white/10 dark:bg-black/10 border border-white/20 dark:border-black/15 text-center">
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {notices.length}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">Directives</p>
              </div>
            </div>
          )}
        </section>

        {/* Registered App Users Directory (Founder-only) */}
        {isFounder && (
          <section className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-black dark:text-white" />
                <h2 className="font-display text-xl font-semibold text-black dark:text-white">
                  Registered App Users ({allUsers.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectTab("users")}
                  className="ml-1 px-2.5 py-0.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Full Directory</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                Live directory of every person using The Juris Review, updating
                immediately whenever a new user joins.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["all", "founder", "member", "reader"] as const).map((roleTab) => {
                const count =
                  roleTab === "all"
                    ? allUsers.length
                    : allUsers.filter((u) => u.role === roleTab).length;
                return (
                  <button
                    key={roleTab}
                    type="button"
                    onClick={() => setUserRoleFilter(roleTab)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer capitalize tabular-nums ${
                      userRoleFilter === roleTab
                        ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    {roleTab} ({count})
                  </button>
                );
              })}

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search user name, email, track..."
                  aria-label="Search registered app users"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-full focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
            </div>
          </div>

          {usersError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{usersError}</span>
            </div>
          )}

          {loadingUsers ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading everyone using the app...</span>
            </div>
          ) : filteredAppUsers.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg space-y-1.5">
              <Users className="w-5 h-5 mx-auto text-neutral-400" />
              <p className="text-xs font-medium text-black dark:text-white">
                {allUsers.length === 0
                  ? "No registered user accounts recorded yet."
                  : "No users match your filter."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[460px] overflow-y-auto pr-1">
              {filteredAppUsers.map((usr) => {
                const studyMins = Math.round(usr.totalStudySeconds / 60);
                const studyLabel =
                  studyMins >= 60
                    ? `${Math.floor(studyMins / 60)}h ${studyMins % 60}m`
                    : `${studyMins}m`;
                const isSelf = usr.uid === profile.uid;
                const alreadyConfirmedInRoster = grants.some(
                  (g) => g.email.toLowerCase() === usr.email.toLowerCase()
                );

                return (
                  <div
                    key={usr.uid}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <MemberAvatar
                        name={usr.displayName}
                        avatarUrl={usr.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-black dark:text-white truncate">
                            {usr.displayName}
                            {isSelf ? " (You)" : ""}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold shrink-0 ${
                              usr.role === "founder"
                                ? "bg-black text-white dark:bg-white dark:text-black"
                                : usr.role === "member"
                                  ? "border border-black dark:border-white text-black dark:text-white"
                                  : "border border-neutral-300 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400"
                            }`}
                          >
                            {usr.role}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 truncate">
                          {usr.email || "No email"}
                        </p>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">
                          {usr.lawLevel}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono text-neutral-500 dark:text-neutral-400 pt-1 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Globe className="w-3 h-3" />
                            {usr.country}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {studyLabel} read
                          </span>
                          <span>·</span>
                          <span>Joined {usr.createdAtLabel}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
                      {usr.role === "reader" &&
                      usr.email &&
                      !alreadyConfirmedInRoster ? (
                        <button
                          type="button"
                          onClick={() => void handleQuickConfirmMember(usr)}
                          disabled={confirmingUserUid === usr.uid}
                          className="px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {confirmingUserUid === usr.uid ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <UserCheck className="w-3 h-3" />
                          )}
                          <span>Confirm Member</span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                          {usr.role === "founder"
                            ? "Steward"
                            : usr.role === "member" || alreadyConfirmedInRoster
                              ? "Verified Member"
                              : "Reader Account"}
                        </span>
                      )}

                      {onStartPrivateChat && !isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleLaunchPrivateChat(usr)}
                          disabled={startingChatUid === usr.uid}
                          className="px-3 py-1 rounded-full bg-black text-white dark:bg-white dark:text-black text-[11px] font-semibold hover:opacity-85 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {startingChatUid === usr.uid ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>Private Chat</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 7 Columns: Member & Founder Gmail Verification Directory (Founder-only) */}
          {isFounder && (
          <section className="lg:col-span-7 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-black dark:text-white" />
                  <h2 className="font-display text-xl font-semibold text-black dark:text-white">
                    Confirmed Founders &amp; Members Gmail Roster
                  </h2>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                  Only Gmail addresses confirmed here (plus Core Founders) can sign
                  in as a Member or Founder. Because personal Gmails of WhatsApp
                  Channel and Substack members are private online, paste them
                  here (or via Bulk Confirm) whenever adding team Members or new
                  Founders.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setBulkOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white cursor-pointer shrink-0"
              >
                {bulkOpen ? "Single Entry" : "Bulk Confirm Gmails"}
              </button>
            </div>

            {!bulkOpen ? (
              <form onSubmit={handleAddSingleGrant} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="grant-email"
                      className="block text-xs font-medium text-black dark:text-white"
                    >
                      Gmail / Email Address
                    </label>
                    <input
                      id="grant-email"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="grant-label"
                      className="block text-xs font-medium text-black dark:text-white"
                    >
                      Full Name / Office (Optional)
                    </label>
                    <input
                      id="grant-label"
                      type="text"
                      maxLength={80}
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="e.g. Tolu Adeyemi · Senior Editor"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNewRole("member")}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer ${
                        newRole === "member"
                          ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                          : "border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Confirm as Member</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewRole("founder")}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer ${
                        newRole === "founder"
                          ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                          : "border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Confirm as Founder</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={savingGrant}
                    className="px-4 py-2 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingGrant ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Add to Registry</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleBulkImport} className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="bulk-gmails"
                    className="block text-xs font-medium text-black dark:text-white"
                  >
                    Paste Member or Founder Gmails (one per line or comma-separated)
                  </label>
                  <textarea
                    id="bulk-gmails"
                    rows={4}
                    value={bulkEmails}
                    onChange={(e) => setBulkEmails(e.target.value)}
                    placeholder={"member1@gmail.com\nmember2@gmail.com"}
                    className="w-full p-3 text-xs font-mono bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkRole("member")}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                        bulkRole === "member"
                          ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                          : "border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      Add All as Members
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkRole("founder")}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                        bulkRole === "founder"
                          ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                          : "border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      Add All as Founders
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={savingBulk}
                    className="px-4 py-2 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingBulk ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5" />
                    )}
                    <span>Confirm All Gmails</span>
                  </button>
                </div>
              </form>
            )}

            {grantError && (
              <div
                role="alert"
                className="p-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{grantError}</span>
              </div>
            )}

            {grantSuccess && (
              <div className="p-3 rounded-lg border border-black dark:border-white bg-neutral-50 dark:bg-neutral-950 text-xs flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{grantSuccess}</span>
              </div>
            )}

            {/* Protected Bootstrap Founders Note */}
            <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Core Founding Stewards (Always Confirmed)
              </p>
              <div className="flex flex-wrap gap-2">
                {Array.from(BOOTSTRAP_FOUNDER_EMAILS).map((emailAddr) => (
                  <span
                    key={emailAddr}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black text-white dark:bg-white dark:text-black text-[11px] font-mono"
                  >
                    <Crown className="w-3 h-3" />
                    <span>{emailAddr}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Search & Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {(["all", "founder", "member"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRegistryFilter(tab)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer capitalize ${
                      registryFilter === tab
                        ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    {tab === "all" ? `All (${grants.length})` : `${tab}s`}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={registrySearch}
                  onChange={(e) => setRegistrySearch(e.target.value)}
                  placeholder="Filter Gmail or name..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-full focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
            </div>

            {loadingGrants ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading confirmed Gmail roster...</span>
              </div>
            ) : filteredGrants.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg space-y-1.5">
                <Users className="w-5 h-5 mx-auto text-neutral-400" />
                <p className="text-xs font-medium text-black dark:text-white">
                  {grants.length === 0
                    ? "No additional Members or Founders added yet."
                    : "No matching Gmail entries found."}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Add your editorial Members’ and Founders’ Gmail addresses above so
                  the login screen automatically verifies them.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
                {filteredGrants.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-black"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold ${
                            entry.role === "founder"
                              ? "bg-black text-white dark:bg-white dark:text-black"
                              : "border border-neutral-400 dark:border-neutral-600 text-black dark:text-white"
                          }`}
                        >
                          {entry.role === "founder" ? "Founder" : "Member"}
                        </span>
                        <span className="text-sm font-medium text-black dark:text-white truncate">
                          {entry.label}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-neutral-600 dark:text-neutral-400 truncate inline-flex items-center gap-1.5">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span>{entry.email}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleRole(entry)}
                        className="px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium hover:border-black dark:hover:border-white cursor-pointer"
                      >
                        Switch to{" "}
                        {entry.role === "founder" ? "Member" : "Founder"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirmError(null);
                          setPendingDelete({ kind: "grant", entry });
                        }}
                        title="Remove from confirmed roster"
                        aria-label={`Remove ${entry.email}`}
                        className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {/* Right 5 Columns (or Full Width for Members): Founder Directives & Chamber Briefs */}
          <section
            className={`${
              isFounder ? "lg:col-span-5" : "lg:col-span-12"
            } bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5`}
          >
            <div className="pb-4 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-black dark:text-white" />
                <h2 className="font-display text-xl font-semibold text-black dark:text-white">
                  Founder Directives &amp; Bulletins
                </h2>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                {isFounder
                  ? "Publish official editorial announcements and seminar notes visible to signed-in members and readers."
                  : "Official editorial announcements, briefs, and seminar notes from The Juris Review Founders."}
              </p>
            </div>

            {isFounder && (
            <form onSubmit={handlePublishNotice} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="notice-title"
                  className="block text-xs font-medium text-black dark:text-white"
                >
                  Directive Title
                </label>
                <input
                  id="notice-title"
                  type="text"
                  maxLength={160}
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="e.g. Call for Guest Writers — Volume IV"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="notice-body"
                  className="block text-xs font-medium text-black dark:text-white"
                >
                  Message
                </label>
                <textarea
                  id="notice-body"
                  rows={3}
                  maxLength={4000}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Write editorial instructions, seminar schedules, or member updates..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div className="space-y-2">
                <input
                  ref={noticeImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadNoticeImage(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => noticeImageInputRef.current?.click()}
                    disabled={uploadingNoticeImage || savingNotice}
                    className="min-h-[38px] px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {uploadingNoticeImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    <span>{noticeImageUrl ? "Change Picture" : "Add Picture"}</span>
                  </button>
                  {noticeImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoticeImageUrl("");
                        setNoticeImageCaption("");
                      }}
                      aria-label="Remove bulletin picture"
                      className="min-h-[36px] px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                {noticeImageUrl && (
                  <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-2.5 space-y-2">
                    <img
                      src={noticeImageUrl}
                      alt={noticeImageCaption || "Bulletin preview"}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-64 object-contain rounded-md border border-neutral-200 dark:border-neutral-800 bg-black/40"
                    />
                    <input
                      type="text"
                      maxLength={240}
                      value={noticeImageCaption}
                      onChange={(e) => setNoticeImageCaption(e.target.value)}
                      placeholder="Optional picture caption..."
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md focus:outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNoticePriority("standard")}
                    className={`px-3 py-1 rounded-full text-xs border cursor-pointer ${
                      noticePriority === "standard"
                        ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setNoticePriority("urgent")}
                    className={`px-3 py-1 rounded-full text-xs border cursor-pointer ${
                      noticePriority === "urgent"
                        ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    Priority Notice
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={savingNotice || uploadingNoticeImage}
                  className="px-4 py-2 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingNotice ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Megaphone className="w-3.5 h-3.5" />
                  )}
                  <span>Publish Notice</span>
                </button>
              </div>

              {noticeError && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {noticeError}
                </p>
              )}
            </form>
            )}

            <input
              ref={editNoticeImageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                void handleUploadEditNoticeImage(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            <div className="space-y-3 pt-2">
              {loadingNotices ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-neutral-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading notices...</span>
                </div>
              ) : notices.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center py-6 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-lg">
                  No Founder notices published yet.
                </p>
              ) : (
                notices.map((notice) => {
                  const isEditingThis = editingNoticeId === notice.id;
                  return (
                    <article
                      key={notice.id}
                      className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-2"
                    >
                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => void handleSaveEditNotice(e, notice.id)}
                          className="space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                              Editing Founder Directive
                            </span>
                            <button
                              type="button"
                              onClick={handleCancelEditNotice}
                              className="text-xs text-neutral-500 hover:text-black dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </button>
                          </div>

                          <input
                            type="text"
                            maxLength={160}
                            value={editNoticeTitle}
                            onChange={(e) => setEditNoticeTitle(e.target.value)}
                            placeholder="Directive title"
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md focus:outline-none focus:border-black dark:focus:border-white"
                          />

                          <textarea
                            rows={3}
                            maxLength={4000}
                            value={editNoticeBody}
                            onChange={(e) => setEditNoticeBody(e.target.value)}
                            placeholder="Directive message..."
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md focus:outline-none focus:border-black dark:focus:border-white"
                          />

                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => editNoticeImageInputRef.current?.click()}
                                disabled={uploadingEditNoticeImage || savingEditNotice}
                                className="min-h-[36px] px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                {uploadingEditNoticeImage ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ImagePlus className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {editNoticeImageUrl ? "Change Picture" : "Add Picture"}
                                </span>
                              </button>
                              {editNoticeImageUrl && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditNoticeImageUrl("");
                                    setEditNoticeImageCaption("");
                                  }}
                                  className="min-h-[34px] px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                  <span>Remove Picture</span>
                                </button>
                              )}
                            </div>

                            {editNoticeImageUrl && (
                              <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black p-2.5 space-y-2">
                                <img
                                  src={editNoticeImageUrl}
                                  alt={editNoticeImageCaption || "Directive preview"}
                                  referrerPolicy="no-referrer"
                                  className="w-full max-h-60 object-contain rounded-md border border-neutral-200 dark:border-neutral-800 bg-black/40"
                                />
                                <input
                                  type="text"
                                  maxLength={240}
                                  value={editNoticeImageCaption}
                                  onChange={(e) => setEditNoticeImageCaption(e.target.value)}
                                  placeholder="Optional picture caption..."
                                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md focus:outline-none focus:border-black dark:focus:border-white"
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditNoticePriority("standard")}
                                className={`px-3 py-1 rounded-full text-xs border cursor-pointer ${
                                  editNoticePriority === "standard"
                                    ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                                    : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                                }`}
                              >
                                Standard
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditNoticePriority("urgent")}
                                className={`px-3 py-1 rounded-full text-xs border cursor-pointer ${
                                  editNoticePriority === "urgent"
                                    ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                                    : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                                }`}
                              >
                                Priority Notice
                              </button>
                            </div>

                            <button
                              type="submit"
                              disabled={savingEditNotice || uploadingEditNoticeImage}
                              className="px-4 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {savingEditNotice ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Save Changes</span>
                            </button>
                          </div>

                          {editNoticeError && (
                            <p className="text-xs text-red-600 dark:text-red-400">
                              {editNoticeError}
                            </p>
                          )}
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                {notice.priority === "urgent" && (
                                  <span className="px-2 py-0.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-[10px] font-mono uppercase font-semibold">
                                    Priority
                                  </span>
                                )}
                                <h3 className="font-display text-base font-semibold text-black dark:text-white">
                                  {notice.title}
                                </h3>
                              </div>
                              <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                                {notice.authorName} · {notice.createdAtLabel}
                                {notice.updatedAtMs ? " · Edited" : ""}
                              </p>
                            </div>
                            {isFounder && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditNotice(notice)}
                                  title="Edit directive"
                                  aria-label={`Edit directive ${notice.title}`}
                                  className="p-1.5 rounded-md text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteConfirmError(null);
                                    setPendingDelete({ kind: "notice", notice });
                                  }}
                                  title="Delete notice"
                                  aria-label={`Delete notice ${notice.title}`}
                                  className="p-1.5 rounded-md text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          {notice.image && !brokenNoticeImages[notice.id] && (
                            <figure className="space-y-1">
                              <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-black/50 overflow-hidden">
                                <img
                                  src={notice.image}
                                  alt={notice.imageCaption || notice.title}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenNoticeImages((prev) => ({
                                      ...prev,
                                      [notice.id]: true,
                                    }))
                                  }
                                  className="w-full max-h-80 object-contain"
                                />
                              </div>
                              {notice.imageCaption && (
                                <figcaption className="text-[11px] text-neutral-500 dark:text-neutral-400 italic">
                                  {notice.imageCaption}
                                </figcaption>
                              )}
                            </figure>
                          )}
                          {notice.image && brokenNoticeImages[notice.id] && (
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 italic border border-dashed border-neutral-300 dark:border-neutral-800 rounded-md px-3 py-2">
                              Previous picture expired from temporary storage — click Edit above to re-upload a permanent picture.
                            </p>
                          )}
                          <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-wrap">
                            {notice.body}
                          </p>
                        </>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Pending Contributor Essays Awaiting Any Founder's Order */}
        <section className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h2 className="font-display text-xl font-semibold text-black dark:text-white">
                {isFounder
                  ? `Submitted Essays Awaiting Founder Order (${pendingSubmissions.length})`
                  : `My Submitted Manuscripts (${submissions.length})`}
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                {isFounder
                  ? "Essays submitted by readers, guests, or members appear here. Any Founder can approve and publish an essay directly to the Front Page under their order."
                  : "Track the review status of manuscripts you submitted to The Juris Review."}
              </p>
            </div>
          </div>

          {submissionActionError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submissionActionError}</span>
            </div>
          )}

          {loadingSubmissions ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>
                {isFounder
                  ? "Loading contributor essay queue..."
                  : "Loading your submitted manuscripts..."}
              </span>
            </div>
          ) : submissions.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg space-y-1.5">
              <p className="text-xs font-medium text-black dark:text-white">
                {isFounder
                  ? "No essay submissions awaiting review right now."
                  : "You have no submitted manuscripts yet."}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isFounder
                  ? "Any reader or member who clicks “Post Essay” can submit manuscripts here for approval by any Founder."
                  : "Click “Publish Essay” above to publish directly or submit a manuscript for editorial review."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {submissions.map((sub) => {
                const isExpanded = expandedSubmissionId === sub.id;
                const isBusy = processingSubmissionId === sub.id;
                return (
                  <article
                    key={sub.id}
                    className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold ${
                              sub.status === "pending"
                                ? "bg-black text-white dark:bg-white dark:text-black"
                                : "border border-neutral-400 dark:border-neutral-600 text-neutral-600 dark:text-neutral-400"
                            }`}
                          >
                            {sub.status === "pending"
                              ? "Awaiting Founder Order"
                              : sub.status === "approved"
                                ? `Approved by ${sub.reviewedByName || "Founder"}`
                                : "Returned"}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                            {sub.column} · {sub.subject} · {sub.createdAtLabel}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-black dark:text-white">
                          {sub.title}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          By <strong>{sub.author}</strong> ({sub.affiliation}) ·
                          Submitted by {sub.submitterName} · Order:{" "}
                          <span className="font-medium text-black dark:text-white">
                            {sub.orderedByFounder}
                          </span>
                        </p>
                        {sub.abstract && (
                          <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed line-clamp-2">
                            {sub.abstract}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSubmissionId(isExpanded ? null : sub.id)
                          }
                          className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:border-black dark:hover:border-white cursor-pointer"
                        >
                          {isExpanded ? "Hide Draft" : "Read Draft"}
                        </button>

                        {isFounder && sub.status === "pending" ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleApproveSubmission(sub, "featured")
                              }
                              className="px-3.5 py-1.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Approve &amp; Publish</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleApproveSubmission(sub, "lead")
                              }
                              className="px-3 py-1.5 rounded-full border border-black dark:border-white text-xs font-medium text-black dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black cursor-pointer"
                            >
                              Publish as Lead
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeclineSubmission(sub)}
                              className="px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-400 hover:border-black dark:hover:border-white cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        ) : (
                          <>
                            {sub.publishedArticleId && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenArticle(sub.publishedArticleId!)
                                }
                                className="px-3 py-1.5 rounded-full border border-black dark:border-white text-xs font-medium cursor-pointer"
                              >
                                Open Published
                              </button>
                            )}
                            {(isFounder || sub.submitterUid === profile.uid) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteConfirmError(null);
                                  setPendingDelete({ kind: "submission", submission: sub });
                                }}
                                title="Remove submission log"
                                aria-label={`Remove submission ${sub.title}`}
                                className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black space-y-4">
                        {(sub.image ||
                          sub.video ||
                          (sub.mediaImages?.length ?? 0) > 0 ||
                          (sub.mediaVideos?.length ?? 0) > 0) && (
                          <div className="flex flex-wrap gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                            {sub.image && (
                              <img
                                src={sub.image}
                                alt={sub.imageCaption ?? sub.title}
                                className="h-28 w-40 object-cover rounded-md border border-neutral-200 dark:border-neutral-800"
                              />
                            )}
                            {sub.video && (
                              <video
                                src={sub.video}
                                controls
                                playsInline
                                preload="metadata"
                                className="h-28 w-48 rounded-md border border-neutral-200 dark:border-neutral-800 bg-black"
                              />
                            )}
                            {sub.mediaImages?.map((img, idx) => (
                              <img
                                key={`${img.url}-${idx}`}
                                src={img.url}
                                alt={img.caption ?? `Attachment ${idx + 2}`}
                                className="h-28 w-40 object-cover rounded-md border border-neutral-200 dark:border-neutral-800"
                              />
                            ))}
                            {sub.mediaVideos?.map((vid, idx) => (
                              <video
                                key={`${vid.url}-${idx}`}
                                src={vid.url}
                                controls
                                playsInline
                                preload="metadata"
                                className="h-28 w-48 rounded-md border border-neutral-200 dark:border-neutral-800 bg-black"
                              />
                            ))}
                          </div>
                        )}
                        <div className="text-xs sm:text-sm font-prose leading-relaxed text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap max-h-80 overflow-y-auto">
                          {sub.rawText}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Published Essays Managed From the App */}
        <section className="bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h2 className="font-display text-xl font-semibold text-black dark:text-white">
                Essays Published From the App ({publishedArticles.length})
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                Every essay published here is immediately live on the Front Page
                and can be pushed across all 7 TJR social media pages.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPublishEssay}
              className="px-4 py-2 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Publish New Essay</span>
            </button>
          </div>

          {publishedArticles.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg space-y-2">
              <p className="text-sm font-medium text-black dark:text-white">
                No essays published from the app yet
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Click &ldquo;Publish New Essay&rdquo; above to publish an essay
                directly onto The Juris Review front page.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {socialSyndicateId &&
                (() => {
                  const target = publishedArticles.find(
                    (e) => e.id === socialSyndicateId
                  );
                  if (!target) return null;
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-black dark:text-white">
                          Distributing: “{target.title}”
                        </span>
                        <button
                          type="button"
                          onClick={() => setSocialSyndicateId(null)}
                          className="underline text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
                        >
                          Close Social Panel
                        </button>
                      </div>
                      <SocialSyndicationPanel
                        article={target}
                        compact
                        onMarkPlatformShared={(pid) =>
                          markEssaySharedPlatform(target.id, pid)
                        }
                      />
                    </div>
                  );
                })()}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {publishedArticles.map((essay) => {
                  const isSocialOpen = socialSyndicateId === essay.id;
                  const sharedCount = essay.sharedPlatforms?.length ?? 0;
                  return (
                    <article
                      key={essay.id}
                      className={`p-4 rounded-lg border flex flex-col justify-between gap-3 ${
                        isSocialOpen
                          ? "border-black dark:border-white bg-white dark:bg-black"
                          : "border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          <span className="font-semibold text-black dark:text-white truncate">
                            {essay.featuredTier === "lead" ? "Lead · " : ""}
                            {essay.column ?? essay.subject}
                          </span>
                          <span className="shrink-0">{essay.publishedDate}</span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-black dark:text-white line-clamp-2">
                          {essay.title}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          {essay.author} · {essay.readTimeMinutes}m read
                          {essay.video ? " · Video" : ""}
                          {sharedCount > 0 ? ` · ${sharedCount}/7 socials` : ""}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenArticle(essay.id)}
                            className="text-xs font-semibold text-black dark:text-white inline-flex items-center gap-1 hover:opacity-75 cursor-pointer"
                          >
                            <span>Open Essay</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setSocialSyndicateId(isSocialOpen ? null : essay.id)
                            }
                            className="px-2.5 py-1 rounded-full border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>{isSocialOpen ? "Hide Socials" : "Social Pages"}</span>
                          </button>
                        </div>

                        {(isFounder || essay.authorUid === profile.uid) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteConfirmError(null);
                              setPendingDelete({ kind: "essay", essay });
                            }}
                            title="Unpublish and delete essay"
                            aria-label={`Delete essay ${essay.title}`}
                            className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      <ConfirmDeletionDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === "grant"
            ? "Remove Roster Authorization?"
            : pendingDelete?.kind === "notice"
              ? "Delete Founder Notice?"
              : pendingDelete?.kind === "submission"
                ? "Delete Submission Record?"
                : "Unpublish & Delete Essay?"
        }
        itemLabel={
          pendingDelete?.kind === "grant"
            ? pendingDelete.entry.email
            : pendingDelete?.kind === "notice"
              ? pendingDelete.notice.title
              : pendingDelete?.kind === "submission"
                ? pendingDelete.submission.title
                : pendingDelete?.essay.title
        }
        description={
          pendingDelete?.kind === "grant"
            ? "This email address will be removed from the confirmed Founder/Member authorization list."
            : pendingDelete?.kind === "notice"
              ? "This bulletin will be permanently removed for all members and readers."
              : pendingDelete?.kind === "submission"
                ? "This manuscript submission log entry will be permanently deleted."
                : "This essay will be permanently unpublished and removed from The Juris Review Front Page."
        }
        confirmLabel="Delete"
        loading={deletingConfirm}
        error={deleteConfirmError}
        onCancel={() => {
          if (!deletingConfirm) {
            setPendingDelete(null);
            setDeleteConfirmError(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeletingConfirm(true);
          setDeleteConfirmError(null);
          try {
            if (pendingDelete.kind === "grant") {
              await handleDeleteGrant(pendingDelete.entry);
            } else if (pendingDelete.kind === "notice") {
              await deleteFounderNotice(pendingDelete.notice.id);
            } else if (pendingDelete.kind === "submission") {
              await deleteEssaySubmission(pendingDelete.submission.id);
            } else {
              await onDeletePublishedEssay(pendingDelete.essay.id);
            }
            setPendingDelete(null);
          } catch (err) {
            setDeleteConfirmError(
              err instanceof Error ? err.message : "Unable to complete deletion."
            );
          } finally {
            setDeletingConfirm(false);
          }
        }}
      />
    </div>
  );
}
