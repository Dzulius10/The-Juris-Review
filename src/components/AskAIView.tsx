import {
  ClipboardEvent,
  DragEvent,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  AudioLines,
  BookOpen,
  Brain,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Menu,
  PanelLeft,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  AiAssistantMode,
  AiChatbotRole,
  AiChatSession,
  AiGeneratedFile,
  AiModelTier,
  AiResearchSource,
  ChatDocAttachment,
  ChatImageAttachment,
  ChatMessage,
  Flashcard,
  JournalArticle,
} from "../types/journal";
import { LiveVoicePanel } from "./LiveVoicePanel";
import { SummarizerModal } from "./SummarizerModal";
import { ConfirmDeletionDialog } from "./ConfirmDeletionDialog";
import { flattenArticleText } from "../utils/articleText";
import { fetchWithNetworkRetry, formatClientAiError } from "../utils/aiFetch";
import { downloadAttachment, downloadTextAsFile } from "../utils/downloadFile";
import {
  extractBase64FromDataUrl,
  prepareImageAttachments,
} from "../utils/imageUpload";

interface AskAIViewProps {
  articles: JournalArticle[];
  sessions: AiChatSession[];
  activeSessionId: string | null;
  isSignedIn: boolean;
  userName?: string;
  onSelectSession: (id: string | null) => void;
  onUpsertSession: (session: AiChatSession) => void;
  onDeleteSession: (id: string) => void;
  onSaveFlashcard?: (card: Flashcard) => void;
  onOpenAuth: (mode: "login" | "signup") => void;
  onBack: () => void;
  onOpenArticle: (articleId: string) => void;
}

type AiOutputKind = "text" | "file";
type AiFileFormat = "auto" | "pdf" | "doc" | "md" | "csv" | "txt" | "html" | "json";

interface PendingDocAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: "pdf" | "audio" | "text";
  dataUrl?: string;
  textContent?: string;
  size: number;
}

function makeChatTitle(firstQuestion: string): string {
  const clean = firstQuestion.trim().replace(/\s+/g, " ");
  if (clean.length <= 48) return clean;
  return `${clean.slice(0, 45).trim()}...`;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error(`Unable to read ${file.name}.`));
    };
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function inferRequestedOutputKind(
  prompt: string,
  hasAttachments: boolean
): AiOutputKind {
  if (hasAttachments) return "text";
  const text = prompt.trim();
  if (!text) return "text";

  if (
    /\b(generate|create|make|export|build|draft|write|produce)\b[\w\s,'"-]{0,40}\b(downloadable\s+)?(pdf|word\s+doc|docx|\.doc|csv|spreadsheet|markdown|\.md|html\s+file|json\s+file|txt\s+file|document\s+file|file\s+for\s+download)\b/i.test(
      text
    ) ||
    /\bexport\s+(this|it|notes|brief|summary|table)\s+(as|to)\s+(a\s+)?(pdf|doc|docx|csv|md|markdown|html|json|txt)\b/i.test(
      text
    )
  ) {
    return "file";
  }

  return "text";
}

export function AskAIView({
  articles,
  sessions,
  activeSessionId,
  isSignedIn,
  userName,
  onSelectSession,
  onUpsertSession,
  onDeleteSession,
  onSaveFlashcard,
  onOpenAuth,
  onBack,
  onOpenArticle,
}: AskAIViewProps) {
  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  // Navigation & overlay state
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [summarizerOpen, setSummarizerOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [plusSheetOpen, setPlusSheetOpen] = useState(false);
  const [contextPickerOpen, setContextPickerOpen] = useState(false);
  const [pendingDeleteSession, setPendingDeleteSession] = useState<AiChatSession | null>(null);

  // Gemini capabilities & model settings
  const [modelTier, setModelTier] = useState<AiModelTier>("gemini-4-hydrogen");
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [deepThink, setDeepThink] = useState(false);
  const [conciseAnswers, setConciseAnswers] = useState(true);
  const [chatbotRole, setChatbotRole] = useState<AiChatbotRole>("research");
  const [outputKind, setOutputKind] = useState<AiOutputKind>("text");
  const [fileFormat, setFileFormat] = useState<AiFileFormat>("auto");

  // Active conversation & composer
  const [contextId, setContextId] = useState<string>("none");
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [pendingMedia, setPendingMedia] = useState<ChatImageAttachment[]>([]);
  const [pendingDocs, setPendingDocs] = useState<PendingDocAttachment[]>([]);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);

  // Streaming & actions
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState("Thinking...");
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);

  const firstName = useMemo(() => {
    const raw = (userName || "").trim();
    if (!raw) return "Counsel";
    return raw.split(/\s+/)[0] || "Counsel";
  }, [userName]);

  // Auto-grow composer textarea smoothly (compact bounds)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(96, Math.max(32, el.scrollHeight))}px`;
  }, [question]);

  useEffect(() => {
    if (activeSession) {
      setLocalMessages(activeSession.messages);
      if (activeSession.modelTier) setModelTier(activeSession.modelTier);
      setContextId(activeSession.articleId ?? "none");
    } else {
      setLocalMessages([]);
    }
    setError(null);
    setLastFailedPrompt(null);
  }, [activeSession]);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [localMessages.length, loading]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const selectedArticle = useMemo(
    () => articles.find((a) => a.id === contextId) ?? null,
    [articles, contextId]
  );

  const filteredSessions = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.articleTitle ?? "").toLowerCase().includes(q)
    );
  }, [sessions, chatSearch]);

  const handleToggleSpeak = (msg: ChatMessage) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = msg.content.replace(/[#*`>_]/g, " ").trim();
    if (!cleanText) return;
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleDownloadGeneratedFile = async (file: AiGeneratedFile) => {
    if (downloadingId === file.id) return;
    setDownloadingId(file.id);
    setError(null);
    try {
      await downloadAttachment(file.url, file.name);
    } catch (err) {
      if (file.previewText) {
        downloadTextAsFile(
          file.previewText,
          file.name.replace(/\.[^.]+$/, "") + ".txt"
        );
      } else {
        setError(
          err instanceof Error ? err.message : `Unable to download ${file.name}.`
        );
      }
    } finally {
      setDownloadingId((prev) => (prev === file.id ? null : prev));
    }
  };

  const handleDownloadBinary = async (
    id: string,
    url: string,
    name: string,
    textFallback?: string
  ) => {
    if (downloadingId === id) return;
    setDownloadingId(id);
    setError(null);
    try {
      if (url) {
        await downloadAttachment(url, name);
      } else if (typeof textFallback === "string") {
        downloadTextAsFile(textFallback, name);
      } else {
        throw new Error(`No downloadable data for ${name}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to download ${name}.`);
    } finally {
      setDownloadingId((prev) => (prev === id ? null : prev));
    }
  };

  const handleStartNewChat = () => {
    if (loading) return;
    onSelectSession(null);
    setLocalMessages([]);
    setQuestion("");
    setPendingMedia([]);
    setPendingDocs([]);
    setAttachmentNotice(null);
    setError(null);
    setLastFailedPrompt(null);
    setLiveVoiceOpen(false);
    setPlusSheetOpen(false);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const handleFilesSelected = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setAttachmentNotice(null);
    const list = Array.from(files);

    const mediaFiles: File[] = [];
    const docFiles: File[] = [];
    for (const f of list) {
      const lower = f.name.toLowerCase();
      if (
        f.type.startsWith("image/") ||
        f.type.startsWith("video/") ||
        /\.(png|jpe?g|webp|gif|bmp|heic|heif|mp4|webm|mov|m4v|ogv)$/i.test(lower)
      ) {
        mediaFiles.push(f);
      } else {
        docFiles.push(f);
      }
    }

    const notices: string[] = [];

    if (mediaFiles.length > 0) {
      const { attachments, warning } = await prepareImageAttachments(
        mediaFiles,
        pendingMedia.length,
        4
      );
      if (attachments.length > 0) {
        setPendingMedia((prev) => [...prev, ...attachments].slice(0, 4));
      }
      if (warning) notices.push(warning);
    }

    if (docFiles.length > 0) {
      const nextDocs: PendingDocAttachment[] = [];
      for (const f of docFiles) {
        if (pendingDocs.length + nextDocs.length >= 4) {
          notices.push("Maximum 4 document/audio attachments per prompt.");
          break;
        }
        const lower = f.name.toLowerCase();
        const isPdf = f.type === "application/pdf" || lower.endsWith(".pdf");
        const isAudio =
          f.type.startsWith("audio/") ||
          /\.(mp3|wav|ogg|oga|m4a|aac|weba)$/i.test(lower);
        const isText =
          f.type.startsWith("text/") ||
          /\.(txt|md|markdown|csv|json|html|htm|xml|ts|tsx|js|jsx|py|java|sql|css|yml|yaml|log)$/i.test(
            lower
          );

        if (isPdf || isAudio) {
          if (f.size > 11 * 1024 * 1024) {
            notices.push(`${f.name} exceeds 11 MB limit for AI upload.`);
            continue;
          }
          try {
            const dataUrl = await readFileAsDataUrl(f);
            nextDocs.push({
              id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: f.name,
              mimeType: f.type || (isPdf ? "application/pdf" : "audio/mpeg"),
              kind: isPdf ? "pdf" : "audio",
              dataUrl,
              size: f.size,
            });
          } catch {
            notices.push(`Could not read ${f.name}.`);
          }
        } else if (isText) {
          try {
            const text = await f.text();
            nextDocs.push({
              id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: f.name,
              mimeType: f.type || "text/plain",
              kind: "text",
              textContent: text.slice(0, 40000),
              size: f.size,
            });
          } catch {
            notices.push(`Could not read ${f.name}.`);
          }
        } else {
          notices.push(
            `Unsupported format "${f.name}". Try images, videos, PDFs, audio, or text/code files.`
          );
        }
      }
      if (nextDocs.length > 0) {
        setPendingDocs((prev) => [...prev, ...nextDocs].slice(0, 4));
      }
    }

    if (notices.length > 0) {
      setAttachmentNotice(notices.join(" "));
    }
  };

  const handlePasteMedia = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const files = items
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (files.length > 0) {
      e.preventDefault();
      await handleFilesSelected(files);
    }
  };

  const handleDropMedia = async (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDraggingMedia(false);
    if (e.dataTransfer?.files?.length) {
      await handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const submitPrompt = async (
    rawPrompt: string,
    overrides?: {
      outputKind?: AiOutputKind;
      useSearch?: boolean;
      deepThink?: boolean;
    }
  ) => {
    const trimmed = rawPrompt.trim();
    const hasMediaOrDocs = pendingMedia.length > 0 || pendingDocs.length > 0;
    if ((!trimmed && !hasMediaOrDocs) || loading) return;

    setPlusSheetOpen(false);
    setModelMenuOpen(false);

    const effectiveOutputKind: AiOutputKind =
      overrides?.outputKind ??
      (outputKind !== "text"
        ? outputKind
        : inferRequestedOutputKind(trimmed, hasMediaOrDocs));
    const activeSearch = overrides?.useSearch ?? useWebSearch;
    const activeDeepThink = overrides?.deepThink ?? deepThink;
    const aiMode: AiAssistantMode = activeSearch ? "research" : "chat";

    const imagesToSend = [...pendingMedia];
    const docsToSend = [...pendingDocs];
    const displayAttachmentNames = [
      ...imagesToSend.map((m) => m.name),
      ...docsToSend.map((d) => d.name),
    ];

    const displayPrompt =
      trimmed ||
      `Analyze attached file${displayAttachmentNames.length > 1 ? "s" : ""}: ${displayAttachmentNames.join(", ")}`;

    const sessionDocs: ChatDocAttachment[] = docsToSend.map((d) => ({
      id: d.id,
      name: d.name,
      mimeType: d.mimeType,
      size: d.size,
      ...(d.dataUrl ? { dataUrl: d.dataUrl } : {}),
      ...(d.textContent ? { textContent: d.textContent } : {}),
    }));

    const userTurn: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: displayPrompt,
      ...(imagesToSend.length > 0 ? { images: imagesToSend } : {}),
      ...(sessionDocs.length > 0 ? { sentDocs: sessionDocs } : {}),
      ...(displayAttachmentNames.length > 0
        ? { attachmentNames: displayAttachmentNames }
        : {}),
    };

    const priorHistory = localMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const sessionId = activeSession?.id ?? `chat-${Date.now()}`;
    const createdAtLabel =
      activeSession?.createdAtLabel ??
      new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });

    const saveSession = (nextMessages: ChatMessage[], firstPrompt: string) => {
      const sanitizedMessages = nextMessages.map((m) => {
        const names = [
          ...(m.attachmentNames ?? []),
          ...(m.images?.map((i) => i.name) ?? []),
          ...(m.sentDocs?.map((d) => d.name) ?? []),
        ];
        const uniqueNames = Array.from(new Set(names));
        return {
          ...m,
          ...(uniqueNames.length > 0 ? { attachmentNames: uniqueNames } : {}),
          images: undefined,
          sentDocs: undefined,
        };
      });
      const session: AiChatSession = {
        id: sessionId,
        title: activeSession?.title ?? makeChatTitle(firstPrompt),
        mode: aiMode,
        modelTier: activeDeepThink ? "gemini-4-hydrogen" : modelTier,
        ...(selectedArticle
          ? { articleId: selectedArticle.id, articleTitle: selectedArticle.title }
          : {}),
        messages: sanitizedMessages,
        createdAtLabel,
        updatedAtLabel: "Just now",
        updatedAtMs: Date.now(),
      };
      onUpsertSession(session);
      onSelectSession(sessionId);
    };

    const updatedWithUser = [...localMessages, userTurn];
    setLocalMessages(updatedWithUser);
    setQuestion("");
    setPendingMedia([]);
    setPendingDocs([]);
    setAttachmentNotice(null);
    setError(null);
    setLastFailedPrompt(null);
    setLoading(true);
    setLoadingStatus(
      effectiveOutputKind === "file"
        ? "Building downloadable file..."
        : activeSearch
          ? "Searching & answering..."
          : activeDeepThink
            ? "Deep Think reasoning..."
            : "Thinking..."
    );

    const requestStartMs = Date.now();
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      // 1) File / Canvas generation
      if (effectiveOutputKind === "file") {
        const res = await fetchWithNetworkRetry("/api/ai/generate-file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify({
            prompt: displayPrompt,
            format: fileFormat,
            history: priorHistory.slice(-10),
            articleContext: selectedArticle
              ? {
                  title: selectedArticle.title,
                  citation: selectedArticle.citation,
                  text: flattenArticleText(selectedArticle),
                }
              : null,
          }),
        });
        const data = (await res.json()) as AiGeneratedFile & { error?: string };
        if (!res.ok || !data.url) {
          throw new Error(data.error || "Unable to generate downloadable file.");
        }
        const elapsedMs = Date.now() - requestStartMs;
        const assistantMsg: ChatMessage = {
          id: `asst-${Date.now()}`,
          role: "assistant",
          content: `**${data.title}** (\`${data.name}\` · ${formatBytes(data.size)})\n\n${data.summary || "Your downloadable Canvas file is ready."}`,
          generatedFiles: [data],
          responseTimeMs: elapsedMs,
        };
        const finalMessages = [...updatedWithUser, assistantMsg];
        setLocalMessages(finalMessages);
        saveSession(finalMessages, displayPrompt);
        return;
      }

      // 3) Multimodal Gemini Chat + Search + Deep Think + PDF/Doc/Audio/Video
      const inlineParts = [
        ...imagesToSend
          .map((m) => extractBase64FromDataUrl(m.dataUrl))
          .filter((x): x is { mimeType: string; data: string } => Boolean(x)),
        ...docsToSend
          .filter((d) => (d.kind === "pdf" || d.kind === "audio") && d.dataUrl)
          .map((d) => extractBase64FromDataUrl(d.dataUrl!))
          .filter((x): x is { mimeType: string; data: string } => Boolean(x)),
      ];

      const documentTexts = docsToSend
        .filter((d) => d.kind === "text" && d.textContent)
        .map((d) => ({ name: d.name, text: d.textContent! }));

      const assistantId = `asst-${Date.now()}`;
      setLocalMessages([
        ...updatedWithUser,
        { id: assistantId, role: "assistant", content: "" },
      ]);

      const response = await fetchWithNetworkRetry("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          message: trimmed || displayPrompt,
          history: priorHistory,
          researchMode: aiMode,
          modelTier,
          chatbotRole,
          concise: conciseAnswers,
          useWebSearch: activeSearch,
          deepThink: activeDeepThink,
          images: inlineParts.length > 0 ? inlineParts : undefined,
          documentTexts: documentTexts.length > 0 ? documentTexts : undefined,
          articleContext: selectedArticle
            ? {
                title: selectedArticle.title,
                citation: selectedArticle.citation,
                text: flattenArticleText(selectedArticle),
              }
            : null,
        }),
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errPayload.error || `Request failed (${response.status})`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Streaming response unavailable.");
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";
      let collectedSources: AiResearchSource[] = [];
      let metaUsedSearch = activeSearch;
      let metaUsedDeepThink = activeDeepThink;

      const processEventChunk = (ev: string) => {
        const line = ev
          .split("\n")
          .find((l) => l.startsWith("data: "))
          ?.slice(6);
        if (!line) return;

        let payload: {
          text?: string;
          sources?: AiResearchSource[];
          done?: boolean;
          usedSearch?: boolean;
          usedDeepThink?: boolean;
          error?: string;
        };
        try {
          payload = JSON.parse(line);
        } catch {
          return;
        }

        if (payload.error) {
          throw new Error(payload.error);
        }
        if (payload.text) {
          accumulated += payload.text;
          setLocalMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: accumulated } : m
            )
          );
        }
        if (Array.isArray(payload.sources)) {
          collectedSources = payload.sources;
        }
        if (typeof payload.usedSearch === "boolean") {
          metaUsedSearch = payload.usedSearch;
        }
        if (typeof payload.usedDeepThink === "boolean") {
          metaUsedDeepThink = payload.usedDeepThink;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const ev of events) {
          processEventChunk(ev);
        }
      }

      if (buffer.trim()) {
        for (const ev of buffer.split("\n\n")) {
          processEventChunk(ev);
        }
      }

      if (!accumulated.trim()) {
        throw new Error(
          "Gemini did not return an answer for that request. Tap Retry."
        );
      }

      const elapsedMs = Date.now() - requestStartMs;
      const finalAssistant: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: accumulated.trim(),
        ...(collectedSources.length > 0 ? { sources: collectedSources } : {}),
        usedSearch: metaUsedSearch,
        usedDeepThink: metaUsedDeepThink,
        responseTimeMs: elapsedMs,
      };
      const finalMessages = [...updatedWithUser, finalAssistant];
      setLocalMessages(finalMessages);
      saveSession(finalMessages, displayPrompt);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setLocalMessages((prev) =>
          prev.filter((m) => !(m.role === "assistant" && !m.content.trim()))
        );
      } else {
        setError(formatClientAiError(err, "Unable to complete request. Tap Retry."));
        setLastFailedPrompt(displayPrompt);
        setLocalMessages(updatedWithUser);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitPrompt(question);
  };

  const modelBadgeLabel = deepThink
    ? "Deep Think"
    : modelTier === "gemini-4-hydrogen"
      ? "Hydrogen"
      : "Flash";

  const hasPromptInput =
    Boolean(question.trim()) ||
    pendingMedia.length > 0 ||
    pendingDocs.length > 0;

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-4rem)] bg-black text-white flex overflow-hidden relative">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/70 z-30 lg:hidden"
        />
      )}

      {/* Compact Left Collapsible History Grid Drawer */}
      <aside
        className={`${
          sidebarOpen
            ? "translate-x-0 w-72 sm:w-80 border-r border-neutral-800"
            : "-translate-x-full w-0 lg:w-0 border-r-0"
        } fixed lg:static inset-y-0 left-0 z-40 bg-neutral-950 flex flex-col transition-all duration-200 overflow-hidden shrink-0`}
      >
        <div className="px-2.5 py-2 border-b border-neutral-800 flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search saved chats"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-full bg-black border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-600"
            />
          </div>
          <button
            type="button"
            onClick={handleStartNewChat}
            aria-label="New chat"
            title="New chat"
            className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-white hover:text-black border border-neutral-700 text-white inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <SquarePen className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            title="Close history"
            className="w-8 h-8 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-900 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
          <div className="px-1 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-neutral-500">
            <span>Recent</span>
            <span className="tabular-nums">{sessions.length}</span>
          </div>
          {filteredSessions.length === 0 ? (
            <p className="px-2 py-3 text-xs text-neutral-500 leading-relaxed">
              {sessions.length === 0
                ? "Conversations save here automatically."
                : "No chats match your search."}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 content-start">
              {filteredSessions.map((session) => {
                const isSelected = session.id === activeSessionId;
                return (
                  <div
                    key={session.id}
                    className={`group relative rounded-xl border p-2 min-h-[54px] flex flex-col justify-between gap-1 transition-colors ${
                      isSelected
                        ? "bg-white text-black border-white font-semibold"
                        : "bg-neutral-900/60 border-neutral-800/80 text-neutral-200 hover:border-neutral-600 hover:bg-neutral-900"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        if (typeof window !== "undefined" && window.innerWidth < 1024) {
                          setSidebarOpen(false);
                        }
                      }}
                      className="text-left pr-4 cursor-pointer min-w-0"
                    >
                      <p className="text-[11px] leading-tight line-clamp-2 break-words">
                        {session.title}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteSession(session)}
                      aria-label={`Delete chat ${session.title}`}
                      title="Delete chat"
                      className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full inline-flex items-center justify-center opacity-60 hover:opacity-100 cursor-pointer ${
                        isSelected
                          ? "text-black hover:bg-black/10"
                          : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <p
                      className={`text-[9.5px] font-mono truncate ${
                        isSelected ? "text-neutral-600" : "text-neutral-500"
                      }`}
                    >
                      {session.updatedAtLabel}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-2.5 py-2 border-t border-neutral-800 space-y-1.5 bg-black/50">
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <select
              value={contextId}
              onChange={(e) => setContextId(e.target.value)}
              aria-label="Reading context article"
              className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white focus:outline-none focus:border-white"
            >
              <option value="none">General · Legal &amp; Everyday AI</option>
              {articles.map((art) => (
                <option key={art.id} value={art.id}>
                  {art.title}
                </option>
              ))}
            </select>
            {selectedArticle && (
              <button
                type="button"
                onClick={() => onOpenArticle(selectedArticle.id)}
                aria-label="Open attached reading"
                title="Open attached reading"
                className="w-7 h-7 rounded-lg border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white hover:border-white inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="w-full py-1 rounded-full border border-neutral-700 text-[10.5px] font-medium text-neutral-200 hover:border-white cursor-pointer"
            >
              Sign in to sync chats
            </button>
          )}
        </div>
      </aside>

      {/* Main Clean Gemini Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-black relative">
        {/* Compact Slim Header (Maximized Chat Canvas) */}
        <header className="px-2.5 sm:px-4 h-11 border-b border-neutral-900 flex items-center justify-between gap-2 shrink-0 bg-black/95 z-20">
          <div className="flex items-center gap-1 min-w-0 relative">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              title="Back"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-300 hover:text-white hover:bg-neutral-900 cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((p) => !p)}
              aria-label={sidebarOpen ? "Close history drawer" : "Open history drawer"}
              title={sidebarOpen ? "Close history" : "Chat history"}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-300 hover:text-white hover:bg-neutral-900 cursor-pointer shrink-0 transition-colors"
            >
              {sidebarOpen ? (
                <PanelLeft className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setModelMenuOpen((p) => !p)}
              aria-expanded={modelMenuOpen}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-neutral-900 text-left cursor-pointer transition-colors"
            >
              <span className="text-sm sm:text-[15px] font-medium text-white tracking-tight">
                Gemini
              </span>
              <span className="text-xs sm:text-sm text-neutral-400 font-normal">
                {modelBadgeLabel}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            </button>

            {/* Compact Model & Style Dropdown Menu */}
            {modelMenuOpen && (
              <>
                <div
                  onClick={() => setModelMenuOpen(false)}
                  className="fixed inset-0 z-30"
                />
                <div className="absolute left-0 top-10 z-40 w-72 rounded-2xl border border-neutral-800 bg-neutral-950 shadow-2xl p-2 space-y-1">
                  <p className="px-3 pt-1 pb-0.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                    Model &amp; Reasoning
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModelTier("gemini-3.1-flash-lite");
                      setDeepThink(false);
                      setModelMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                      modelTier === "gemini-3.1-flash-lite" && !deepThink
                        ? "bg-white text-black font-semibold"
                        : "text-neutral-200 hover:bg-neutral-900"
                    }`}
                  >
                    <div>
                      <p>Flash · Fast</p>
                      <p
                        className={`text-[11px] ${
                          modelTier === "gemini-3.1-flash-lite" && !deepThink
                            ? "text-neutral-600"
                            : "text-neutral-400"
                        }`}
                      >
                        Instant everyday &amp; legal help
                      </p>
                    </div>
                    {modelTier === "gemini-3.1-flash-lite" && !deepThink && (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModelTier("gemini-4-hydrogen");
                      setDeepThink(false);
                      setModelMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                      modelTier === "gemini-4-hydrogen" && !deepThink
                        ? "bg-white text-black font-semibold"
                        : "text-neutral-200 hover:bg-neutral-900"
                    }`}
                  >
                    <div>
                      <p>Hydrogen</p>
                      <p
                        className={`text-[11px] ${
                          modelTier === "gemini-4-hydrogen" && !deepThink
                            ? "text-neutral-600"
                            : "text-neutral-400"
                        }`}
                      >
                        Stronger legal &amp; general reasoning
                      </p>
                    </div>
                    {modelTier === "gemini-4-hydrogen" && !deepThink && (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDeepThink((v) => !v);
                      setModelMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                      deepThink
                        ? "bg-white text-black font-semibold"
                        : "text-neutral-200 hover:bg-neutral-900"
                    }`}
                  >
                    <div>
                      <p>Deep Think</p>
                      <p
                        className={`text-[11px] ${
                          deepThink ? "text-neutral-600" : "text-neutral-400"
                        }`}
                      >
                        Step-by-step reasoning &amp; analysis
                      </p>
                    </div>
                    {deepThink && <Check className="w-4 h-4 shrink-0" />}
                  </button>

                  <div className="border-t border-neutral-800 my-1 pt-1.5 px-2 space-y-1.5">
                    <p className="px-1 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                      Assistant Persona
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: "research", label: "Standard" },
                          { id: "tutor", label: "Socratic Tutor" },
                          { id: "advocate", label: "Counsel" },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setChatbotRole(p.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer ${
                            chatbotRole === p.id
                              ? "bg-white text-black font-semibold"
                              : "bg-neutral-900 text-neutral-300 hover:text-white"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setConciseAnswers((v) => !v)}
                      className="w-full px-2 py-1.5 rounded-lg text-[11px] text-neutral-300 hover:bg-neutral-900 flex items-center justify-between cursor-pointer"
                    >
                      <span>Concise answers</span>
                      <span className="font-mono text-white">
                        {conciseAnswers ? "ON" : "OFF"}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {liveVoiceOpen ? (
              <button
                type="button"
                onClick={() => setLiveVoiceOpen(false)}
                aria-label="End Gemini Live"
                title="End Gemini Live"
                className="w-8 h-8 rounded-full bg-white text-black hover:opacity-85 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartNewChat}
                title="New chat"
                aria-label="New chat"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-200 hover:text-white hover:bg-neutral-900 cursor-pointer transition-colors"
              >
                <SquarePen className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onBack}
              aria-label="Exit Ask AI"
              title="Back to Journal"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Compact Inline Reading Picker Bar */}
        {contextPickerOpen && !liveVoiceOpen && (
          <div className="px-3 sm:px-4 py-1.5 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between gap-2 text-xs z-20">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <BookOpen className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <select
                value={contextId}
                onChange={(e) => setContextId(e.target.value)}
                aria-label="Select journal reading context"
                className="flex-1 max-w-md px-2.5 py-1 rounded-lg bg-black border border-neutral-800 text-xs text-white focus:outline-none focus:border-white"
              >
                <option value="none">No reading attached (General mode)</option>
                {articles.map((art) => (
                  <option key={art.id} value={art.id}>
                    {art.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setContextPickerOpen(false)}
              aria-label="Done selecting reading"
              title="Done"
              className="w-7 h-7 rounded-full bg-white text-black inline-flex items-center justify-center cursor-pointer shrink-0 hover:opacity-85"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Live Voice OR Clean Maximized Gemini Conversation Canvas */}
        {liveVoiceOpen ? (
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="max-w-3xl mx-auto">
              <LiveVoicePanel />
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-2.5 sm:px-5 lg:px-8 flex flex-col">
              <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col">
                {localMessages.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2">
                    <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center mb-3.5 shadow-lg">
                      <Sparkles className="w-5 h-5 text-white" />
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                      What&apos;s next, {firstName}?
                    </h1>
                    <p className="mt-2 text-xs sm:text-sm text-neutral-400 max-w-md leading-relaxed">
                      Ask anything, or tap <span className="text-white font-semibold">+</span> to analyze photos, PDFs &amp; audio, export Canvas files, search the web, or open Gemini Live.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5 py-2.5">
                    {localMessages.map((msg) => {
                      const isUser = msg.role === "user";
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                        >
                          {isUser ? (
                            <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-sm bg-neutral-900 border border-neutral-800 px-3.5 py-2 space-y-1.5">
                              {msg.images && msg.images.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {msg.images.map((media) => (
                                    <div key={media.id} className="relative group/att">
                                      {media.mimeType.startsWith("video/") ? (
                                        <video
                                          src={media.dataUrl}
                                          controls
                                          playsInline
                                          className="max-h-44 rounded-xl border border-neutral-700 bg-black"
                                        />
                                      ) : (
                                        <img
                                          src={media.dataUrl}
                                          alt={media.name}
                                          className="max-h-44 rounded-xl border border-neutral-700 object-cover"
                                        />
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDownloadBinary(
                                            media.id,
                                            media.dataUrl,
                                            media.name
                                          )
                                        }
                                        disabled={downloadingId === media.id}
                                        aria-label={`Download ${media.name}`}
                                        title={`Download ${media.name}`}
                                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/80 border border-white/25 text-white hover:bg-white hover:text-black inline-flex items-center justify-center cursor-pointer transition-colors"
                                      >
                                        {downloadingId === media.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Download className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {msg.sentDocs && msg.sentDocs.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.sentDocs.map((doc) => (
                                    <button
                                      key={doc.id}
                                      type="button"
                                      onClick={() =>
                                        void handleDownloadBinary(
                                          doc.id,
                                          doc.dataUrl || "",
                                          doc.name,
                                          doc.textContent
                                        )
                                      }
                                      disabled={downloadingId === doc.id}
                                      aria-label={`Download ${doc.name}`}
                                      title={`Download ${doc.name}`}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black border border-neutral-700 hover:border-white text-[11px] font-mono text-neutral-200 cursor-pointer transition-colors"
                                    >
                                      <FileText className="w-3 h-3 shrink-0" />
                                      <span className="truncate max-w-[150px]">{doc.name}</span>
                                      {downloadingId === doc.id ? (
                                        <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3 shrink-0 text-neutral-400" />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                msg.attachmentNames &&
                                msg.attachmentNames.length > 0 &&
                                !msg.images?.length && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {msg.attachmentNames.map((n, i) => (
                                      <span
                                        key={`${msg.id}-att-${i}`}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black border border-neutral-700 text-[10.5px] font-mono text-neutral-300"
                                      >
                                        <Paperclip className="w-3 h-3" />
                                        <span className="truncate max-w-[150px]">{n}</span>
                                      </span>
                                    ))}
                                  </div>
                                )
                              )}
                              <p className="text-[14px] sm:text-[15px] text-white whitespace-pre-wrap leading-relaxed break-words">
                                {msg.content}
                              </p>
                            </div>
                          ) : (
                            <div className="w-full space-y-2">
                              <div className="flex items-start gap-2.5">
                                <span className="w-6 h-6 rounded-full border border-neutral-700 bg-neutral-950 flex items-center justify-center shrink-0 mt-0.5">
                                  <Sparkles className="w-3 h-3 text-white" />
                                </span>
                                <div className="flex-1 min-w-0 space-y-2">
                                  {(msg.usedSearch || msg.usedDeepThink || msg.responseTimeMs) && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-neutral-400">
                                      {msg.usedSearch && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-800 bg-neutral-950 text-neutral-200">
                                          <Globe className="w-2.5 h-2.5" />
                                          Web Search
                                        </span>
                                      )}
                                      {msg.usedDeepThink && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-800 bg-neutral-950 text-neutral-200">
                                          <Brain className="w-2.5 h-2.5" />
                                          Deep Think
                                        </span>
                                      )}
                                      {typeof msg.responseTimeMs === "number" && (
                                        <span className="tabular-nums">
                                          {(msg.responseTimeMs / 1000).toFixed(1)}s
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {msg.content ? (
                                    <div className="text-sm sm:text-[15px] leading-relaxed text-neutral-100 whitespace-pre-wrap break-words">
                                      {msg.content}
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-2 text-xs text-neutral-400">
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>{loadingStatus}</span>
                                    </div>
                                  )}

                                  {msg.generatedFiles &&
                                    msg.generatedFiles.map((file) => (
                                      <div
                                        key={file.id}
                                        className="rounded-xl border border-neutral-800 bg-neutral-950 p-3 space-y-2 max-w-xl"
                                      >
                                        <div className="flex items-center justify-between gap-2.5">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <FileText className="w-4 h-4 text-white shrink-0" />
                                            <div className="min-w-0">
                                              <p className="text-xs sm:text-sm font-semibold text-white truncate">
                                                {file.title}
                                              </p>
                                              <p className="text-[10.5px] font-mono text-neutral-400 truncate">
                                                {file.name} · {formatBytes(file.size)}
                                              </p>
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleDownloadGeneratedFile(file)
                                            }
                                            disabled={downloadingId === file.id}
                                            aria-label={`Download ${file.name}`}
                                            title={`Download ${file.name}`}
                                            className="w-8 h-8 rounded-full bg-white text-black hover:opacity-85 inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 transition-opacity"
                                          >
                                            {downloadingId === file.id ? (
                                              <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                              <Download className="w-4 h-4" />
                                            )}
                                          </button>
                                        </div>
                                        {file.previewText && (
                                          <pre className="p-2.5 rounded-lg bg-black border border-neutral-800 text-[11px] font-mono text-neutral-300 overflow-x-auto max-h-36 whitespace-pre-wrap">
                                            {file.previewText}
                                          </pre>
                                        )}
                                      </div>
                                    ))}

                                  {msg.sources && msg.sources.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {msg.sources.map((src, idx) => (
                                        <a
                                          key={`${msg.id}-src-${idx}`}
                                          href={src.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-800 bg-neutral-950 hover:border-white text-[10.5px] text-neutral-300 hover:text-white transition-colors max-w-[220px]"
                                        >
                                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                          <span className="truncate">{src.title}</span>
                                        </a>
                                      ))}
                                    </div>
                                  )}

                                  {msg.content && (
                                    <div className="flex items-center gap-1 pt-0.5 text-neutral-500">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyMessage(msg.id, msg.content)
                                        }
                                        className="w-7 h-7 rounded-full hover:bg-neutral-900 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                                        aria-label={
                                          copiedMsgId === msg.id ? "Copied" : "Copy response"
                                        }
                                        title={
                                          copiedMsgId === msg.id ? "Copied" : "Copy response"
                                        }
                                      >
                                        {copiedMsgId === msg.id ? (
                                          <Check className="w-3.5 h-3.5 text-white" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleSpeak(msg)}
                                        className="w-7 h-7 rounded-full hover:bg-neutral-900 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                                        aria-label={
                                          speakingMsgId === msg.id
                                            ? "Stop reading aloud"
                                            : "Read aloud"
                                        }
                                        title={
                                          speakingMsgId === msg.id
                                            ? "Stop reading aloud"
                                            : "Read aloud"
                                        }
                                      >
                                        {speakingMsgId === msg.id ? (
                                          <VolumeX className="w-3.5 h-3.5 text-white" />
                                        ) : (
                                          <Volume2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div ref={streamEndRef} />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="my-2 px-3 py-2 rounded-xl border border-neutral-700 bg-neutral-950 text-xs text-white flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{error}</span>
                    </div>
                    {lastFailedPrompt && !loading && (
                      <button
                        type="button"
                        onClick={() => void submitPrompt(lastFailedPrompt)}
                        aria-label="Retry request"
                        title="Retry"
                        className="w-7 h-7 rounded-full bg-white text-black inline-flex items-center justify-center cursor-pointer shrink-0 hover:opacity-85"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Compact Grid Bottom Floating Composer */}
            <div className="px-2.5 sm:px-5 pb-2 sm:pb-3 pt-1 bg-black shrink-0 relative z-20">
              <form
                onSubmit={handleSubmit}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingMedia(true);
                }}
                onDragLeave={() => setIsDraggingMedia(false)}
                onDrop={handleDropMedia}
                className={`max-w-3xl mx-auto rounded-2xl border transition-colors bg-neutral-950 px-2 py-1.5 space-y-1.5 relative ${
                  isDraggingMedia
                    ? "border-white bg-neutral-900"
                    : "border-neutral-800 focus-within:border-neutral-600"
                }`}
              >
                {/* Hidden File Inputs */}
                <input
                  ref={photoInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*,audio/*,application/pdf,text/*,.md,.csv,.json,.html,.ts,.tsx,.js,.py"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                />

                {/* Active Mode Pills & Reading Context (only rendered if enabled) */}
                {(outputKind !== "text" ||
                  useWebSearch ||
                  deepThink ||
                  chatbotRole === "tutor" ||
                  selectedArticle) && (
                  <div className="flex flex-wrap items-center gap-1 px-0.5">
                    {outputKind === "file" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-black text-[10.5px] font-semibold">
                        <FileCode2 className="w-3 h-3" />
                        <span>
                          Canvas · {fileFormat === "auto" ? "Auto" : fileFormat.toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOutputKind("text")}
                          aria-label="Turn off Canvas file mode"
                          className="hover:opacity-70 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}

                    {useWebSearch && outputKind === "text" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-700 bg-black text-white text-[10.5px]">
                        <Globe className="w-3 h-3" />
                        <span>Web Search</span>
                        <button
                          type="button"
                          onClick={() => setUseWebSearch(false)}
                          aria-label="Turn off web search"
                          className="text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}

                    {chatbotRole === "tutor" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-700 bg-black text-white text-[10.5px]">
                        <BookOpen className="w-3 h-3" />
                        <span>Guided</span>
                        <button
                          type="button"
                          onClick={() => setChatbotRole("research")}
                          aria-label="Turn off Guided Learning"
                          className="text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}

                    {selectedArticle && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-700 bg-black text-neutral-200 text-[10.5px] max-w-[200px]">
                        <BookOpen className="w-3 h-3 shrink-0" />
                        <span className="truncate">{selectedArticle.title}</span>
                        <button
                          type="button"
                          onClick={() => setContextId("none")}
                          aria-label="Detach reading"
                          className="text-neutral-400 hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                  </div>
                )}

                {/* Pending Attachments Strip */}
                {(pendingMedia.length > 0 || pendingDocs.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 px-0.5">
                    {pendingMedia.map((m) => (
                      <div
                        key={m.id}
                        className="relative rounded-lg overflow-hidden border border-neutral-700 bg-black"
                      >
                        {m.mimeType.startsWith("video/") ? (
                          <div className="w-16 h-11 flex flex-col items-center justify-center text-[9.5px] font-mono text-neutral-300 px-1">
                            <span className="truncate w-full text-center">
                              {m.name}
                            </span>
                            <span className="text-neutral-500">VIDEO</span>
                          </div>
                        ) : (
                          <img
                            src={m.dataUrl}
                            alt={m.name}
                            className="w-12 h-11 object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingMedia((prev) =>
                              prev.filter((x) => x.id !== m.id)
                            )
                          }
                          aria-label={`Remove ${m.name}`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                    {pendingDocs.map((d) => (
                      <div
                        key={d.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-neutral-700 bg-black text-[11px] text-white"
                      >
                        <FileText className="w-3 h-3 text-neutral-300 shrink-0" />
                        <span className="max-w-[130px] truncate">{d.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDocs((prev) =>
                              prev.filter((x) => x.id !== d.id)
                            )
                          }
                          aria-label={`Remove ${d.name}`}
                          className="text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {attachmentNotice && (
                  <p className="text-[11px] text-neutral-300 px-1">
                    {attachmentNotice}
                  </p>
                )}

                {outputKind === "file" && (
                  <div className="flex flex-wrap items-center gap-1 px-0.5 text-[10px]">
                    <span className="font-mono text-neutral-500 mr-0.5">Format:</span>
                    {(
                      ["auto", "pdf", "doc", "md", "csv", "html", "json", "txt"] as AiFileFormat[]
                    ).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setFileFormat(fmt)}
                        className={`px-2 py-0.5 rounded-full border uppercase font-mono cursor-pointer ${
                          fileFormat === fmt
                            ? "bg-white text-black border-white font-semibold"
                            : "border-neutral-800 text-neutral-400 hover:text-white"
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                )}

                {/* Compact Single-Row Input Grid: [+] [Textarea] [Mic + Send/Live] */}
                <div className="grid grid-cols-[auto_1fr_auto] items-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlusSheetOpen((p) => !p)}
                    aria-expanded={plusSheetOpen}
                    aria-label="Add photos, camera, files, or Gemini tools"
                    title="Add photos, files, Canvas, search, or tools"
                    className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                      plusSheetOpen
                        ? "bg-white text-black"
                        : "bg-neutral-900 border border-neutral-800 text-neutral-200 hover:border-white hover:text-white"
                    }`}
                  >
                    <Plus
                      className={`w-4 h-4 transition-transform duration-150 ${
                        plusSheetOpen ? "rotate-45" : ""
                      }`}
                    />
                  </button>

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onPaste={handlePasteMedia}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void submitPrompt(question);
                      }
                    }}
                    placeholder={
                      outputKind === "file"
                        ? "Describe the PDF, DOC, CSV, or brief..."
                        : "Ask Gemini..."
                    }
                    className="w-full resize-none bg-transparent text-[14px] sm:text-[15px] text-white placeholder:text-neutral-500 focus:outline-none leading-snug py-1 px-1 min-h-[32px] max-h-24"
                  />

                  <div className="flex items-center gap-1 shrink-0">
                    {loading ? (
                      <button
                        type="button"
                        onClick={handleStopStreaming}
                        aria-label="Stop response"
                        title="Stop"
                        className="w-8 h-8 rounded-full bg-white text-black hover:opacity-85 inline-flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Square className="w-3 h-3 fill-current" />
                      </button>
                    ) : hasPromptInput ? (
                      <button
                        type="submit"
                        aria-label="Send prompt"
                        title="Send"
                        className="w-8 h-8 rounded-full bg-white text-black hover:opacity-85 inline-flex items-center justify-center cursor-pointer shrink-0 transition-transform active:scale-95"
                      >
                        <Send className="w-3.5 h-3.5 ml-0.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setLiveVoiceOpen(true)}
                        aria-label="Start Gemini Live voice conversation"
                        title="Gemini Live"
                        className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 text-white hover:border-white inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                      >
                        <AudioLines className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>

            {/* Gemini '+' Action Bottom Sheet (Mobile) & Popover (Desktop) Matching Screenshot */}
            {plusSheetOpen && (
              <>
                <div
                  onClick={() => setPlusSheetOpen(false)}
                  className="fixed inset-0 z-30 bg-black/65 backdrop-blur-[1px]"
                />
                <div
                  role="dialog"
                  aria-label="Attachments and Gemini tools"
                  className="fixed inset-x-0 bottom-0 sm:inset-auto sm:bottom-24 sm:left-1/2 sm:-translate-x-1/2 sm:w-[440px] z-40 rounded-t-3xl sm:rounded-3xl border border-neutral-800 bg-neutral-950 shadow-2xl p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto"
                >
                  <div className="w-10 h-1 rounded-full bg-neutral-700 mx-auto sm:hidden" />

                  {/* Top 3 Quick Media / File Tiles (Photos · Camera · Files) */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPlusSheetOpen(false);
                        photoInputRef.current?.click();
                      }}
                      className="py-4 px-2 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center justify-center gap-2 text-xs font-medium text-white cursor-pointer transition-colors"
                    >
                      <ImageIcon className="w-5 h-5" />
                      <span>Photos</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlusSheetOpen(false);
                        cameraInputRef.current?.click();
                      }}
                      className="py-4 px-2 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center justify-center gap-2 text-xs font-medium text-white cursor-pointer transition-colors"
                    >
                      <Camera className="w-5 h-5" />
                      <span>Camera</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlusSheetOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="py-4 px-2 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center justify-center gap-2 text-xs font-medium text-white cursor-pointer transition-colors"
                    >
                      <Paperclip className="w-5 h-5" />
                      <span>Files</span>
                    </button>
                  </div>

                  {/* Clean Stacked Gemini Tools List */}
                  <div className="divide-y divide-neutral-900">

                    <button
                      type="button"
                      onClick={() => {
                        setOutputKind((prev) =>
                          prev === "file" ? "text" : "file"
                        );
                        setPlusSheetOpen(false);
                      }}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/70 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <FileCode2 className="w-5 h-5 text-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">Canvas</p>
                          <p className="text-xs text-neutral-400">
                            Code, write briefs, or export PDF / DOC / CSV
                          </p>
                        </div>
                      </div>
                      {outputKind === "file" && (
                        <Check className="w-4 h-4 text-white shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlusSheetOpen(false);
                        setSummarizerOpen(true);
                      }}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/70 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <FileText className="w-5 h-5 text-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Summarize text or essay
                          </p>
                          <p className="text-xs text-neutral-400">
                            Extract key points, arguments &amp; flashcards
                          </p>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setChatbotRole((prev) =>
                          prev === "tutor" ? "research" : "tutor"
                        );
                        setOutputKind("text");
                        setPlusSheetOpen(false);
                      }}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/70 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <BookOpen className="w-5 h-5 text-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Guided Learning
                          </p>
                          <p className="text-xs text-neutral-400">
                            Get step-by-step Socratic study help
                          </p>
                        </div>
                      </div>
                      {chatbotRole === "tutor" && (
                        <Check className="w-4 h-4 text-white shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setUseWebSearch((v) => !v);
                        setOutputKind("text");
                        setPlusSheetOpen(false);
                      }}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/70 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Globe className="w-5 h-5 text-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Web Search
                          </p>
                          <p className="text-xs text-neutral-400">
                            Ground replies with live web &amp; statutory sources
                          </p>
                        </div>
                      </div>
                      {useWebSearch && (
                        <Check className="w-4 h-4 text-white shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContextPickerOpen(true);
                        setPlusSheetOpen(false);
                      }}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/70 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Search className="w-5 h-5 text-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Attach TJR Reading
                          </p>
                          <p className="text-xs text-neutral-400 truncate">
                            {selectedArticle
                              ? `Attached: ${selectedArticle.title}`
                              : "Study a journal article or custom text"}
                          </p>
                        </div>
                      </div>
                      {selectedArticle && (
                        <Check className="w-4 h-4 text-white shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlusSheetOpen(false);
                        setLiveVoiceOpen(true);
                      }}
                      className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-900/70 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Headphones className="w-5 h-5 text-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Gemini Live
                          </p>
                          <p className="text-xs text-neutral-400">
                            Real-time two-way spoken conversation
                          </p>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <SummarizerModal
        open={summarizerOpen}
        articles={articles}
        onClose={() => setSummarizerOpen(false)}
        onSaveFlashcard={onSaveFlashcard ?? (() => {})}
      />

      <ConfirmDeletionDialog
        open={Boolean(pendingDeleteSession)}
        title="Delete AI Research Chat?"
        itemLabel={pendingDeleteSession?.title}
        description="This AI conversation and its saved thread history will be permanently removed."
        confirmLabel="Delete Chat"
        onCancel={() => setPendingDeleteSession(null)}
        onConfirm={() => {
          if (!pendingDeleteSession) return;
          onDeleteSession(pendingDeleteSession.id);
          setPendingDeleteSession(null);
        }}
      />
    </div>
  );
}
