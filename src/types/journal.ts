export type LegalSubject =
  | "Constitutional Law"
  | "Legal Education"
  | "Tech & Privacy"
  | "Administrative Law"
  | "Contracts"
  | "Criminal Procedure"
  | "Jurisprudence"
  | "My Readings";

export type EditorialColumn =
  | "Guest Writers' Monday"
  | "Opinion Corner"
  | "Constitutional & Rights"
  | "Law, Tech & Practice"
  | "Casebook & Notes";

export interface ArticleFootnote {
  id: number;
  citation: string;
  note: string;
}

export interface ArticleSection {
  id: string;
  heading: string;
  paragraphs: string[];
  pullQuote?: string;
}

export interface ArticleMediaItem {
  url: string;
  caption?: string;
}

export interface JournalArticle {
  id: string;
  volume: string;
  issue: string;
  publishedDate: string;
  subject: LegalSubject;
  column?: EditorialColumn;
  citation: string;
  title: string;
  subtitle: string;
  author: string;
  affiliation: string;
  readTimeMinutes: number;
  featuredTier: "lead" | "featured" | "archive" | "custom";
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: ArticleMediaItem[];
  mediaVideos?: ArticleMediaItem[];
  sharedPlatforms?: string[];
  sourceUrl?: string;
  sourcePlatform?: string;
  abstract: string;
  syllabusTakeaway: string;
  sections: ArticleSection[];
  footnotes: ArticleFootnote[];
  isCustom?: boolean;
  isPublishedAppEssay?: boolean;
  authorUid?: string;
  approvedByName?: string;
  submittedByUid?: string;
  series?: string;
  seriesOrder?: number;
}

export interface MarginNote {
  id: string;
  articleId: string;
  excerpt: string;
  note: string;
  aiSummary?: string;
  createdAt: string;
}

export interface IRACBrief {
  issue: string;
  rule: string;
  application: string;
  conclusion: string;
  keyPrecedents: string[];
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ExplainResult {
  explanation: string;
  doctrinalSignificance: string;
  keyTerms: Array<{ term: string; definition: string }>;
}

export interface Flashcard {
  id: string;
  term: string;
  definition: string;
  example?: string;
  articleId?: string;
  articleTitle?: string;
  subject: string;
  timesReviewed: number;
  timesCorrect: number;
  mastered: boolean;
  createdAt: string;
  updatedAtMs?: number;
}

export interface LegalSummaryResult {
  plainSummary: string;
  keyPoints: string[];
  legalArguments: Array<{ sideOrTheme: string; argument: string }>;
  bottomLineTakeaway: string;
}

export interface DiscussionSettings {
  enterToSend: boolean;
  messageSoundEnabled: boolean;
  compactDensity: boolean;
  showInlineMediaPreviews: boolean;
  mutedRoomIds: string[];
  showOnlineStatus?: boolean;
  readReceiptsEnabled?: boolean;
  chatWallpaper?: "plain" | "subtle-grid";
  disappearingTimerByRoom?: Record<string, "off" | "24h" | "7d" | "90d">;
  mediaVisibility?: "all" | "compact";
  customNotificationTone?: "default" | "gavel" | "bell" | "subtle";
  editInfoAdminOnlyByRoom?: Record<string, boolean>;
  advancedPrivacyByRoom?: Record<string, boolean>;
}

export interface AiResearchSource {
  title: string;
  url: string;
}

export interface ChatImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface ChatDocAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  textContent?: string;
}

export interface AiGeneratedFile {
  id: string;
  name: string;
  title: string;
  summary?: string;
  format: string;
  mimeType: string;
  size: number;
  url: string;
  previewText?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: ChatImageAttachment[];
  sentDocs?: ChatDocAttachment[];
  attachmentNames?: string[];
  sources?: AiResearchSource[];
  generatedFiles?: AiGeneratedFile[];
  usedSearch?: boolean;
  usedDeepThink?: boolean;
  responseTimeMs?: number;
}

export type AiAssistantMode = "research" | "chat";

export type AiModelTier = "gemini-3.1-flash-lite" | "gemini-4-hydrogen";

export type AiChatbotRole = "research" | "chat" | "tutor" | "advocate";

export interface AiChatSession {
  id: string;
  title: string;
  mode: AiAssistantMode;
  modelTier?: AiModelTier;
  articleId?: string;
  articleTitle?: string;
  messages: ChatMessage[];
  createdAtLabel: string;
  updatedAtLabel: string;
  updatedAtMs: number;
}

export type DiscussionCategory =
  | "Constitutional & Rights"
  | "Nigerian Law & Bar"
  | "Case Law & Exam Prep"
  | "Legal Tech & AI"
  | "General Lounge";

export interface DiscussionPinnedMessage {
  id: string;
  senderName: string;
  preview: string;
  expiresAtMs?: number | null;
  durationLabel?: "24h" | "7d" | "30d" | "permanent";
}

export interface DiscussionReplyPreview {
  id: string;
  senderName: string;
  body: string;
  attachmentSummary?: string;
}

export interface DiscussionThread {
  id: string;
  title: string;
  body: string;
  category: DiscussionCategory;
  creatorUid: string;
  creatorName: string;
  creatorTrack: string;
  creatorCountry: string;
  replyCount: number;
  lastMessagePreview: string;
  pinnedMessage?: DiscussionPinnedMessage | null;
  adminsOnly?: boolean;
  editSettingsAdminsOnly?: boolean;
  createdAtLabel: string;
  updatedAtLabel: string;
  updatedAtMs: number;
}

export interface DiscussionAttachmentEssayMeta {
  articleId: string;
  title: string;
  author: string;
  subject: string;
  readTimeMinutes: number;
  abstract: string;
  quotedText?: string;
  citation?: string;
  column?: string;
}

export interface DiscussionAttachmentScheduledCallMeta {
  callId: string;
  title: string;
  description?: string;
  mode: "audio" | "video";
  startsAtMs: number;
  endsAtMs: number;
  dateLabel: string;
  timeRangeLabel: string;
  organizerUid: string;
  organizerName: string;
}

export interface DiscussionAttachmentPollMeta {
  id: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
  closesAtMs?: number | null;
  anonymous?: boolean;
}

export interface DiscussionAttachmentContactMeta {
  uid: string;
  displayName: string;
  track: string;
  country?: string;
  role?: string;
  username?: string;
  roleTag?: string;
  avatarUrl?: string;
}

export interface DiscussionAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind:
    | "image"
    | "video"
    | "audio"
    | "file"
    | "sticker"
    | "call"
    | "essay"
    | "quote"
    | "poll"
    | "contact";
  url: string;
  durationSec?: number;
  waveform?: number[];
  viewOnce?: boolean;
  essayMeta?: DiscussionAttachmentEssayMeta;
  scheduledCallMeta?: DiscussionAttachmentScheduledCallMeta;
  pollMeta?: DiscussionAttachmentPollMeta;
  contactMeta?: DiscussionAttachmentContactMeta;
}

export type EditorialReactionType = "applaud" | "insightful" | "debate";

export interface EssayReactionCounts {
  applaud: number;
  insightful: number;
  debate: number;
  myReaction: EditorialReactionType | null;
}

export type DiscussionReplyStance = "perspective" | "counterpoint" | "question";

export interface DiscussionMessage {
  id: string;
  discussionId: string;
  senderUid: string;
  senderName: string;
  senderTrack: string;
  senderCountry: string;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  edited?: boolean;
  editedAtLabel?: string;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
  hiddenForUids?: string[];
  readBy?: string[];
  reactions?: Record<string, string[]>;
  starredByUids?: string[];
  viewedOnceByUids?: string[];
  createdAtLabel: string;
  createdAtMs: number;
}

export interface MemberDirectoryEntry {
  uid: string;
  displayName: string;
  lawLevel: string;
  country: string;
  role: AccountRole;
  avatarUrl?: string;
  isOnline?: boolean;
  lastSeenAtMs?: number;
  updatedAtMs: number;
}

export interface AppUserDirectoryEntry {
  uid: string;
  displayName: string;
  email: string;
  lawLevel: string;
  country: string;
  role: AccountRole;
  avatarUrl?: string;
  isOnline?: boolean;
  lastSeenAtMs?: number;
  dailyGoalMinutes: number;
  totalStudySeconds: number;
  createdAtLabel: string;
  updatedAtMs: number;
}

export interface PrivateDiscussionParticipant {
  uid: string;
  displayName: string;
  track: string;
  country: string;
  avatarUrl?: string;
  isOnline?: boolean;
  lastSeenAtMs?: number;
}

export interface PrivateDiscussionThread {
  id: string;
  kind: "dm" | "group";
  title: string;
  description?: string;
  avatarUrl?: string;
  creatorUid: string;
  adminUids?: string[];
  adminsOnly?: boolean;
  editSettingsAdminsOnly?: boolean;
  participantUids: string[];
  participants: PrivateDiscussionParticipant[];
  replyCount: number;
  lastMessagePreview: string;
  pinnedMessage?: DiscussionPinnedMessage | null;
  createdAtLabel: string;
  updatedAtLabel: string;
  updatedAtMs: number;
}

export interface ChamberRoomThread {
  id: string;
  title: string;
  description: string;
  avatarUrl?: string;
  creatorUid: string;
  creatorName: string;
  adminUids?: string[];
  adminsOnly?: boolean;
  editSettingsAdminsOnly?: boolean;
  participantUids?: string[];
  participants?: PrivateDiscussionParticipant[];
  replyCount: number;
  lastMessagePreview: string;
  pinnedMessage?: DiscussionPinnedMessage | null;
  createdAtLabel: string;
  updatedAtLabel: string;
  updatedAtMs: number;
}

export interface ChamberDeskDiscussionPin {
  id: string;
  messageId: string;
  senderUid: string;
  senderName: string;
  senderTrack?: string;
  body: string;
  hasAttachment?: boolean;
  attachmentName?: string;
  createdAtMs: number;
  createdAtLabel: string;
  pinnedAtMs: number;
}

export interface ChamberDeskStudyNote {
  id: string;
  title: string;
  body: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChamberDeskArticleReference {
  id: string;
  articleId: string;
  title: string;
  citation: string;
  author: string;
  abstract: string;
  column?: string;
  savedAtMs: number;
}

export interface ChamberMemberDeskData {
  chamberId: string;
  pinnedDiscussions: ChamberDeskDiscussionPin[];
  notes: ChamberDeskStudyNote[];
  referencedArticles: ChamberDeskArticleReference[];
  updatedAtMs: number;
}

export interface ChamberUpdateItem {
  id: string;
  roomId: string;
  authorUid: string;
  authorName: string;
  authorTrack: string;
  text: string;
  articleId?: string;
  articleTitle?: string;
  expiresAtMs: number;
  createdAtLabel: string;
  createdAtMs: number;
}

export type NotificationCategory =
  | "study"
  | "directive"
  | "discussion"
  | "submission"
  | "sync";

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  createdAtMs: number;
  read: boolean;
  targetTab?: string;
  targetArticleId?: string;
  targetThreadId?: string;
}

export interface NotificationPrefs {
  desktopEnabled: boolean;
  studyRemindersEnabled: boolean;
  discussionAlertsEnabled: boolean;
  directiveAlertsEnabled: boolean;
  dailyReminderTime: string; // HH:mm
}

export type DashboardWidgetId =
  | "study-goal"
  | "quick-actions"
  | "peer-lounge"
  | "reading-focus";

export type ReaderTheme = "paper" | "white" | "dark";
export type ReaderFontSize = "sm" | "md" | "lg";

export interface ReaderPreferences {
  theme: ReaderTheme;
  fontSize: ReaderFontSize;
}

export type AccountRole = "reader" | "member" | "founder";

export interface StudentProfile {
  uid: string;
  displayName: string;
  email: string;
  lawLevel: string;
  country?: string;
  role: AccountRole;
  roleGrantId?: string;
  avatarUrl?: string;
  dailyGoalMinutes: number;
  blockedUids?: string[];
  isNewAccount?: boolean;
}

export interface RoleGrantEntry {
  id: string;
  email: string;
  role: "member" | "founder";
  label: string;
  addedByUid: string;
  addedByEmail: string;
  createdAtLabel: string;
  updatedAtMs: number;
}

export interface EssayHighlight {
  id: string;
  text: string;
  createdAtMs: number;
}

export interface FounderNotice {
  id: string;
  title: string;
  body: string;
  priority: "standard" | "urgent";
  image?: string;
  imageCaption?: string;
  authorUid: string;
  authorName: string;
  createdAtLabel: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface EssaySubmission {
  id: string;
  submitterUid: string;
  submitterName: string;
  submitterRole: AccountRole;
  orderedByFounder: string;
  status: "pending" | "approved" | "declined";
  title: string;
  subtitle: string;
  author: string;
  affiliation: string;
  citation: string;
  subject: Exclude<LegalSubject, "My Readings">;
  column: EditorialColumn;
  featuredTier: "lead" | "featured" | "archive";
  abstract: string;
  syllabusTakeaway: string;
  rawText: string;
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: ArticleMediaItem[];
  mediaVideos?: ArticleMediaItem[];
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNote?: string;
  publishedArticleId?: string;
  createdAtLabel: string;
  createdAtMs: number;
}

export type ReportReason =
  | "harassment"
  | "spam"
  | "hate_speech"
  | "impersonation"
  | "inappropriate_content"
  | "scam_fraud"
  | "other";

export interface UserReportEntry {
  id: string;
  targetUid: string;
  targetName: string;
  reporterUid: string;
  reporterName: string;
  reason: ReportReason;
  details: string;
  contextRoomId?: string;
  contextMessageId?: string;
  reportedAtMs: number;
  createdAtLabel: string;
}

export interface UserModerationStatus {
  uid: string;
  weeklyReportTimestamps: number[];
  weeklyReportCount: number;
  suspendedUntilMs: number;
  suspensionCount: number;
  lastReportReason: string;
  lastReportedAtMs: number;
  appealNote?: string;
  appealSubmittedAtMs?: number;
}

