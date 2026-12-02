import React, { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  MessageSquare,
  MessageSquareQuote,
  Pencil,
  Plus,
  Quote,
  Search,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import {
  ChamberDeskArticleReference,
  ChamberDeskDiscussionPin,
  ChamberDeskStudyNote,
  ChamberMemberDeskData,
  JournalArticle,
  StudentProfile,
} from "../types/journal";
import { MemberAvatar } from "./MemberAvatar";

interface ChamberMemberDeskProps {
  open: boolean;
  chamberId: string;
  chamberTitle: string;
  profile: StudentProfile | null;
  articles: JournalArticle[];
  onClose: () => void;
  onJumpToMessage?: (messageId: string) => void;
  onCiteInChamber?: (citationText: string) => void;
  onOpenArticleInReader?: (articleId: string) => void;
}

type DeskTab = "quotes" | "notes" | "articles";

export function ChamberMemberDesk({
  open,
  chamberId,
  chamberTitle,
  profile,
  articles,
  onClose,
  onJumpToMessage,
  onCiteInChamber,
  onOpenArticleInReader,
}: ChamberMemberDeskProps) {
  const [activeTab, setActiveTab] = useState<DeskTab>("quotes");
  const [deskData, setDeskData] = useState<ChamberMemberDeskData>(() => ({
    chamberId,
    pinnedDiscussions: [],
    notes: [],
    referencedArticles: [],
    updatedAtMs: Date.now(),
  }));

  // Note editor states
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitleDraft, setNoteTitleDraft] = useState("");
  const [noteBodyDraft, setNoteBodyDraft] = useState("");

  // Article search state inside desk
  const [articleSearchQuery, setArticleSearchQuery] = useState("");
  const [isBrowsingJournal, setIsBrowsingJournal] = useState(false);

  // Copied feedback toast
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Storage key per chamber per user
  const storageKey = useMemo(() => {
    const uid = profile?.uid || "anon";
    return `tjr_desk_${chamberId}_${uid}`;
  }, [chamberId, profile?.uid]);

  // Load from localStorage on mount or key change
  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ChamberMemberDeskData>;
        setDeskData({
          chamberId,
          pinnedDiscussions: Array.isArray(parsed.pinnedDiscussions)
            ? parsed.pinnedDiscussions
            : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          referencedArticles: Array.isArray(parsed.referencedArticles)
            ? parsed.referencedArticles
            : [],
          updatedAtMs: parsed.updatedAtMs || Date.now(),
        });
      } else {
        setDeskData({
          chamberId,
          pinnedDiscussions: [],
          notes: [],
          referencedArticles: [],
          updatedAtMs: Date.now(),
        });
      }
    } catch (err) {
      console.warn("Failed to read Chamber Member Desk from storage:", err);
    }
  }, [open, storageKey, chamberId]);

  // Save changes to localStorage
  const saveDeskData = (updated: ChamberMemberDeskData) => {
    setDeskData(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (err) {
      console.warn("Failed to persist Chamber Member Desk:", err);
    }
  };

  const showCopyToast = (label: string) => {
    setCopyFeedback(label);
    setTimeout(() => {
      setCopyFeedback((cur) => (cur === label ? null : cur));
    }, 2400);
  };

  // --- Quote / Discussion Handlers ---
  const handleRemoveQuote = (pinId: string) => {
    const next = {
      ...deskData,
      pinnedDiscussions: deskData.pinnedDiscussions.filter((p) => p.id !== pinId),
      updatedAtMs: Date.now(),
    };
    saveDeskData(next);
  };

  const handleCopyQuote = (quote: ChamberDeskDiscussionPin) => {
    const formatted = `“${quote.body}”\n— ${quote.senderName}${
      quote.senderTrack ? ` (${quote.senderTrack})` : ""
    }, ${chamberTitle} · ${quote.createdAtLabel}`;
    void navigator.clipboard.writeText(formatted);
    showCopyToast("Quote copied with citation");
  };

  const handleCiteQuoteInChamber = (quote: ChamberDeskDiscussionPin) => {
    const cite = `Re: “${quote.body.slice(0, 100)}${
      quote.body.length > 100 ? "…" : ""
    }” (${quote.senderName}, ${quote.createdAtLabel}) — `;
    if (onCiteInChamber) {
      onCiteInChamber(cite);
      onClose();
    }
  };

  // --- Study Note Handlers ---
  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const title = noteTitleDraft.trim() || "Untitled Study Note";
    const body = noteBodyDraft.trim();
    if (!body) return;

    if (editingNoteId) {
      const nextNotes = deskData.notes.map((n) =>
        n.id === editingNoteId
          ? {
              ...n,
              title,
              body,
              updatedAtMs: Date.now(),
            }
          : n
      );
      saveDeskData({ ...deskData, notes: nextNotes, updatedAtMs: Date.now() });
    } else {
      const newNote: ChamberDeskStudyNote = {
        id: `cnote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        body,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      saveDeskData({
        ...deskData,
        notes: [newNote, ...deskData.notes],
        updatedAtMs: Date.now(),
      });
    }

    setEditingNoteId(null);
    setNoteTitleDraft("");
    setNoteBodyDraft("");
    setIsAddingNote(false);
  };

  const handleEditNote = (note: ChamberDeskStudyNote) => {
    setEditingNoteId(note.id);
    setNoteTitleDraft(note.title);
    setNoteBodyDraft(note.body);
    setIsAddingNote(true);
  };

  const handleDeleteNote = (noteId: string) => {
    const nextNotes = deskData.notes.filter((n) => n.id !== noteId);
    saveDeskData({ ...deskData, notes: nextNotes, updatedAtMs: Date.now() });
    if (editingNoteId === noteId) {
      setEditingNoteId(null);
      setIsAddingNote(false);
    }
  };

  const handleCopyNote = (note: ChamberDeskStudyNote) => {
    const content = `${note.title}\n\n${note.body}\n\n[Study Synthesis · ${chamberTitle}]`;
    void navigator.clipboard.writeText(content);
    showCopyToast("Note copied to clipboard");
  };

  const handleExportNote = (note: ChamberDeskStudyNote) => {
    const blob = new Blob(
      [
        `THE JURIS REVIEW · CHAMBER MEMBER DESK\n`,
        `Chamber: ${chamberTitle}\n`,
        `Subject: ${note.title}\n`,
        `Date: ${new Date(note.createdAtMs).toLocaleString()}\n\n`,
        `---\n\n`,
        `${note.body}\n`,
      ],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]/g, "-")}-desk-note.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showCopyToast("Note downloaded as .txt");
  };

  // --- Referenced Articles Handlers ---
  const handleAddArticleToDesk = (article: JournalArticle) => {
    if (deskData.referencedArticles.some((a) => a.articleId === article.id)) {
      return;
    }
    const refItem: ChamberDeskArticleReference = {
      id: `artref-${Date.now()}-${article.id}`,
      articleId: article.id,
      title: article.title,
      citation: article.citation || "The Juris Review",
      author: article.author,
      abstract: article.abstract || article.subtitle || "",
      column: article.column,
      savedAtMs: Date.now(),
    };
    saveDeskData({
      ...deskData,
      referencedArticles: [refItem, ...deskData.referencedArticles],
      updatedAtMs: Date.now(),
    });
    showCopyToast(`Added "${article.title.slice(0, 24)}…" to Desk`);
  };

  const handleRemoveArticleFromDesk = (refId: string) => {
    saveDeskData({
      ...deskData,
      referencedArticles: deskData.referencedArticles.filter((a) => a.id !== refId),
      updatedAtMs: Date.now(),
    });
  };

  const handleCiteArticleInChamber = (item: ChamberDeskArticleReference) => {
    const cite = `Authority cited: “${item.title}” (${item.citation}) by ${item.author} — `;
    if (onCiteInChamber) {
      onCiteInChamber(cite);
      onClose();
    }
  };

  const filteredJournalArticles = useMemo(() => {
    const q = articleSearchQuery.trim().toLowerCase();
    const savedIds = new Set(deskData.referencedArticles.map((a) => a.articleId));
    return articles
      .filter((a) => !savedIds.has(a.id))
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.author.toLowerCase().includes(q) ||
          (a.citation ?? "").toLowerCase().includes(q) ||
          (a.column ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [articles, deskData.referencedArticles, articleSearchQuery]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-desk-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-3xl h-[92vh] max-h-[820px] rounded-2xl border border-neutral-800 bg-neutral-950 text-white shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-800 bg-neutral-900/80 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-white shrink-0" />
              <h2
                id="member-desk-title"
                className="font-display text-base sm:text-lg font-semibold text-white truncate"
              >
                Member Desk
              </h2>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-neutral-800 text-[10px] font-mono text-neutral-300">
                Personal Study Flow
              </span>
            </div>
            <p className="text-[11px] text-neutral-400 truncate mt-0.5">
              {chamberTitle} · Dedicated workspace for pinned arguments, case notes &amp; authorities.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Member Desk"
            className="w-8 h-8 rounded-full border border-neutral-700 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Copy Toast Banner */}
        {copyFeedback && (
          <div className="bg-white text-black px-4 py-2 text-xs font-medium flex items-center justify-between shrink-0 shadow-md animate-in slide-in-from-top-2">
            <span className="flex items-center gap-1.5 font-semibold">
              <Check className="w-3.5 h-3.5" />
              <span>{copyFeedback}</span>
            </span>
            <span className="text-[10px] font-mono opacity-75">Saved</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-5 border-b border-neutral-800 bg-black/40 flex items-center gap-2 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("quotes")}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "quotes"
                ? "border-white text-white font-semibold"
                : "border-transparent text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <MessageSquareQuote className="w-3.5 h-3.5" />
            <span>Pinned Quotes &amp; Discussions</span>
            {deskData.pinnedDiscussions.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-neutral-800 text-[10px] font-mono text-neutral-200">
                {deskData.pinnedDiscussions.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("notes")}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "notes"
                ? "border-white text-white font-semibold"
                : "border-transparent text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Chamber Study Notes</span>
            {deskData.notes.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-neutral-800 text-[10px] font-mono text-neutral-200">
                {deskData.notes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("articles")}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "articles"
                ? "border-white text-white font-semibold"
                : "border-transparent text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Referenced Articles</span>
            {deskData.referencedArticles.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-neutral-800 text-[10px] font-mono text-neutral-200">
                {deskData.referencedArticles.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* TAB 1: PINNED QUOTES */}
          {activeTab === "quotes" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-neutral-900">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                    Chamber Debate Excerpts
                  </h3>
                  <p className="text-[11px] text-neutral-400">
                    Saved quotes and precedents from this chamber room for quick citation.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-neutral-400">
                  {deskData.pinnedDiscussions.length} saved
                </span>
              </div>

              {deskData.pinnedDiscussions.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/30 space-y-3">
                  <div className="w-10 h-10 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center mx-auto text-neutral-300">
                    <Quote className="w-5 h-5" />
                  </div>
                  <div className="max-w-sm mx-auto space-y-1">
                    <p className="text-xs font-medium text-white">
                      No pinned discussion excerpts yet
                    </p>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Select or long-press any message in the chamber, tap the three dots or
                      desk icon, and select <strong className="text-white">Pin to Member Desk</strong> to save arguments here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {deskData.pinnedDiscussions.map((pin) => (
                    <div
                      key={pin.id}
                      className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/50 space-y-3 hover:border-neutral-700 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <MemberAvatar name={pin.senderName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {pin.senderName}
                            </p>
                            <p className="text-[10px] font-mono text-neutral-400">
                              {pin.senderTrack ? `${pin.senderTrack} · ` : ""}
                              {pin.createdAtLabel}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveQuote(pin.id)}
                          aria-label="Remove excerpt from desk"
                          title="Remove from desk"
                          className="w-7 h-7 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-neutral-800 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <blockquote className="text-xs text-neutral-200 leading-relaxed pl-3 border-l-2 border-white/40 italic break-words whitespace-pre-wrap">
                        {pin.body || (pin.hasAttachment ? `[Attachment: ${pin.attachmentName || "File"}]` : "")}
                      </blockquote>

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-900/80">
                        <button
                          type="button"
                          onClick={() => handleCopyQuote(pin)}
                          className="min-h-[32px] px-3 py-1 rounded-full border border-neutral-700 bg-black text-neutral-200 hover:text-white hover:border-neutral-500 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy Citation</span>
                        </button>

                        {onCiteInChamber && (
                          <button
                            type="button"
                            onClick={() => handleCiteQuoteInChamber(pin)}
                            className="min-h-[32px] px-3 py-1 rounded-full bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Quote className="w-3 h-3" />
                            <span>Cite in Chat</span>
                          </button>
                        )}

                        {onJumpToMessage && (
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToMessage(pin.messageId);
                              onClose();
                            }}
                            className="min-h-[32px] px-3 py-1 rounded-full border border-neutral-800 text-neutral-300 hover:text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ml-auto"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Jump to Message</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: STUDY NOTES */}
          {activeTab === "notes" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-neutral-900">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                    Personal Chamber Synthesis
                  </h3>
                  <p className="text-[11px] text-neutral-400">
                    Private study notes and doctrinal arguments kept only for your review.
                  </p>
                </div>
                {!isAddingNote && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(null);
                      setNoteTitleDraft("");
                      setNoteBodyDraft("");
                      setIsAddingNote(true);
                    }}
                    className="min-h-[34px] px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-200 cursor-pointer transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Note</span>
                  </button>
                )}
              </div>

              {/* Note Editor */}
              {isAddingNote && (
                <form
                  onSubmit={handleSaveNote}
                  className="p-4 rounded-xl border border-neutral-700 bg-neutral-900 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      {editingNoteId ? "Edit Study Note" : "Write Chamber Study Note"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddingNote(false)}
                      className="text-neutral-400 hover:text-white p-1 rounded-md text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="desk-note-title"
                      className="block text-[10px] font-mono uppercase text-neutral-400 mb-1"
                    >
                      Note Title
                    </label>
                    <input
                      id="desk-note-title"
                      type="text"
                      value={noteTitleDraft}
                      onChange={(e) => setNoteTitleDraft(e.target.value)}
                      placeholder="e.g. Constitutional Challenge to S.36(4)"
                      maxLength={140}
                      className="w-full px-3 py-2 text-xs bg-black border border-neutral-700 rounded-lg text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="desk-note-body"
                      className="block text-[10px] font-mono uppercase text-neutral-400 mb-1"
                    >
                      Analysis &amp; Legal Authorities
                    </label>
                    <textarea
                      id="desk-note-body"
                      rows={5}
                      value={noteBodyDraft}
                      onChange={(e) => setNoteBodyDraft(e.target.value)}
                      placeholder="Synthesize the room's arguments, dissenting takes, relevant statutes, and exam prep points..."
                      className="w-full px-3 py-2 text-xs bg-black border border-neutral-700 rounded-lg text-white placeholder:text-neutral-500 focus:outline-none focus:border-white leading-relaxed font-sans"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsAddingNote(false)}
                      className="px-3 py-1.5 rounded-full border border-neutral-700 text-xs text-neutral-300 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!noteBodyDraft.trim()}
                      className="px-4 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 cursor-pointer disabled:opacity-40 transition-colors"
                    >
                      {editingNoteId ? "Update Note" : "Save to Desk"}
                    </button>
                  </div>
                </form>
              )}

              {/* Notes List */}
              {deskData.notes.length === 0 && !isAddingNote ? (
                <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/30 space-y-3">
                  <div className="w-10 h-10 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center mx-auto text-neutral-300">
                    <Pencil className="w-5 h-5" />
                  </div>
                  <div className="max-w-sm mx-auto space-y-1">
                    <p className="text-xs font-medium text-white">No personal study notes yet</p>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Synthesize key case doctrines, statutory provisions, and peer arguments
                      discussed in this chamber. Tap <strong className="text-white">New Note</strong> to get started.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {deskData.notes.map((note) => (
                    <div
                      key={note.id}
                      className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/50 space-y-2.5 hover:border-neutral-700 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-white break-words">
                            {note.title}
                          </h4>
                          <p className="text-[10px] font-mono text-neutral-400 mt-0.5">
                            Last edited {new Date(note.updatedAtMs).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "numeric",
                            })}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditNote(note)}
                            title="Edit Note"
                            className="w-7 h-7 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(note.id)}
                            title="Delete Note"
                            className="w-7 h-7 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-neutral-800 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-neutral-300 leading-relaxed whitespace-pre-wrap break-words bg-black/40 p-3 rounded-lg border border-neutral-900">
                        {note.body}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-900/80">
                        <button
                          type="button"
                          onClick={() => handleCopyNote(note)}
                          className="min-h-[30px] px-3 py-1 rounded-full border border-neutral-700 bg-black text-neutral-200 hover:text-white hover:border-neutral-500 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy Note</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleExportNote(note)}
                          className="min-h-[30px] px-3 py-1 rounded-full border border-neutral-800 text-neutral-300 hover:text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export .txt</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: REFERENCED ARTICLES */}
          {activeTab === "articles" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-neutral-900">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                    Referenced Legal Works &amp; Doctrine
                  </h3>
                  <p className="text-[11px] text-neutral-400">
                    Essays and statutory authorities pinned to this chamber desk for study and debate.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBrowsingJournal((b) => !b)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                    isBrowsingJournal
                      ? "bg-white text-black"
                      : "border border-neutral-700 text-neutral-200 hover:border-white hover:text-white"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isBrowsingJournal ? "Close Journal" : "Add from Journal"}</span>
                </button>
              </div>

              {/* Journal Search Drawer to Bookmark New Works */}
              {isBrowsingJournal && (
                <div className="p-4 rounded-xl border border-neutral-700 bg-neutral-900 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">
                      Browse The Juris Review Articles
                    </p>
                    <span className="text-[10px] font-mono text-neutral-400">
                      {articles.length} published essays
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={articleSearchQuery}
                      onChange={(e) => setArticleSearchQuery(e.target.value)}
                      placeholder="Search legal essays by title, author, or citation…"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-black border border-neutral-700 rounded-lg text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
                    />
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-neutral-800 rounded-lg border border-neutral-800 bg-black/50">
                    {filteredJournalArticles.length === 0 ? (
                      <p className="p-4 text-center text-xs text-neutral-500">
                        No additional articles found to bookmark.
                      </p>
                    ) : (
                      filteredJournalArticles.map((art) => (
                        <div
                          key={art.id}
                          className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-900/60 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-white truncate">
                              {art.title}
                            </p>
                            <p className="text-[10px] text-neutral-400 truncate mt-0.5">
                              {art.author} · {art.citation || "The Juris Review"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddArticleToDesk(art)}
                            className="min-h-[28px] px-3 py-1 rounded-full bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                          >
                            <Bookmark className="w-3 h-3" />
                            <span>Pin to Desk</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Saved Articles List */}
              {deskData.referencedArticles.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/30 space-y-3">
                  <div className="w-10 h-10 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center mx-auto text-neutral-300">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="max-w-sm mx-auto space-y-1">
                    <p className="text-xs font-medium text-white">
                      No journal articles bookmarked to this desk yet
                    </p>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Tap <strong className="text-white">Add from Journal</strong> above to link
                      critical commentary, statutes, and case notes to this chamber.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {deskData.referencedArticles.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/50 space-y-3 hover:border-neutral-700 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {item.column && (
                            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 block mb-0.5">
                              {item.column}
                            </span>
                          )}
                          <h4 className="text-xs font-semibold text-white break-words">
                            {item.title}
                          </h4>
                          <p className="text-[10px] text-neutral-400 mt-0.5">
                            {item.author} · {item.citation}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveArticleFromDesk(item.id)}
                          aria-label="Remove article from desk"
                          title="Remove from desk"
                          className="w-7 h-7 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-neutral-800 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {item.abstract && (
                        <p className="text-[11px] text-neutral-300 line-clamp-2 leading-relaxed italic">
                          {item.abstract}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-900/80">
                        {onOpenArticleInReader && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenArticleInReader(item.articleId);
                              onClose();
                            }}
                            className="min-h-[30px] px-3 py-1 rounded-full border border-neutral-700 bg-black text-neutral-200 hover:text-white hover:border-neutral-500 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>Read in Reader</span>
                          </button>
                        )}

                        {onCiteInChamber && (
                          <button
                            type="button"
                            onClick={() => handleCiteArticleInChamber(item)}
                            className="min-h-[30px] px-3 py-1 rounded-full bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Cite in Chamber</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between text-[11px] text-neutral-400 shrink-0">
          <span className="font-mono truncate">
            The Juris Review · Chamber Study Flow
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-neutral-900 hover:bg-neutral-800 text-white font-medium cursor-pointer transition-colors text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
