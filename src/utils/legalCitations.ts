export interface LegalCitationMatch {
  raw: string;
  type: "case" | "statute" | "citation";
  title: string;
}

const CASE_REGEX = /\b([A-Z][a-zA-Z0-9&'\.\s]+\sv\.?\s[A-Z][a-zA-Z0-9&'\.\s]+)/g;
const STATUTE_REGEX = /\b(Section\s+\d+(?:\(\d+\))?(?:\s+of\s+the\s+[A-Za-z\s]+)?)/gi;

export function extractLegalCitations(text: string): LegalCitationMatch[] {
  if (!text) return [];
  const matches: LegalCitationMatch[] = [];
  const seen = new Set<string>();

  const caseMatches = text.match(CASE_REGEX);
  if (caseMatches) {
    for (const m of caseMatches) {
      const clean = m.trim();
      if (clean.length > 5 && !seen.has(clean)) {
        seen.add(clean);
        matches.push({ raw: clean, type: "case", title: clean });
      }
    }
  }

  const statMatches = text.match(STATUTE_REGEX);
  if (statMatches) {
    for (const m of statMatches) {
      const clean = m.trim();
      if (clean.length > 4 && !seen.has(clean)) {
        seen.add(clean);
        matches.push({ raw: clean, type: "statute", title: clean });
      }
    }
  }

  return matches;
}
