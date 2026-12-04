import {
  ArticleFootnote,
  ArticleSection,
  DiscussionAttachment,
  JournalArticle,
} from "../types/journal";

const AUTHORITIES_MARKER = "=== AUTHORITIES CITED ===";

export function splitRawTextAndAuthorities(rawText: string): {
  bodyText: string;
  authoritiesText: string;
} {
  const idx = rawText.indexOf(AUTHORITIES_MARKER);
  if (idx === -1) {
    return { bodyText: rawText, authoritiesText: "" };
  }
  return {
    bodyText: rawText.slice(0, idx).trim(),
    authoritiesText: rawText.slice(idx + AUTHORITIES_MARKER.length).trim(),
  };
}

export function combineRawTextAndAuthorities(
  bodyText: string,
  authoritiesText?: string
): string {
  const cleanBody = bodyText.trim();
  const cleanAuth = (authoritiesText ?? "").trim();
  if (!cleanAuth) return cleanBody;
  return `${cleanBody}\n\n${AUTHORITIES_MARKER}\n${cleanAuth}`;
}

export function parseAuthoritiesBlock(authoritiesText: string): ArticleFootnote[] {
  const lines = authoritiesText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.slice(0, 40).map((line, index) => {
    const cleaned = line.replace(/^(\[\d+\]|\d+[.)]|[-*•])\s*/, "").trim();
    const sepMatch = cleaned.match(/^(.+?)\s+[—–-]{1,2}\s+(.+)$/);
    if (sepMatch) {
      return {
        id: index + 1,
        citation: sepMatch[1].trim(),
        note: sepMatch[2].trim(),
      };
    }
    return {
      id: index + 1,
      citation: cleaned,
      note: "Cited authority",
    };
  });
}

export function flattenArticleText(article: JournalArticle): string {
  const parts: string[] = [
    `Title: ${article.title}`,
    `Subtitle: ${article.subtitle}`,
    `Author: ${article.author} (${article.affiliation})`,
    `Citation: ${article.citation}`,
    `Abstract: ${article.abstract}`,
    `Syllabus Focus: ${article.syllabusTakeaway}`,
  ];

  for (const section of article.sections) {
    parts.push(`\n${section.heading}`);
    for (const p of section.paragraphs) {
      parts.push(p);
    }
  }

  if (article.footnotes.length > 0) {
    parts.push("\nFootnotes & Cited Authorities:");
    for (const fn of article.footnotes) {
      parts.push(`[${fn.id}] ${fn.citation} — ${fn.note}`);
    }
  }

  return parts.join("\n\n");
}

export function parseRawBodyToSections(
  rawText: string,
  defaultHeading = "I. Introduction"
): {
  sections: ArticleSection[];
  footnotes: ArticleFootnote[];
  readTimeMinutes: number;
  fallbackAbstract: string;
} {
  const { bodyText, authoritiesText } = splitRawTextAndAuthorities(rawText);
  const cleaned = bodyText.trim();
  const footnotes = authoritiesText ? parseAuthoritiesBlock(authoritiesText) : [];

  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
  const readTimeMinutes = Math.max(1, Math.round(wordCount / 220));

  const sections: ArticleSection[] = [];
  let currentHeading = defaultHeading;
  let currentParagraphs: string[] = [];

  for (const block of blocks) {
    const isHeading =
      block.length < 95 &&
      (/^(#{1,3}\s+|[IVXLC]+\.\s+|\d+\.\s+|Section\s+\d+|Part\s+[IVXLC\d]+)/i.test(
        block
      ) ||
        (block === block.toUpperCase() && block.split(" ").length <= 10));

    if (isHeading) {
      if (currentParagraphs.length > 0) {
        sections.push({
          id: `sec-${sections.length + 1}`,
          heading: currentHeading,
          paragraphs: currentParagraphs,
        });
        currentParagraphs = [];
      }
      currentHeading = block.replace(/^#{1,3}\s+/, "");
    } else {
      currentParagraphs.push(block);
    }
  }

  if (currentParagraphs.length > 0 || sections.length === 0) {
    sections.push({
      id: `sec-${sections.length + 1}`,
      heading: currentHeading,
      paragraphs:
        currentParagraphs.length > 0
          ? currentParagraphs
          : [cleaned || "No text provided."],
    });
  }

  const firstParagraph = sections[0]?.paragraphs[0] ?? "";
  const fallbackAbstract =
    firstParagraph.length > 260
      ? `${firstParagraph.slice(0, 257).trim()}...`
      : firstParagraph;

  return { sections, footnotes, readTimeMinutes, fallbackAbstract };
}

export function buildCustomArticle(input: {
  title: string;
  citation: string;
  author: string;
  rawText: string;
}): JournalArticle {
  const { sections, footnotes, readTimeMinutes, fallbackAbstract } =
    parseRawBodyToSections(input.rawText, "I. Assigned Reading Excerpt");

  return {
    id: `custom-${Date.now()}`,
    volume: "Personal Shelf",
    issue: "Personal",
    publishedDate: new Date().toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    }),
    subject: "My Readings",
    citation: input.citation.trim() || "Personal Reading",
    title: input.title.trim() || "Untitled Reading",
    subtitle: "Imported reading, article, or document",
    author: input.author.trim() || "TJR Reader",
    affiliation: "Personal Reading Shelf",
    readTimeMinutes,
    featuredTier: "custom",
    abstract: fallbackAbstract,
    syllabusTakeaway:
      "Personal reading. Tap any paragraph or highlight any sentence for a plain-English explanation, summary, or note.",
    sections,
    footnotes,
    isCustom: true,
  };
}

export function buildPublishedArticle(input: {
  id: string;
  authorUid: string;
  title: string;
  subtitle?: string;
  author: string;
  affiliation: string;
  citation: string;
  subject: JournalArticle["subject"];
  column: NonNullable<JournalArticle["column"]>;
  featuredTier: "lead" | "featured" | "archive";
  publishedDate: string;
  readTimeMinutes?: number;
  abstract?: string;
  syllabusTakeaway?: string;
  rawText: string;
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: JournalArticle["mediaImages"];
  mediaVideos?: JournalArticle["mediaVideos"];
  sharedPlatforms?: string[];
  approvedByName?: string;
  submittedByUid?: string;
}): JournalArticle {
  const { sections, footnotes, readTimeMinutes, fallbackAbstract } =
    parseRawBodyToSections(input.rawText, "I. Introduction");

  return {
    id: input.id,
    authorUid: input.authorUid,
    volume: "The Juris Review",
    issue: input.column,
    publishedDate: input.publishedDate,
    subject: input.subject,
    column: input.column,
    citation: input.citation.trim() || "TJR Digital Edition",
    title: input.title.trim() || "Untitled Essay",
    subtitle:
      input.subtitle?.trim() || `${input.column} · The Juris Review`,
    author: input.author.trim() || "TJR Editorial Writer",
    affiliation: input.affiliation.trim() || "The Juris Review Collective",
    readTimeMinutes: input.readTimeMinutes || readTimeMinutes,
    featuredTier: input.featuredTier,
    ...(input.image?.trim() ? { image: input.image.trim() } : {}),
    ...(input.imageCaption?.trim()
      ? { imageCaption: input.imageCaption.trim() }
      : {}),
    ...(input.video?.trim() ? { video: input.video.trim() } : {}),
    ...(input.videoCaption?.trim()
      ? { videoCaption: input.videoCaption.trim() }
      : {}),
    ...(input.mediaImages && input.mediaImages.length > 0
      ? { mediaImages: input.mediaImages }
      : {}),
    ...(input.mediaVideos && input.mediaVideos.length > 0
      ? { mediaVideos: input.mediaVideos }
      : {}),
    ...(input.sharedPlatforms && input.sharedPlatforms.length > 0
      ? { sharedPlatforms: input.sharedPlatforms }
      : {}),
    ...(input.approvedByName?.trim()
      ? { approvedByName: input.approvedByName.trim() }
      : {}),
    ...(input.submittedByUid?.trim()
      ? { submittedByUid: input.submittedByUid.trim() }
      : {}),
    abstract: input.abstract?.trim() || fallbackAbstract,
    syllabusTakeaway:
      input.syllabusTakeaway?.trim() ||
      `Published in The Juris Review (${input.column}). Highlight or tap any passage for a plain-English breakdown, summary, or study note.`,
    sections,
    footnotes,
    isPublishedAppEssay: true,
  };
}

export function buildEssayShareUrl(articleId: string, quoteText?: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://thejurisreview.app";
  const base = `${origin}/?essay=${encodeURIComponent(articleId)}`;
  if (quoteText && quoteText.trim()) {
    return `${base}&quote=${encodeURIComponent(quoteText.trim().slice(0, 160))}`;
  }
  return base;
}

export function extractEssayLinkIds(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  const seen = new Set<string>();
  const queryRegex = /[?&]essay=([a-zA-Z0-9._%-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = queryRegex.exec(text)) !== null) {
    try {
      const decoded = decodeURIComponent(match[1]).trim();
      if (decoded && !seen.has(decoded)) {
        seen.add(decoded);
        found.push(decoded);
      }
    } catch {
      const raw = match[1].trim();
      if (raw && !seen.has(raw)) {
        seen.add(raw);
        found.push(raw);
      }
    }
  }
  return found;
}

export function buildEssayAttachment(
  article: JournalArticle,
  quotedText?: string
): DiscussionAttachment {
  const cleanQuote = quotedText?.trim().slice(0, 600);
  const isQuote = Boolean(cleanQuote);
  return {
    id: `${isQuote ? "quote" : "essay"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: article.title.slice(0, 160),
    mimeType: isQuote ? "application/x-tjr-quote" : "application/x-tjr-essay",
    size: 0,
    kind: isQuote ? "quote" : "essay",
    url: cleanQuote
      ? `/?essay=${encodeURIComponent(article.id)}&quote=${encodeURIComponent(cleanQuote.slice(0, 120))}`
      : `/?essay=${encodeURIComponent(article.id)}`,
    essayMeta: {
      articleId: article.id,
      title: article.title.slice(0, 160),
      author: article.author.slice(0, 90),
      subject: String(article.column ?? article.subject).slice(0, 60),
      readTimeMinutes: Math.max(1, article.readTimeMinutes || 5),
      abstract: (article.abstract || article.subtitle || "").slice(0, 260),
      ...(cleanQuote ? { quotedText: cleanQuote } : {}),
      ...(article.citation ? { citation: article.citation.slice(0, 90) } : {}),
      ...(article.column ? { column: article.column.slice(0, 60) } : {}),
    },
  };
}

export function generateEssayDiscussionPrompts(article: JournalArticle): Array<{
  id: string;
  angle: string;
  question: string;
}> {
  const topic = article.subject || "Law & Society";
  const firstHeading = article.sections[0]?.heading?.replace(/^[IVXLC\d]+\.\s*/, "") || "the main idea";
  const secondHeading = article.sections[1]?.heading?.replace(/^[IVXLC\d]+\.\s*/, "");
  const cited = article.footnotes[0]?.citation?.split(",")[0]?.trim();

  const counterPrompt = secondHeading
    ? `Does the argument in "${secondHeading}" hold up in real life for everyday people and institutions in ${topic}, or does it overlook an important side effect?`
    : `What is the strongest counter-argument to the main point in "${article.title}", and how might someone defend the opposite view?`;

  const realWorldPrompt = cited
    ? `Looking at ${cited} alongside ${article.author}'s perspective, how should rules and courts balance strict principles against practical everyday reality in ${topic}?`
    : `How does ${article.author}'s take on "${firstHeading}" show up in everyday life, work, or current events where you live?`;

  const debatePrompt =
    article.sections[0]?.pullQuote
      ? `Let's discuss this line from the essay: "${article.sections[0].pullQuote}" — Do you agree with this view, or does it need an exception?`
      : `Open question for everyone: If you had to argue the other side of "${article.title}", what everyday example or principle would you point to first?`;

  return [
    { id: "prompt-counter", angle: "Counterpoint", question: counterPrompt },
    { id: "prompt-doctrine", angle: "Real-World Impact", question: realWorldPrompt },
    { id: "prompt-debate", angle: "Open Debate", question: debatePrompt },
  ];
}
