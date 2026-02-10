"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gsap, useGSAP } from "@/lib/gsap";
import {
  Plus,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  Check,
  ChevronDown,
  Menu,
  SquarePen,
  Search,
  Server,
  Pin,
  Settings,
  MessageSquareText,
  LifeBuoy,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  Copy,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  ListChecks,
  Wrench,
  CircleCheckBig,
  Globe,
  Loader2,
  X,
  Link2,
  Clock3,
  type LucideIcon,
} from "lucide-react";
import hljs from "highlight.js/lib/core";
import bashLanguage from "highlight.js/lib/languages/bash";
import cssLanguage from "highlight.js/lib/languages/css";
import goLanguage from "highlight.js/lib/languages/go";
import javaLanguage from "highlight.js/lib/languages/java";
import javascriptLanguage from "highlight.js/lib/languages/javascript";
import jsonLanguage from "highlight.js/lib/languages/json";
import markdownLanguage from "highlight.js/lib/languages/markdown";
import plaintextLanguage from "highlight.js/lib/languages/plaintext";
import pythonLanguage from "highlight.js/lib/languages/python";
import rustLanguage from "highlight.js/lib/languages/rust";
import sqlLanguage from "highlight.js/lib/languages/sql";
import typescriptLanguage from "highlight.js/lib/languages/typescript";
import xmlLanguage from "highlight.js/lib/languages/xml";
import yamlLanguage from "highlight.js/lib/languages/yaml";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AnimatedShinyText } from "@/components/ui/animated-shiny-text";
import { ConvexReactClient } from "convex/react";
import { makeFunctionReference } from "convex/server";
import {
  API_SERVICES_STORAGE_KEY,
  API_PROVIDER_CATALOG,
  readApiServicesStorage,
  type ApiProviderId,
  type ApiServicesStoragePayload,
} from "@/lib/api-services";

type ThreadRecord = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  lastMessageAt: number;
};

type MessageRecord = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
};

type SidebarConversation = {
  id: string;
  title: string;
  updatedAt: string;
  pinned: boolean;
  active: boolean;
};

type StreamEvent = {
  type?: string;
  threadId?: string;
  token?: string;
  message?: string;
};

type HeroCopy = {
  id: string;
  title: string;
  subtitle: string;
};

type ComposerModelGroup = {
  providerId: ApiProviderId;
  providerLabel: string;
  models: string[];
};

const MAX_THREAD_TITLE_LENGTH = 70;
const PINNED_THREAD_STORAGE_KEY = "kora.chat.pinned-thread-ids";
const SHARE_EXPIRATION_OPTIONS = [
  { value: "1d", label: "1 day" },
  { value: "3d", label: "3 days" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "1 month" },
  { value: "never", label: "Never" },
] as const;

type ShareExpirationOption = (typeof SHARE_EXPIRATION_OPTIONS)[number]["value"];
type FeedbackType = "bug" | "feature_request" | "ux" | "performance" | "integration" | "general";
type ImprovementArea = "onboarding" | "tool_generation" | "deployment" | "agent_sync" | "dashboard" | "other";
type FeedbackPriority = "low" | "medium" | "high";

const FEEDBACK_SCORE_OPTIONS = [1, 2, 3, 4, 5] as const;
const MAX_FEEDBACK_MESSAGE_LENGTH = 2000;
const MAX_FEATURE_REQUEST_LENGTH = 140;
const feedbackTypeOptions: Array<{ value: FeedbackType; label: string }> = [
  { value: "feature_request", label: "Feature" },
  { value: "bug", label: "Bug" },
  { value: "ux", label: "UX" },
  { value: "performance", label: "Performance" },
  { value: "integration", label: "Integration" },
  { value: "general", label: "General" },
];
const feedbackAreaOptions: Array<{ value: ImprovementArea; label: string }> = [
  { value: "onboarding", label: "Onboarding" },
  { value: "tool_generation", label: "Tool gen" },
  { value: "deployment", label: "Deploy" },
  { value: "agent_sync", label: "Agent sync" },
  { value: "dashboard", label: "Dashboard" },
  { value: "other", label: "Other" },
];

const submitFeedbackMutationRef = makeFunctionReference<"mutation">("feedback:submitFeedback");
const convexClient = process.env.NEXT_PUBLIC_CONVEX_URL
  ? new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL)
  : null;

function formatRelativeTime(timestamp: number) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 15) return "Now";
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;

  return new Date(timestamp).toLocaleDateString();
}

function encodeChatIdHash(threadId: string) {
  const bytes = new TextEncoder().encode(threadId);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function normalizeThreadTitleInput(input: string) {
  const compact = input.replace(/\s+/g, " ").trim();
  if (!compact) {
    return "";
  }
  return compact.length > MAX_THREAD_TITLE_LENGTH
    ? `${compact.slice(0, Math.max(MAX_THREAD_TITLE_LENGTH - 3, 1))}...`
    : compact;
}

function formatShareExpiryDate(value: number | null) {
  if (value === null) {
    return "Never";
  }
  return new Date(value).toLocaleString();
}

function readPinnedThreadIdsFromStorage() {
  if (typeof window === "undefined") {
    return [] as string[];
  }

  try {
    const raw = window.localStorage.getItem(PINNED_THREAD_STORAGE_KEY);
    if (!raw) {
      return [] as string[];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [] as string[];
    }
    const onlyStrings = parsed.filter((value): value is string => typeof value === "string" && value.trim().length > 0);
    return Array.from(new Set(onlyStrings));
  } catch {
    return [] as string[];
  }
}

function writePinnedThreadIdsToStorage(ids: string[]) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(PINNED_THREAD_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage write errors to avoid blocking chat actions.
  }
}

function buildComposerModelGroupsFromPayload(payload: ApiServicesStoragePayload | null): ComposerModelGroup[] {
  if (!payload?.providers) {
    return [];
  }

  return API_PROVIDER_CATALOG.flatMap((provider) => {
    const providerConfig = payload.providers?.[provider.id];
    if (!providerConfig?.apiKeySha256?.trim()) {
      return [];
    }
    return [
      {
        providerId: provider.id,
        providerLabel: provider.label,
        models: [...provider.models],
      },
    ];
  });
}

const heroCopyOptions: HeroCopy[] = [
  {
    id: "plan-and-build",
    title: "What are we building today?",
    subtitle: "Share your goal. I can help you plan, write, and ship cleanly.",
  },
  {
    id: "quick-workflow",
    title: "Need a quick second brain?",
    subtitle: "Drop your context and I will turn it into practical next steps.",
  },
  {
    id: "professional-assist",
    title: "Ready when you are.",
    subtitle: "Ask for product thinking, implementation help, or polished writing.",
  },
  {
    id: "execution-mode",
    title: "Let's get this done.",
    subtitle: "Tell me the task and I will keep the output focused and production-ready.",
  },
];

function pickRandomHeroCopy(excludeId?: string): HeroCopy {
  const pool = excludeId ? heroCopyOptions.filter((item) => item.id !== excludeId) : heroCopyOptions;
  const source = pool.length > 0 ? pool : heroCopyOptions;
  return source[Math.floor(Math.random() * source.length)]!;
}

async function parseStream(response: Response, onEvent: (event: StreamEvent) => void) {
  if (!response.body) {
    throw new Error("Streaming response body is missing.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;

  const processBlock = (block: string) => {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());

    if (lines.length === 0) {
      return;
    }

    try {
      onEvent(JSON.parse(lines.join("\n")) as StreamEvent);
    } catch {
      // Ignore malformed SSE payloads.
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        completed = true;
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        processBlock(block);
      }
    }

    if (buffer.trim()) {
      processBlock(buffer);
    }
  } finally {
    if (!completed) {
      try {
        await reader.cancel();
      } catch {
        // Ignore stream cancellation errors.
      }
    }
    reader.releaseLock();
  }
}

async function readJsonResponse<T>(response: Response): Promise<T | null> {
  const raw = await response.text().catch(() => "");
  if (!raw.trim()) {
    return null;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

type AssistantContentBlock =
  | { id: string; kind: "paragraph"; text: string }
  | { id: string; kind: "unordered-list"; items: string[] }
  | { id: string; kind: "ordered-list"; items: string[]; start: number }
  | { id: string; kind: "table"; headers: string[]; rows: string[][] }
  | { id: string; kind: "code"; text: string; language?: string };

type WorkingListBlock =
  | { kind: "unordered-list"; items: string[] }
  | { kind: "ordered-list"; items: string[]; start: number };

const orderedListLinePattern = /^\s*(\d+)[.)]\s+(.+)$/;
const unorderedListLinePattern = /^\s*(?:[-*•])\s+(.+)$/;
const listContinuationLinePattern = /^\s{2,}(.+)$/;
const markdownTableSeparatorCellPattern = /^:?-{3,}:?$/;
const fencedCodeLinePattern = /^```([\w+-]+)?\s*$/;
const codeLanguageAliases: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  html: "xml",
  svg: "xml",
  md: "markdown",
  txt: "plaintext",
  text: "plaintext",
};

let hasRegisteredHighlightLanguages = false;

function registerHighlightLanguages() {
  if (hasRegisteredHighlightLanguages) {
    return;
  }

  hljs.registerLanguage("plaintext", plaintextLanguage);
  hljs.registerLanguage("bash", bashLanguage);
  hljs.registerLanguage("css", cssLanguage);
  hljs.registerLanguage("go", goLanguage);
  hljs.registerLanguage("java", javaLanguage);
  hljs.registerLanguage("javascript", javascriptLanguage);
  hljs.registerLanguage("json", jsonLanguage);
  hljs.registerLanguage("markdown", markdownLanguage);
  hljs.registerLanguage("python", pythonLanguage);
  hljs.registerLanguage("rust", rustLanguage);
  hljs.registerLanguage("sql", sqlLanguage);
  hljs.registerLanguage("typescript", typescriptLanguage);
  hljs.registerLanguage("xml", xmlLanguage);
  hljs.registerLanguage("yaml", yamlLanguage);

  hasRegisteredHighlightLanguages = true;
}

function normalizeCodeLanguage(language?: string) {
  if (!language) {
    return undefined;
  }

  const compact = language.trim().toLowerCase();
  if (!compact) {
    return undefined;
  }

  return codeLanguageAliases[compact] ?? compact;
}

function formatCodeLanguageLabel(language?: string) {
  const normalized = normalizeCodeLanguage(language);
  if (!normalized) {
    return "Code";
  }

  const labels: Record<string, string> = {
    javascript: "JavaScript",
    typescript: "TypeScript",
    plaintext: "Plain text",
  };

  return labels[normalized] ?? normalized[0]!.toUpperCase() + normalized.slice(1);
}

function escapeHtml(raw: string) {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function highlightCode(text: string, language?: string) {
  registerHighlightLanguages();

  try {
    const normalizedLanguage = normalizeCodeLanguage(language);
    if (normalizedLanguage && hljs.getLanguage(normalizedLanguage)) {
      return hljs.highlight(text, { language: normalizedLanguage, ignoreIllegals: true }).value;
    }

    const auto = hljs.highlightAuto(text, [
      "typescript",
      "javascript",
      "python",
      "bash",
      "json",
      "sql",
      "xml",
      "css",
      "yaml",
      "markdown",
      "go",
      "rust",
      "java",
    ]);
    return auto.value;
  } catch {
    return escapeHtml(text);
  }
}

function splitMarkdownTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isMarkdownTableSeparatorLine(line: string, expectedColumns: number): boolean {
  const cells = splitMarkdownTableCells(line);
  if (cells.length !== expectedColumns || cells.length < 2) {
    return false;
  }
  return cells.every((cell) => markdownTableSeparatorCellPattern.test(cell));
}

function parseMarkdownTableFromLines(lines: string[]): { headers: string[]; rows: string[][] } | null {
  const normalized = lines.map((line) => line.replace(/\t/g, "    "));
  let start = 0;
  while (start < normalized.length && normalized[start]?.trim().length === 0) {
    start += 1;
  }

  let end = normalized.length - 1;
  while (end >= start && normalized[end]?.trim().length === 0) {
    end -= 1;
  }

  if (end - start < 1) {
    return null;
  }

  const headerLine = normalized[start] ?? "";
  const separatorLine = normalized[start + 1] ?? "";
  const headers = headerLine.includes("|") ? splitMarkdownTableCells(headerLine) : [];
  if (headers.length < 2 || !isMarkdownTableSeparatorLine(separatorLine, headers.length)) {
    return null;
  }

  const rows: string[][] = [];
  for (let i = start + 2; i <= end; i += 1) {
    const rowLine = normalized[i] ?? "";
    if (!rowLine.trim() || !rowLine.includes("|")) {
      break;
    }

    const rowCells = splitMarkdownTableCells(rowLine);
    if (rowCells.length < 2) {
      break;
    }
    rows.push(headers.map((_, columnIndex) => rowCells[columnIndex] ?? ""));
  }

  return { headers, rows };
}

function parseAssistantContent(text: string): AssistantContentBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: AssistantContentBlock[] = [];
  let paragraphLines: string[] = [];
  let activeList: WorkingListBlock | null = null;

  const flushParagraph = () => {
    if (paragraphLines.length === 0) {
      return;
    }
    blocks.push({
      id: `block-${blocks.length}`,
      kind: "paragraph",
      text: paragraphLines.join("\n"),
    });
    paragraphLines = [];
  };

  const flushList = () => {
    if (!activeList || activeList.items.length === 0) {
      activeList = null;
      return;
    }

    if (activeList.kind === "ordered-list") {
      blocks.push({
        id: `block-${blocks.length}`,
        kind: "ordered-list",
        items: activeList.items,
        start: activeList.start,
      });
    } else {
      blocks.push({
        id: `block-${blocks.length}`,
        kind: "unordered-list",
        items: activeList.items,
      });
    }

    activeList = null;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const rawLine = lines[lineIndex] ?? "";
    const line = rawLine.replace(/\t/g, "    ");
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      flushParagraph();
      flushList();
      continue;
    }

    const codeFenceMatch = trimmed.match(fencedCodeLinePattern);
    if (codeFenceMatch) {
      flushParagraph();
      flushList();

      const language = codeFenceMatch[1]?.trim() || undefined;
      const codeLines: string[] = [];
      lineIndex += 1;

      while (lineIndex < lines.length) {
        const currentCodeLine = lines[lineIndex] ?? "";
        if (currentCodeLine.trim().startsWith("```")) {
          break;
        }

        codeLines.push(currentCodeLine.replace(/\t/g, "    "));
        lineIndex += 1;
      }

      const normalizedLanguage = language?.toLowerCase();
      const tableFromCodeFence = parseMarkdownTableFromLines(codeLines);
      if (
        tableFromCodeFence &&
        (!normalizedLanguage || normalizedLanguage === "md" || normalizedLanguage === "markdown")
      ) {
        blocks.push({
          id: `block-${blocks.length}`,
          kind: "table",
          headers: tableFromCodeFence.headers,
          rows: tableFromCodeFence.rows,
        });
        continue;
      }

      blocks.push({
        id: `block-${blocks.length}`,
        kind: "code",
        text: codeLines.join("\n"),
        language,
      });
      continue;
    }

    const nextRawLine = lineIndex + 1 < lines.length ? lines[lineIndex + 1] : null;
    const nextLine = nextRawLine ? nextRawLine.replace(/\t/g, "    ") : null;
    const headerCells = line.includes("|") ? splitMarkdownTableCells(line) : [];
    if (
      nextLine &&
      headerCells.length >= 2 &&
      headerCells.some((cell) => cell.length > 0) &&
      isMarkdownTableSeparatorLine(nextLine, headerCells.length)
    ) {
      flushParagraph();
      flushList();

      const rows: string[][] = [];
      lineIndex += 1;

      while (lineIndex + 1 < lines.length) {
        const bodyRawLine = lines[lineIndex + 1] ?? "";
        const bodyLine = bodyRawLine.replace(/\t/g, "    ");
        if (!bodyLine.trim() || !bodyLine.includes("|")) {
          break;
        }

        const rowCells = splitMarkdownTableCells(bodyLine);
        if (rowCells.length < 2) {
          break;
        }

        rows.push(headerCells.map((_, columnIndex) => rowCells[columnIndex] ?? ""));
        lineIndex += 1;
      }

      blocks.push({
        id: `block-${blocks.length}`,
        kind: "table",
        headers: headerCells,
        rows,
      });
      continue;
    }

    const orderedMatch = line.match(orderedListLinePattern);
    if (orderedMatch) {
      const startToken = orderedMatch[1];
      const listText = orderedMatch[2];
      if (!startToken || !listText) {
        continue;
      }

      flushParagraph();
      if (!activeList || activeList.kind !== "ordered-list") {
        flushList();
        activeList = {
          kind: "ordered-list",
          items: [],
          start: Number.parseInt(startToken, 10),
        };
      }
      activeList.items.push(listText.trim());
      continue;
    }

    const unorderedMatch = line.match(unorderedListLinePattern);
    if (unorderedMatch) {
      const listText = unorderedMatch[1];
      if (!listText) {
        continue;
      }

      flushParagraph();
      if (!activeList || activeList.kind !== "unordered-list") {
        flushList();
        activeList = {
          kind: "unordered-list",
          items: [],
        };
      }
      activeList.items.push(listText.trim());
      continue;
    }

    const continuationMatch = line.match(listContinuationLinePattern);
    if (continuationMatch && activeList && activeList.items.length > 0) {
      const continuation = continuationMatch[1]?.trim();
      if (continuation) {
        const lastItemIndex = activeList.items.length - 1;
        activeList.items[lastItemIndex] = `${activeList.items[lastItemIndex]} ${continuation}`;
      }
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();

  return blocks;
}

function AssistantCodeBlock({
  text,
  language,
}: {
  text: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);
  const codeHtml = useMemo(() => highlightCode(text, language), [language, text]);
  const languageLabel = useMemo(() => formatCodeLanguageLabel(language), [language]);

  const handleCopy = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      return;
    }

    void navigator.clipboard
      .writeText(text)
      .then(() => setCopied(true))
      .catch(() => {});
  }, [text]);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timerId = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timerId);
  }, [copied]);

  return (
    <div className="kora-code-block w-full overflow-hidden rounded-xl border border-white/10 bg-[#111214]">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0d0f12] px-3 py-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/58">{languageLabel}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="buttery-bounce inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-white/72 transition-colors hover:bg-white/[0.08] hover:text-white"
          aria-label={copied ? "Code copied" : "Copy code"}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="px-3 py-3 text-[13px] leading-[1.6]">
        <code
          className="hljs block w-full whitespace-pre-wrap break-words font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation_Mono,Courier_New,monospace]"
          dangerouslySetInnerHTML={{
            __html: codeHtml,
          }}
        />
      </pre>
    </div>
  );
}

const toolPlanItems = [
  { id: "p1", label: "Resolve requested city", state: "done" },
  { id: "p2", label: "Call weather MCP tool", state: "done" },
  { id: "p3", label: "Format concise summary", state: "done" },
] as const;

const toolSelectionItems = [
  {
    id: "t1",
    name: "weather.getCurrentAndForecast",
    note: "Best match for current + 5-day weather request.",
    selected: true,
  },
  {
    id: "t2",
    name: "news.getHeadlines",
    note: "Skipped: unrelated to weather request.",
    selected: false,
  },
] as const;

const webSearchExecution = {
  label: "Searched the web",
  query: "Anthropic global hackathon 2026",
  results: [
    {
      id: "r1",
      source: "AI",
      title: "Anthropic hackathons spotlight new AI projects at 67 Austin and beyond",
      domain: "codeinnovations.com",
    },
    {
      id: "r2",
      source: "AL",
      title: "Built with Opus 4.6: The Code Build Hackathon",
      domain: "algo-mania.com",
    },
    {
      id: "r3",
      source: "D",
      title: "Anthropic x USC Hackathon: Build with Anthropic's state-of-the-art models",
      domain: "anthropic-usc-hackathon.devpost.com",
    },
    {
      id: "r4",
      source: "T",
      title: "Announcing Built with Opus 4.6: a virtual code hackathon",
      domain: "threads.com",
    },
    {
      id: "r5",
      source: "D",
      title: "Anthropic x WiCS Hackathon: participants receive API credits and mentorship",
      domain: "anthropic-wics-hackathon.devpost.com",
    },
  ],
} as const;

const chatWidthClass = "max-w-[780px]";
const composerWidthClass = "max-w-[790px]";
const expandedSidebarWidth = 292;
const collapsedSidebarWidth = 62;
const THREADS_CACHE_TTL_MS = 120_000;
const MESSAGES_CACHE_TTL_MS = 120_000;
const FOCUS_REFRESH_THROTTLE_MS = 45_000;
const settingsSections = [
  { id: "general", label: "General" },
  { id: "account", label: "Account" },
  { id: "api-services", label: "API Services" },
  { id: "connectors", label: "Integrations" },
  { id: "claude-code", label: "Kora CLI Studio" },
] as const;
const settingsWorkFunctions = [
  "Engineering",
  "Design",
  "Product",
  "Marketing",
  "Operations",
  "Student",
] as const;

type WorkspaceView = "chat" | "settings";
type SettingsSectionId = (typeof settingsSections)[number]["id"];

type LoadThreadsOptions = {
  preferredThreadId?: string | null;
  silent?: boolean;
  force?: boolean;
};

type LoadMessagesOptions = {
  force?: boolean;
};

type ThreadsResponsePayload = {
  error?: string;
  threads?: ThreadRecord[];
};

type MessagesResponsePayload = {
  error?: string;
  messages?: Array<{
    id: string;
    role: "user" | "assistant" | "system";
    content: string;
    createdAt: number;
  }>;
};

type ThreadsCacheState = {
  data: ThreadRecord[];
  fetchedAt: number;
  etag: string | null;
};

type MessagesCacheState = {
  data: MessageRecord[];
  fetchedAt: number;
  etag: string | null;
};

type ThreadsFetchResponse = {
  response: Response;
  payload: ThreadsResponsePayload | null;
  usedEtag: string | null;
};

type ChatWorkspaceSharedStore = {
  threadsCache: ThreadsCacheState | null;
  messagesCache: Map<string, MessagesCacheState>;
  lastThreadsRefreshAt: number;
  threadsFetchPromise: Promise<ThreadsFetchResponse> | null;
};

declare global {
  var __koraChatWorkspaceStore: ChatWorkspaceSharedStore | undefined;
}

function getChatWorkspaceSharedStore(): ChatWorkspaceSharedStore {
  if (!globalThis.__koraChatWorkspaceStore) {
    globalThis.__koraChatWorkspaceStore = {
      threadsCache: null,
      messagesCache: new Map<string, MessagesCacheState>(),
      lastThreadsRefreshAt: 0,
      threadsFetchPromise: null,
    };
  }
  return globalThis.__koraChatWorkspaceStore;
}

const sharedChatStore = getChatWorkspaceSharedStore();

type TraceRow = {
  id: string;
  badge: string;
  title: string;
  detail?: string;
  meta: string;
  metaTone?: "default" | "success" | "accent";
  state?: "done" | "running" | "queued" | "skipped";
};

type TraceSectionData = {
  id: string;
  title: string;
  query: string;
  countLabel: string;
  status: "completed" | "running" | "queued";
  statusDetail: string;
  completionLabel: string;
  icon: LucideIcon;
  rows: TraceRow[];
};

type AgentTimelineItem =
  | { id: string; kind: "trace"; data: TraceSectionData }
  | { id: string; kind: "note"; message: string };

function TraceSection({
  data,
  isOpen,
  onToggle,
}: {
  data: TraceSectionData;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const {
    title: sectionTitle,
    query: sectionQuery,
    countLabel: sectionCountLabel,
    status: sectionStatus,
    statusDetail: sectionStatusDetail,
    completionLabel: sectionCompletionLabel,
    rows: sectionRows,
  } = data;

  const statusLabel =
    sectionStatus === "completed" ? "Completed" : sectionStatus === "running" ? "Running" : "Queued";

  return (
    <section className="py-0.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="group flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left transition-colors"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-medium text-white/88">{sectionTitle}</span>
          <ChevronDown
            className={cn("h-3.5 w-3.5 text-white/45 transition-transform duration-300", isOpen && "rotate-180")}
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[11px] text-white/52">{sectionCountLabel}</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.09em]",
              sectionStatus === "completed"
                ? "bg-emerald-300/14 text-emerald-200"
                : sectionStatus === "running"
                  ? "bg-[#f1b08a]/15 text-[#f1b08a]"
                  : "bg-white/[0.08] text-white/62"
            )}
          >
            {statusLabel}
          </span>
        </div>
      </button>

      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-60"
        )}
      >
        <div className="overflow-hidden">
          <div className="pb-3 pl-2 pr-1 pt-0.5">
            <div>
              <div className="px-3 py-2">
                <p className="text-[10px] font-medium uppercase tracking-[0.11em] text-white/35">Context</p>
                <p className="mt-1 text-[12px] font-medium text-[#f1b08a]">{sectionQuery}</p>
              </div>

              <div className="px-2 py-2">
                <div className="max-h-44 overflow-y-auto rounded-lg [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  {sectionRows.map((row, index) => (
                    <div
                      key={row.id}
                      className={cn(
                        "flex items-start gap-2.5 rounded-md px-2.5 py-2 transition-[opacity,transform,background-color] duration-300",
                        row.state === "running" && "bg-white/[0.03]",
                        isOpen ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
                      )}
                      style={{ transitionDelay: `${index * 45}ms` }}
                    >
                      <span
                        className={cn(
                          "mt-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded px-1 text-[9px] font-semibold",
                          row.state === "done"
                            ? "bg-emerald-300/16 text-emerald-200"
                            : row.state === "running"
                              ? "bg-[#f1b08a]/15 text-[#f1b08a]"
                              : row.state === "skipped"
                                ? "bg-white/[0.04] text-white/45"
                                : "bg-white/[0.06] text-white/62"
                        )}
                      >
                        {row.badge}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] text-white/84">{row.title}</p>
                        {row.detail && <p className="mt-0.5 text-[11px] text-white/48">{row.detail}</p>}
                      </div>
                      <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
                        {row.state === "running" && (
                          <span className="inline-flex h-2 w-2 rounded-full bg-[#f1b08a] animate-pulse" />
                        )}
                        <span
                          className={cn(
                            "text-[11px]",
                            row.metaTone === "success"
                              ? "text-emerald-200"
                              : row.metaTone === "accent"
                                ? "text-[#f1b08a]"
                                : "text-white/46"
                          )}
                        >
                          {row.meta}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {sectionStatus === "running" && (
                <div className="px-4 pb-2">
                  <div className="h-1.5 w-36 rounded-full bg-white/[0.09] animate-pulse" />
                  <div className="mt-1.5 h-1.5 w-24 rounded-full bg-white/[0.07] animate-pulse" />
                </div>
              )}

              <div
                className={cn(
                  "flex items-center gap-2 px-3 py-2.5 text-[12px] font-medium",
                  sectionStatus === "completed"
                    ? "text-emerald-200"
                    : sectionStatus === "running"
                      ? "text-[#f1b08a]"
                      : "text-white/62"
                )}
              >
                {sectionStatus === "running" ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f1b08a] animate-bounce [animation-delay:-0.24s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f1b08a]/85 animate-bounce [animation-delay:-0.12s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f1b08a]/70 animate-bounce" />
                  </span>
                ) : (
                  <CircleCheckBig className="h-3.5 w-3.5" />
                )}
                <span>{sectionCompletionLabel}</span>
                <span className="text-[11px] font-medium text-white/45">{sectionStatusDetail}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function DashboardSidebar({
  isExpanded,
  setIsExpanded,
  conversations,
  isLoading,
  onSelectConversation,
  onNewChat,
  isSettingsView,
  pendingConversationIds,
  onTogglePinConversation,
  onRenameConversation,
  onShareConversation,
  onDeleteConversation,
  onOpenFeedback,
}: {
  isExpanded: boolean;
  setIsExpanded: (val: boolean) => void;
  conversations: SidebarConversation[];
  isLoading: boolean;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  isSettingsView: boolean;
  pendingConversationIds: Set<string>;
  onTogglePinConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onShareConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string, title: string) => void;
  onOpenFeedback: () => void;
}) {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const hasRecentConversations = conversations.length > 0;

  useGSAP(
    () => {
      if (!isExpanded) return;

      gsap.fromTo(
        ".sidebar-anim",
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.35, stagger: 0.04, ease: "power3.out" }
      );

      gsap.fromTo(
        ".sidebar-icon",
        { opacity: 0.65, scale: 0.9 },
        { opacity: 1, scale: 1, duration: 0.28, stagger: 0.025, ease: "power2.out" }
      );
    },
    { dependencies: [isExpanded], scope: sidebarRef }
  );

  const sidebarTransitionClass = "transition-all duration-300 ease-out";

  return (
    <aside
      ref={sidebarRef}
      className={cn(
        "z-40 flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-white/[0.05] bg-[#101012] will-change-[flex-basis] transition-[flex-basis] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      )}
      style={{ flexBasis: isExpanded ? expandedSidebarWidth : collapsedSidebarWidth }}
    >
      <div className="flex h-[58px] w-full shrink-0 items-center px-2.5">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="sidebar-anim buttery-bounce flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/72 transition-colors hover:bg-white/6 hover:text-white"
        >
          <Menu size={20} className="sidebar-icon buttery-bounce" />
        </button>
        <div
          className={cn(
            "ml-auto overflow-hidden",
            sidebarTransitionClass,
            isExpanded ? "w-10 opacity-100" : "pointer-events-none w-0 opacity-0"
          )}
        >
          <button
            type="button"
            className="sidebar-anim buttery-bounce flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/6 hover:text-white"
          >
            <Search size={20} className="sidebar-icon buttery-bounce" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="mb-2">
          <button
            type="button"
            onClick={onNewChat}
            className="sidebar-anim buttery-bounce group relative flex h-11 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/92 transition-all hover:bg-white/[0.08]"
          >
            <span className="pointer-events-none absolute left-0 top-0 flex h-11 w-10 items-center justify-center">
              <SquarePen size={20} className="sidebar-icon buttery-bounce shrink-0" />
            </span>
            <span
              className={cn(
                "ml-10 truncate whitespace-nowrap pr-3 text-[15px] font-medium",
                sidebarTransitionClass,
                isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
              )}
            >
              New chat
            </span>
          </button>
        </div>

        <div className={cn(hasRecentConversations ? "mb-6" : "mb-2")}>
          <button
            type="button"
            className="sidebar-anim buttery-bounce group relative flex h-11 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/72 transition-all hover:bg-white/6 hover:text-white"
          >
            <span className="pointer-events-none absolute left-0 top-0 flex h-11 w-10 items-center justify-center">
              <Server size={20} className="sidebar-icon buttery-bounce shrink-0" />
            </span>
            <span
              className={cn(
                "ml-10 truncate whitespace-nowrap pr-3 text-[15px] font-medium",
                sidebarTransitionClass,
                isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
              )}
            >
              MCP Servers
            </span>
          </button>
        </div>

        {hasRecentConversations && (
          <div
            className={cn(
              "sidebar-anim space-y-0.5 overflow-hidden",
              sidebarTransitionClass,
              isExpanded ? "max-h-[1200px] opacity-100" : "pointer-events-none max-h-0 opacity-0"
            )}
          >
            <h3 className="mb-2 px-3 text-[13px] font-semibold text-white/58">Recents</h3>
            {conversations.map((chat) => {
              const isActionPending = pendingConversationIds.has(chat.id);
              return (
                <div
                  key={chat.id}
                  className={cn(
                    "sidebar-anim group flex min-h-11 w-full items-center rounded-xl text-[15px] transition-colors hover:bg-white/6 hover:text-white",
                    chat.active ? "bg-white/[0.08] text-white" : "text-white/60"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectConversation(chat.id)}
                    className="buttery-bounce min-w-0 flex-1 cursor-pointer px-3 py-2.5 text-left"
                  >
                    <span className="block truncate pr-2 leading-[1.35]">{chat.title}</span>
                  </button>

                  <div className="flex items-center gap-1 pr-1.5">
                    {chat.pinned && (
                      <Pin
                        size={14}
                        className="sidebar-icon shrink-0 text-white/20 transition-colors group-hover:text-white/40"
                        fill="currentColor"
                      />
                    )}

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Actions for ${chat.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/45 opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-white/[0.06] hover:text-white/85 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:bg-white/[0.08] data-[state=open]:text-white/90 data-[state=open]:opacity-100"
                        >
                          <MoreHorizontal className="sidebar-icon h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        side="bottom"
                        sideOffset={6}
                        collisionPadding={10}
                        className="w-56 rounded-2xl border border-white/12 bg-[#171717]/95 p-1.5 text-white shadow-[0_18px_46px_rgba(0,0,0,0.5)] backdrop-blur-xl data-[state=open]:animate-none data-[state=closed]:animate-none"
                      >
                        <DropdownMenuItem
                          disabled={isActionPending}
                          onSelect={() => onTogglePinConversation(chat.id)}
                          className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
                        >
                          <Pin className="mr-2 h-4 w-4 text-white" />
                          <span>{chat.pinned ? "Unpin chat" : "Pin chat"}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={isActionPending}
                          onSelect={() => onRenameConversation(chat.id, chat.title)}
                          className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
                        >
                          <Pencil className="mr-2 h-4 w-4 text-white" />
                          <span>Rename</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={isActionPending}
                          onSelect={() => onShareConversation(chat.id, chat.title)}
                          className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
                        >
                          <Share2 className="mr-2 h-4 w-4 text-white" />
                          <span>Share</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="my-1 bg-white/10" />
                        <DropdownMenuItem
                          disabled={isActionPending}
                          onSelect={() => onDeleteConversation(chat.id, chat.title)}
                          className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-red-400 focus:border-red-500/20 focus:bg-red-500/10 focus:text-red-300"
                        >
                          <Trash2 className="mr-2 h-4 w-4 text-white" />
                          <span>Delete</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isLoading && (
          <p className={cn("px-3 text-[13px] text-white/50", !isExpanded && "opacity-0")}>
            Loading chats...
          </p>
        )}

        {!isLoading && !hasRecentConversations && (
          <p className={cn("px-3 text-[13px] text-white/50", !isExpanded && "opacity-0")}>
            No chats yet.
          </p>
        )}
      </div>

      <div className="mt-auto flex w-full shrink-0 justify-center border-t border-white/[0.05] p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Open settings and help menu"
              className={cn(
                "sidebar-anim buttery-bounce group relative flex h-11 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/70 transition-all hover:bg-white/6 hover:text-white data-[state=open]:bg-white/[0.08] data-[state=open]:text-white",
                isSettingsView && "bg-white/[0.08] text-white"
              )}
            >
              <span className="pointer-events-none absolute left-0 top-0 flex h-11 w-10 items-center justify-center">
                <Settings size={20} className="sidebar-icon buttery-bounce shrink-0" />
              </span>
              <span
                className={cn(
                  "ml-10 truncate whitespace-nowrap pr-3 text-[15px] font-medium",
                  sidebarTransitionClass,
                  isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
                )}
              >
                Settings & help
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align={isExpanded ? "start" : "center"}
            sideOffset={8}
            collisionPadding={10}
            className="w-60 rounded-2xl border border-white/12 bg-[#171717]/95 p-1.5 text-white shadow-[0_18px_46px_rgba(0,0,0,0.5)] backdrop-blur-xl"
          >
            <DropdownMenuItem
              asChild
              className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-3 py-2.5 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
            >
              <Link href="/settings" className="flex items-center">
                <Settings className="mr-2 h-4 w-4 text-white/70" />
                <span>Settings</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={onOpenFeedback}
              className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-3 py-2.5 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
            >
              <MessageSquareText className="mr-2 h-4 w-4 text-white/70" />
              <span>Feedback</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="my-1 bg-white/10" />
            <DropdownMenuItem className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-3 py-2.5 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white">
              <LifeBuoy className="mr-2 h-4 w-4 text-white/70" />
              <span>Help center</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}

function ChatMessageItem({
  message,
  onRepeat,
  isGenerating = false,
  rowClassName,
}: {
  message: MessageRecord;
  onRepeat: (text: string) => void;
  isGenerating?: boolean;
  rowClassName?: string;
}) {
  const isUser = message.role === "user";
  const [animatedText, setAnimatedText] = useState(message.text);
  const assistantText = isUser || !isGenerating ? message.text : animatedText;
  const showStreamingCursor = !isUser && isGenerating && (animatedText.length > 0 || message.text.length > 0);
  const hideUntilFirstToken = !isUser && isGenerating && message.text.length === 0 && animatedText.length === 0;
  const assistantBlocks = useMemo(
    () => (isUser ? [] : parseAssistantContent(assistantText)),
    [assistantText, isUser]
  );
  const assistantActions: Array<{ id: string; icon: LucideIcon; label: string }> = [
    { id: "copy", icon: Copy, label: "Copy" },
    { id: "repeat", icon: RotateCcw, label: "Repeat" },
    { id: "like", icon: ThumbsUp, label: "Like" },
    { id: "dislike", icon: ThumbsDown, label: "Dislike" },
  ];
  const userActions: Array<{ id: string; icon: LucideIcon; label: string }> = [
    { id: "copy", icon: Copy, label: "Copy" },
    { id: "repeat", icon: RotateCcw, label: "Repeat" },
  ];

  useEffect(() => {
    if (isUser || !isGenerating) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setAnimatedText((current) => {
        if (current.length >= message.text.length) {
          window.clearInterval(intervalId);
          return current;
        }

        const remaining = message.text.length - current.length;
        const step = remaining > 30 ? 4 : remaining > 14 ? 3 : 2;
        return message.text.slice(0, current.length + step);
      });
    }, 16);

    return () => window.clearInterval(intervalId);
  }, [isGenerating, isUser, message.text]);

  const handleCopy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      return;
    }
    void navigator.clipboard.writeText(message.text).catch(() => {});
  };

  return (
    <div className={cn("chat-row flex", isUser ? "justify-end" : "justify-start", rowClassName)}>
      <div className={cn("group flex max-w-[760px] flex-col", isUser ? "items-end" : "w-full items-start")}>
        {isUser ? (
          <div className="max-w-[430px] rounded-2xl border border-white/10 bg-[#282A2C] px-4 py-2.5 text-[15px] font-medium leading-[1.45] text-white">
            {message.text}
          </div>
        ) : (
          <div className={cn("w-full max-w-[760px]", hideUntilFirstToken && "h-0 overflow-hidden opacity-0")}>
            <div className="w-full space-y-2.5 text-[16px] leading-[1.65] text-white/90">
              {assistantBlocks.map((block) => {
                if (block.kind === "paragraph") {
                  return (
                    <p key={block.id} className="whitespace-pre-wrap">
                      {block.text}
                    </p>
                  );
                }

                if (block.kind === "ordered-list") {
                  return (
                    <ol
                      key={block.id}
                      start={block.start}
                      className="ml-5 list-decimal space-y-1.5 marker:font-medium marker:text-white/55"
                    >
                      {block.items.map((item, index) => (
                        <li key={`${block.id}-item-${index}`} className="pl-1">
                          {item}
                        </li>
                      ))}
                    </ol>
                  );
                }

                if (block.kind === "table") {
                  const minTableWidth = Math.max(520, block.headers.length * 148);
                  const isDenseTable = block.headers.length >= 6 || block.rows.length >= 14;
                  return (
                    <div
                      key={block.id}
                      className="w-full overflow-hidden rounded-2xl border border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.015))]"
                    >
                      <div className="no-scrollbar max-h-[23rem] overflow-auto">
                        <table
                          className={cn(
                            "w-full border-separate border-spacing-0 text-white/88",
                            isDenseTable ? "text-[12.5px] leading-[1.45]" : "text-[13.5px] leading-[1.5]"
                          )}
                          style={{ minWidth: `${minTableWidth}px` }}
                        >
                          <thead>
                            <tr>
                              {block.headers.map((header, index) => (
                                <th
                                  key={`${block.id}-header-${index}`}
                                  className="sticky top-0 z-10 border-b border-white/12 bg-[linear-gradient(180deg,rgba(20,20,20,0.98),rgba(16,16,16,0.93))] px-3 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-white/72 backdrop-blur supports-[backdrop-filter]:bg-[#141414]/82"
                                >
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={block.headers.length}
                                  className="border-b border-white/[0.06] px-3 py-3 text-center text-[12.5px] text-white/58"
                                >
                                  No data rows
                                </td>
                              </tr>
                            ) : (
                              block.rows.map((row, rowIndex) => (
                                <tr
                                  key={`${block.id}-row-${rowIndex}`}
                                  className={cn(
                                    "transition-colors hover:bg-white/[0.04]",
                                    rowIndex % 2 === 0 ? "bg-black/[0.08]" : "bg-white/[0.02]"
                                  )}
                                >
                                  {row.map((cell, cellIndex) => (
                                    <td
                                      key={`${block.id}-row-${rowIndex}-cell-${cellIndex}`}
                                      className={cn(
                                        "border-b border-white/[0.06] px-3 py-2.5 align-top whitespace-pre-wrap break-words text-white/86",
                                        cellIndex === 0 && "font-medium text-white/92",
                                        isDenseTable ? "max-w-[13rem]" : "max-w-[17rem]"
                                      )}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                }

                if (block.kind === "code") {
                  return <AssistantCodeBlock key={block.id} text={block.text} language={block.language} />;
                }

                return (
                  <ul key={block.id} className="ml-5 list-disc space-y-1.5 marker:text-white/55">
                    {block.items.map((item, index) => (
                      <li key={`${block.id}-item-${index}`} className="pl-1">
                        {item}
                      </li>
                    ))}
                  </ul>
                );
              })}
              {showStreamingCursor && (
                <span className="inline-block h-[1em] w-[2px] align-middle bg-white/60 animate-pulse" />
              )}
            </div>
          </div>
        )}

        {!isUser && !isGenerating && (
          <div className="mt-1 flex items-center gap-1 justify-start">
            {assistantActions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.id === "copy" ? handleCopy : item.id === "repeat" ? () => onRepeat(message.text) : undefined}
                className="buttery-bounce inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/[0.08] hover:text-white/80"
                aria-label={item.label}
                title={item.label}
              >
                <item.icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}

        {isUser && (
          <div className="pointer-events-none mt-1 flex items-center justify-end gap-1 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100">
            {userActions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.id === "copy" ? handleCopy : () => onRepeat(message.text)}
                className="buttery-bounce inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/[0.08] hover:text-white/80"
                aria-label={item.label}
                title={item.label}
              >
                <item.icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ChatLoadingIndicator({
  label,
  variant = "subtle",
  className,
}: {
  label: string;
  variant?: "thinking" | "subtle";
  className?: string;
}) {
  const isThinking = variant === "thinking";

  return (
    <div className={cn("chat-row", className)}>
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "inline-flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 backdrop-blur-sm transition-colors",
          isThinking
            ? "border-white/12 bg-[#17181a]/92 text-white/80"
            : "border-white/10 bg-[#151618]/78 text-white/62"
        )}
      >
        <span className="inline-flex h-3.5 items-end gap-[3px]" aria-hidden="true">
          <span className="h-2 w-[3px] rounded-full bg-white/45 animate-pulse [animation-delay:-0.3s]" />
          <span className="h-3 w-[3px] rounded-full bg-white/62 animate-pulse [animation-delay:-0.15s]" />
          <span className="h-2.5 w-[3px] rounded-full bg-white/78 animate-pulse" />
        </span>
        <span className={cn("text-[12px] font-medium tracking-[0.01em]", isThinking ? "text-white/80" : "text-white/62")}>
          {label}
        </span>
      </div>
    </div>
  );
}

function SettingsWorkspacePanel({
  onBackToChat,
  scrollViewportRef,
}: {
  onBackToChat: () => void;
  scrollViewportRef: { current: HTMLElement | null };
}) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [fullName, setFullName] = useState("Hemanshu");
  const [preferredName, setPreferredName] = useState("Hemanshu");
  const [workFunction, setWorkFunction] = useState("");
  const [responsePreferences, setResponsePreferences] = useState("");
  const [notifyOnResponse, setNotifyOnResponse] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<SettingsSectionId, HTMLDivElement | null>>({
    general: null,
    account: null,
    "api-services": null,
    connectors: null,
    "claude-code": null,
  });

  const initials = useMemo(() => {
    const tokens = fullName
      .trim()
      .split(/\s+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (tokens.length === 0) return "U";
    if (tokens.length === 1) return tokens[0]?.slice(0, 1).toUpperCase() ?? "U";
    return `${tokens[0]?.slice(0, 1) ?? ""}${tokens[1]?.slice(0, 1) ?? ""}`.toUpperCase();
  }, [fullName]);

  const inputClassName =
    "h-11 w-full rounded-xl border border-white/10 bg-[#171717] px-3 text-[15px] text-white outline-none placeholder:text-white/35 focus:border-white/10 focus:bg-[#171717]";
  const sectionCardClass = "rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-8";

  const setSectionRef = useCallback(
    (sectionId: SettingsSectionId) => (node: HTMLDivElement | null) => {
      sectionRefs.current[sectionId] = node;
    },
    []
  );

  const scrollToSection = useCallback((sectionId: SettingsSectionId) => {
    const target = sectionRefs.current[sectionId];
    if (!target) return;
    setActiveSection(sectionId);
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    const root = scrollViewportRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        const topVisible = visibleEntries[0]?.target as HTMLElement | undefined;
        const sectionId = topVisible?.dataset.section as SettingsSectionId | undefined;
        if (sectionId) {
          setActiveSection(sectionId);
        }
      },
      {
        root,
        threshold: [0.2, 0.45, 0.7],
        rootMargin: "-10% 0px -55% 0px",
      }
    );

    (Object.keys(sectionRefs.current) as SettingsSectionId[]).forEach((id) => {
      const node = sectionRefs.current[id];
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [scrollViewportRef]);

  useEffect(() => {
    const activeButton = navRef.current?.querySelector<HTMLButtonElement>(`button[data-nav-id="${activeSection}"]`);
    activeButton?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [activeSection]);

  return (
    <section className="mx-auto w-full max-w-[1120px] px-2 pb-8 pt-6 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[38px] font-semibold tracking-tight text-white/92 sm:text-[42px]">Settings</h1>
        <button
          type="button"
          onClick={onBackToChat}
          className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[13px] font-medium text-white/78"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to chat
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <nav
            ref={navRef}
            className="no-scrollbar flex gap-1 overflow-x-auto pb-1 lg:max-h-[calc(100vh-11rem)] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0"
          >
            {settingsSections.map((section) => (
              <button
                key={section.id}
                data-nav-id={section.id}
                type="button"
                onClick={() => scrollToSection(section.id)}
                className={cn(
                  "inline-flex min-w-max items-center rounded-lg px-3 py-2.5 text-left text-[15px] font-medium lg:flex lg:w-full lg:min-w-0",
                  activeSection === section.id ? "bg-black text-white" : "text-white/68"
                )}
              >
                {section.label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="space-y-6 sm:space-y-8">
          <div ref={setSectionRef("general")} data-section="general" className={sectionCardClass}>
            <section>
              <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">General</h2>
              <p className="mt-1 text-[14px] text-white/52">Profile preferences and response defaults.</p>

              <div className="mt-5 grid gap-4 xl:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-[15px] font-medium text-white/78">Full name</span>
                  <div className="flex h-11 items-center rounded-xl border border-white/10 bg-[#171717] pl-2 pr-3">
                    <span className="mr-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#242424] text-[12px] font-semibold text-white/88">
                      {initials}
                    </span>
                    <input
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      className="h-full w-full bg-transparent text-[15px] text-white outline-none placeholder:text-white/35"
                      placeholder="Enter full name"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-2 block text-[15px] font-medium text-white/78">What should Kora call you?</span>
                  <input
                    value={preferredName}
                    onChange={(event) => setPreferredName(event.target.value)}
                    className={inputClassName}
                    placeholder="Enter preferred name"
                  />
                </label>
              </div>

              <label className="mt-5 block">
                <span className="mb-2 block text-[15px] font-medium text-white/78">What best describes your work?</span>
                <div className="relative">
                  <select
                    value={workFunction}
                    onChange={(event) => setWorkFunction(event.target.value)}
                    className={`${inputClassName} appearance-none pr-10`}
                  >
                    <option value="" disabled>
                      Select your work function
                    </option>
                    {settingsWorkFunctions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                </div>
              </label>

              <label className="mt-5 block">
                <span className="mb-1.5 block text-[15px] font-medium text-white/78">
                  What personal preferences should Kora consider in responses?
                </span>
                <span className="mb-2.5 block text-[14px] text-white/52">
                  Preferences apply to all chats and help keep answers aligned with your style.
                </span>
                <textarea
                  rows={4}
                  value={responsePreferences}
                  onChange={(event) => setResponsePreferences(event.target.value)}
                  placeholder="e.g. Ask clarifying questions before detailed answers."
                  className="w-full resize-none rounded-xl border border-white/10 bg-[#171717] px-3 py-2.5 text-[15px] text-white outline-none placeholder:text-white/35 focus:border-white/10 focus:bg-[#171717]"
                />
              </label>
            </section>

            <div className="my-8 h-px bg-white/10" />

            <section>
              <h3 className="text-[30px] font-semibold tracking-tight text-white/92">Notifications</h3>
              <div className="mt-5 flex items-center justify-between gap-6 rounded-xl border border-white/10 px-1 py-1">
                <div>
                  <p className="text-[16px] font-semibold text-white/90">Response completions</p>
                  <p className="mt-1 max-w-[760px] text-[14px] leading-relaxed text-white/56">
                    Get notified when a response finishes. Useful for longer tasks and multi-step tool execution.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={notifyOnResponse}
                  onClick={() => setNotifyOnResponse((current) => !current)}
                  className={cn(
                    "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border",
                    notifyOnResponse ? "border-white/35 bg-white/85" : "border-white/15 bg-black"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-5 w-5 rounded-full",
                      notifyOnResponse ? "translate-x-[1.45rem] bg-black" : "translate-x-1 bg-white"
                    )}
                  />
                </button>
              </div>
            </section>

            <div className="my-8 h-px bg-white/10" />

            <section>
              <h3 className="text-[30px] font-semibold tracking-tight text-white/92">Appearance</h3>
              <p className="mt-1 text-[14px] text-white/56">Dark mode is currently the only available appearance.</p>

              <div className="mt-4 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-white/92">Dark mode</span>
                    <Check className="h-3.5 w-3.5 text-white/85" />
                  </div>
                  <span className="rounded-full border border-white/15 bg-black px-2 py-0.5 text-[11px] font-medium text-white/65">
                    Active
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-white/50">Matches the current workspace theme.</p>
              </div>
            </section>
          </div>

          <div ref={setSectionRef("account")} data-section="account" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Account</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Manage identity, security settings, and connected account metadata.
            </p>
          </div>

          <div ref={setSectionRef("api-services")} data-section="api-services" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">API Services</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Configure personal OpenAI, Claude, and Gemini API credentials. Model choice appears in the chat composer.
            </p>
          </div>

          <div ref={setSectionRef("connectors")} data-section="connectors" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Integrations</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Integrations and external services connected to your workspace.
            </p>
          </div>

          <div ref={setSectionRef("claude-code")} data-section="claude-code" className={sectionCardClass}>
            <div className="flex items-center gap-2.5">
              <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Kora CLI Studio</h2>
              <span className="rounded-full border border-white/16 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-white/70">
                Coming soon
              </span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              CLI workflows and terminal-native controls are not available yet.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ToolExecutionPanel() {
  const completedPlanCount = toolPlanItems.filter((item) => item.state === "done").length;
  const selectedToolCount = toolSelectionItems.filter((item) => item.selected).length;
  const planRows: TraceRow[] = toolPlanItems.map((item, index) => ({
    id: item.id,
    badge: String(index + 1),
    title: item.label,
    detail:
      index === 0
        ? "Normalize the city and country from user request."
        : index === 1
          ? "Choose MCP weather tool with best schema match."
          : "Compose concise response from tool payload.",
    meta: item.state === "done" ? "Done" : "Pending",
    metaTone: item.state === "done" ? "success" : "default",
    state: item.state === "done" ? "done" : "queued",
  }));

  const selectionRows: TraceRow[] = toolSelectionItems.map((tool, index) => ({
    id: tool.id,
    badge: `${index + 1}`,
    title: tool.name,
    detail: tool.note,
    meta: tool.selected ? "Selected" : "Skipped",
    metaTone: tool.selected ? "success" : "default",
    state: tool.selected ? "done" : "skipped",
  }));

  const executionRows: TraceRow[] = webSearchExecution.results.map((result) => ({
    id: result.id,
    badge: result.source,
    title: result.title,
    detail:
      result.id === "r3"
        ? "Extracting and validating details from source."
        : result.id === "r4" || result.id === "r5"
          ? "Waiting in queue for next fetch cycle."
          : "Indexed and added to result context.",
    meta:
      result.id === "r3" ? "Running" : result.id === "r4" || result.id === "r5" ? "Queued" : result.domain,
    metaTone: result.id === "r3" ? "accent" : result.id === "r4" || result.id === "r5" ? "default" : "success",
    state: result.id === "r3" ? "running" : result.id === "r4" || result.id === "r5" ? "queued" : "done",
  }));

  const executionTimeline: AgentTimelineItem[] = [
    {
      id: "trace-plan",
      kind: "trace",
      data: {
        id: "trace-plan",
        title: "Planned the workflow",
        query: "Mapped execution path before calling any MCP tool.",
        countLabel: `${completedPlanCount}/${toolPlanItems.length} items`,
        status: "completed",
        statusDetail: "3 tasks complete",
        completionLabel: "Plan ready",
        icon: ListChecks,
        rows: planRows,
      },
    },
    {
      id: "note-after-plan",
      kind: "note",
      message: "Agent validated the plan and prepared tool shortlist.",
    },
    {
      id: "trace-selection",
      kind: "trace",
      data: {
        id: "trace-selection",
        title: "Selected tools",
        query: "Evaluated available tools and kept only relevant matches.",
        countLabel: `${selectedToolCount}/${toolSelectionItems.length} selected`,
        status: "completed",
        statusDetail: "Primary tool locked",
        completionLabel: "Selection complete",
        icon: Wrench,
        rows: selectionRows,
      },
    },
    {
      id: "note-after-selection",
      kind: "note",
      message: "Chosen tool queued. Agent started live execution.",
    },
    {
      id: "trace-execution",
      kind: "trace",
      data: {
        id: "trace-execution",
        title: webSearchExecution.label,
        query: webSearchExecution.query,
        countLabel: `${webSearchExecution.results.length} results`,
        status: "running",
        statusDetail: "2/5 processed",
        completionLabel: "Execution in progress",
        icon: Globe,
        rows: executionRows,
      },
    },
  ];

  const traceItems = executionTimeline.filter(
    (item): item is Extract<AgentTimelineItem, { kind: "trace" }> => item.kind === "trace"
  );

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(traceItems.map((item) => [item.id, item.id !== "trace-selection"]))
  );

  const toggleSection = (key: string) => {
    setOpenSections((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  return (
    <section className="chat-row">
      <div className="space-y-1.5">
        {executionTimeline.map((item, index) => (
          <div key={item.id} className={cn("relative pl-8", item.kind === "note" && "py-0.5")}>
            {index < executionTimeline.length - 1 && (
              <span
                className={cn(
                  "absolute left-[10px] w-px bg-white/[0.14]",
                  item.kind === "trace" ? "bottom-0 top-8" : "bottom-0 top-0"
                )}
              />
            )}

            {item.kind === "trace" ? (
              <>
                <span className="absolute left-0 top-2.5 inline-flex h-5.5 w-5.5 items-center justify-center text-white/78">
                  <item.data.icon className="h-3.5 w-3.5" />
                </span>
                <TraceSection
                  data={item.data}
                  isOpen={openSections[item.id] ?? true}
                  onToggle={() => toggleSection(item.id)}
                />
              </>
            ) : (
              <p className="py-2 text-[12.5px] leading-relaxed text-white/66">{item.message}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function ChatComposer({
  value,
  onChange,
  onSend,
  modelGroups,
  selectedModel,
  onSelectModel,
  isSending,
  isHero,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  modelGroups: ComposerModelGroup[];
  selectedModel: string | null;
  onSelectModel: (modelId: string) => void;
  isSending: boolean;
  isHero: boolean;
}) {
  const [isFocused, setIsFocused] = useState(false);
  const composerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const maxTextareaHeight = 152;
  const hasModelGroups = modelGroups.length > 0;
  const selectedModelLabel = useMemo(() => {
    if (!selectedModel) {
      return null;
    }
    for (const group of modelGroups) {
      if (group.models.includes(selectedModel)) {
        return `${group.providerLabel} · ${selectedModel}`;
      }
    }
    return null;
  }, [modelGroups, selectedModel]);

  useEffect(() => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    textarea.style.height = "auto";
    const nextHeight = Math.min(textarea.scrollHeight, maxTextareaHeight);
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxTextareaHeight ? "auto" : "hidden";
  }, [maxTextareaHeight, value]);

  useGSAP(
    () => {
      if (!composerRef.current) return;

      gsap.to(composerRef.current, {
        borderColor: isFocused ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.12)",
        backgroundColor: isFocused ? "rgba(28,28,28,0.96)" : "rgba(22,22,22,0.92)",
        duration: 0.28,
        ease: "power2.out",
      });
    },
    { dependencies: [isFocused], scope: composerRef }
  );

  return (
    <div
      ref={composerRef}
      className="flex min-h-[104px] flex-col rounded-[24px] border border-white/12 bg-[#17181a]/92 px-5 pb-3.5 pt-3.5 backdrop-blur-xl"
    >
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          event.target.style.height = "auto";
          const nextHeight = Math.min(event.target.scrollHeight, maxTextareaHeight);
          event.target.style.height = `${nextHeight}px`;
          event.target.style.overflowY =
            event.target.scrollHeight > maxTextareaHeight ? "auto" : "hidden";
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSend();
          }
        }}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={isHero ? "How can I help you today?" : "Message Kora AI"}
        className="min-h-[40px] max-h-[152px] w-full resize-none bg-transparent text-[16px] leading-relaxed text-white placeholder:text-white/46 focus:outline-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      />

      <div className="mt-auto flex items-center justify-between pt-2.5">
        <button
          type="button"
          className="buttery-bounce inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/62 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Attach tool input"
        >
          <Plus className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={!hasModelGroups}
                className={cn(
                  "buttery-bounce inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 px-3 text-[12px] font-medium transition-colors",
                  hasModelGroups
                    ? "cursor-pointer text-white/72 hover:bg-white/10 hover:text-white"
                    : "cursor-not-allowed text-white/38"
                )}
                aria-label="Choose model"
              >
                <span className="max-w-[220px] truncate">
                  {selectedModelLabel ?? (hasModelGroups ? "Select model" : "Add API key in settings")}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-white/55" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              side="top"
              sideOffset={8}
              className="max-h-80 w-[320px] overflow-y-auto rounded-xl border border-white/12 bg-[#171717]/95 p-1.5 text-white shadow-[0_18px_46px_rgba(0,0,0,0.5)] backdrop-blur-xl"
            >
              {!hasModelGroups ? (
                <p className="px-2.5 py-2 text-[12px] text-white/60">No provider configured in API Services.</p>
              ) : (
                modelGroups.map((group, index) => (
                  <div key={group.providerId}>
                    {index > 0 ? <DropdownMenuSeparator className="my-1 bg-white/10" /> : null}
                    <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] uppercase tracking-[0.08em] text-white/45">
                      {group.providerLabel}
                    </DropdownMenuLabel>
                    {group.models.map((modelId) => (
                      <DropdownMenuItem
                        key={`${group.providerId}-${modelId}`}
                        onSelect={() => onSelectModel(modelId)}
                        className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[12px] text-white/82 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
                      >
                        <span className="mr-1.5 inline-flex h-3.5 w-3.5 items-center justify-center">
                          {selectedModel === modelId ? <Check className="h-3.5 w-3.5 text-white" /> : null}
                        </span>
                        <span className="truncate">{modelId}</span>
                      </DropdownMenuItem>
                    ))}
                  </div>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            onClick={onSend}
            disabled={!value.trim() || isSending}
            className={cn(
              "buttery-bounce inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all",
              value.trim() && !isSending
                ? "bg-white text-black"
                : "cursor-not-allowed bg-white/10 text-white/35"
            )}
            aria-label="Send message"
          >
            {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ChatWorkspace({ chatIDHash }: { chatIDHash?: string }) {
  const router = useRouter();
  const isNewRoute = !chatIDHash;
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const settingsViewportRef = useRef<HTMLElement>(null);
  const threadsRequestRef = useRef(0);
  const messagesRequestRef = useRef(0);
  const isStreamingRef = useRef(false);
  const hasLoadedThreadsRef = useRef(false);
  const pendingConversationIdsRef = useRef<Set<string>>(new Set());
  const threadsCacheRef = useRef<ThreadsCacheState | null>(sharedChatStore.threadsCache);
  const messagesCacheRef = useRef<Map<string, MessagesCacheState>>(sharedChatStore.messagesCache);
  const lastThreadsRefreshAtRef = useRef(sharedChatStore.lastThreadsRefreshAt);

  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [activeView, setActiveView] = useState<WorkspaceView>("chat");
  const [threads, setThreads] = useState<ThreadRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState("");
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [heroCopy, setHeroCopy] = useState<HeroCopy>(() => pickRandomHeroCopy());
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [pinnedThreadIds, setPinnedThreadIds] = useState<string[]>([]);
  const [pendingConversationIds, setPendingConversationIds] = useState<string[]>([]);
  const [renameDialogState, setRenameDialogState] = useState<{ threadId: string; currentTitle: string } | null>(
    null
  );
  const [renameDraftTitle, setRenameDraftTitle] = useState("");
  const [renameDialogError, setRenameDialogError] = useState<string | null>(null);
  const [isRenamingConversation, setIsRenamingConversation] = useState(false);
  const [shareDialogState, setShareDialogState] = useState<{ threadId: string; title: string } | null>(null);
  const [shareExpirationOption, setShareExpirationOption] = useState<ShareExpirationOption>("7d");
  const [shareDialogError, setShareDialogError] = useState<string | null>(null);
  const [isCreatingShareLink, setIsCreatingShareLink] = useState(false);
  const [generatedShareLink, setGeneratedShareLink] = useState<string | null>(null);
  const [generatedShareExpiresAt, setGeneratedShareExpiresAt] = useState<number | null>(null);
  const [isShareLinkCopied, setIsShareLinkCopied] = useState(false);
  const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("feature_request");
  const [feedbackArea, setFeedbackArea] = useState<ImprovementArea>("tool_generation");
  const [feedbackRating, setFeedbackRating] = useState(4);
  const [feedbackImpactScore, setFeedbackImpactScore] = useState(3);
  const [feedbackUrgencyScore, setFeedbackUrgencyScore] = useState(3);
  const [feedbackRequestedFeature, setFeedbackRequestedFeature] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackDialogError, setFeedbackDialogError] = useState<string | null>(null);
  const [feedbackDialogSuccessPriority, setFeedbackDialogSuccessPriority] = useState<FeedbackPriority | null>(null);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [composerModelGroups, setComposerModelGroups] = useState<ComposerModelGroup[]>([]);
  const [selectedComposerModel, setSelectedComposerModel] = useState<string | null>(null);
  const isSettingsView = activeView === "settings";
  const isFreshChat = isNewRoute && activeThreadId === null && !isLoadingMessages && !isSending;
  const showConversationLoader =
    isLoadingMessages || (!isNewRoute && isLoadingThreads && messages.length === 0 && !isSending);
  const showExecutionTrace = process.env.NEXT_PUBLIC_CHAT_SHOW_EXECUTION_TRACE === "true";
  const shouldShowScrollToBottom =
    !isFreshChat && !showConversationLoader && messages.length > 0 && showScrollToBottom;
  const feedbackMessageLength = feedbackMessage.trim().length;
  const activeStreamingAssistantMessage = useMemo(() => {
    if (!isSending) return null;
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message?.role === "assistant") {
        return message;
      }
    }
    return null;
  }, [isSending, messages]);
  const activeStreamingAssistantId = activeStreamingAssistantMessage?.id ?? null;
  const showThinkingLoader = isSending && (activeStreamingAssistantMessage?.text.length ?? 0) === 0;

  const syncScrollToBottomVisibility = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      setShowScrollToBottom(false);
      return;
    }

    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    setShowScrollToBottom(distanceFromBottom > 120);
  }, []);

  const handleScrollToBottom = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    viewport.scrollTo({
      top: viewport.scrollHeight,
      behavior: "smooth",
    });
    setShowScrollToBottom(false);
  }, []);

  const pendingConversationIdSet = useMemo(
    () => new Set<string>(pendingConversationIds),
    [pendingConversationIds]
  );

  const conversations = useMemo<SidebarConversation[]>(() => {
    const pinnedSet = new Set<string>(pinnedThreadIds);
    const sortedThreads = [...threads].sort((left, right) => {
      const leftPinned = pinnedSet.has(left.id);
      const rightPinned = pinnedSet.has(right.id);
      if (leftPinned !== rightPinned) {
        return leftPinned ? -1 : 1;
      }
      return right.updatedAt - left.updatedAt;
    });

    return sortedThreads.map((thread) => ({
      id: thread.id,
      title: thread.title,
      updatedAt: formatRelativeTime(thread.updatedAt),
      pinned: pinnedSet.has(thread.id),
      active: thread.id === activeThreadId,
    }));
  }, [threads, activeThreadId, pinnedThreadIds]);

  const setThreadsCache = useCallback((nextCache: ThreadsCacheState | null) => {
    threadsCacheRef.current = nextCache;
    sharedChatStore.threadsCache = nextCache;
  }, []);

  const setLastThreadsRefreshAt = useCallback((nextTimestamp: number) => {
    lastThreadsRefreshAtRef.current = nextTimestamp;
    sharedChatStore.lastThreadsRefreshAt = nextTimestamp;
  }, []);

  const clearAllChatCaches = useCallback(() => {
    setThreadsCache(null);
    messagesCacheRef.current.clear();
    sharedChatStore.messagesCache.clear();
    setLastThreadsRefreshAt(0);
  }, [setLastThreadsRefreshAt, setThreadsCache]);

  const startConversationAction = useCallback((threadId: string) => {
    if (pendingConversationIdsRef.current.has(threadId)) {
      return false;
    }

    const nextPendingIds = new Set(pendingConversationIdsRef.current);
    nextPendingIds.add(threadId);
    pendingConversationIdsRef.current = nextPendingIds;
    setPendingConversationIds(Array.from(nextPendingIds));
    return true;
  }, []);

  const finishConversationAction = useCallback((threadId: string) => {
    if (!pendingConversationIdsRef.current.has(threadId)) {
      return;
    }

    const nextPendingIds = new Set(pendingConversationIdsRef.current);
    nextPendingIds.delete(threadId);
    pendingConversationIdsRef.current = nextPendingIds;
    setPendingConversationIds(Array.from(nextPendingIds));
  }, []);

  useEffect(() => {
    setPinnedThreadIds(readPinnedThreadIdsFromStorage());
  }, []);

  const syncComposerModelGroups = useCallback(() => {
    const payload = readApiServicesStorage();
    const groups = buildComposerModelGroupsFromPayload(payload);
    setComposerModelGroups(groups);
    setSelectedComposerModel((current) => {
      if (current && groups.some((group) => group.models.includes(current))) {
        return current;
      }
      const preferredProviderId = payload?.preferredProvider;
      if (preferredProviderId) {
        const preferredGroup = groups.find((group) => group.providerId === preferredProviderId);
        if (preferredGroup?.models[0]) {
          return preferredGroup.models[0];
        }
      }
      return groups[0]?.models[0] ?? null;
    });
  }, []);

  useEffect(() => {
    syncComposerModelGroups();
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key && event.key !== API_SERVICES_STORAGE_KEY) {
        return;
      }
      syncComposerModelGroups();
    };
    const handleWindowFocus = () => {
      syncComposerModelGroups();
    };
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("focus", handleWindowFocus);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [syncComposerModelGroups]);

  useEffect(() => {
    writePinnedThreadIdsToStorage(pinnedThreadIds);
  }, [pinnedThreadIds]);

  useEffect(() => {
    if (threads.length === 0) {
      return;
    }
    const existingIds = new Set(threads.map((thread) => thread.id));
    setPinnedThreadIds((current) => {
      const next = current.filter((threadId) => existingIds.has(threadId));
      return next.length === current.length ? current : next;
    });
  }, [threads]);

  const applyThreadsToState = useCallback(
    (nextThreads: ThreadRecord[], preferredThreadId?: string | null) => {
      setThreads(nextThreads);

      const routeMatchedThreadId =
        chatIDHash
          ? (nextThreads.find((thread) => encodeChatIdHash(thread.id) === chatIDHash)?.id ?? null)
          : null;

      setActiveThreadId((current) => {
        if (chatIDHash) {
          return routeMatchedThreadId;
        }
        if (preferredThreadId && nextThreads.some((thread) => thread.id === preferredThreadId)) {
          return preferredThreadId;
        }
        if (isNewRoute) {
          return null;
        }
        if (current && nextThreads.some((thread) => thread.id === current)) {
          return current;
        }
        return nextThreads[0]?.id ?? null;
      });
    },
    [chatIDHash, isNewRoute]
  );

  const loadThreads = useCallback(
    async (options?: LoadThreadsOptions) => {
      const preferredThreadId = options?.preferredThreadId;
      const silent = options?.silent ?? false;
      const force = options?.force ?? false;
      const requestId = ++threadsRequestRef.current;

      const cachedThreads = threadsCacheRef.current;
      const now = Date.now();
      const hasFreshThreadsCache =
        !force &&
        cachedThreads !== null &&
        now - cachedThreads.fetchedAt < THREADS_CACHE_TTL_MS;

      if (hasFreshThreadsCache) {
        if (requestId !== threadsRequestRef.current) {
          return;
        }
        setLastThreadsRefreshAt(Date.now());
        applyThreadsToState(cachedThreads.data, preferredThreadId);
        if (!silent) {
          setIsLoadingThreads(false);
        }
        return;
      }

      if (!silent) {
        setIsLoadingThreads(true);
      }

      try {
        const shouldReuseInFlightRequest = !force && sharedChatStore.threadsFetchPromise !== null;
        const requestPromise =
          shouldReuseInFlightRequest && sharedChatStore.threadsFetchPromise
            ? sharedChatStore.threadsFetchPromise
            : (async (): Promise<ThreadsFetchResponse> => {
                const usedEtag = threadsCacheRef.current?.etag ?? null;
                const response = await fetch("/api/chat/threads?limit=60", {
                  cache: "no-store",
                  headers: usedEtag ? { "If-None-Match": usedEtag } : undefined,
                });
                const payload =
                  response.status === 304 ? null : await readJsonResponse<ThreadsResponsePayload>(response);
                return { response, payload, usedEtag };
              })();

        if (!shouldReuseInFlightRequest) {
          sharedChatStore.threadsFetchPromise = requestPromise;
        }

        let fetched: ThreadsFetchResponse;
        try {
          fetched = await requestPromise;
        } finally {
          if (sharedChatStore.threadsFetchPromise === requestPromise) {
            sharedChatStore.threadsFetchPromise = null;
          }
        }

        const { response, payload, usedEtag } = fetched;
        const latestCachedThreads = threadsCacheRef.current;

        if (response.status === 304 && latestCachedThreads) {
          if (requestId !== threadsRequestRef.current) {
            return;
          }
          setThreadsCache({
            data: latestCachedThreads.data,
            fetchedAt: Date.now(),
            etag: latestCachedThreads.etag ?? usedEtag,
          });
          setLastThreadsRefreshAt(Date.now());
          applyThreadsToState(latestCachedThreads.data, preferredThreadId);
          return;
        }

        if (!response.ok) {
          if (response.status === 401) {
            clearAllChatCaches();
          }
          throw new Error(payload?.error ?? "Unable to load chats.");
        }

        if (requestId !== threadsRequestRef.current) {
          return;
        }

        const nextThreads = payload?.threads ?? [];
        setThreadsCache({
          data: nextThreads,
          fetchedAt: Date.now(),
          etag: response.headers.get("ETag"),
        });
        setLastThreadsRefreshAt(Date.now());
        applyThreadsToState(nextThreads, preferredThreadId);
      } catch (error) {
        if (requestId === threadsRequestRef.current) {
          if (!silent) {
            setErrorMessage(error instanceof Error ? error.message : "Unable to load chats.");
          }
        }
      } finally {
        if (requestId === threadsRequestRef.current && !silent) {
          setIsLoadingThreads(false);
        }
      }
    },
    [applyThreadsToState, clearAllChatCaches, setLastThreadsRefreshAt, setThreadsCache]
  );

  const loadMessages = useCallback(async (threadId: string, options?: LoadMessagesOptions) => {
    const force = options?.force ?? false;
    const requestId = ++messagesRequestRef.current;

    const cachedMessages = messagesCacheRef.current.get(threadId) ?? null;
    const now = Date.now();
    const hasFreshMessagesCache =
      !force &&
      cachedMessages !== null &&
      cachedMessages.data.length > 0 &&
      now - cachedMessages.fetchedAt < MESSAGES_CACHE_TTL_MS;

    if (hasFreshMessagesCache) {
      if (requestId !== messagesRequestRef.current) {
        return;
      }
      setMessages(cachedMessages.data);
      setIsLoadingMessages(false);
      return;
    }

    setIsLoadingMessages(true);

    try {
      const response = await fetch(`/api/chat/messages?threadId=${encodeURIComponent(threadId)}`, {
        cache: "no-store",
        headers: cachedMessages?.etag ? { "If-None-Match": cachedMessages.etag } : undefined,
      });

      if (response.status === 304 && cachedMessages) {
        if (requestId !== messagesRequestRef.current) {
          return;
        }
        messagesCacheRef.current.set(threadId, {
          data: cachedMessages.data,
          fetchedAt: Date.now(),
          etag: cachedMessages.etag,
        });
        setMessages(cachedMessages.data);
        return;
      }

      const payload = await readJsonResponse<MessagesResponsePayload>(response);

      if (!response.ok) {
        if (response.status === 401) {
          clearAllChatCaches();
        }
        throw new Error(payload?.error ?? "Unable to load messages.");
      }

      if (requestId !== messagesRequestRef.current) {
        return;
      }

      const mapped: MessageRecord[] =
        payload?.messages
          ?.filter((message) => message.role === "user" || message.role === "assistant")
          .map((message) => ({
            id: message.id,
            role: message.role as "user" | "assistant",
            text: message.content,
            createdAt: message.createdAt,
          })) ?? [];

      setMessages(mapped);
      messagesCacheRef.current.set(threadId, {
        data: mapped,
        fetchedAt: Date.now(),
        etag: response.headers.get("ETag"),
      });
    } catch (error) {
      if (requestId === messagesRequestRef.current) {
        setErrorMessage(error instanceof Error ? error.message : "Unable to load messages.");
      }
    } finally {
      if (requestId === messagesRequestRef.current) {
        setIsLoadingMessages(false);
      }
    }
  }, [clearAllChatCaches]);

  useEffect(() => {
    if (hasLoadedThreadsRef.current) {
      return;
    }
    hasLoadedThreadsRef.current = true;
    if (threadsCacheRef.current) {
      applyThreadsToState(threadsCacheRef.current.data);
      setIsLoadingThreads(false);
      setLastThreadsRefreshAt(Date.now());
      return;
    }
    void loadThreads();
  }, [applyThreadsToState, loadThreads, setLastThreadsRefreshAt]);

  useEffect(() => {
    const refreshThreadsOnFocus = () => {
      if (document.visibilityState !== "visible") {
        return;
      }

      const now = Date.now();
      if (now - lastThreadsRefreshAtRef.current < FOCUS_REFRESH_THROTTLE_MS) {
        return;
      }

      void loadThreads({ preferredThreadId: activeThreadId, silent: true });
    };

    window.addEventListener("focus", refreshThreadsOnFocus);
    document.addEventListener("visibilitychange", refreshThreadsOnFocus);

    return () => {
      window.removeEventListener("focus", refreshThreadsOnFocus);
      document.removeEventListener("visibilitychange", refreshThreadsOnFocus);
    };
  }, [activeThreadId, loadThreads]);

  useEffect(() => {
    if (!chatIDHash || isLoadingThreads) {
      return;
    }

    const routeMatchedThreadId =
      threads.find((thread) => encodeChatIdHash(thread.id) === chatIDHash)?.id ?? null;

    if (!routeMatchedThreadId) {
      const routeMatchesActiveThread =
        activeThreadId !== null && encodeChatIdHash(activeThreadId) === chatIDHash;
      if (routeMatchesActiveThread || isSending || isStreamingRef.current) {
        return;
      }
      setActiveThreadId(null);
      setMessages([]);
      router.replace("/new");
      return;
    }

    setActiveThreadId((current) => (current === routeMatchedThreadId ? current : routeMatchedThreadId));
  }, [activeThreadId, chatIDHash, isLoadingThreads, isSending, router, threads]);

  useEffect(() => {
    if (!activeThreadId) {
      messagesRequestRef.current += 1;
      setIsLoadingMessages(false);
      setMessages([]);
      setShowScrollToBottom(false);
      return;
    }

    if (isStreamingRef.current) {
      return;
    }

    setShowScrollToBottom(false);
    const cachedMessages = messagesCacheRef.current.get(activeThreadId);
    if (cachedMessages) {
      setMessages(cachedMessages.data);
    } else {
      setMessages([]);
    }
    void loadMessages(activeThreadId);
  }, [activeThreadId, loadMessages]);

  useEffect(() => {
    if (!activeThreadId || isSending || isLoadingMessages || messages.length === 0) {
      return;
    }

    const current = messagesCacheRef.current.get(activeThreadId);
    messagesCacheRef.current.set(activeThreadId, {
      data: messages,
      fetchedAt: Date.now(),
      etag: current?.etag ?? null,
    });
  }, [activeThreadId, isLoadingMessages, isSending, messages]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    const handleScroll = () => {
      syncScrollToBottomVisibility();
    };

    handleScroll();
    viewport.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);

    return () => {
      viewport.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, [syncScrollToBottomVisibility]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    viewport.scrollTo({
      top: viewport.scrollHeight,
      behavior: "smooth",
    });
    const frameId = window.requestAnimationFrame(syncScrollToBottomVisibility);
    return () => window.cancelAnimationFrame(frameId);
  }, [messages, isSending, syncScrollToBottomVisibility]);

  const handleTogglePinConversation = useCallback((threadId: string) => {
    if (pendingConversationIdsRef.current.has(threadId)) {
      return;
    }

    setErrorMessage(null);
    setPinnedThreadIds((current) =>
      current.includes(threadId) ? current.filter((id) => id !== threadId) : [threadId, ...current]
    );
  }, []);

  const handleOpenRenameConversation = useCallback((threadId: string, currentTitle: string) => {
    if (!threadId || pendingConversationIdsRef.current.has(threadId)) {
      return;
    }

    setRenameDialogState({ threadId, currentTitle });
    setRenameDraftTitle(currentTitle);
    setRenameDialogError(null);
  }, []);

  const handleSubmitRenameConversation = useCallback(async () => {
    if (!renameDialogState || isRenamingConversation) {
      return;
    }

    const threadId = renameDialogState.threadId;
    const currentTitle = renameDialogState.currentTitle;
    const nextTitle = normalizeThreadTitleInput(renameDraftTitle);

    if (!nextTitle) {
      setRenameDialogError("Chat title cannot be empty.");
      return;
    }

    if (nextTitle === currentTitle) {
      setRenameDialogState(null);
      setRenameDialogError(null);
      return;
    }

    if (!startConversationAction(threadId)) {
      return;
    }

    setIsRenamingConversation(true);
    setRenameDialogError(null);

    try {
      setErrorMessage(null);
      const response = await fetch("/api/chat/threads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId, title: nextTitle }),
      });
      const payload = await readJsonResponse<{ error?: string; thread?: ThreadRecord }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Unable to rename chat.");
      }

      const updatedThread = payload?.thread;
      if (updatedThread) {
        setThreads((current) =>
          current.map((thread) => (thread.id === threadId ? { ...thread, ...updatedThread } : thread))
        );

        const cachedThreads = threadsCacheRef.current;
        if (cachedThreads) {
          setThreadsCache({
            data: cachedThreads.data.map((thread) =>
              thread.id === threadId ? { ...thread, ...updatedThread } : thread
            ),
            fetchedAt: Date.now(),
            etag: null,
          });
          setLastThreadsRefreshAt(Date.now());
        }
      } else {
        await loadThreads({ preferredThreadId: activeThreadId ?? threadId, force: true, silent: true });
      }

      setRenameDialogState(null);
    } catch (error) {
      setRenameDialogError(error instanceof Error ? error.message : "Unable to rename chat.");
    } finally {
      setIsRenamingConversation(false);
      finishConversationAction(threadId);
    }
  }, [
    activeThreadId,
    finishConversationAction,
    isRenamingConversation,
    loadThreads,
    renameDialogState,
    renameDraftTitle,
    setLastThreadsRefreshAt,
    setThreadsCache,
    startConversationAction,
  ]);

  const handleOpenShareConversation = useCallback((threadId: string, title: string) => {
    if (!threadId || pendingConversationIdsRef.current.has(threadId)) {
      return;
    }

    setShareDialogState({ threadId, title });
    setShareDialogError(null);
    setShareExpirationOption("7d");
    setGeneratedShareLink(null);
    setGeneratedShareExpiresAt(null);
    setIsShareLinkCopied(false);
  }, []);

  const handleCreateShareLink = useCallback(async () => {
    if (!shareDialogState || isCreatingShareLink) {
      return;
    }

    const threadId = shareDialogState.threadId;
    if (!startConversationAction(threadId)) {
      return;
    }

    setIsCreatingShareLink(true);
    setShareDialogError(null);

    try {
      const response = await fetch("/api/chat/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId,
          expiration: shareExpirationOption,
        }),
      });
      const payload = await readJsonResponse<{ error?: string; shareUrl?: string; expiresAt?: number | null }>(
        response
      );
      if (!response.ok || !payload?.shareUrl) {
        throw new Error(payload?.error ?? "Unable to create share link.");
      }

      setGeneratedShareLink(payload.shareUrl);
      setGeneratedShareExpiresAt(typeof payload.expiresAt === "number" ? payload.expiresAt : null);
      setIsShareLinkCopied(false);
    } catch (error) {
      setShareDialogError(error instanceof Error ? error.message : "Unable to create share link.");
    } finally {
      setIsCreatingShareLink(false);
      finishConversationAction(threadId);
    }
  }, [
    finishConversationAction,
    isCreatingShareLink,
    shareDialogState,
    shareExpirationOption,
    startConversationAction,
  ]);

  const handleCopyShareLink = useCallback(async () => {
    if (!generatedShareLink || !navigator.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(generatedShareLink);
      setIsShareLinkCopied(true);
      window.setTimeout(() => setIsShareLinkCopied(false), 1800);
    } catch {
      setShareDialogError("Unable to copy link to clipboard.");
    }
  }, [generatedShareLink]);

  const resetFeedbackDialogForm = useCallback(() => {
    setFeedbackType("feature_request");
    setFeedbackArea("tool_generation");
    setFeedbackRating(4);
    setFeedbackImpactScore(3);
    setFeedbackUrgencyScore(3);
    setFeedbackRequestedFeature("");
    setFeedbackMessage("");
    setFeedbackDialogError(null);
    setFeedbackDialogSuccessPriority(null);
  }, []);

  const handleOpenFeedbackDialog = useCallback(() => {
    setActiveView("chat");
    setFeedbackDialogError(null);
    if (feedbackDialogSuccessPriority) {
      resetFeedbackDialogForm();
    }
    setIsFeedbackDialogOpen(true);
  }, [feedbackDialogSuccessPriority, resetFeedbackDialogForm]);

  const handleCloseFeedbackDialog = useCallback(() => {
    if (isSubmittingFeedback) {
      return;
    }
    setIsFeedbackDialogOpen(false);
    setFeedbackDialogError(null);
  }, [isSubmittingFeedback]);

  const handleSubmitFeedback = useCallback(async () => {
    if (isSubmittingFeedback) {
      return;
    }

    const normalizedMessage = feedbackMessage.trim();
    const normalizedRequestedFeature = feedbackRequestedFeature.trim();

    if (feedbackType === "feature_request" && !normalizedRequestedFeature) {
      setFeedbackDialogError("Add the feature you want so we can prioritize it.");
      return;
    }

    if (!normalizedMessage) {
      setFeedbackDialogError("Share what should improve so we can act on it.");
      return;
    }

    if (normalizedMessage.length < 12) {
      setFeedbackDialogError("Please add a bit more detail (at least 12 characters).");
      return;
    }

    if (!convexClient) {
      setFeedbackDialogError("Feedback service is unavailable right now. Please try again.");
      return;
    }

    setIsSubmittingFeedback(true);
    setFeedbackDialogError(null);

    try {
      const result = (await convexClient.mutation(submitFeedbackMutationRef, {
        feedbackType,
        improvementArea: feedbackArea,
        rating: feedbackRating,
        impactScore: feedbackImpactScore,
        urgencyScore: feedbackUrgencyScore,
        requestedFeature: normalizedRequestedFeature || undefined,
        message: normalizedMessage,
        source: "chat_workspace_feedback_modal",
        pagePath: typeof window !== "undefined" ? window.location.pathname : undefined,
        sessionState: "authenticated",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      })) as { improvementPriority: FeedbackPriority };

      setFeedbackDialogSuccessPriority(result.improvementPriority);
    } catch (error) {
      console.error("Failed to submit chat feedback.", error);
      setFeedbackDialogError("Could not submit feedback. Please try again.");
    } finally {
      setIsSubmittingFeedback(false);
    }
  }, [
    feedbackArea,
    feedbackImpactScore,
    feedbackMessage,
    feedbackRating,
    feedbackRequestedFeature,
    feedbackType,
    feedbackUrgencyScore,
    isSubmittingFeedback,
  ]);

  const handleDeleteConversation = useCallback(
    async (threadId: string, title: string) => {
      if (!threadId || !startConversationAction(threadId)) {
        return;
      }

      const shouldDelete = window.confirm(
        `Delete "${title || "this chat"}"? This will permanently remove the chat and all messages.`
      );
      if (!shouldDelete) {
        finishConversationAction(threadId);
        return;
      }

      const isDeletingActiveConversation = threadId === activeThreadId;
      if (isDeletingActiveConversation && (isSending || isStreamingRef.current)) {
        setErrorMessage("Please wait until the current response finishes before deleting this chat.");
        finishConversationAction(threadId);
        return;
      }

      try {
        setErrorMessage(null);
        const response = await fetch("/api/chat/threads", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId }),
        });
        const payload = await readJsonResponse<{ error?: string }>(response);
        if (!response.ok) {
          throw new Error(payload?.error ?? "Unable to delete chat.");
        }

        setThreads((current) => current.filter((thread) => thread.id !== threadId));
        setPinnedThreadIds((current) => current.filter((id) => id !== threadId));
        messagesCacheRef.current.delete(threadId);
        sharedChatStore.messagesCache.delete(threadId);

        const cachedThreads = threadsCacheRef.current;
        if (cachedThreads) {
          setThreadsCache({
            data: cachedThreads.data.filter((thread) => thread.id !== threadId),
            fetchedAt: Date.now(),
            etag: null,
          });
        }
        setLastThreadsRefreshAt(Date.now());

        if (isDeletingActiveConversation) {
          setActiveView("chat");
          setActiveThreadId(null);
          setMessages([]);
          setShowScrollToBottom(false);
          setHeroCopy((current) => pickRandomHeroCopy(current.id));
          router.replace("/new");
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "Unable to delete chat.");
      } finally {
        finishConversationAction(threadId);
      }
    },
    [
      activeThreadId,
      finishConversationAction,
      isSending,
      router,
      setLastThreadsRefreshAt,
      setThreadsCache,
      startConversationAction,
    ]
  );

  const handleSend = useCallback(async () => {
    const content = draft.trim();
    if (!content || isSending) {
      return;
    }

    setErrorMessage(null);
    setDraft("");
    isStreamingRef.current = true;
    setIsSending(true);

    const now = Date.now();
    const optimisticUserId = `temp-user-${now}`;
    const optimisticAssistantId = `temp-assistant-${now + 1}`;

    setMessages((current) => [
      ...current,
      { id: optimisticUserId, role: "user", text: content, createdAt: now },
      { id: optimisticAssistantId, role: "assistant", text: "", createdAt: now + 1 },
    ]);

    let resolvedThreadId = activeThreadId;
    let streamedText = "";
    let hasNavigatedToCreatedThread = false;

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: activeThreadId ?? undefined,
          message: content,
          model: selectedComposerModel ?? undefined,
        }),
      });

      if (!response.ok) {
        const payload = await readJsonResponse<{ error?: string; code?: string }>(response);
        const base = payload?.error ?? "Unable to send message.";
        throw new Error(
          payload?.code ? `${base} (${payload.code}, status ${response.status})` : `${base} (status ${response.status})`
        );
      }

      await parseStream(response, (event) => {
        if (event.type === "thread_created" && event.threadId) {
          resolvedThreadId = event.threadId;
          setActiveThreadId(event.threadId);
          router.replace(`/chat/${encodeChatIdHash(event.threadId)}`);
          hasNavigatedToCreatedThread = true;
          return;
        }

        if (event.type === "token" && typeof event.token === "string") {
          streamedText += event.token;
          setMessages((current) =>
            current.map((message) =>
              message.id === optimisticAssistantId ? { ...message, text: streamedText } : message
            )
          );
          return;
        }

        if (event.type === "error") {
          throw new Error(event.message ?? "Stream failed.");
        }
      });

      if (resolvedThreadId) {
        if (isNewRoute && !hasNavigatedToCreatedThread) {
          router.replace(`/chat/${encodeChatIdHash(resolvedThreadId)}`);
        }
        await loadThreads({ preferredThreadId: resolvedThreadId, force: true });
      } else {
        await loadThreads({ force: true });
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to send message.");

      if (resolvedThreadId) {
        await loadThreads({ preferredThreadId: resolvedThreadId, force: true });
      } else {
        setMessages((current) =>
          current.filter(
            (message) => message.id !== optimisticUserId && message.id !== optimisticAssistantId
          )
        );
      }
    } finally {
      isStreamingRef.current = false;
      setIsSending(false);
    }
  }, [activeThreadId, draft, isNewRoute, isSending, loadThreads, router, selectedComposerModel]);

  useGSAP(
    () => {
      const timeline = gsap.timeline();

      timeline.fromTo(
        ".chat-row",
        { opacity: 0, y: 16, filter: "blur(6px)" },
        { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.52, stagger: 0.08, ease: "power3.out" }
      );

      timeline.fromTo(
        ".composer-shell",
        { opacity: 0, filter: "blur(4px)" },
        { opacity: 1, filter: "blur(0px)", duration: 0.45, ease: "power3.out" },
        "-=0.2"
      );

      const onPointerDown = (event: PointerEvent) => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const target = event.target as HTMLElement | null;
        if (!target) return;

        const button = target.closest(".buttery-bounce") as HTMLElement | null;
        if (!button) return;

        gsap.fromTo(
          button,
          { scale: 1, y: 0 },
          {
            scale: 0.945,
            y: 1,
            duration: 0.14,
            ease: "power1.out",
            yoyo: true,
            repeat: 1,
            overwrite: "auto",
          }
        );
      };

      document.addEventListener("pointerdown", onPointerDown, { passive: true });
      return () => document.removeEventListener("pointerdown", onPointerDown);
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="relative flex h-screen h-[100dvh] w-full overflow-hidden bg-[#0a0a0a]">
      <DashboardSidebar
        isExpanded={isSidebarExpanded}
        setIsExpanded={setIsSidebarExpanded}
        conversations={conversations}
        isLoading={isLoadingThreads}
        isSettingsView={isSettingsView}
        pendingConversationIds={pendingConversationIdSet}
        onTogglePinConversation={handleTogglePinConversation}
        onRenameConversation={(id, title) => {
          handleOpenRenameConversation(id, title);
        }}
        onShareConversation={(id, title) => {
          handleOpenShareConversation(id, title);
        }}
        onDeleteConversation={(id, title) => {
          void handleDeleteConversation(id, title);
        }}
        onOpenFeedback={handleOpenFeedbackDialog}
        onSelectConversation={(id) => {
          if (isSending) return;
          if (id === activeThreadId) return;
          if (pendingConversationIdsRef.current.has(id)) return;
          setActiveView("chat");
          setErrorMessage(null);
          setIsLoadingMessages(true);
          setMessages([]);
          setActiveThreadId(id);
          router.push(`/chat/${encodeChatIdHash(id)}`);
        }}
        onNewChat={() => {
          if (isSending) return;
          setActiveView("chat");
          setErrorMessage(null);
          setActiveThreadId(null);
          setMessages([]);
          setHeroCopy((current) => pickRandomHeroCopy(current.id));
          if (!isNewRoute) {
            router.push("/new");
          }
        }}
      />

      <main className="relative flex-1 min-h-0 min-w-0 overflow-hidden bg-[#0a0a0a]">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center px-4 py-5 sm:px-6">
          <span className="text-[17px] font-semibold uppercase tracking-[0.12em] text-white/80">Kora AI</span>
        </div>

        <div className="flex h-full min-h-0 flex-col px-2 pb-0 pt-14 sm:px-4 sm:pt-16 lg:px-6">
          {isSettingsView ? (
            <section
              ref={settingsViewportRef}
              className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              <SettingsWorkspacePanel
                onBackToChat={() => setActiveView("chat")}
                scrollViewportRef={settingsViewportRef}
              />
            </section>
          ) : (
            <>
              <section
                ref={viewportRef}
                className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
            <div
              className={cn(
                "mx-auto w-full px-2 pt-8 sm:px-4",
                chatWidthClass,
                isFreshChat ? "pb-[24vh] sm:pb-[26vh]" : "pb-10"
              )}
            >
              {isFreshChat ? (
                <div className="chat-row pt-[7vh] text-center">
                  <div className="relative mx-auto max-w-[760px]">
                    <div className="relative flex items-center justify-center mono-fade-up">
                      <p className="[font-family:var(--font-source-serif)] text-[clamp(2.1rem,5.2vw,4.1rem)] font-medium tracking-[-0.025em] text-white/88">
                        {heroCopy.title}
                      </p>
                    </div>
                    <p className="mono-fade-up-delay mt-3 text-[14px] leading-relaxed text-white/56 sm:text-[15px]">
                      {heroCopy.subtitle}
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  {messages.map((message, index) => {
                    const isStreamingMessage = isSending && message.id === activeStreamingAssistantId;
                    const previousRole = messages[index - 1]?.role;
                    const rowClassName =
                      index === 0
                        ? ""
                        : previousRole === message.role
                          ? "mt-2.5"
                          : message.role === "assistant"
                            ? "mt-7"
                            : "mt-5";
                    return (
                      <ChatMessageItem
                        key={message.id}
                        message={message}
                        onRepeat={setDraft}
                        isGenerating={isStreamingMessage}
                        rowClassName={rowClassName}
                      />
                    );
                  })}

                  {showThinkingLoader && (
                    <ChatLoadingIndicator label="Kora is thinking" variant="thinking" className="mt-6" />
                  )}

                  {showConversationLoader && (
                    <div className="chat-row mt-4 flex justify-center">
                      <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#17181a]/88 px-3.5 py-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-white/72" />
                        <AnimatedShinyText
                          shimmerWidth={96}
                          animationDuration={1.9}
                          className="[background-image:linear-gradient(110deg,rgba(255,255,255,0.24),rgba(255,255,255,0.95),rgba(255,255,255,0.24))] mx-0 max-w-none text-[12px] font-medium tracking-[0.01em]"
                        >
                          Loading chat
                        </AnimatedShinyText>
                      </div>
                    </div>
                  )}

                  {isSending && showExecutionTrace && <ToolExecutionPanel />}
                </div>
              )}
            </div>
          </section>

          <div
            className={cn(
              "pointer-events-none absolute bottom-[calc(8.25rem+max(env(safe-area-inset-bottom),0px))] right-4 z-30 transition-all duration-250 ease-out sm:right-6",
              shouldShowScrollToBottom ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
            )}
          >
            <button
              type="button"
              onClick={handleScrollToBottom}
              aria-label="Scroll to latest messages"
              className="buttery-bounce pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#171717]/90 text-white/74 shadow-[0_8px_24px_rgba(0,0,0,0.32)] backdrop-blur-md transition-colors hover:border-white/26 hover:text-white"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            className={cn(
              "composer-shell mx-auto w-full shrink-0 px-0 pt-1.5 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:px-0",
              composerWidthClass,
              isFreshChat ? "-translate-y-[10vh] sm:-translate-y-[12vh]" : "translate-y-0"
            )}
            style={{ paddingBottom: "max(env(safe-area-inset-bottom), 0.8rem)" }}
          >
            {errorMessage && (
              <p className="mb-2 rounded-md border border-red-400/25 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-100">
                {errorMessage}
              </p>
            )}
            <ChatComposer
              value={draft}
              onChange={setDraft}
              onSend={() => void handleSend()}
              modelGroups={composerModelGroups}
              selectedModel={selectedComposerModel}
              onSelectModel={setSelectedComposerModel}
              isSending={isSending}
              isHero={isFreshChat}
            />
            {!isFreshChat && (
              <p className="mt-2 px-1 text-center text-[11.5px] text-white/45">
                Kora is AI and can make mistakes. Please double-check cited sources.
              </p>
            )}
            {isFreshChat && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 transition-[opacity,transform] duration-[450ms] ease-out">
                {[
                  { id: "write", label: "Write", icon: SquarePen },
                  { id: "learn", label: "Learn", icon: ListChecks },
                  { id: "code", label: "Code", icon: Wrench },
                  { id: "life", label: "Life stuff", icon: CircleCheckBig },
                  { id: "kora", label: "Kora's choice", icon: Globe },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="buttery-bounce inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-3 text-[13px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <item.icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {isFeedbackDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 px-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-white/12 bg-[#131315] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.5)]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-white">Product feedback</h2>
                <p className="mt-1 text-[12.5px] text-white/58">
                  Help us improve Kora and tell us which features you want next.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseFeedbackDialog}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white"
                aria-label="Close feedback dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedbackDialogSuccessPriority ? (
              <div className="rounded-xl border border-white/12 bg-black/22 p-4">
                <p className="text-[14px] font-medium text-white/90">Thanks. Feedback received.</p>
                <p className="mt-1 text-[12.5px] text-white/60">
                  Your submission was tagged as{" "}
                  <span className="font-semibold capitalize text-white">{feedbackDialogSuccessPriority}</span>{" "}
                  priority for product planning.
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetFeedbackDialogForm}
                    className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    Submit another
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseFeedbackDialog}
                    className="cursor-pointer rounded-lg border border-[#f1b08a]/35 bg-[#f1b08a]/15 px-3 py-2 text-[12px] font-semibold text-[#f7cfb3] transition-colors hover:bg-[#f1b08a]/24"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-[12px] font-medium text-white/68">Feedback type</p>
                  <div className="flex flex-wrap gap-2">
                    {feedbackTypeOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFeedbackType(option.value)}
                        className={cn(
                          "cursor-pointer rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors",
                          feedbackType === option.value
                            ? "border-[#f1b08a]/40 bg-[#f1b08a]/14 text-[#f7cfb3]"
                            : "border-white/12 bg-white/[0.03] text-white/72 hover:bg-white/[0.08] hover:text-white"
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[12px] font-medium text-white/68">Improvement area</p>
                  <div className="flex flex-wrap gap-2">
                    {feedbackAreaOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFeedbackArea(option.value)}
                        className={cn(
                          "cursor-pointer rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors",
                          feedbackArea === option.value
                            ? "border-[#f1b08a]/40 bg-[#f1b08a]/14 text-[#f7cfb3]"
                            : "border-white/12 bg-white/[0.03] text-white/72 hover:bg-white/[0.08] hover:text-white"
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="feedback-feature-input" className="text-[12px] font-medium text-white/68">
                    Suggested feature
                  </label>
                  <input
                    id="feedback-feature-input"
                    value={feedbackRequestedFeature}
                    onChange={(event) => {
                      setFeedbackRequestedFeature(event.target.value);
                      if (feedbackDialogError) {
                        setFeedbackDialogError(null);
                      }
                    }}
                    maxLength={MAX_FEATURE_REQUEST_LENGTH}
                    className="w-full rounded-lg border border-white/14 bg-black/25 px-3 py-2 text-[13px] text-white outline-none transition-colors placeholder:text-white/30 focus:border-[#f1b08a]/50 focus:ring-2 focus:ring-[#f1b08a]/20"
                    placeholder="Example: Thread folders with search"
                  />
                  <p className="text-[11px] text-white/42">
                    {feedbackRequestedFeature.trim().length}/{MAX_FEATURE_REQUEST_LENGTH}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="feedback-message-input" className="text-[12px] font-medium text-white/68">
                      What should improve
                    </label>
                    <span className="text-[11px] text-white/42">
                      {feedbackMessageLength}/{MAX_FEEDBACK_MESSAGE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="feedback-message-input"
                    value={feedbackMessage}
                    onChange={(event) => {
                      setFeedbackMessage(event.target.value);
                      if (feedbackDialogError) {
                        setFeedbackDialogError(null);
                      }
                    }}
                    maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
                    rows={4}
                    className="w-full resize-none rounded-lg border border-white/14 bg-black/25 px-3 py-2 text-[13px] leading-relaxed text-white outline-none transition-colors placeholder:text-white/30 focus:border-[#f1b08a]/50 focus:ring-2 focus:ring-[#f1b08a]/20"
                    placeholder="Tell us what should change and why it matters."
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-white/12 bg-black/22 p-3">
                    <p className="mb-2 text-[11px] font-medium text-white/58">Current experience</p>
                    <div className="flex items-center gap-1">
                      {FEEDBACK_SCORE_OPTIONS.map((score) => (
                        <button
                          key={`feedback-rating-${score}`}
                          type="button"
                          onClick={() => setFeedbackRating(score)}
                          className={cn(
                            "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[11px] font-semibold transition-colors",
                            score <= feedbackRating
                              ? "bg-white text-black"
                              : "bg-white/8 text-white/70 hover:bg-white/16"
                          )}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/12 bg-black/22 p-3">
                    <p className="mb-2 text-[11px] font-medium text-white/58">Impact if fixed</p>
                    <div className="flex items-center gap-1">
                      {FEEDBACK_SCORE_OPTIONS.map((score) => (
                        <button
                          key={`feedback-impact-${score}`}
                          type="button"
                          onClick={() => setFeedbackImpactScore(score)}
                          className={cn(
                            "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[11px] font-semibold transition-colors",
                            score <= feedbackImpactScore
                              ? "bg-white text-black"
                              : "bg-white/8 text-white/70 hover:bg-white/16"
                          )}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/12 bg-black/22 p-3">
                    <p className="mb-2 text-[11px] font-medium text-white/58">Urgency</p>
                    <div className="flex items-center gap-1">
                      {FEEDBACK_SCORE_OPTIONS.map((score) => (
                        <button
                          key={`feedback-urgency-${score}`}
                          type="button"
                          onClick={() => setFeedbackUrgencyScore(score)}
                          className={cn(
                            "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[11px] font-semibold transition-colors",
                            score <= feedbackUrgencyScore
                              ? "bg-white text-black"
                              : "bg-white/8 text-white/70 hover:bg-white/16"
                          )}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {feedbackDialogError && <p className="text-[12px] text-red-200">{feedbackDialogError}</p>}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCloseFeedbackDialog}
                    disabled={isSubmittingFeedback}
                    className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSubmitFeedback()}
                    disabled={isSubmittingFeedback}
                    className="inline-flex min-w-[138px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#f1b08a]/35 bg-[#f1b08a]/15 px-3 py-2 text-[12px] font-semibold text-[#f7cfb3] transition-colors hover:bg-[#f1b08a]/24 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmittingFeedback ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {isSubmittingFeedback ? "Submitting..." : "Send feedback"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {renameDialogState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#131315] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.5)]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-white">Rename chat</h2>
                <p className="mt-1 text-[12.5px] text-white/58">
                  Choose a concise name so this thread is easy to find later.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isRenamingConversation) return;
                  setRenameDialogState(null);
                  setRenameDialogError(null);
                }}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white"
                aria-label="Close rename dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="rename-chat-input" className="text-[12px] font-medium text-white/65">
                Chat title
              </label>
              <input
                id="rename-chat-input"
                value={renameDraftTitle}
                onChange={(event) => {
                  setRenameDraftTitle(event.target.value);
                  if (renameDialogError) {
                    setRenameDialogError(null);
                  }
                }}
                maxLength={MAX_THREAD_TITLE_LENGTH + 12}
                autoFocus
                className="w-full rounded-lg border border-white/14 bg-black/25 px-3 py-2 text-[14px] text-white outline-none transition-colors placeholder:text-white/30 focus:border-[#f1b08a]/50 focus:ring-2 focus:ring-[#f1b08a]/20"
                placeholder="Enter a chat title"
              />
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-white/42">
                  {normalizeThreadTitleInput(renameDraftTitle).length}/{MAX_THREAD_TITLE_LENGTH}
                </p>
                {renameDialogError && <p className="text-[11.5px] text-red-200">{renameDialogError}</p>}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isRenamingConversation) return;
                  setRenameDialogState(null);
                  setRenameDialogError(null);
                }}
                className="rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitRenameConversation()}
                disabled={isRenamingConversation}
                className="inline-flex min-w-[116px] cursor-pointer items-center justify-center rounded-lg border border-[#f1b08a]/35 bg-[#f1b08a]/15 px-3 py-2 text-[12px] font-semibold text-[#f7cfb3] transition-colors hover:bg-[#f1b08a]/24 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRenamingConversation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save title"}
              </button>
            </div>
          </div>
        </div>
      )}

      {shareDialogState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 px-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-white/12 bg-[#131315] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.5)]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-white">Share chat</h2>
                <p className="mt-1 text-[12.5px] text-white/58">
                  Creates a read-only link to this specific chat. Visitors cannot send messages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isCreatingShareLink) return;
                  setShareDialogState(null);
                  setShareDialogError(null);
                  setGeneratedShareLink(null);
                  setGeneratedShareExpiresAt(null);
                }}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white"
                aria-label="Close share dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/22 p-3.5">
              <p className="truncate text-[12.5px] text-white/82">{shareDialogState.title}</p>
              <p className="mt-1 text-[11px] text-white/46">{shareDialogState.threadId}</p>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[12px] font-medium text-white/68">Link expiration</p>
              <div className="flex flex-wrap gap-2">
                {SHARE_EXPIRATION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (isCreatingShareLink) return;
                      setShareExpirationOption(option.value);
                    }}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer",
                      shareExpirationOption === option.value
                        ? "border-[#f1b08a]/40 bg-[#f1b08a]/14 text-[#f7cfb3]"
                        : "border-white/12 bg-white/[0.03] text-white/72 hover:bg-white/[0.08] hover:text-white"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCreateShareLink()}
                disabled={isCreatingShareLink}
                className="inline-flex min-w-[140px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#f1b08a]/35 bg-[#f1b08a]/15 px-3 py-2 text-[12px] font-semibold text-[#f7cfb3] transition-colors hover:bg-[#f1b08a]/24 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCreatingShareLink ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {generatedShareLink ? "Regenerate link" : "Generate link"}
              </button>
              {generatedShareExpiresAt !== null || shareExpirationOption === "never" ? (
                <p className="inline-flex items-center gap-1.5 text-[11.5px] text-white/56">
                  <Clock3 className="h-3.5 w-3.5" />
                  Expires: {formatShareExpiryDate(generatedShareExpiresAt)}
                </p>
              ) : null}
            </div>

            {generatedShareLink && (
              <div className="mt-4 space-y-2">
                <label htmlFor="share-chat-link" className="text-[12px] font-medium text-white/68">
                  Share URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="share-chat-link"
                    value={generatedShareLink}
                    readOnly
                    className="min-w-0 flex-1 rounded-lg border border-white/14 bg-black/25 px-3 py-2 text-[13px] text-white/90 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-white/78 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
                  >
                    {isShareLinkCopied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}

            {shareDialogError && <p className="mt-3 text-[12px] text-red-200">{shareDialogError}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
