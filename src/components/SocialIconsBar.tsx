import { useState } from "react";

export type SocialPlatformIcon =
  | "whatsapp"
  | "twitter"
  | "linkedin"
  | "instagram"
  | "youtube"
  | "tiktok"
  | "substack"
  | "medium";

export interface SocialLinkItem {
  id: SocialPlatformIcon;
  name: string;
  handle: string;
  category: "community" | "social" | "media" | "publishing";
  href: string;
  title: string;
  hoverBorderClass: string;
  hoverTextClass: string;
  hoverBgClass: string;
}

export const SOCIAL_LINKS: SocialLinkItem[] = [
  {
    id: "whatsapp",
    name: "WhatsApp Channel",
    handle: "Official Broadcast",
    category: "community",
    href: "https://whatsapp.com/channel/0029VbCk9Jr35fM27tSmly0g",
    title: "Follow The Juris Review on WhatsApp",
    hoverBorderClass: "hover:border-[#25D366]/50",
    hoverTextClass: "hover:text-[#25D366]",
    hoverBgClass: "hover:bg-[#25D366]/10",
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    handle: "@thejurisreview",
    category: "social",
    href: "https://x.com/thejurisreview",
    title: "Follow @thejurisreview on X (Twitter)",
    hoverBorderClass: "hover:border-neutral-400",
    hoverTextClass: "hover:text-white",
    hoverBgClass: "hover:bg-neutral-800",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    handle: "The Juris Review",
    category: "social",
    href: "https://www.linkedin.com/search/results/companies/?keywords=The%20Juris%20Review",
    title: "The Juris Review on LinkedIn",
    hoverBorderClass: "hover:border-[#0A66C2]/50",
    hoverTextClass: "hover:text-[#0A66C2]",
    hoverBgClass: "hover:bg-[#0A66C2]/10",
  },
  {
    id: "instagram",
    name: "Instagram",
    handle: "@thejurisreview",
    category: "media",
    href: "https://www.instagram.com/thejurisreview/",
    title: "Follow @thejurisreview on Instagram",
    hoverBorderClass: "hover:border-[#E4405F]/50",
    hoverTextClass: "hover:text-[#E4405F]",
    hoverBgClass: "hover:bg-[#E4405F]/10",
  },
  {
    id: "youtube",
    name: "YouTube",
    handle: "@TheJurisReview",
    category: "media",
    href: "https://www.youtube.com/@TheJurisReview",
    title: "Watch @TheJurisReview on YouTube",
    hoverBorderClass: "hover:border-[#FF0000]/50",
    hoverTextClass: "hover:text-[#FF0000]",
    hoverBgClass: "hover:bg-[#FF0000]/10",
  },
  {
    id: "tiktok",
    name: "TikTok",
    handle: "@thejurisreview",
    category: "media",
    href: "https://www.tiktok.com/@thejurisreview",
    title: "Follow @thejurisreview on TikTok",
    hoverBorderClass: "hover:border-[#00f2fe]/50",
    hoverTextClass: "hover:text-[#00f2fe]",
    hoverBgClass: "hover:bg-[#00f2fe]/10",
  },
  {
    id: "substack",
    name: "Substack",
    handle: "thejurisreview.substack.com",
    category: "publishing",
    href: "https://thejurisreview.substack.com",
    title: "Read on Substack (thejurisreview.substack.com)",
    hoverBorderClass: "hover:border-[#FF6719]/50",
    hoverTextClass: "hover:text-[#FF6719]",
    hoverBgClass: "hover:bg-[#FF6719]/10",
  },
  {
    id: "medium",
    name: "Medium",
    handle: "@thejurisreview",
    category: "publishing",
    href: "https://medium.com/@thejurisreview",
    title: "Read on Medium (@thejurisreview)",
    hoverBorderClass: "hover:border-neutral-400",
    hoverTextClass: "hover:text-white",
    hoverBgClass: "hover:bg-neutral-800",
  },
];

function PlatformSvg({ icon }: { icon: SocialPlatformIcon }) {
  switch (icon) {
    case "whatsapp":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.81 14.01c-.24.68-1.41 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1.01-.33-1.74-.65-3.06-1.32-5.06-4.41-5.21-4.61-.15-.2-1.24-1.65-1.24-3.15s.79-2.24 1.07-2.54c.28-.31.61-.38.81-.38.2 0 .41.01.58.02.19.01.44-.07.69.53.26.62.87 2.13.95 2.28.08.15.13.33.03.53-.1.2-.15.33-.31.51-.15.18-.32.4-.46.53-.15.15-.31.32-.13.63.18.31.79 1.31 1.7 2.12 1.17 1.04 2.16 1.36 2.47 1.52.31.15.49.13.67-.08.18-.2.76-.89.96-1.19.2-.31.41-.26.69-.15.28.1 1.79.84 2.1 1 .31.15.51.23.59.36.08.13.08.75-.16 1.43z" />
        </svg>
      );
    case "twitter":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.9" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.19 28.8 28.8 0 0 0 1.96 12a28.8 28.8 0 0 0 .46 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95c.46-1.71.46-4.81.46-4.81s0-3.1-.46-4.81zM10 15.05V8.95L15.2 12 10 15.05z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.75a4.85 4.85 0 0 1-1.01-.06z" />
        </svg>
      );
    case "substack":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M22.539 8.242H1.46V5.406h21.08v2.836zM1.46 10.812V24L12 18.11 22.54 24V10.812H1.46zM22.54 0H1.46v2.836h21.08V0z" />
        </svg>
      );
    case "medium":
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M13.54 12a6.8 6.8 0 0 1-6.77 6.82A6.8 6.8 0 0 1 0 12a6.8 6.8 0 0 1 6.77-6.82A6.8 6.8 0 0 1 13.54 12zm7.42 0c0 3.54-1.51 6.42-3.38 6.42-1.87 0-3.39-2.88-3.39-6.42s1.52-6.42 3.39-6.42 3.38 2.88 3.38 6.42M24 12c0 3.17-.53 5.75-1.19 5.75-.66 0-1.19-2.58-1.19-5.75s.53-5.75 1.19-5.75C23.47 6.25 24 8.83 24 12z" />
        </svg>
      );
  }
}

interface SocialIconsBarProps {
  compact?: boolean;
  className?: string;
  showDividers?: boolean;
}

export function SocialIconsBar({
  compact = false,
  className = "",
  showDividers = true,
}: SocialIconsBarProps) {
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  // Group 1: Broadcast & Direct Updates (WhatsApp)
  const broadcastLinks = SOCIAL_LINKS.filter((l) => l.category === "community");
  // Group 2: Legal Thought Leadership, Debates & Professional Networks (X, LinkedIn)
  const discourseLinks = SOCIAL_LINKS.filter((l) => l.category === "social");
  // Group 3: Multimedia & Visual Dispatches (Instagram, YouTube, TikTok)
  const mediaLinks = SOCIAL_LINKS.filter((l) => l.category === "media");
  // Group 4: Long-Form Publications & Scholarly Columns (Substack, Medium)
  const pubLinks = SOCIAL_LINKS.filter((l) => l.category === "publishing");

  const buttonSizeClass = compact ? "w-8 h-8 sm:w-8.5 sm:h-8.5" : "w-9 h-9 sm:w-10 sm:h-10";

  const renderLinkItem = (item: SocialLinkItem) => {
    return (
      <div key={item.id} className="relative group shrink-0">
        <a
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          title={item.title}
          aria-label={item.title}
          onMouseEnter={() => setActiveTooltip(item.id)}
          onMouseLeave={() => setActiveTooltip(null)}
          onFocus={() => setActiveTooltip(item.id)}
          onBlur={() => setActiveTooltip(null)}
          className={`inline-flex items-center justify-center rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900/90 text-neutral-800 dark:text-neutral-300 ${item.hoverBorderClass} ${item.hoverTextClass} ${item.hoverBgClass} hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-white shadow-xs ${buttonSizeClass}`}
        >
          <PlatformSvg icon={item.id} />
        </a>

        {/* Hover / Focus Tooltip with Name & Handle */}
        <div
          role="tooltip"
          className={`absolute left-1/2 -translate-x-1/2 bottom-full mb-2 pointer-events-none z-40 transition-all duration-150 ${
            activeTooltip === item.id
              ? "opacity-100 translate-y-0 scale-100"
              : "opacity-0 translate-y-1 scale-95"
          }`}
        >
          <div className="px-2.5 py-1 rounded-md bg-neutral-950 text-white border border-neutral-800 shadow-xl text-[11px] whitespace-nowrap flex flex-col items-center">
            <span className="font-semibold text-white tracking-tight">{item.name}</span>
            <span className="text-[10px] font-mono text-neutral-400">{item.handle}</span>
            <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-neutral-950" />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      aria-label="The Juris Review social media channels"
      className={`inline-flex items-center max-w-full overflow-x-auto scrollbar-none py-0.5 gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-950/90 border border-neutral-200 dark:border-neutral-800/80 shadow-xs ${className}`}
    >
      {/* 1. Broadcast (WhatsApp) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {broadcastLinks.map(renderLinkItem)}
      </div>

      {showDividers && (
        <span
          aria-hidden="true"
          className="h-4 w-px bg-neutral-300 dark:bg-neutral-800 shrink-0 mx-0.5"
        />
      )}

      {/* 2. Public Discourse & Professional (X, LinkedIn) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {discourseLinks.map(renderLinkItem)}
      </div>

      {showDividers && (
        <span
          aria-hidden="true"
          className="h-4 w-px bg-neutral-300 dark:bg-neutral-800 shrink-0 mx-0.5"
        />
      )}

      {/* 3. Media & Visual Channels (Instagram, YouTube, TikTok) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {mediaLinks.map(renderLinkItem)}
      </div>

      {showDividers && (
        <span
          aria-hidden="true"
          className="h-4 w-px bg-neutral-300 dark:bg-neutral-800 shrink-0 mx-0.5"
        />
      )}

      {/* 4. Publications (Substack, Medium) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {pubLinks.map(renderLinkItem)}
      </div>
    </div>
  );
}
