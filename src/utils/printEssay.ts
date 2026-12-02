import { tjrLogoUrl } from "../assets/media";
import { JournalArticle } from "../types/journal";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPrintableEssayHtml(
  article: JournalArticle,
  origin: string
): string {
  const logoUrl = tjrLogoUrl.startsWith("http") || tjrLogoUrl.startsWith("data:")
    ? tjrLogoUrl
    : `${origin}${tjrLogoUrl.startsWith("/") ? "" : "/"}${tjrLogoUrl}`;

  const sectionsHtml = article.sections
    .map(
      (section) => `
      <section class="section-block">
        <h2>${escapeHtml(section.heading)}</h2>
        ${section.paragraphs
          .map((p) => `<p>${escapeHtml(p)}</p>`)
          .join("\n")}
        ${
          section.pullQuote
            ? `<blockquote class="pull-quote">“${escapeHtml(section.pullQuote)}”</blockquote>`
            : ""
        }
      </section>
    `
    )
    .join("\n");

  const footnotesHtml =
    article.footnotes.length > 0
      ? `
      <footer class="footnotes">
        <h3>Footnotes &amp; Cited Authorities</h3>
        <ol>
          ${article.footnotes
            .map(
              (fn) =>
                `<li><strong>[${fn.id}] ${escapeHtml(fn.citation)}.</strong> ${escapeHtml(fn.note)}</li>`
            )
            .join("\n")}
        </ol>
      </footer>
    `
      : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(article.title)} — The Juris Review</title>
  <style>
    @page { margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: Georgia, "Times New Roman", serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .watermark {
      position: fixed;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 0;
      opacity: 0.08;
      transform: rotate(-14deg);
    }
    .watermark img {
      width: 300px;
      height: 300px;
      object-fit: contain;
    }
    .watermark span {
      margin-top: 12px;
      font-size: 20px;
      letter-spacing: 0.28em;
      text-transform: uppercase;
      font-weight: 700;
      color: #000000;
    }
    .page-content {
      position: relative;
      z-index: 1;
      max-width: 720px;
      margin: 0 auto;
      padding: 24px 28px 36px;
    }
    .masthead {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1.5px solid #000000;
      padding-bottom: 12px;
      margin-bottom: 24px;
      gap: 12px;
    }
    .masthead-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .masthead-brand img {
      width: 34px;
      height: 34px;
      object-fit: cover;
      border: 1px solid #d4d4d4;
    }
    .masthead-title {
      font-size: 14px;
      font-weight: 700;
      margin: 0;
    }
    .masthead-sub {
      font-size: 11px;
      color: #525252;
      margin: 2px 0 0;
      font-family: ui-monospace, SFMono-Regular, monospace;
    }
    .meta-line {
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #525252;
      margin-bottom: 10px;
    }
    h1 {
      font-size: 28px;
      line-height: 1.18;
      margin: 0 0 10px;
      color: #000000;
    }
    .subtitle {
      font-size: 16px;
      line-height: 1.5;
      color: #404040;
      margin: 0 0 14px;
    }
    .byline {
      font-size: 12px;
      color: #262626;
      padding-bottom: 18px;
      border-bottom: 1px solid #d4d4d4;
      margin-bottom: 22px;
    }
    .hero-image {
      margin: 0 0 22px;
      break-inside: avoid;
    }
    .hero-image img {
      width: 100%;
      max-height: 300px;
      object-fit: cover;
      border: 1px solid #e5e5e5;
      border-radius: 4px;
    }
    .syllabus-box {
      border: 1px solid #a3a3a3;
      padding: 14px 16px;
      margin-bottom: 24px;
      border-radius: 4px;
      break-inside: avoid;
    }
    .syllabus-label {
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin: 0 0 6px;
    }
    .syllabus-box p:last-child {
      margin: 0;
      font-size: 13px;
      line-height: 1.55;
    }
    .section-block {
      margin-bottom: 22px;
    }
    .section-block h2 {
      font-size: 19px;
      margin: 18px 0 10px;
      color: #000000;
      break-after: avoid;
    }
    .section-block p {
      font-size: 15px;
      line-height: 1.72;
      margin: 0 0 12px;
      color: #171717;
    }
    .pull-quote {
      border-top: 1px solid #a3a3a3;
      border-bottom: 1px solid #a3a3a3;
      padding: 14px 18px;
      margin: 18px 0;
      font-size: 17px;
      font-style: italic;
      text-align: center;
      break-inside: avoid;
    }
    .footnotes {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid #a3a3a3;
      font-size: 12px;
      line-height: 1.55;
    }
    .footnotes ol {
      padding-left: 18px;
      margin: 8px 0 0;
    }
    .footnotes li {
      margin-bottom: 6px;
    }
    .print-footer {
      margin-top: 30px;
      padding-top: 12px;
      border-top: 1px solid #d4d4d4;
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      color: #525252;
    }
  </style>
</head>
<body>
  <div class="watermark" aria-hidden="true">
    <img src="${escapeHtml(logoUrl)}" alt="" />
    <span>The Juris Review</span>
  </div>

  <main class="page-content">
    <div class="masthead">
      <div class="masthead-brand">
        <img src="${escapeHtml(logoUrl)}" alt="The Juris Review" />
        <div>
          <p class="masthead-title">The Juris Review · Legal Writing &amp; Review</p>
          <p class="masthead-sub">Where the conversation becomes literature. | Dissecting the law, one publication at a time. | An annex of The Learned Conversation</p>
        </div>
      </div>
      <span class="masthead-sub">${escapeHtml(article.citation)}</span>
    </div>

    <p class="meta-line">${escapeHtml(article.volume)}${article.column ? ` · ${escapeHtml(article.column)}` : ""} · ${escapeHtml(article.subject)} · ${article.readTimeMinutes} min read</p>
    <h1>${escapeHtml(article.title)}</h1>
    <p class="subtitle">${escapeHtml(article.subtitle)}</p>
    <p class="byline"><strong>${escapeHtml(article.author)}</strong> · ${escapeHtml(article.affiliation)} · ${escapeHtml(article.publishedDate)}</p>

    ${
      article.image
        ? `<div class="hero-image"><img src="${escapeHtml(article.image.startsWith("/") ? origin + article.image : article.image)}" alt="${escapeHtml(article.title)}" /></div>`
        : ""
    }

    <div class="syllabus-box">
      <p class="syllabus-label">Student Seminar Focus</p>
      <p>${escapeHtml(article.syllabusTakeaway)}</p>
    </div>

    ${sectionsHtml}
    ${footnotesHtml}

    <div class="print-footer">
      Printed from The Juris Review (TJR) · ${escapeHtml(article.citation)} · Founders: The Learned Conversation &amp; The Juris Review Editorial Collective · Programmer: Temidayo Ayomide Odunayo
    </div>
  </main>
</body>
</html>`;
}

export function triggerIframePrint(html: string): boolean {
  try {
    const existing = document.getElementById("tjr-print-frame");
    if (existing) existing.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "tjr-print-frame";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) return false;

    doc.open();
    doc.write(html);
    doc.close();

    const win = iframe.contentWindow;
    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        window.print();
      }
    }, 350);

    return true;
  } catch {
    try {
      window.print();
      return true;
    } catch {
      return false;
    }
  }
}

export function downloadPrintableEssayHtml(
  article: JournalArticle,
  html: string
): void {
  const safeSlug = article.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `TJR-${safeSlug || "essay"}-printable.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
