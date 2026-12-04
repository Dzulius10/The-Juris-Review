import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  Crown,
  FilePlus2,
  Layers,
  MessageSquare,
  MessageSquareText,
  Radio,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { tjrLogoUrl } from "../assets/media";
import { StudentProfile } from "../types/journal";
import { AppNavTab } from "./TopBar";

interface AboutViewProps {
  profile: StudentProfile | null;
  articlesCount: number;
  onBack: () => void;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenImport: () => void;
  onOpenSummarizer: () => void;
  onOpenPublishEssay: () => void;
}

interface AppFunctionGuide {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  highlights: string[];
  actionLabel: string;
  icon: typeof BookOpen;
  onTrigger: () => void;
}

export function AboutView({
  profile,
  articlesCount,
  onBack,
  onSelectTab,
  onOpenImport,
  onOpenSummarizer,
  onOpenPublishEssay,
}: AboutViewProps) {
  const isFounder = profile?.role === "founder";

  const functionsGuide: AppFunctionGuide[] = [
    {
      id: "essays",
      eyebrow: "01 · Essays for Everyone",
      title: "Current Issue, Editorial Desks & Plain-English Reader",
      description:
        "Browse thoughtful essays across Guest Writers' Monday, Opinion Corner, Constitutional & Rights, Law, Tech & Practice, and Casebook & Notes — written to be clear whether you are a lawyer or reading out of everyday curiosity.",
      highlights: [
        "Open any essay for a plain-English takeaway, audio listen, and section outline",
        "Highlight passages, tap any legal reference for a simple explanation, and save notes",
        "Automatic reading-position resume, reading queue, and clean printing",
      ],
      actionLabel: "Browse Current Issue",
      icon: BookOpen,
      onTrigger: () => onSelectTab("issue"),
    },
    {
      id: "publish",
      eyebrow: "02 · Open Publishing",
      title: "Publish & Contribute Essays",
      description:
        "Share original essays, civic reflections, practical explainers, or legal analysis — whether you practice law or bring an everyday perspective.",
      highlights: [
        isFounder
          ? "Founders can publish directly to the Front Page and manage directives"
          : "Anyone can draft and submit essays with photos or videos for editorial review",
        "Simple editor with optional headings, key takeaways, sources, and media",
        "Share any published essay straight into a Discussion thread",
      ],
      actionLabel: isFounder ? "Publish an Essay" : "Write an Essay",
      icon: Scale,
      onTrigger: onOpenPublishEssay,
    },
    {
      id: "ask-ai",
      eyebrow: "03 · AI Legal Companion",
      title: "Ask AI & Instant Case Summarizer",
      description:
        "Ask doctrinal questions, unpack dense statutory provisions, generate structured IRAC case briefs, or summarize long judgments pasted from your coursework.",
      highlights: [
        "Saved conversation threads synced cleanly to your account",
        "Instant text summarizer modal accessible from anywhere in the app",
        "Turn key AI explanations into study flashcards with one tap",
      ],
      actionLabel: "Open Ask AI",
      icon: MessageSquareText,
      onTrigger: () => onSelectTab("ask"),
    },
    {
      id: "study-tools",
      eyebrow: "04 · Active Study Suite",
      title: "My Readings, Flashcards & Progress Analytics",
      description:
        "Bring your own judgments, statutes, or lecture outlines into My Readings, review active-recall flashcard decks, and monitor your daily study goal and reading streak.",
      highlights: [
        "Import pasted legal text or .txt / .md study handouts into My Readings",
        "Interactive flashcard deck with mastery tracking and essay source links",
        "Daily study timer, goal adjustments, and streak history in Progress",
      ],
      actionLabel: "Open Flashcards",
      icon: Layers,
      onTrigger: () => onSelectTab("flashcards"),
    },
    {
      id: "discussions",
      eyebrow: "05 · Community & Chambers",
      title: "Discussions, Private Messaging & Chambers",
      description:
        "Debate live legal questions in public rooms, message peers privately 1-on-1 or in groups, and collaborate inside verified Members & Founders Chambers.",
      highlights: [
        "Real-time text, voice notes, documents, polls, pinned notices & reactions",
        "Dedicated Members & Founders Chamber rooms for verified contributors",
        "Quick search, essay sharing, and citation highlights inside every thread",
      ],
      actionLabel: "Open Discussions",
      icon: MessageSquare,
      onTrigger: () => onSelectTab("discussions"),
    },
    {
      id: "channels",
      eyebrow: "06 · Official Broadcasts",
      title: "Official Channels & Editorial Updates",
      description:
        "Follow The Juris Review across verified social platforms and read Founder Directives posted directly to your home bulletin.",
      highlights: [
        "Direct links to official TJR platforms (X, Instagram, LinkedIn, Substack, WhatsApp, Telegram, YouTube & TikTok)",
        "Instant notification bell for new essays, comments, and directives",
        "Unified experience synced across phone, tablet, and desktop browsers",
      ],
      actionLabel: "View Channels",
      icon: Radio,
      onTrigger: () => onSelectTab("channels"),
    },
  ];

  const desks = [
    {
      name: "Guest Writers' Monday",
      summary: "Invited and open essays from everyday writers, students, researchers, and practitioners.",
    },
    {
      name: "Opinion Corner",
      summary: "Sharp, accessible viewpoints on unfolding legal, civic, and everyday debates.",
    },
    {
      name: "Constitutional & Rights",
      summary: "Public law, judicial review, federalism, and fundamental rights explained clearly.",
    },
    {
      name: "Law, Tech & Practice",
      summary: "AI regulation, digital privacy, commercial practice, and modern rules in daily life.",
    },
    {
      name: "Casebook & Notes",
      summary: "Landmark decisions, key breakdowns, and clear guides to complex legal topics.",
    },
  ];

  const roles = [
    {
      title: "Reader",
      badge: "Open Access",
      detail:
        "Read all published essays, highlight passages, save bookmarks and margin notes, study flashcards, use Ask AI, and join public Discussions.",
    },
    {
      title: "Member",
      badge: "Verified Contributor",
      detail:
        "Includes full Reader capabilities plus access to the private Members & Founders Chamber, creating Chamber rooms, and publishing editorial essays.",
    },
    {
      title: "Founder",
      badge: "Editorial Board",
      detail:
        "Oversees editorial publication, issues Founder Directives with notices/images, manages Chamber rooms, and administers community roles and directory.",
    },
  ];

  return (
    <div className="w-full min-w-0 max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-10 sm:space-y-14 overflow-x-hidden">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-4 py-2 rounded-full border border-neutral-800 bg-neutral-950 text-neutral-200 hover:text-white hover:border-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Back to Current Issue</span>
        </button>

        <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-neutral-400 tabular-nums">
          Editorial Almanac · {articlesCount} Published Works
        </span>
      </div>

      {/* Hero / Mission Section */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-950 p-6 sm:p-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <img
            src={tjrLogoUrl}
            alt="The Juris Review emblem"
            referrerPolicy="no-referrer"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border border-neutral-700 shrink-0"
          />
          <div className="space-y-2 min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400">
              About The Juris Review
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-white leading-[1.1] text-balance">
              Law, Public Thought &amp; Everyday Clarity in One Place.
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 font-serif italic pt-1">
              Where the conversation becomes literature. | Dissecting the law, one publication at a time. | An annex of The Learned Conversation
            </p>
          </div>
        </div>

        <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-3xl">
          The Juris Review is for everyone — lawyers, law students, founders,
          researchers, and everyday curious readers. It brings together clear,
          thoughtful essays, plain-English AI breakdowns, audio narration, and
          open community discussions so anyone can read, question, and share
          ideas from any device.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab("issue")}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-white text-black text-xs sm:text-sm font-semibold hover:opacity-85 active:scale-[0.98] inline-flex items-center gap-2 cursor-pointer transition-all"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Read Current Issue</span>
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="min-h-[44px] px-4 py-2.5 rounded-full border border-neutral-700 bg-black text-white hover:border-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <FilePlus2 className="w-4 h-4 shrink-0" />
            <span>Import Case / Note</span>
          </button>

          <button
            type="button"
            onClick={onOpenSummarizer}
            className="min-h-[44px] px-4 py-2.5 rounded-full border border-neutral-700 bg-black text-white hover:border-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Quick AI Summarizer</span>
          </button>
        </div>
      </section>

      {/* Complete Functions & Tools Directory */}
      <section className="space-y-5">
        <div className="border-b border-neutral-800 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-neutral-400">
              Platform Capabilities
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Everything You Can Do Inside the App
            </h2>
          </div>
          <p className="text-xs text-neutral-400">
            Tap any function card below to open that workspace directly.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {functionsGuide.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.id}
                className="p-5 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-5 hover:border-neutral-600 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                      {item.eyebrow}
                    </span>
                    <div className="w-9 h-9 rounded-full border border-neutral-800 bg-black text-white flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-white leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-sm text-neutral-300 leading-relaxed">
                    {item.description}
                  </p>

                  <ul className="space-y-1.5 pt-1 text-xs text-neutral-400">
                    {item.highlights.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-white/70 mt-1.5 shrink-0"
                        />
                        <span className="leading-relaxed">{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-neutral-900 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={item.onTrigger}
                    className="min-h-[42px] px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 active:scale-[0.98] inline-flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Editorial Desks & Community Roles */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 sm:p-7 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-900 pb-3">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-neutral-400">
                Editorial Structure
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                Five Dedicated Desks
              </h2>
            </div>
            <Compass className="w-5 h-5 text-neutral-400 shrink-0" />
          </div>

          <div className="divide-y divide-neutral-900">
            {desks.map((desk) => (
              <div
                key={desk.name}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4"
              >
                <p className="text-sm font-semibold text-white shrink-0">
                  {desk.name}
                </p>
                <p className="text-xs text-neutral-400 leading-relaxed sm:text-right">
                  {desk.summary}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => onSelectTab("columns")}
              className="min-h-[42px] px-4 py-2 rounded-full border border-neutral-700 bg-black text-white hover:border-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Explore Editorial Desks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 p-6 sm:p-7 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-900 pb-3">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-neutral-400">
                Membership &amp; Access
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                Community Roles
              </h2>
            </div>
            <ShieldCheck className="w-5 h-5 text-neutral-400 shrink-0" />
          </div>

          <div className="space-y-4">
            {roles.map((r) => (
              <div
                key={r.title}
                className="p-4 rounded-xl border border-neutral-900 bg-black space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
                    {r.title === "Founder" ? (
                      <Crown className="w-3.5 h-3.5" />
                    ) : r.title === "Member" ? (
                      <Users className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5" />
                    )}
                    <span>{r.title}</span>
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    {r.badge}
                  </span>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  {r.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
