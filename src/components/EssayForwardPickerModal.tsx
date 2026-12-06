import { FormEvent, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  Crown,
  Forward,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Send,
  Shield,
  Users,
  X,
} from "lucide-react";
import {
  createDiscussionThread,
  DEFAULT_CHAMBER_ROOM_ID,
  sendChamberReply,
  sendDiscussionReply,
  sendPrivateReply,
  subscribeChamberRooms,
  subscribeDiscussions,
  subscribePrivateDiscussions,
} from "../firebase";
import {
  ChamberRoomThread,
  DiscussionCategory,
  DiscussionThread,
  JournalArticle,
  PrivateDiscussionThread,
  StudentProfile,
} from "../types/journal";
import { tjrLogoUrl } from "../assets/media";
import { buildEssayAttachment } from "../utils/articleText";
import { EssayLinkPreviewCard } from "./EssayLinkPreviewCard";

export interface ForwardTargetPayload {
  article: JournalArticle;
  quotedText?: string;
  initialComment?: string;
  promptAngle?: string;
}

interface EssayForwardPickerModalProps {
  isOpen: boolean;
  profile: StudentProfile | null;
  payload: ForwardTargetPayload | null;
  onClose: () => void;
  onOpenAuth: (mode: "login" | "signup") => void;
  onOpenSentRoom?: (target: { kind: "public" | "private" | "chamber"; id: string }) => void;
}

interface UnifiedForwardTarget {
  key: string;
  kind: "private" | "chamber" | "public";
  id: string;
  title: string;
  subtitle: string;
  groupLabel: "Direct Chats" | "Group Chats" | "Chambers" | "Topic Channels";
  updatedAtMs: number;
}

const TOPIC_CATEGORIES: DiscussionCategory[] = [
  "Constitutional & Rights",
  "Nigerian Law & Bar",
  "Case Law & Exam Prep",
  "Legal Tech & AI",
  "General Lounge",
];

export function EssayForwardPickerModal({
  isOpen,
  profile,
  payload,
  onClose,
  onOpenAuth,
  onOpenSentRoom,
}: EssayForwardPickerModalProps) {
  const [privateChats, setPrivateChats] = useState<PrivateDiscussionThread[]>([]);
  const [chamberRooms, setChamberRooms] = useState<ChamberRoomThread[]>([]);
  const [publicThreads, setPublicThreads] = useState<DiscussionThread[]>([]);

  const [search, setSearch] = useState("");
  const [filterKind, setFilterKind] = useState<
    "all" | "Direct Chats" | "Group Chats" | "Chambers" | "Topic Channels"
  >("all");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{
    count: number;
    firstRoom: { kind: "public" | "private" | "chamber"; id: string };
  } | null>(null);

  const [showNewTopicForm, setShowNewTopicForm] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicCategory, setNewTopicCategory] =
    useState<DiscussionCategory>("Case Law & Exam Prep");

  const isChamberEligible =
    profile?.role === "founder" || profile?.role === "member";

  useEffect(() => {
    if (!isOpen) return;
    setSearch("");
    setFilterKind("all");
    setSelectedKeys([]);
    setComment(payload?.initialComment ?? "");
    setSendError(null);
    setSentResult(null);
    setShowNewTopicForm(false);
    setNewTopicTitle(payload ? `Discussion: ${payload.article.title.slice(0, 80)}` : "");
  }, [isOpen, payload]);

  useEffect(() => {
    if (!isOpen || !profile?.uid) return;
    const unsubPriv = subscribePrivateDiscussions(
      profile.uid,
      (items) => setPrivateChats(items),
      () => setPrivateChats([])
    );
    const unsubPub = subscribeDiscussions(
      (items) => setPublicThreads(items),
      () => setPublicThreads([])
    );
    let unsubChamber: (() => void) | null = null;
    if (isChamberEligible) {
      unsubChamber = subscribeChamberRooms(
        (items) => setChamberRooms(items),
        () => setChamberRooms([])
      );
    } else {
      setChamberRooms([]);
    }
    return () => {
      unsubPriv();
      unsubPub();
      if (unsubChamber) unsubChamber();
    };
  }, [isOpen, profile?.uid, isChamberEligible]);

  const targets = useMemo<UnifiedForwardTarget[]>(() => {
    const items: UnifiedForwardTarget[] = [];

    for (const chat of privateChats) {
      const otherParticipant =
        chat.kind === "dm"
          ? chat.participants.find((p) => p.uid !== profile?.uid) ??
            chat.participants[0]
          : null;
      const title =
        chat.kind === "dm"
          ? otherParticipant?.displayName || chat.title || "Direct Chat"
          : chat.title || "Group Discussion";
      items.push({
        key: `private:${chat.id}`,
        kind: "private",
        id: chat.id,
        title,
        subtitle:
          chat.lastMessagePreview ||
          (chat.kind === "dm"
            ? otherParticipant?.track || "Direct Message"
            : `${chat.participants.length} participants`),
        groupLabel: chat.kind === "dm" ? "Direct Chats" : "Group Chats",
        updatedAtMs: chat.updatedAtMs || 0,
      });
    }

    for (const room of chamberRooms) {
      if (
        room.id !== DEFAULT_CHAMBER_ROOM_ID &&
        room.creatorUid !== profile?.uid &&
        !(Array.isArray(room.participantUids) && room.participantUids.includes(profile?.uid || ""))
      ) {
        continue;
      }
      items.push({
        key: `chamber:${room.id}`,
        kind: "chamber",
        id: room.id,
        title: room.title,
        subtitle: room.lastMessagePreview || room.description || "Private Chamber",
        groupLabel: "Chambers",
        updatedAtMs: room.updatedAtMs || 0,
      });
    }

    for (const thread of publicThreads) {
      items.push({
        key: `public:${thread.id}`,
        kind: "public",
        id: thread.id,
        title: thread.title,
        subtitle: `${thread.category} · ${thread.replyCount} replies`,
        groupLabel: "Topic Channels",
        updatedAtMs: thread.updatedAtMs || 0,
      });
    }

    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [privateChats, chamberRooms, publicThreads, profile?.uid]);

  const filteredTargets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return targets.filter((t) => {
      if (filterKind !== "all" && t.groupLabel !== filterKind) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.groupLabel.toLowerCase().includes(q)
      );
    });
  }, [targets, search, filterKind]);

  if (!isOpen || !payload) return null;

  const { article, quotedText } = payload;
  const attachment = buildEssayAttachment(article, quotedText);

  const toggleTarget = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSendToSelected = async () => {
    if (!profile) {
      onOpenAuth("signup");
      onClose();
      return;
    }
    if (selectedKeys.length === 0) return;

    setSending(true);
    setSendError(null);
    const chosenTargets = targets.filter((t) => selectedKeys.includes(t.key));
    const cleanComment = comment.trim();

    try {
      for (const dest of chosenTargets) {
        if (dest.kind === "private") {
          await sendPrivateReply({
            chatId: dest.id,
            sender: profile,
            body: cleanComment,
            attachments: [attachment],
            forwarded: true,
          });
        } else if (dest.kind === "chamber") {
          await sendChamberReply({
            roomId: dest.id,
            sender: profile,
            body: cleanComment,
            attachments: [attachment],
            forwarded: true,
          });
        } else {
          await sendDiscussionReply({
            discussionId: dest.id,
            sender: profile,
            body: cleanComment,
            attachments: [attachment],
            forwarded: true,
          });
        }
      }

      if (chosenTargets[0]) {
        setSentResult({
          count: chosenTargets.length,
          firstRoom: { kind: chosenTargets[0].kind, id: chosenTargets[0].id },
        });
      }
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not send to selected rooms."
      );
    } finally {
      setSending(false);
    }
  };

  const handleCreateAndSendNewThread = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onOpenAuth("signup");
      onClose();
      return;
    }
    const cleanTitle = newTopicTitle.trim();
    if (cleanTitle.length < 3) {
      setSendError("Please enter a topic thread title (at least 3 characters).");
      return;
    }

    setSending(true);
    setSendError(null);
    try {
      const createdId = await createDiscussionThread({
        creator: profile,
        title: cleanTitle,
        category: newTopicCategory,
        body:
          comment.trim() ||
          `Opening discussion on "${article.title}" by ${article.author}.`,
      });
      await sendDiscussionReply({
        discussionId: createdId,
        sender: profile,
        body: comment.trim(),
        attachments: [attachment],
        forwarded: true,
      });
      setSentResult({
        count: 1,
        firstRoom: { kind: "public", id: createdId },
      });
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not start new topic thread."
      );
    } finally {
      setSending(false);
    }
  };

  const filterChips: Array<
    "all" | "Direct Chats" | "Group Chats" | "Chambers" | "Topic Channels"
  > = isChamberEligible
    ? ["all", "Direct Chats", "Group Chats", "Chambers", "Topic Channels"]
    : ["all", "Direct Chats", "Group Chats", "Topic Channels"];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="forward-essay-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xs"
        onClick={() => {
          if (!sending) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl max-h-[90dvh] sm:max-h-[88dvh] rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-white"
        >
          {/* Header */}
          <div className="px-4 sm:px-5 py-3 border-b border-neutral-800 bg-neutral-900/70 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => !sending && onClose()}
                aria-label="Back"
                className="w-8 h-8 rounded-full bg-neutral-800 text-white hover:bg-neutral-700 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2
                  id="forward-essay-title"
                  className="font-display text-base sm:text-lg font-semibold text-white truncate"
                >
                  {quotedText ? "Quote Passage in Discussion" : "Send Essay to Discussion"}
                </h2>
                <p className="text-[11px] text-neutral-400 truncate">
                  {payload.promptAngle
                    ? `Prompt: ${payload.promptAngle}`
                    : "Multi-select chats, Chambers, or Topic Channels"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => !sending && onClose()}
              aria-label="Close forward picker"
              className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!profile ? (
            <div className="p-6 text-center space-y-4">
              <p className="text-sm text-neutral-300 leading-relaxed">
                Sign in to your Juris Review account to share essays, quote passages,
                and start topic discussions in Chambers and Peer Channels.
              </p>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth("login");
                  }}
                  className="px-4 py-2 rounded-full border border-neutral-700 text-xs font-medium text-white hover:border-white cursor-pointer"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth("signup");
                  }}
                  className="px-5 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </div>
          ) : sentResult ? (
            <div className="p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center mx-auto">
                <Check className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-xl font-semibold text-white">
                  Sent to {sentResult.count}{" "}
                  {sentResult.count === 1 ? "Discussion" : "Discussions"}
                </h3>
                <p className="text-xs text-neutral-400">
                  Readers in those rooms can tap the preview card to open this essay directly.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-full border border-neutral-700 text-xs font-medium text-white hover:border-white cursor-pointer"
                >
                  Stay on Essay
                </button>
                {onOpenSentRoom && (
                  <button
                    type="button"
                    onClick={() => {
                      const dest = sentResult.firstRoom;
                      onClose();
                      onOpenSentRoom(dest);
                    }}
                    className="px-5 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 cursor-pointer"
                  >
                    Open Discussion
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Attached Card Preview */}
              <div className="px-4 sm:px-5 pt-2.5 sm:pt-4 pb-1.5 sm:pb-2 shrink-0">
                <EssayLinkPreviewCard
                  article={article}
                  quotedText={quotedText}
                  compact
                  onOpenArticle={() => {}}
                />
              </div>

              {/* Start New Topic Thread Toggle */}
              <div className="px-4 sm:px-5 pb-1.5 sm:pb-2 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNewTopicForm((v) => !v)}
                  className={`px-3 py-1.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showNewTopicForm
                      ? "bg-white text-black border-white font-semibold"
                      : "border-neutral-700 text-neutral-200 hover:border-white"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Start New Topic Thread</span>
                </button>
                {selectedKeys.length > 0 && !showNewTopicForm && (
                  <span className="text-[11px] font-mono text-neutral-300 tabular-nums">
                    {selectedKeys.length} selected
                  </span>
                )}
              </div>

              {showNewTopicForm ? (
                <form
                  onSubmit={handleCreateAndSendNewThread}
                  className="px-5 py-4 space-y-3 overflow-y-auto flex-1"
                >
                  <div>
                    <label
                      htmlFor="fwd-new-topic-title"
                      className="block text-xs font-medium text-neutral-300 mb-1"
                    >
                      New Topic Title *
                    </label>
                    <input
                      id="fwd-new-topic-title"
                      type="text"
                      required
                      maxLength={160}
                      value={newTopicTitle}
                      onChange={(e) => setNewTopicTitle(e.target.value)}
                      placeholder="e.g., Rethinking Clear-Statement Rules after Loper Bright"
                      className="w-full px-3.5 py-2 rounded-xl bg-black border border-neutral-700 text-sm text-white focus:outline-none focus:border-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="fwd-new-topic-cat"
                      className="block text-xs font-medium text-neutral-300 mb-1"
                    >
                      Channel Category
                    </label>
                    <select
                      id="fwd-new-topic-cat"
                      value={newTopicCategory}
                      onChange={(e) =>
                        setNewTopicCategory(e.target.value as DiscussionCategory)
                      }
                      className="w-full px-3.5 py-2 rounded-xl bg-black border border-neutral-700 text-sm text-white focus:outline-none focus:border-white"
                    >
                      {TOPIC_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="fwd-new-topic-comment"
                      className="block text-xs font-medium text-neutral-300 mb-1"
                    >
                      Opening Take (Optional)
                    </label>
                    <textarea
                      id="fwd-new-topic-comment"
                      rows={3}
                      maxLength={2000}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Add your take before sending..."
                      className="w-full px-3.5 py-2 rounded-xl bg-black border border-neutral-700 text-sm text-white focus:outline-none focus:border-white"
                    />
                  </div>

                  {sendError && (
                    <p className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2">
                      {sendError}
                    </p>
                  )}

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewTopicForm(false)}
                      className="px-4 py-2 rounded-full border border-neutral-700 text-xs text-neutral-300 hover:text-white cursor-pointer"
                    >
                      Back to Picker
                    </button>
                    <button
                      type="submit"
                      disabled={sending}
                      className="px-5 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {sending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{sending ? "Creating..." : "Create & Send Essay"}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {/* Search & Filter */}
                  <div className="px-4 sm:px-5 py-2 space-y-1.5 sm:space-y-2 border-b border-neutral-900 shrink-0">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search chats, Chambers, or topic channels..."
                        className="w-full pl-9 pr-3.5 py-2 rounded-full bg-neutral-900 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {filterChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setFilterKind(chip)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            filterKind === chip
                              ? "bg-white text-black font-semibold"
                              : "bg-neutral-900 text-neutral-300 border border-neutral-800 hover:border-neutral-600"
                          }`}
                        >
                          {chip === "all" ? "All Rooms" : chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Selectable Targets List */}
                  <div className="flex-1 min-h-[88px] sm:min-h-[160px] overflow-y-auto px-3 py-2 space-y-1">
                    {filteredTargets.length === 0 ? (
                      <div className="py-10 text-center space-y-2">
                        <p className="text-xs text-neutral-400">
                          No matching chats, Chambers, or topics found.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowNewTopicForm(true)}
                          className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold cursor-pointer"
                        >
                          + Start New Topic Thread
                        </button>
                      </div>
                    ) : (
                      filteredTargets.map((item) => {
                        const checked = selectedKeys.includes(item.key);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => toggleTarget(item.key)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                              checked
                                ? "bg-neutral-900 border-white"
                                : "bg-transparent border-transparent hover:bg-neutral-900/60"
                            }`}
                          >
                            {item.kind === "public" ? (
                              <img
                                src={tjrLogoUrl}
                                alt={item.title}
                                className="w-8 h-8 rounded-full object-cover shrink-0 border border-neutral-700 bg-neutral-900"
                              />
                            ) : (
                              <span
                                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
                                  item.kind === "chamber"
                                    ? "bg-white text-black border-white"
                                    : "bg-neutral-900 text-neutral-200 border-neutral-700"
                                }`}
                              >
                                {item.kind === "chamber" ? (
                                  <Crown className="w-3.5 h-3.5" />
                                ) : item.groupLabel === "Group Chats" ? (
                                  <Users className="w-3.5 h-3.5" />
                                ) : (
                                  <MessageCircle className="w-3.5 h-3.5" />
                                )}
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium text-white truncate">
                                  {item.title}
                                </p>
                                <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[9px] font-mono uppercase tracking-wider text-neutral-400 shrink-0">
                                  {item.kind === "chamber"
                                    ? "Chamber"
                                    : item.kind === "private"
                                      ? item.groupLabel === "Group Chats"
                                        ? "Group"
                                        : "Direct"
                                      : "Topic"}
                                </span>
                              </div>
                              <p className="text-[11px] text-neutral-400 truncate">
                                {item.subtitle}
                              </p>
                            </div>

                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? "bg-white border-white text-black"
                                  : "border-neutral-600"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Optional Comment & Send Footer */}
                  <div className="px-4 sm:px-5 py-3 border-t border-neutral-800 bg-neutral-900/70 space-y-2 shrink-0">
                    {sendError && (
                      <p className="text-xs text-white bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 shrink-0" />
                        <span>{sendError}</span>
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={2000}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Add your take before sending..."
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-black border border-neutral-700 text-xs sm:text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                      />
                      <button
                        type="button"
                        disabled={selectedKeys.length === 0 || sending}
                        onClick={() => void handleSendToSelected()}
                        className="min-h-[38px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-all"
                      >
                        {sending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {sending
                            ? "Sending..."
                            : selectedKeys.length > 1
                              ? `Send (${selectedKeys.length})`
                              : "Send"}
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
