import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BookOpen, Crown, UserCheck, X } from "lucide-react";
import { getAuthorProfile, getEssaysByAuthor } from "../data/authors";
import { JournalArticle } from "../types/journal";

interface AuthorCardModalProps {
  authorName: string | null;
  referenceArticle?: JournalArticle;
  articles: JournalArticle[];
  onClose: () => void;
  onOpenArticle: (articleId: string) => void;
}

export function AuthorCardModal({
  authorName,
  referenceArticle,
  articles,
  onClose,
  onOpenArticle,
}: AuthorCardModalProps) {
  if (!authorName) return null;

  const profile = getAuthorProfile(authorName, referenceArticle);
  const authoredEssays = getEssaysByAuthor(authorName, articles);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="author-profile-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg max-h-[85vh] rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-white"
        >
          <div className="px-6 py-5 border-b border-neutral-800 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-full bg-white text-black font-display text-lg font-bold flex items-center justify-center shrink-0">
                {profile.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-black text-[10px] font-mono uppercase tracking-wider font-semibold">
                    {profile.roleBadge === "Founder" ? (
                      <Crown className="w-2.5 h-2.5" />
                    ) : (
                      <UserCheck className="w-2.5 h-2.5" />
                    )}
                    <span>{profile.roleBadge}</span>
                  </span>
                  <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                    {authoredEssays.length}{" "}
                    {authoredEssays.length === 1 ? "essay" : "essays"}
                  </span>
                </div>
                <h2
                  id="author-profile-title"
                  className="font-display text-xl font-semibold text-white leading-tight"
                >
                  {profile.name}
                </h2>
                <p className="text-xs text-neutral-400">{profile.affiliation}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close author profile"
              className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 overflow-y-auto">
            <p className="text-sm text-neutral-300 leading-relaxed">
              {profile.bio}
            </p>

            {profile.focusAreas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {profile.focusAreas.map((area) => (
                  <span
                    key={area}
                    className="px-2.5 py-1 rounded-full border border-neutral-800 bg-black text-[11px] font-mono text-neutral-300"
                  >
                    {area}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t border-neutral-900">
              <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Published Essays in The Juris Review
              </p>

              {authoredEssays.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  No additional archived essays found for this contributor.
                </p>
              ) : (
                <div className="space-y-2">
                  {authoredEssays.map((essay) => (
                    <button
                      key={essay.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenArticle(essay.id);
                      }}
                      className="w-full p-3.5 rounded-xl border border-neutral-800 bg-black hover:border-white text-left transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                          <span className="inline-flex items-center gap-1 text-neutral-200">
                            <BookOpen className="w-3 h-3" />
                            <span>{essay.column ?? essay.subject}</span>
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {essay.readTimeMinutes} min read
                          </span>
                        </div>
                        <p className="font-display text-sm font-semibold text-white group-hover:underline line-clamp-2">
                          {essay.title}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-white shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
