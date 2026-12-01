import { JournalArticle } from "../types/journal";

export interface AuthorProfile {
  name: string;
  roleBadge: "Founder" | "Editorial Board" | "Legal Scholar" | "Guest Contributor" | "Student Author";
  affiliation: string;
  bio: string;
  focusAreas: string[];
}

const KNOWN_AUTHORS: Record<string, AuthorProfile> = {
  "Prof. Eleanor Vance-Whitman": {
    name: "Prof. Eleanor Vance-Whitman",
    roleBadge: "Legal Scholar",
    affiliation: "Chair of Public Law, Pembroke School of Law",
    bio: "Specializes in administrative law, statutory interpretation, and constitutional separation of powers. Frequent contributor to comparative public-law symposia.",
    focusAreas: ["Administrative Law", "Statutory Interpretation", "Public Governance"],
  },
  "Dr. Marcus Aurelius Thorne": {
    name: "Dr. Marcus Aurelius Thorne",
    roleBadge: "Editorial Board",
    affiliation: "Associate Professor of Constitutional Theory",
    bio: "Writes on constitutional methodology, historical-analogue jurisprudence, and judicial craft across common-law appellate systems.",
    focusAreas: ["Constitutional Law", "Appellate Method", "Jurisprudence"],
  },
  "Prof. Claire Lin-Serrano": {
    name: "Prof. Claire Lin-Serrano",
    roleBadge: "Legal Scholar",
    affiliation: "Fellow in Commercial Law & Private Ordering",
    bio: "Researches automated contracting, digital assent standards, consumer law, and commercial agency in AI-assisted markets.",
    focusAreas: ["Contracts", "Commercial Law", "Digital Assent"],
  },
  "Julian K. Okafor, J.D., Ph.D.": {
    name: "Julian K. Okafor, J.D., Ph.D.",
    roleBadge: "Editorial Board",
    affiliation: "Senior Lecturer in Criminal Justice & Evidence",
    bio: "Focuses on criminal procedure, evidentiary reliability, search-and-seizure doctrine, and comparative bar-exam pedagogy.",
    focusAreas: ["Criminal Procedure", "Evidence", "Constitutional Rights"],
  },
  "Dr. Helena Lindqvist": {
    name: "Dr. Helena Lindqvist",
    roleBadge: "Legal Scholar",
    affiliation: "Reader in Jurisprudence & Legal Philosophy",
    bio: "Explores legal positivism, natural law, interpretive integrity, and rule-of-law institutional norms.",
    focusAreas: ["Jurisprudence", "Legal Philosophy", "Rule of Law"],
  },
  "Prof. Samuel R. Alverez": {
    name: "Prof. Samuel R. Alverez",
    roleBadge: "Guest Contributor",
    affiliation: "Visiting Scholar in Comparative Constitutionalism",
    bio: "Examines structural federalism, emergency powers, and judicial review across Commonwealth and federal constitutional traditions.",
    focusAreas: ["Constitutional Law", "Federalism", "Judicial Review"],
  },
  "The Juris Review": {
    name: "The Juris Review",
    roleBadge: "Founder",
    affiliation: "The Learned Conversation & TJR Editorial Collective",
    bio: "Editorial collective behind The Juris Review — Legal Writing & Review, curating Guest Writers' Monday, Opinion Corner, and doctrinal seminars.",
    focusAreas: ["Legal Writing", "Editorial Review", "Nigerian & Comparative Law"],
  },
};

export function getAuthorProfile(
  authorName: string,
  article?: JournalArticle
): AuthorProfile {
  const clean = authorName.trim();
  if (KNOWN_AUTHORS[clean]) {
    return KNOWN_AUTHORS[clean];
  }

  const lower = clean.toLowerCase();
  if (lower.includes("juris review") || lower.includes("learned conversation")) {
    return KNOWN_AUTHORS["The Juris Review"];
  }

  const roleBadge: AuthorProfile["roleBadge"] = article?.approvedByName
    ? "Guest Contributor"
    : article?.isCustom
      ? "Student Author"
      : article?.column === "Guest Writers' Monday"
        ? "Guest Contributor"
        : article?.isPublishedAppEssay
          ? "Editorial Board"
          : "Guest Contributor";

  const subject = article?.subject && article.subject !== "My Readings"
    ? article.subject
    : "Legal Scholarship";

  return {
    name: clean || "TJR Contributor",
    roleBadge,
    affiliation: article?.affiliation?.trim() || "The Juris Review Contributor",
    bio: `${clean || "This contributor"} writes for The Juris Review on ${subject}, bringing practical doctrinal analysis and chamber-ready commentary to law students and practitioners.`,
    focusAreas: [
      subject,
      ...(article?.column ? [article.column] : ["Legal Writing"]),
    ],
  };
}

export function getEssaysByAuthor(
  authorName: string,
  articles: JournalArticle[]
): JournalArticle[] {
  const target = authorName.trim().toLowerCase();
  if (!target) return [];
  return articles.filter((a) => a.author.trim().toLowerCase() === target);
}
