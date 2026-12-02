import { useState } from "react";
import { ArrowLeft, Check, Copy, ExternalLink, Radio } from "lucide-react";
import { SOCIAL_LINKS, SocialLinkItem } from "./SocialIconsBar";

interface ChannelsViewProps {
  onBack: () => void;
}

interface ChannelGroup {
  id: string;
  title: string;
  subtitle: string;
  items: SocialLinkItem[];
}

function getPlatformIconSvg(id: SocialLinkItem["id"]) {
  switch (id) {
    case "whatsapp":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.81 14.01c-.24.68-1.41 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1.01-.33-1.74-.65-3.06-1.32-5.06-4.41-5.21-4.61-.15-.2-1.24-1.65-1.24-3.15s.79-2.24 1.07-2.54c.28-.31.61-.38.81-.38.2 0 .41.01.58.02.19.01.44-.07.69.53.26.62.87 2.13.95 2.28.08.15.13.33.03.53-.1.2-.15.33-.31.51-.15.18-.32.4-.46.53-.15.15-.31.32-.13.63.18.31.79 1.31 1.7 2.12 1.17 1.04 2.16 1.36 2.47 1.52.31.15.49.13.67-.08.18-.2.76-.89.96-1.19.2-.31.41-.26.69-.15.28.1 1.79.84 2.1 1 .31.15.51.23.59.36.08.13.08.75-.16 1.43z" />
        </svg>
      );
    case "twitter":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current" strokeWidth="1.9" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.19 28.8 28.8 0 0 0 1.96 12a28.8 28.8 0 0 0 .46 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95c.46-1.71.46-4.81.46-4.81s0-3.1-.46-4.81zM10 15.05V8.95L15.2 12 10 15.05z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.75a4.85 4.85 0 0 1-1.01-.06z" />
        </svg>
      );
    case "substack":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M22.539 8.242H1.46V5.406h21.08v2.836zM1.46 10.812V24L12 18.11 22.54 24V10.812H1.46zM22.54 0H1.46v2.836h21.08V0z" />
        </svg>
      );
    case "medium":
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
          <path d="M13.54 12a6.8 6.8 0 0 1-6.77 6.82A6.8 6.8 0 0 1 0 12a6.8 6.8 0 0 1 6.77-6.82A6.8 6.8 0 0 1 13.54 12zm7.42 0c0 3.54-1.51 6.42-3.38 6.42-1.87 0-3.39-2.88-3.39-6.42s1.52-6.42 3.39-6.42 3.38 2.88 3.38 6.42M24 12c0 3.17-.53 5.75-1.19 5.75-.66 0-1.19-2.58-1.19-5.75s.53-5.75 1.19-5.75C23.47 6.25 24 8.83 24 12z" />
        </svg>
      );
  }
}

const CHANNEL_DESCRIPTIONS: Record<SocialLinkItem["id"], string> = {
  whatsapp:
    "Receive instant alerts when new essays, case briefs, and Founder directives go live.",
  twitter:
    "Follow rapid-fire legal commentary, live debates, and weekly issue threads.",
  linkedin:
    "Connect with our scholarly editorial network, contributors, and legal announcements.",
  instagram:
    "Visual editorial highlights, pull quotes, and behind-the-scenes dispatches.",
  youtube:
    "Video briefings, seminar panels, and spoken commentary from TJR contributors.",
  tiktok:
    "Concise case breakdowns and everyday legal insights in short-form video.",
  substack:
    "Our flagship long-form newsletter archive delivered straight to your inbox.",
  medium:
    "Extended legal essays, opinion columns, and student writing spotlights.",
};

export function ChannelsView({ onBack }: ChannelsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const groups: ChannelGroup[] = [
    {
      id: "broadcast",
      title: "Broadcast & Direct Updates",
      subtitle: "Real-time announcements from The Juris Review desk.",
      items: SOCIAL_LINKS.filter((l) => l.category === "community"),
    },
    {
      id: "discourse",
      title: "Social & Public Discourse",
      subtitle: "Live legal commentary, threads, and professional updates.",
      items: SOCIAL_LINKS.filter((l) => l.category === "social"),
    },
    {
      id: "media",
      title: "Visual & Video Media",
      subtitle: "Short-form explainers, recorded seminars, and quote dispatches.",
      items: SOCIAL_LINKS.filter((l) => l.category === "media"),
    },
    {
      id: "publishing",
      title: "Long-Form Publications",
      subtitle: "Archive newsletters and external scholarly editions.",
      items: SOCIAL_LINKS.filter((l) => l.category === "publishing"),
    },
  ];

  const handleCopyUrl = async (item: SocialLinkItem) => {
    try {
      await navigator.clipboard.writeText(item.href);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <main className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      <header className="pb-6 border-b border-neutral-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-neutral-700 text-xs font-medium text-white hover:border-white cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <span className="inline-flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-white" />
              <span>Official Network</span>
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            The Juris Review Channels
          </h1>
          <p className="text-sm text-neutral-400 max-w-2xl leading-relaxed">
            Follow The Juris Review across all official platforms for new essay
            releases, broadcast alerts, video briefs, and scholarly writing.
          </p>
        </div>
        <div className="text-xs font-mono text-neutral-400 border border-neutral-800 rounded-full px-3.5 py-1.5 bg-neutral-950 self-start sm:self-auto">
          {SOCIAL_LINKS.length} Official Channels
        </div>
      </header>

      <div className="space-y-8">
        {groups.map((group) => (
          <section key={group.id} className="space-y-4">
            <div className="space-y-0.5">
              <h2 className="font-display text-xl font-semibold text-white">
                {group.title}
              </h2>
              <p className="text-xs text-neutral-400">{group.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {group.items.map((item) => (
                <article
                  key={item.id}
                  className="p-5 rounded-xl border border-neutral-800 bg-neutral-950 hover:border-neutral-600 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg border border-neutral-800 bg-black text-white flex items-center justify-center shrink-0">
                          {getPlatformIconSvg(item.id)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {item.name}
                          </h3>
                          <p className="text-xs font-mono text-neutral-400 truncate">
                            {item.handle}
                          </p>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {CHANNEL_DESCRIPTIONS[item.id]}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-neutral-900 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(item)}
                      className="min-h-[36px] px-3 py-1.5 rounded-full border border-neutral-800 text-xs font-medium text-neutral-300 hover:border-white hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-white" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>

                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] px-4 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 transition-opacity"
                    >
                      <span>Open Channel</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
