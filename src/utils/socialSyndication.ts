import { JournalArticle } from "../types/journal";

export type SocialPlatformId =
  | "whatsapp"
  | "substack"
  | "medium"
  | "linkedin"
  | "instagram"
  | "tiktok"
  | "youtube"
  | "twitter";

export interface SocialPlatformSpec {
  id: SocialPlatformId;
  name: string;
  handle: string;
  pageUrl: string;
  composeUrl: (article: JournalArticle, shareUrl: string, copy: string) => string;
  actionLabel: string;
}

export function getArticleShareUrl(articleId: string): string {
  if (typeof window === "undefined") {
    return `?essay=${encodeURIComponent(articleId)}`;
  }
  return `${window.location.origin}/?essay=${encodeURIComponent(articleId)}`;
}

function getFullEssayText(article: JournalArticle): string {
  return article.sections
    .map((sec) => `${sec.heading}\n\n${sec.paragraphs.join("\n\n")}`)
    .join("\n\n");
}

export function buildPlatformPostCopy(
  article: JournalArticle,
  platform: SocialPlatformId
): string {
  const link = getArticleShareUrl(article.id);
  const byline = article.approvedByName
    ? `By ${article.author} · By order of ${article.approvedByName}`
    : `By ${article.author}`;
  const fullBody = getFullEssayText(article);

  switch (platform) {
    case "whatsapp":
      return [
        `*THE JURIS REVIEW — NEW PUBLICATION*`,
        `*${article.title}*`,
        article.subtitle ? `_${article.subtitle}_` : "",
        `${byline} (${article.column ?? article.subject})`,
        "",
        article.abstract,
        "",
        article.video ? "Includes featured video commentary inside the reader." : "",
        `Read & study with AI briefs:`,
        link,
      ]
        .filter(Boolean)
        .join("\n");

    case "substack":
      return [
        article.title,
        article.subtitle || `${article.column ?? article.subject} · The Juris Review`,
        "",
        `${byline} · ${article.citation}`,
        "",
        fullBody,
        "",
        `Originally published on The Juris Review: ${link}`,
      ]
        .filter(Boolean)
        .join("\n");

    case "medium":
      return [
        `# ${article.title}`,
        article.subtitle ? `### ${article.subtitle}` : "",
        `*${byline} · ${article.citation} · Published by The Juris Review*`,
        "",
        fullBody,
        "",
        `Read the interactive edition with footnotes and IRAC tools: ${link}`,
      ]
        .filter(Boolean)
        .join("\n\n");

    case "linkedin":
      return [
        `New in The Juris Review: "${article.title}"`,
        byline,
        "",
        article.abstract,
        "",
        `Key seminar takeaway: ${article.syllabusTakeaway}`,
        "",
        `Read the full essay: ${link}`,
        "",
        "#TheJurisReview #LegalWriting #LawStudents #Jurisprudence #ConstitutionalLaw",
      ]
        .filter(Boolean)
        .join("\n");

    case "instagram":
      return [
        `${article.title} — New in @thejurisreview`,
        `${byline} | ${article.column ?? article.subject}`,
        "",
        article.abstract,
        "",
        `Read the full essay via link in bio or directly at: ${link}`,
        "",
        "#TheJurisReview #LegalScholarship #LawSchool #LegalWriting #ConstitutionalLaw",
      ]
        .filter(Boolean)
        .join("\n");

    case "tiktok":
      return [
        `${article.title} (${article.author}) — New breakdown out now on The Juris Review!`,
        article.abstract.slice(0, 160),
        `Full essay: ${link}`,
        "#thejurisreview #lawschool #legaltech #legalwriting",
      ].join(" ");

    case "youtube":
      return [
        `${article.title} | ${article.author} — The Juris Review`,
        "",
        `${byline} · ${article.citation}`,
        "",
        article.abstract,
        "",
        `Seminar Focus: ${article.syllabusTakeaway}`,
        `Read the full written essay & AI study brief: ${link}`,
      ].join("\n");

    case "twitter":
      return [
        `"${article.title}" — New in The Juris Review`,
        `${byline} · ${article.citation}`,
        "",
        article.abstract.slice(0, 220),
        "",
        link,
        "#TheJurisReview #LawStudents #LegalWriting",
      ]
        .filter(Boolean)
        .join("\n");
  }
}

export const SOCIAL_PLATFORM_SPECS: SocialPlatformSpec[] = [
  {
    id: "whatsapp",
    name: "WhatsApp Channel",
    handle: "The Juris Review Channel",
    pageUrl: "https://whatsapp.com/channel/0029VbCk9Jr35fM27tSmly0g",
    composeUrl: (_article, _shareUrl, copy) =>
      `https://wa.me/?text=${encodeURIComponent(copy)}`,
    actionLabel: "Copy & Share",
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    handle: "@thejurisreview",
    pageUrl: "https://x.com/thejurisreview",
    composeUrl: (_article, _shareUrl, copy) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(copy)}`,
    actionLabel: "Tweet Essay",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    handle: "The Juris Review",
    pageUrl:
      "https://www.linkedin.com/search/results/companies/?keywords=The%20Juris%20Review",
    composeUrl: (_article, _shareUrl, copy) =>
      `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(copy)}`,
    actionLabel: "Post to LinkedIn",
  },
  {
    id: "instagram",
    name: "Instagram",
    handle: "@thejurisreview",
    pageUrl: "https://www.instagram.com/thejurisreview/",
    composeUrl: () => "https://www.instagram.com/thejurisreview/",
    actionLabel: "Copy Caption & Open IG",
  },
  {
    id: "youtube",
    name: "YouTube",
    handle: "@TheJurisReview",
    pageUrl: "https://www.youtube.com/@TheJurisReview",
    composeUrl: () => "https://www.youtube.com/@TheJurisReview",
    actionLabel: "Copy Desc & Open YouTube",
  },
  {
    id: "tiktok",
    name: "TikTok",
    handle: "@thejurisreview",
    pageUrl: "https://www.tiktok.com/@thejurisreview",
    composeUrl: () => "https://www.tiktok.com/@thejurisreview",
    actionLabel: "Copy Caption & Open TikTok",
  },
  {
    id: "substack",
    name: "Substack",
    handle: "thejurisreview.substack.com",
    pageUrl: "https://thejurisreview.substack.com",
    composeUrl: () => "https://thejurisreview.substack.com/publish/post/new",
    actionLabel: "Copy & Open Substack",
  },
  {
    id: "medium",
    name: "Medium",
    handle: "@thejurisreview",
    pageUrl: "https://medium.com/@thejurisreview",
    composeUrl: () => "https://medium.com/new-story",
    actionLabel: "Copy & Open Medium",
  },
];

export function formatAllPlatformsBundle(article: JournalArticle): string {
  return SOCIAL_PLATFORM_SPECS.map(
    (spec) =>
      `=== ${spec.name.toUpperCase()} (${spec.handle}) ===\n${buildPlatformPostCopy(article, spec.id)}`
  ).join("\n\n----------------------------------------\n\n");
}
