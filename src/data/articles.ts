import {
  contractsArticleUrl,
  courtArticleUrl,
  digitalArticleUrl,
  heroLibraryUrl,
} from "../assets/media";
import { JournalArticle } from "../types/journal";

export const CURATED_ARTICLES: JournalArticle[] = [
  {
    id: "major-questions-and-administrative-legitimacy",
    volume: "Vol. XIV",
    issue: "No. 3",
    publishedDate: "Autumn 2026",
    subject: "Administrative Law",
    column: "Casebook & Notes",
    series: "Public Law & Judicial Method",
    seriesOrder: 1,
    citation: "14 Juris Rev. 211 (2026)",
    title: "The Major Questions Doctrine and the Architecture of Statutory Silence",
    subtitle:
      "Reassessing clear-statement rules, democratic accountability, and agency adaptability after Loper Bright",
    author: "Prof. Eleanor Vance-Whitman",
    affiliation: "Chair of Public Law, Pembroke School of Law",
    readTimeMinutes: 14,
    featuredTier: "lead",
    image: heroLibraryUrl,
    imageCaption:
      "Fig. 1 — Archival reading tables in the Upper Jurisprudence Hall, where statutory interpretation seminars convene each Michaelmas term.",
    abstract:
      "Following the doctrinal realignment of administrative deference, courts increasingly deploy the major questions canon to police sweeping regulatory initiatives. This essay examines whether demanding explicit congressional authorization strengthens representative accountability or freezes statutory texts against unforeseen technological realities.",
    syllabusTakeaway:
      "Core Holding Focus: Distinguish ordinary textual ambiguity—resolved independently by courts under Loper Bright Enterprises v. Raimondo—from extraordinary assertions of economic or political power requiring clear congressional authorization under West Virginia v. EPA.",
    sections: [
      {
        id: "sec-1",
        heading: "I. From Presumed Delegation to Skeptical Reading",
        paragraphs: [
          "For nearly four decades, American administrative law operated under an organizing fiction: when Congress enacted an ambiguous regulatory statute, it implicitly delegated primary interpretive authority to the implementing agency.[1] That presumption rested on two pillars—comparative institutional expertise and indirect electoral accountability through the presidential administration. Yet in recent terms, a decisive doctrinal shift dismantled that architecture, replacing deference with de novo judicial construction alongside an assertive clear-statement canon.",
          "Nowhere is this transformation more consequential for first-year and upper-level law students than in the crystallization of the major questions doctrine. Rather than treating statutory breadth as an invitation for agency tailoring, reviewing courts now ask a threshold structural question: is this the sort of sweeping economic or political question that Congress would likely have resolved itself rather than tucked away in an ancillary statutory phrase?[2]",
        ],
        pullQuote:
          "Broad statutory language is no longer presumed to be an open-ended charter; where the stakes are transformative, silence speaks against delegation.",
      },
      {
        id: "sec-2",
        heading: "II. The Anatomy of Extraordinary Claims",
        paragraphs: [
          "In West Virginia v. Environmental Protection Agency, the Supreme Court synthesized decades of scattered nondelegation-adjacent precedents into a formal interpretive barrier.[3] When an agency claims power to effect a fundamental revision of a statutory scheme—especially where the asserted authority falls outside the agency's traditional domain of expertise or carries vast nationwide economic consequences—the agency must point to clear congressional authorization.",
          "For students analyzing administrative records on an examination, the difficulty lies in separating legitimate textual breadth from an unheralded expansion of power. Consider how Congress drafts environmental or public-health statutes: legislators frequently employ capacious standards such as 'best system of emission reduction' or 'necessary and appropriate' precisely because future scientific risks cannot be enumerated ex ante.[4] Treating every novel application of a general standard as a suspect 'major question' risks turning ordinary purposive reading into a one-way ratchet against governance.",
        ],
      },
      {
        id: "sec-3",
        heading: "III. Post-Loper Bright Interactions and Judicial Craft",
        paragraphs: [
          "With Chevron overruled in Loper Bright Enterprises v. Raimondo, courts must exercise independent judgment to identify the 'single, best meaning' of a statute.[5] Yet Loper Bright explicitly preserved space for statutes that expressly delegate discretionary judgment—such as authorizing an agency to define terms within reasonable boundaries or regulate 'in the public interest.' The friction between expressive delegation and the major questions canon now defines the frontier of public law.",
          "A disciplined student framework separates three inquiries: first, whether the text grants discretionary policymaking authority as opposed to fixing a determinate legal rule; second, whether the agency's action stays within the historical and structural perimeter of that grant; and third, whether political salience alone should trigger a heightened clear-statement burden when the statutory text is otherwise unambiguous.",
        ],
      },
    ],
    footnotes: [
      {
        id: 1,
        citation: "Chevron U.S.A. Inc. v. Natural Resources Defense Council, Inc., 467 U.S. 837, 842–44 (1984)",
        note: "Established the classic two-step framework deferring to reasonable agency constructions of ambiguous statutory provisions.",
      },
      {
        id: 2,
        citation: "FDA v. Brown & Williamson Tobacco Corp., 529 U.S. 120, 159–60 (2000)",
        note: "Early articulation of the principle that Congress does not 'hide elephants in mouseholes.'",
      },
      {
        id: 3,
        citation: "West Virginia v. EPA, 597 U.S. 697, 721–24 (2022)",
        note: "Formalized the major questions label and cataloged triggers including political significance, economic magnitude, and mismatch with agency expertise.",
      },
      {
        id: 4,
        citation: "Cass R. Sunstein, Nondelegation Canons, 67 U. Chi. L. Rev. 315 (2000)",
        note: "Examines how clear-statement canons operate as softer constitutional safeguards than invalidating statutes under Article I.",
      },
      {
        id: 5,
        citation: "Loper Bright Enterprises v. Raimondo, 603 U.S. 369 (2024)",
        note: "Held that the Administrative Procedure Act § 706 requires courts to decide all relevant questions of law independently without Chevron deference.",
      },
    ],
  },
  {
    id: "history-tradition-and-constitutional-method",
    volume: "Vol. XIV",
    issue: "No. 3",
    publishedDate: "Autumn 2026",
    subject: "Constitutional Law",
    column: "Constitutional & Rights",
    series: "Public Law & Judicial Method",
    seriesOrder: 2,
    citation: "14 Juris Rev. 248 (2026)",
    title: "Text, History, and the Epistemic Limits of Analogical Reasoning",
    subtitle:
      "Evaluating historical-analogue tests in modern constitutional adjudication",
    author: "Dr. Marcus Aurelius Thorne",
    affiliation: "Associate Professor of Constitutional Theory",
    readTimeMinutes: 12,
    featuredTier: "featured",
    image: courtArticleUrl,
    imageCaption:
      "Fig. 2 — Classical pediment and colonnade, symbolizing the tension between foundational text and evolving civic practice.",
    abstract:
      "When constitutional doctrine turns on identifying historical analogues from the founding or Reconstruction eras, judges must determine the proper level of generality. This study traces the methodological divergence between narrow rule-matching and principled historical synthesis.",
    syllabusTakeaway:
      "Core Holding Focus: Compare strict founding-era twin requirements against principle-level analogical reasoning ('why' and 'how' burdens) as clarified in United States v. Rahimi.",
    sections: [
      {
        id: "sec-1",
        heading: "I. The Promise and Peril of Historical Anchoring",
        paragraphs: [
          "Constitutional methodologies rooted in history and tradition promise a compelling judicial virtue: constraint. By tethering the scope of contested rights and governmental powers to settled historical practice rather than open-ended tiers of interest balancing, courts aim to curb subjective policy preferences.[1] Yet in practice, historical inquiry rarely delivers a self-executing verdict.",
          "The decisive variable is almost always the level of generality at which a court characterizes past regulation. Describe a nineteenth-century statute narrowly—say, as governing muzzle-loading firearms on public highways—and modern regulatory problems appear unprecedented. Describe that same statute at a higher level of principle—removing weapons from individuals found to pose a credible threat of physical violence—and clear continuity emerges.[2]",
        ],
        pullQuote:
          "Historical reasoning does not eliminate judicial discretion; it relocates discretion to the framing of the historical analogue.",
      },
      {
        id: "sec-2",
        heading: "II. 'How' and 'Why' as Doctrinal Guardrails",
        paragraphs: [
          "In United States v. Rahimi, the Court cautioned lower courts against demanding a 'historical twin' or 'dead ringer' before upholding contemporary legislation.[3] Instead, judges must examine whether a modern regulation is 'relevantly similar' to founding-era traditions in both how it burdens the right and why it imposes that burden.",
          "For students briefing constitutional cases, this two-axis inquiry—mechanism ('how') and justification ('why')—offers a structured analytical tool. Even when historical records remain sparse or contested between 1791 and 1868, focusing on structural principles prevents history from becoming a sterile antiquarian checklist.",
        ],
      },
    ],
    footnotes: [
      {
        id: 1,
        citation: "New York State Rifle & Pistol Ass'n v. Bruen, 597 U.S. 1, 24–30 (2022)",
        note: "Adopted a text-and-history framework rejecting means-end scrutiny in Second Amendment challenges.",
      },
      {
        id: 2,
        citation: "Lawrence Lessig, Fidelity in Translation, 71 Tex. L. Rev. 1165 (1993)",
        note: "Foundational account of translating constitutional presuppositions across changed social and technological contexts.",
      },
      {
        id: 3,
        citation: "United States v. Rahimi, 602 U.S. 680 (2024)",
        note: "Clarified that historical traditions establish principles rather than frozen regulatory templates.",
      },
    ],
  },
  {
    id: "algorithmic-assent-and-contract-formation",
    volume: "Vol. XIV",
    issue: "No. 3",
    publishedDate: "Autumn 2026",
    subject: "Contracts",
    column: "Law, Tech & Practice",
    series: "Law, Technology & Private Ordering",
    seriesOrder: 2,
    citation: "14 Juris Rev. 279 (2026)",
    title: "Algorithmic Assent and the Quiet Erosion of Mutual Manifestation",
    subtitle:
      "Browsewrap, dynamic pricing agents, and the objective theory of contract in automated commerce",
    author: "Prof. Claire Lin-Serrano",
    affiliation: "Fellow in Commercial Law & Private Ordering",
    readTimeMinutes: 11,
    featuredTier: "featured",
    image: contractsArticleUrl,
    imageCaption:
      "Fig. 3 — Bound civil law folios and brass dividers: classical bilateral assent contrasted with automated standard-form contracting.",
    abstract:
      "Classical contract doctrine presupposes an objective meeting of the minds through recognizable offer and acceptance. When software agents negotiate terms autonomously and consumers encounter hyperlinked notices on mobile screens, what remains of meaningful assent?",
    syllabusTakeaway:
      "Core Holding Focus: Apply Restatement (Second) of Contracts § 211 and modern inquiry-notice standards (conspicuousness, unambiguous manifestation of assent) to digital and agent-mediated bargains.",
    sections: [
      {
        id: "sec-1",
        heading: "I. Objective Assent and the Duty to Read",
        paragraphs: [
          "The common law of contracts has never required subjective inner harmony between promisor and promisee; under the objective theory articulated by Judge Learned Hand, outward manifestations govern.[1] Yet the objective rule assumed that parties could perceive the existence of an offer and choose whether to bind themselves. Digital interfaces strain that assumption to its breaking point.",
          "Courts distinguish sharply between 'clickwrap' agreements—requiring an affirmative click adjacent to clear terms—and 'browsewrap' or 'sign-in wrap' designs that bury arbitration or indemnity clauses behind low-contrast hyperlinks.[2] As the Restatement of Consumer Contracts emphasizes, notice is legally insufficient unless a reasonably prudent user would recognize that taking an action manifests contractual assent.",
        ],
        pullQuote:
          "Efficiency cannot dispense with notice; an invisible term is not an objective promise, however frictionless the interface.",
      },
      {
        id: "sec-2",
        heading: "II. Autonomous Agents and Apparent Authority",
        paragraphs: [
          "A second frontier emerges when procurement software or personal AI assistants execute transactions on a principal's behalf. Under agency law and electronic transactions statutes, an automated agent binds its user when programmed to operate within defined parameters.[3] However, when adaptive algorithms encounter unexpected counterparty terms—or engage in emergent price coordination—liability turns on whether risk allocation should follow strict principal attribution or a standard of foreseeable computational scope.",
        ],
      },
    ],
    footnotes: [
      {
        id: 1,
        citation: "Hotchkiss v. National City Bank of New York, 200 F. 287, 293 (S.D.N.Y. 1911)",
        note: "Classic statement that objective manifestations of intent bind even against undisclosed mental reservations.",
      },
      {
        id: 2,
        citation: "Berman v. Freedom Financial Network, LLC, 30 F.4th 849 (9th Cir. 2022)",
        note: "Set rigorous visual conspicuousness and explicit action requirements for online contract formation.",
      },
      {
        id: 3,
        citation: "Uniform Electronic Transactions Act (UETA) § 14",
        note: "Recognizes contract formation by interaction of electronic agents even without contemporaneous human review.",
      },
    ],
  },
  {
    id: "digital-mosaic-fourth-amendment",
    volume: "Vol. XIV",
    issue: "No. 3",
    publishedDate: "Autumn 2026",
    subject: "Criminal Procedure",
    column: "Law, Tech & Practice",
    series: "Law, Technology & Private Ordering",
    seriesOrder: 3,
    citation: "14 Juris Rev. 304 (2026)",
    title: "The Mosaic After Carpenter: Digital Aggregation and Public Exposure",
    subtitle:
      "Rethinking the third-party doctrine for continuous telemetry, geofences, and AI-indexed surveillance",
    author: "Julian K. Okafor, J.D., Ph.D.",
    affiliation: "Visiting Scholar in Criminal Justice",
    readTimeMinutes: 13,
    featuredTier: "featured",
    image: digitalArticleUrl,
    imageCaption:
      "Fig. 4 — Civic courthouse atrium, where traditional spatial boundaries of privacy meet continuous digital records.",
    abstract:
      "In Carpenter v. United States, the Supreme Court recognized that deeply revealing, retrospective location data held by third-party carriers still triggers Fourth Amendment protection. Lower courts now confront how far that logic extends to geofence warrants, pole cameras, and automated license-plate networks.",
    syllabusTakeaway:
      "Core Holding Focus: Reconcile Katz's reasonable expectation of privacy and the third-party doctrine (Smith/Miller) with Carpenter's multifactor inquiry: comprehensiveness, intimacy, low cost, and retroactivity.",
    sections: [
      {
        id: "sec-1",
        heading: "I. Why Scale Transforms Constitutional Category",
        paragraphs: [
          "Traditional Fourth Amendment doctrine treated public movement as fair game: what a person knowingly exposes to the public—even on a highway—is not a subject of Fourth Amendment protection.[1] Similarly, under the third-party doctrine, records voluntarily conveyed to banks or telephone companies lost constitutional privacy.[2]",
          "Carpenter v. United States disrupted that binary. Chief Justice Roberts explained that historical cell-site location information (CSLI) provides an 'all-encompassing record of the holder's whereabouts,' offering an intimate window into familial, political, and religious associations.[3] Crucially, carrying a smartphone is indispensable to modern participation in society, rendering 'voluntary exposure' a hollow fiction.",
        ],
        pullQuote:
          "Quantitative scale can produce a qualitative constitutional shift: tracking every step for months is not the equivalent of a single visual observation.",
      },
      {
        id: "sec-2",
        heading: "II. Geofence Warrants and Particularity",
        paragraphs: [
          "Geofence warrants invert traditional probable-cause practice. Instead of naming a suspect and seeking records tied to that individual, investigators ask a technology provider to search location logs for all devices inside a geographic polygon during a crime window.[4] Circuits have split on whether this dragnet first step constitutes a Fourth Amendment search—and if so, whether multistep narrowing protocols satisfy the Warrant Clause's particularity requirement.",
        ],
      },
    ],
    footnotes: [
      {
        id: 1,
        citation: "United States v. Knotts, 460 U.S. 276, 281–82 (1983)",
        note: "Held that tracking a radio beeper along public thoroughfares did not constitute a search, while reserving 'dragnet' surveillance.",
      },
      {
        id: 2,
        citation: "Smith v. Maryland, 442 U.S. 735 (1979); United States v. Miller, 425 U.S. 435 (1976)",
        note: "Foundational cases establishing the third-party assumption-of-risk doctrine.",
      },
      {
        id: 3,
        citation: "Carpenter v. United States, 585 U.S. 296, 311–16 (2018)",
        note: "Declined to extend Smith and Miller to seven days or more of historical CSLI.",
      },
      {
        id: 4,
        citation: "United States v. Smith, 110 F.4th 817 (5th Cir. 2024)",
        note: "Held that geofence warrants are unconstitutional general warrants lacking individualized probable cause.",
      },
    ],
  },
  {
    id: "hart-fuller-debate-algorithmic-rules",
    volume: "Vol. XIV",
    issue: "No. 2",
    publishedDate: "Spring 2026",
    subject: "Jurisprudence",
    column: "Casebook & Notes",
    series: "Law, Technology & Private Ordering",
    seriesOrder: 1,
    citation: "14 Juris Rev. 118 (2026)",
    title: "Hart, Fuller, and the Internal Morality of Automated Adjudication",
    subtitle:
      "Revisiting legal positivism and procedural fidelity when software administers public benefits",
    author: "Dr. Helena Lindqvist",
    affiliation: "Reader in Legal Philosophy",
    readTimeMinutes: 10,
    featuredTier: "archive",
    abstract:
      "When municipal and administrative agencies delegate eligibility determinations to opaque scoring models, Lon Fuller's eight canons of legality—publicity, clarity, non-contradiction, and congruence—acquire urgent practical force.",
    syllabusTakeaway:
      "Core Holding Focus: Contrast H.L.A. Hart's rule of recognition (pedigree of valid law) with Lon Fuller's inner morality of law (procedural intelligibility and congruity between stated rule and official action).",
    sections: [
      {
        id: "sec-1",
        heading: "I. No Vehicles in the Park, Coded in Python",
        paragraphs: [
          "In the celebrated 1958 exchange between H.L.A. Hart and Lon Fuller, both thinkers used a simple rule—'No vehicles in the park'—to illuminate the nature of legal interpretation.[1] Hart argued that every rule possesses a settled core of meaning surrounded by a penumbra of uncertainty, where judges exercise discretion without necessarily invoking morality. Fuller countered that even core cases depend on understanding the rule's shared human purpose.",
          "Translate that debate into contemporary automated adjudication. When an agency encodes statutory eligibility rules into deterministic software or probabilistic risk scores, the 'core' becomes rigidified in ways legislators never debated, while 'penumbral' edge cases vanish behind proprietary weights.[2]",
        ],
      },
      {
        id: "sec-2",
        heading: "II. Fuller's Eight Canons and Algorithmic Opacity",
        paragraphs: [
          "Fuller insisted that a system deserves the name 'law' only insofar as it respects eight procedural desiderata: generality, promulgation, prospectivity, clarity, non-contradiction, possibility of compliance, constancy, and congruence between declared rule and official administration.[3] An administrative black box that updates its weighting silently or refuses to disclose the factors denying housing or disability aid fails both promulgation and congruence—turning law from an intelligible guide for human agency into pure managerial command.",
        ],
      },
    ],
    footnotes: [
      {
        id: 1,
        citation: "H.L.A. Hart, Positivism and the Separation of Law and Morals, 71 Harv. L. Rev. 593 (1958)",
        note: "Defended the analytic separation between law as it is and law as it ought to be.",
      },
      {
        id: 2,
        citation: "Lon L. Fuller, Positivism and Fidelity to Law—A Reply to Professor Hart, 71 Harv. L. Rev. 630 (1958)",
        note: "Argued that fidelity to law requires purposive interpretation and adherence to procedural fairness.",
      },
      {
        id: 3,
        citation: "Lon L. Fuller, The Morality of Law 33–94 (rev. ed. 1969)",
        note: "Sets out the allegory of King Rex and the eight principles of the internal morality of law.",
      },
    ],
  },
  {
    id: "standing-and-informational-injury",
    volume: "Vol. XIV",
    issue: "No. 2",
    publishedDate: "Spring 2026",
    subject: "Constitutional Law",
    column: "Constitutional & Rights",
    series: "Public Law & Judicial Method",
    seriesOrder: 3,
    citation: "14 Juris Rev. 152 (2026)",
    title: "Concrete Harm After TransUnion: Statutory Rights and Article III Standing",
    subtitle:
      "Mapping historical common-law analogues for intangible and privacy-based injuries",
    author: "Prof. Samuel R. Alverez",
    affiliation: "Director, Federal Courts Clinic",
    readTimeMinutes: 9,
    featuredTier: "archive",
    abstract:
      "Even when Congress creates an explicit statutory cause of action and statutory damages, Article III requires plaintiffs to demonstrate a concrete injury bearing a close relationship to harms traditionally recognized at common law. This note guides students through post-TransUnion pleading strategy.",
    syllabusTakeaway:
      "Core Holding Focus: Apply Spokeo and TransUnion v. Ramirez: a bare procedural violation is insufficient; plaintiffs must plead concrete tangible harm or an intangible harm analogous to defamation, intrusion upon seclusion, or breach of confidence.",
    sections: [
      {
        id: "sec-1",
        heading: "I. Separation of Powers and the 'Close Relationship' Test",
        paragraphs: [
          "Under Lujan v. Defenders of Wildlife, a federal plaintiff must establish injury in fact, traceability, and redressability.[1] For decades, students assumed that when Congress enacted a consumer privacy or credit-reporting statute, violating that statutory right itself supplied the injury. Spokeo, Inc. v. Robins and TransUnion LLC v. Ramirez rejected that premise.[2]",
          "Justice Kavanaugh emphasized in TransUnion that 'Congress's creation of a statutory prohibition or obligation and a cause of action does not relieve courts of their responsibility to independently decide whether a plaintiff has suffered a concrete harm under Article III.' Inaccurate credit files kept in a company's internal database lacked concrete harm until disseminated to third parties—a distinction echoing the publication element of common-law defamation.[3]",
        ],
      },
      {
        id: "sec-2",
        heading: "II. Practical Checklist for Federal Courts Exams",
        paragraphs: [
          "When confronting a statutory standing problem, examine three questions in sequence: (1) Did the defendant disseminate or expose the information, analogous to public disclosure of private facts or defamation? (2) Did the plaintiff suffer a real-world downstream detriment—such as wasted time, lost credit, or emotional distress tied to an invasion of seclusion? (3) For prospective injunctive relief, is the risk of future harm 'certainly impending' rather than speculative?[4]",
        ],
      },
    ],
    footnotes: [
      {
        id: 1,
        citation: "Lujan v. Defenders of Wildlife, 504 U.S. 555, 560–61 (1992)",
        note: "Established the canonical three-part test for Article III constitutional standing.",
      },
      {
        id: 2,
        citation: "Spokeo, Inc. v. Robins, 578 U.S. 330 (2016)",
        note: "Distinguished 'particularized' injury from 'concrete' injury.",
      },
      {
        id: 3,
        citation: "TransUnion LLC v. Ramirez, 594 U.S. 413, 426–33 (2021)",
        note: "Held that 'no concrete harm, no standing' governs statutory damages claims in federal court.",
      },
      {
        id: 4,
        citation: "Clapper v. Amnesty International USA, 568 U.S. 398 (2013)",
        note: "Clarified that fear of speculative future injury does not confer standing for injunctive relief.",
      },
    ],
  },
];
