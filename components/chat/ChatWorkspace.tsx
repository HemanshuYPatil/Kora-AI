"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { gsap, useGSAP } from "@/lib/gsap";
import {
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
  Sparkles,
  BrainCircuit,
  Atom,
  KeyRound,
  Loader2,
  X,
  Link2,
  Clock3,
  LogOut,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AnimatedShinyText } from "@/components/ui/animated-shiny-text";
import { ConvexReactClient } from "convex/react";
import { makeFunctionReference } from "convex/server";
import {
  API_PROVIDER_CATALOG,
  type ApiProviderId,
  type ApiProviderStoredConfig,
  type ApiServicesStoragePayload,
} from "@/lib/api-services";
import {
  DEFAULT_FREE_MODEL_ID,
  FREE_PROVIDER_MODEL_DISPLAY_NAME_BY_ID,
} from "@/lib/free-provider-models";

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
  model?: string;
  provider?: string;
  event?: AgentRunEvent;
  assistantMessageId?: string;
  createdAt?: number;
};

type AgentRunEvent =
  | {
      type: "status";
      message: string;
    }
  | {
      type: "tool_start";
      step: number;
      toolCallId: string;
      toolName: string;
      toolDisplayName?: string;
      args: Record<string, unknown>;
    }
  | {
      type: "tool_result";
      step: number;
      toolCallId: string;
      toolName: string;
      toolDisplayName?: string;
      ok: boolean;
      result: unknown;
      durationMs: number;
    };

type AgentToolExecutionState = {
  id: string;
  step: number;
  toolName: string;
  argsPreview: string;
  status: "running" | "done" | "failed";
  durationMs: number | null;
  resultPreview: string;
};

type AgentProcessStepState = {
  id: string;
  message: string;
  status: "running" | "done" | "failed";
};

type AgentNarrationLineState = {
  id: string;
  text: string;
  isTyping: boolean;
};

type HeroCopy = {
  id: string;
  title: string;
  subtitle: string;
};

type HeroPromptCategory = {
  id: string;
  label: string;
  icon: LucideIcon;
  prompts: string[];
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
type ProviderApiKeyExpirationOption = "1h" | "3h" | "1d" | "2d" | "3d" | "4d" | "5d" | "6d" | "7d" | "30d" | "never";
type FeedbackType = "bug" | "feature_request" | "ux" | "performance" | "integration" | "general";
type ImprovementArea = "onboarding" | "tool_generation" | "deployment" | "agent_sync" | "dashboard" | "other";
type FeedbackPriority = "low" | "medium" | "high";

const PROVIDER_API_KEY_EXPIRATION_OPTIONS: ReadonlyArray<{
  value: ProviderApiKeyExpirationOption;
  label: string;
  durationMs: number | null;
}> = [
  { value: "1h", label: "1 hour", durationMs: 60 * 60 * 1000 },
  { value: "3h", label: "3 hours", durationMs: 3 * 60 * 60 * 1000 },
  { value: "1d", label: "1 day", durationMs: 24 * 60 * 60 * 1000 },
  { value: "2d", label: "2 days", durationMs: 2 * 24 * 60 * 60 * 1000 },
  { value: "3d", label: "3 days", durationMs: 3 * 24 * 60 * 60 * 1000 },
  { value: "4d", label: "4 days", durationMs: 4 * 24 * 60 * 60 * 1000 },
  { value: "5d", label: "5 days", durationMs: 5 * 24 * 60 * 60 * 1000 },
  { value: "6d", label: "6 days", durationMs: 6 * 24 * 60 * 60 * 1000 },
  { value: "7d", label: "7 days", durationMs: 7 * 24 * 60 * 60 * 1000 },
  { value: "30d", label: "1 month", durationMs: 30 * 24 * 60 * 60 * 1000 },
  { value: "never", label: "Never", durationMs: null },
] as const;

function resolveProviderApiKeyExpiryTimestamp(
  option: ProviderApiKeyExpirationOption,
  now = Date.now()
): number | null {
  const selected = PROVIDER_API_KEY_EXPIRATION_OPTIONS.find((item) => item.value === option);
  if (!selected || selected.durationMs === null) {
    return null;
  }
  return now + selected.durationMs;
}

function deriveProviderExpirationOption(expiresAt: number | null, now = Date.now()): ProviderApiKeyExpirationOption {
  if (expiresAt === null) {
    return "never";
  }
  const remaining = expiresAt - now;
  if (remaining <= 0) {
    return "1h";
  }
  const bounded = PROVIDER_API_KEY_EXPIRATION_OPTIONS.filter((item) => item.durationMs !== null);
  for (const option of bounded) {
    if ((option.durationMs ?? 0) >= remaining) {
      return option.value;
    }
  }
  return "30d";
}

function formatProviderApiKeyExpiry(expiresAt: number | null) {
  if (expiresAt === null) {
    return "Never expires";
  }
  return `Expires ${new Date(expiresAt).toLocaleString()}`;
}

async function computeSha256Hex(value: string) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(value);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  const digestArray = Array.from(new Uint8Array(digest));
  return digestArray.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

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

function buildChatThreadRoute(threadId: string) {
  return `/chat?chat=${encodeURIComponent(encodeChatIdHash(threadId))}`;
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

function getModelDisplayName(modelId: string) {
  return MODEL_DISPLAY_NAME_BY_ID[modelId] ?? modelId;
}

const DEFAULT_MODEL_PROVIDER_ID: ApiProviderId = "free-model";

function buildComposerModelGroupsFromPayload(payload: ApiServicesStoragePayload | null): ComposerModelGroup[] {
  const now = Date.now();
  return API_PROVIDER_CATALOG.flatMap((provider) => {
    if (provider.id === DEFAULT_MODEL_PROVIDER_ID) {
      return [
        {
          providerId: provider.id,
          providerLabel: provider.label,
          models: [...provider.models],
        },
      ];
    }

    if (!payload?.providers) {
      return [];
    }

    const providerConfig = payload.providers?.[provider.id];
    if (!providerConfig?.apiKeySha256?.trim()) {
      return [];
    }
    const expiresAt = typeof providerConfig.apiKeyExpiresAt === "number" ? providerConfig.apiKeyExpiresAt : null;
    if (expiresAt !== null && expiresAt <= now) {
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

const heroPromptCategories: HeroPromptCategory[] = [
  {
    id: "create-mcp",
    label: "Create MCP",
    icon: SquarePen,
    prompts: [
      "Build a TypeScript MCP server for GitHub issues with list, create, and close tools.",
      "Generate a Python MCP server that reads Notion pages and returns concise summaries.",
      "Scaffold an MCP server that wraps my CRM REST API with typed input and output schemas.",
      "Create an MCP server for Slack messages with secure auth and pagination support.",
    ],
  },
  {
    id: "learn-mcp",
    label: "Learn MCP",
    icon: ListChecks,
    prompts: [
      "Explain MCP architecture in simple terms and show the minimum server structure.",
      "Teach me the difference between MCP tools, resources, and prompts with examples.",
      "Give me a step-by-step checklist from MCP idea to production deployment.",
      "Compare Python vs TypeScript for MCP servers and recommend one for a solo founder.",
    ],
  },
  {
    id: "integrate-apis",
    label: "Integrate APIs",
    icon: Server,
    prompts: [
      "Design an MCP adapter for Slack and Jira so I can create tickets from chat.",
      "Map my custom REST endpoints into MCP tools with validation-ready JSON schemas.",
      "Show how to handle API keys, refresh tokens, and secret storage in MCP safely.",
      "Plan an MCP server that combines HubSpot contacts with Gmail activity.",
    ],
  },
  {
    id: "debug-mcp",
    label: "Debug MCP",
    icon: Wrench,
    prompts: [
      "My MCP tool calls time out. Help me add tracing and isolate the bottleneck.",
      "Review an MCP error-handling strategy with retries, backoff, and safe fallbacks.",
      "Give me a local test script to validate MCP tool responses before deployment.",
      "Help me harden JSON schema validation for noisy third-party API payloads.",
    ],
  },
  {
    id: "kora-picks",
    label: "Kora picks",
    icon: Sparkles,
    prompts: [
      "Propose 3 high-impact MCP server ideas I can ship this week.",
      "Suggest an MCP MVP for my SaaS to improve onboarding and support automation.",
      "Draft a launch checklist for publishing a reusable community MCP template.",
      "Design a monetizable MCP workflow for small product teams.",
    ],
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

  const parseDataPayload = (raw: string) => {
    try {
      onEvent(JSON.parse(raw) as StreamEvent);
      return true;
    } catch {
      return false;
    }
  };

  const processBlock = (block: string) => {
    const lines = block
      .split(/\r?\n/)
      .map((line) => line.trimStart())
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart());

    if (lines.length === 0) {
      return;
    }

    if (parseDataPayload(lines.join("\n"))) {
      return;
    }

    for (const line of lines) {
      parseDataPayload(line);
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
      const blocks = buffer.split(/\r?\n\r?\n/);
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
  | { id: string; kind: "heading"; text: string; level: number }
  | { id: string; kind: "link"; url: string }
  | { id: string; kind: "unordered-list"; items: string[] }
  | { id: string; kind: "ordered-list"; items: string[]; start: number }
  | { id: string; kind: "table"; headers: string[]; rows: string[][] }
  | { id: string; kind: "code"; text: string; language?: string };

type WorkingListBlock =
  | { kind: "unordered-list"; items: string[] }
  | { kind: "ordered-list"; items: string[]; start: number };

type LinkLineSegment = { kind: "paragraph"; text: string } | { kind: "link"; url: string };

const orderedListLinePattern = /^\s*(\d+)[.)]\s+(.+)$/;
const unorderedListLinePattern = /^\s*(?:[-*\u2022])\s+(.+)$/;
const listContinuationLinePattern = /^\s{2,}(.+)$/;
const markdownHeadingLinePattern = /^\s{0,3}(#{1,6})\s*(\S.*)$/;
const inlineUrlTokenPattern = /https?:\/\/[^\s<>"'`]+/gi;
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

function splitLineIntoLinkSegments(line: string): LinkLineSegment[] {
  const segments: LinkLineSegment[] = [];
  let cursor = 0;
  let punctuationCarry = "";

  for (const match of line.matchAll(inlineUrlTokenPattern)) {
    const matchedText = match[0];
    const startIndex = match.index ?? -1;
    if (!matchedText || startIndex < 0) {
      continue;
    }

    const beforeText = `${punctuationCarry}${line.slice(cursor, startIndex)}`.trim();
    punctuationCarry = "";
    if (beforeText) {
      segments.push({ kind: "paragraph", text: beforeText });
    }

    const cleanedUrl = matchedText.replace(/[),.;!?]+$/g, "");
    if (cleanedUrl) {
      segments.push({ kind: "link", url: cleanedUrl });
      punctuationCarry = matchedText.slice(cleanedUrl.length);
    } else {
      punctuationCarry = matchedText;
    }

    cursor = startIndex + matchedText.length;
  }

  const trailingText = `${punctuationCarry}${line.slice(cursor)}`.trim();
  if (trailingText) {
    segments.push({ kind: "paragraph", text: trailingText });
  }

  return segments;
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

    const headingMatch = trimmed.match(markdownHeadingLinePattern);
    if (headingMatch) {
      const headingMarker = headingMatch[1];
      const headingText = headingMatch[2]?.trim();
      if (headingMarker && headingText) {
        flushParagraph();
        flushList();
        blocks.push({
          id: `block-${blocks.length}`,
          kind: "heading",
          text: headingText,
          level: Math.min(headingMarker.length, 6),
        });
        continue;
      }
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

    const linkSegments = splitLineIntoLinkSegments(line);
    if (linkSegments.some((segment) => segment.kind === "link")) {
      flushParagraph();
      flushList();

      for (const segment of linkSegments) {
        if (segment.kind === "link") {
          blocks.push({
            id: `block-${blocks.length}`,
            kind: "link",
            url: segment.url,
          });
        } else {
          blocks.push({
            id: `block-${blocks.length}`,
            kind: "paragraph",
            text: segment.text,
          });
        }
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

function renderAssistantInlineText(text: string, keyPrefix: string): ReactNode[] {
  const inlinePattern = /\*\*(.+?)\*\*|''(.+?)''|""(.+?)""|`([^`\n]+?)`|(https?:\/\/[^\s<>"'`]+)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let tokenIndex = 0;

  for (const match of text.matchAll(inlinePattern)) {
    const fullMatch = match[0];
    const start = match.index ?? -1;
    if (!fullMatch || start < 0) {
      continue;
    }

    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }

    const strongText = match[1]?.trim();
    if (strongText) {
      nodes.push(
        <strong key={`${keyPrefix}-strong-${tokenIndex}`} className="assistant-inline-strong">
          {strongText}
        </strong>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const quoteText = match[2]?.trim();
    if (quoteText) {
      nodes.push(
        <em key={`${keyPrefix}-quote-${tokenIndex}`} className="assistant-inline-quote">
          {quoteText}
        </em>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const doubleQuoteText = match[3]?.trim();
    if (doubleQuoteText) {
      nodes.push(
        <em key={`${keyPrefix}-dquote-${tokenIndex}`} className="assistant-inline-quote">
          {doubleQuoteText}
        </em>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const inlineCodeText = match[4]?.trim();
    if (inlineCodeText) {
      nodes.push(
        <code key={`${keyPrefix}-code-${tokenIndex}`} className="assistant-inline-code">
          {inlineCodeText}
        </code>
      );
      cursor = start + fullMatch.length;
      tokenIndex += 1;
      continue;
    }

    const rawUrlText = match[5]?.trim();
    if (rawUrlText) {
      const cleanedUrl = rawUrlText.replace(/[),.;!?]+$/g, "");
      const trailingPunctuation = rawUrlText.slice(cleanedUrl.length);

      if (cleanedUrl) {
        nodes.push(
          <span key={`${keyPrefix}-url-${tokenIndex}`} className="assistant-inline-link-chip">
            <a
              href={cleanedUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="assistant-inline-link"
            >
              {cleanedUrl}
            </a>
            <button
              type="button"
              className="assistant-inline-link-copy"
              aria-label={`Copy URL ${cleanedUrl}`}
              title="Copy URL"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
                  return;
                }
                void navigator.clipboard.writeText(cleanedUrl).catch(() => {});
              }}
            >
              <Copy className="h-3 w-3" />
            </button>
          </span>
        );

        if (trailingPunctuation) {
          nodes.push(trailingPunctuation);
        }

        cursor = start + fullMatch.length;
        tokenIndex += 1;
        continue;
      }
    }
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes.length > 0 ? nodes : [text];
}

function AssistantUrlBlock({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      return;
    }

    void navigator.clipboard
      .writeText(url)
      .then(() => setCopied(true))
      .catch(() => {});
  }, [url]);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timerId = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timerId);
  }, [copied]);

  return (
    <div className="assistant-url-block">
      <a href={url} target="_blank" rel="noreferrer noopener" className="assistant-url-block-link">
        {url}
      </a>
      <button
        type="button"
        onClick={handleCopy}
        className="assistant-url-block-copy"
        aria-label={copied ? "URL copied" : `Copy URL ${url}`}
        title={copied ? "Copied" : "Copy URL"}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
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
const MODEL_DISPLAY_NAME_BY_ID: Readonly<Record<string, string>> = {
  ...FREE_PROVIDER_MODEL_DISPLAY_NAME_BY_ID,
};
const SESSION_SELECTED_MODEL_KEY = "kora.chat.selected-model.v1";
const SESSION_SELECTED_PROVIDER_KEY = "kora.chat.selected-provider.v1";
const settingsSections = [
  { id: "general", label: "General" },
  { id: "account", label: "Account" },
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

function safeJsonPreview(value: unknown, maxLength = 120) {
  if (typeof value === "undefined") {
    return "";
  }

  let serialized = "";
  try {
    serialized = JSON.stringify(value);
  } catch {
    serialized = String(value);
  }

  if (!serialized) {
    return "";
  }

  return serialized.length > maxLength ? `${serialized.slice(0, Math.max(maxLength - 3, 1))}...` : serialized;
}

function formatToolLabel(toolName: string, toolDisplayName?: string) {
  const preferred = typeof toolDisplayName === "string" ? toolDisplayName.trim() : "";
  if (preferred) {
    return preferred;
  }

  const compact = toolName.trim();
  if (!compact) {
    return "Tool";
  }

  const normalized = compact
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_./-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return compact;
  }

  return normalized
    .split(" ")
    .map((token) => token[0]!.toUpperCase() + token.slice(1).toLowerCase())
    .join(" ");
}

function normalizeProcessMessage(message: string) {
  return message.replace(/\s+/g, " ").trim();
}

function createAgentProcessStep(
  message: string,
  status: AgentProcessStepState["status"]
): AgentProcessStepState {
  return {
    id: `agent-process-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message,
    status,
  };
}

function appendAgentProcessStep(
  current: AgentProcessStepState[],
  message: string,
  status: AgentProcessStepState["status"] = "running"
) {
  const normalized = normalizeProcessMessage(message);
  if (!normalized) {
    return current;
  }

  if (current.length === 0) {
    return [createAgentProcessStep(normalized, status)];
  }

  const previous = current[current.length - 1]!;
  if (previous.message.toLowerCase() === normalized.toLowerCase()) {
    if (previous.status === status) {
      return current;
    }
    return [...current.slice(0, -1), { ...previous, status }];
  }

  const finalized =
    previous.status === "running"
      ? [...current.slice(0, -1), { ...previous, status: "done" as const }]
      : current;

  return [...finalized, createAgentProcessStep(normalized, status)];
}

function markAllRunningProcessStepsDone(current: AgentProcessStepState[]) {
  return current.map((step) =>
    step.status === "running"
      ? {
          ...step,
          status: "done" as const,
        }
      : step
  );
}

function AgentStateShinyText({ label }: { label: string }) {
  const shimmerWidth = Math.max(420, label.length * 16);
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#17181a]/95 px-3.5 py-1.5">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-white/60" />
      <AnimatedShinyText
        shimmerWidth={shimmerWidth}
        shimmerDuration={2.9}
        className="mx-0 max-w-none text-[12.5px] font-semibold tracking-[0.01em]"
        textClassName="text-white/50"
      >
        {label}
      </AnimatedShinyText>
    </div>
  );
}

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

function isApiProviderId(value: string): value is ApiProviderId {
  return API_PROVIDER_CATALOG.some((provider) => provider.id === value);
}

function readSelectedModelFromSession() {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(SESSION_SELECTED_MODEL_KEY);
    return raw?.trim() ? raw : null;
  } catch {
    return null;
  }
}

function readSelectedProviderFromSession() {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(SESSION_SELECTED_PROVIDER_KEY);
    if (!raw) {
      return null;
    }
    return isApiProviderId(raw) ? raw : null;
  } catch {
    return null;
  }
}

function writeSelectedModelToSession(providerId: ApiProviderId, modelId: string) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(SESSION_SELECTED_MODEL_KEY, modelId);
    window.sessionStorage.setItem(SESSION_SELECTED_PROVIDER_KEY, providerId);
  } catch {
    // Ignore sessionStorage write errors.
  }
}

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
  const { data: session } = useSession();
  const sidebarRef = useRef<HTMLDivElement>(null);
  const hasRecentConversations = conversations.length > 0;
  
  const userName = session?.user?.name || "User";
  const userEmail = session?.user?.email || "";
  const userImage = session?.user?.image;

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
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-white/45 opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-white/[0.06] hover:text-white/85 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:bg-white/[0.08] data-[state=open]:text-white/90 data-[state=open]:opacity-100"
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
          <div
            className={cn(
              "flex w-full justify-center",
              hasRecentConversations ? "py-3" : "min-h-[42vh] items-center"
            )}
          >
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.03]">
              <Loader2 className="h-4 w-4 animate-spin text-white/70" />
            </div>
          </div>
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
                aria-label="Open user menu"
                className={cn(
                  "sidebar-anim buttery-bounce group relative flex h-11 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/70 transition-all hover:bg-white/6 hover:text-white data-[state=open]:bg-white/[0.08] data-[state=open]:text-white",
                  isSettingsView && "bg-white/[0.08] text-white"
                )}
              >
                <span className="pointer-events-none absolute left-0 top-0 flex h-11 w-10 items-center justify-center">
                  {userImage ? (
                    <img
                      src={userImage}
                      alt={userName}
                      className="sidebar-icon buttery-bounce h-6 w-6 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="sidebar-icon buttery-bounce flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-medium text-white/80">
                      {userName.charAt(0).toUpperCase()}
                    </div>
                  )}
                </span>
                <span
                  className={cn(
                    "ml-10 flex min-w-0 flex-col justify-center truncate whitespace-nowrap pr-3",
                    sidebarTransitionClass,
                    isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
                  )}
                >
                  <span className="truncate text-left text-[14px] font-medium leading-tight text-white/92">
                    {userName}
                  </span>
                  <span className="truncate text-left text-[12px] leading-tight text-white/50">
                    {userEmail}
                  </span>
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
              <DropdownMenuSeparator className="my-1 bg-white/10" />
              <DropdownMenuItem
                onSelect={() => signOut()}
                className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-3 py-2.5 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white"
              >
                <LogOut className="mr-2 h-4 w-4 text-white/70" />
                <span>Log out</span>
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
  assistantInlineMeta,
}: {
  message: MessageRecord;
  onRepeat: (text: string) => void;
  isGenerating?: boolean;
  rowClassName?: string;
  assistantInlineMeta?: ReactNode;
}) {
  const isUser = message.role === "user";
  const [animatedText, setAnimatedText] = useState(message.text);
  const assistantText = isUser || !isGenerating ? message.text : animatedText;
  const hasInlineMeta = !!assistantInlineMeta;
  const hideUntilFirstToken =
    !isUser && isGenerating && message.text.length === 0 && animatedText.length === 0 && !hasInlineMeta;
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
                    <p key={block.id} className="whitespace-pre-wrap break-words">
                      {renderAssistantInlineText(block.text, `${block.id}-paragraph`)}
                    </p>
                  );
                }

                if (block.kind === "heading") {
                  return (
                    <h3
                      key={block.id}
                      className={cn(
                        "assistant-heading",
                        block.level <= 2 && "assistant-heading--lg",
                        block.level === 3 && "assistant-heading--md",
                        block.level >= 4 && "assistant-heading--sm"
                      )}
                    >
                      {renderAssistantInlineText(block.text, `${block.id}-heading`)}
                    </h3>
                  );
                }

                if (block.kind === "link") {
                  return <AssistantUrlBlock key={block.id} url={block.url} />;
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
                          {renderAssistantInlineText(item, `${block.id}-ordered-item-${index}`)}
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
                                  {renderAssistantInlineText(header, `${block.id}-header-${index}`)}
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
                                      {renderAssistantInlineText(
                                        cell,
                                        `${block.id}-row-${rowIndex}-cell-${cellIndex}`
                                      )}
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
                        {renderAssistantInlineText(item, `${block.id}-unordered-item-${index}`)}
                      </li>
                    ))}
                  </ul>
                );
              })}
            </div>
            {assistantInlineMeta ? <div className="mt-4 w-full">{assistantInlineMeta}</div> : null}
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
  const shimmerWidth = Math.max(360, label.length * 14);

  if (isThinking) {
    return (
      <div className={cn("chat-row flex w-full justify-center", className)}>
        <div role="status" aria-live="polite" className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#17181a]/88 px-3.5 py-1.5">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-white/60" />
          <AnimatedShinyText
            shimmerWidth={shimmerWidth}
            shimmerDuration={2.7}
            className="mx-0 max-w-none text-[12px] font-medium tracking-[0.01em]"
            textClassName="text-white/48"
          >
            {label}
          </AnimatedShinyText>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("chat-row", className)}>
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "inline-flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#151618]/78 px-3.5 py-2 text-white/62 backdrop-blur-sm transition-colors"
        )}
      >
        <span className="inline-flex h-3.5 items-end gap-[3px]" aria-hidden="true">
          <span className="h-2 w-[3px] rounded-full bg-white/45 animate-pulse [animation-delay:-0.3s]" />
          <span className="h-3 w-[3px] rounded-full bg-white/62 animate-pulse [animation-delay:-0.15s]" />
          <span className="h-2.5 w-[3px] rounded-full bg-white/78 animate-pulse" />
        </span>
        <span className="text-[12px] font-medium tracking-[0.01em] text-white/62">{label}</span>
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

function ToolExecutionPanel({
  narrationLines,
  processSteps,
  toolExecutions,
  agentStatusMessage,
  isStreaming,
  inline = false,
}: {
  narrationLines: AgentNarrationLineState[];
  processSteps: AgentProcessStepState[];
  toolExecutions: AgentToolExecutionState[];
  agentStatusMessage: string | null;
  isStreaming: boolean;
  inline?: boolean;
}) {
  const processRows: TraceRow[] = processSteps.map((step, index) => ({
    id: step.id,
    badge: `S${index + 1}`,
    title: step.message,
    meta:
      step.status === "running"
        ? "Running"
        : step.status === "failed"
          ? "Failed"
          : "Done",
    metaTone:
      step.status === "running"
        ? "accent"
        : step.status === "failed"
          ? "default"
          : "success",
    state:
      step.status === "running"
        ? "running"
        : step.status === "failed"
          ? "skipped"
          : "done",
  }));

  const processRunningCount = processSteps.filter((step) => step.status === "running").length;
  const processCompletedCount = processSteps.filter((step) => step.status !== "running").length;
  const processStatus: TraceSectionData["status"] =
    processRunningCount > 0
      ? "running"
      : processSteps.length > 0
        ? "completed"
        : "queued";

  const processSection: TraceSectionData = {
    id: "trace-agent-process",
    title: "Agent process",
    query: agentStatusMessage ?? "Preparing step-by-step execution plan.",
    countLabel: `${processCompletedCount}/${processSteps.length || 0} steps`,
    status: processStatus,
    statusDetail:
      processStatus === "running"
        ? "In progress"
        : processStatus === "completed"
          ? "Process complete"
          : "Queued",
    completionLabel:
      processStatus === "running"
        ? "Working through plan"
        : processStatus === "completed"
          ? "Plan complete"
          : "Awaiting start",
    icon: BrainCircuit,
    rows: processRows,
  };

  const toolRows: TraceRow[] = toolExecutions.map((toolExecution, index) => ({
    id: toolExecution.id,
    badge: String(toolExecution.step || index + 1),
    title: toolExecution.toolName,
    detail:
      toolExecution.status === "running"
        ? toolExecution.argsPreview
        : toolExecution.resultPreview || toolExecution.argsPreview,
    meta:
      toolExecution.status === "running"
        ? "Running"
        : toolExecution.status === "failed"
          ? "Failed"
          : toolExecution.durationMs !== null
            ? `${toolExecution.durationMs}ms`
            : "Done",
    metaTone:
      toolExecution.status === "running"
        ? "accent"
        : toolExecution.status === "failed"
          ? "default"
          : "success",
    state:
      toolExecution.status === "running"
        ? "running"
        : toolExecution.status === "failed"
          ? "skipped"
          : "done",
  }));

  const runningCount = toolExecutions.filter((toolExecution) => toolExecution.status === "running").length;
  const completedCount = toolExecutions.filter((toolExecution) => toolExecution.status !== "running").length;
  const status: TraceSectionData["status"] =
    runningCount > 0
      ? "running"
      : toolExecutions.length > 0
        ? "completed"
        : isStreaming
          ? "running"
          : "queued";

  const toolSection: TraceSectionData = {
    id: "trace-live-tools",
    title: "Tool execution",
    query: agentStatusMessage ?? "Waiting for tool activity.",
    countLabel: `${completedCount}/${toolExecutions.length || 0} steps`,
    status,
    statusDetail:
      status === "running"
        ? runningCount > 0
          ? `${runningCount} running`
          : "Waiting for first tool call"
        : status === "completed"
          ? "All tool calls finished"
          : "Queued",
    completionLabel:
      status === "running"
        ? "Execution in progress"
        : status === "completed"
          ? "Execution complete"
          : "Awaiting execution",
    icon: Wrench,
    rows: toolRows,
  };

  return (
    <section className={cn(inline ? "w-full space-y-1" : "chat-row space-y-1")}>
      {narrationLines.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#111214]/80 px-3 py-2.5">
          <div className="space-y-1.5">
            {narrationLines.map((line) => (
              <p key={line.id} className="text-[12.5px] leading-relaxed text-white/78">
                {line.text}
                {line.isTyping && <span className="ml-1 inline-block h-[1em] w-[1px] bg-[#f1b08a] animate-pulse" />}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="relative pl-8">
        <span className="absolute left-0 top-2.5 inline-flex h-5.5 w-5.5 items-center justify-center text-white/78">
          <BrainCircuit className="h-3.5 w-3.5" />
        </span>
        <TraceSection data={processSection} isOpen={true} onToggle={() => {}} />
      </div>

      <div className="relative pl-8">
        <span className="absolute left-0 top-2.5 inline-flex h-5.5 w-5.5 items-center justify-center text-white/78">
          <Wrench className="h-3.5 w-3.5" />
        </span>
        <TraceSection data={toolSection} isOpen={true} onToggle={() => {}} />
      </div>
    </section>
  );
}

function HeaderModelPicker({
  selectedModel,
  apiServicesPayload,
  onSelectModel,
  onSaveProviderConfig,
  onClearProviderConfig,
  onOpenProviderDialog,
}: {
  selectedModel: string | null;
  apiServicesPayload: ApiServicesStoragePayload | null;
  onSelectModel: (providerId: ApiProviderId, modelId: string) => void;
  onSaveProviderConfig: (
    providerId: ApiProviderId,
    config: Pick<ApiProviderStoredConfig, "apiKeySha256" | "apiKeyExpiresAt">
  ) => Promise<void> | void;
  onClearProviderConfig: (providerId: ApiProviderId) => Promise<void> | void;
  onOpenProviderDialog?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeProviderId, setActiveProviderId] = useState<ApiProviderId>(API_PROVIDER_CATALOG[0]?.id ?? "openai");
  const [providerSearchQuery, setProviderSearchQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsProviderId, setSettingsProviderId] = useState<ApiProviderId | null>(null);
  const [settingsApiKey, setSettingsApiKey] = useState("");
  const [settingsExpiration, setSettingsExpiration] = useState<ProviderApiKeyExpirationOption>("never");
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [isSavingProviderKey, setIsSavingProviderKey] = useState(false);
  const [providerNow, setProviderNow] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const dropdownPanelRef = useRef<HTMLDivElement>(null);
  const modelListRef = useRef<HTMLDivElement>(null);
  const settingsOverlayRef = useRef<HTMLDivElement>(null);
  const settingsPanelRef = useRef<HTMLDivElement>(null);
  const normalizedProviderQuery = providerSearchQuery.trim().toLowerCase();
  const normalizedModelQuery = searchQuery.trim().toLowerCase();

  const providerConfigMap = useMemo(() => {
    const providers = apiServicesPayload?.providers ?? {};
    return API_PROVIDER_CATALOG.reduce<Record<ApiProviderId, ApiProviderStoredConfig>>((acc, provider) => {
      acc[provider.id] = providers[provider.id] ?? {};
      return acc;
    }, {} as Record<ApiProviderId, ApiProviderStoredConfig>);
  }, [apiServicesPayload]);

  const providerOptions = useMemo(() => {
    const now = providerNow;
    return API_PROVIDER_CATALOG.map((provider) => {
      const config = providerConfigMap[provider.id];
      const isFreeProvider = provider.id === DEFAULT_MODEL_PROVIDER_ID;
      const hasKey = isFreeProvider ? true : Boolean(config?.apiKeySha256?.trim());
      const expiresAt = isFreeProvider
        ? null
        : typeof config?.apiKeyExpiresAt === "number"
          ? config.apiKeyExpiresAt
          : null;
      const isExpired = isFreeProvider ? false : hasKey && expiresAt !== null && expiresAt <= now;
      const isActive = isFreeProvider ? true : hasKey && !isExpired;
      let statusLabel = "Always available";
      if (!isFreeProvider) {
        statusLabel = "Missing key";
        if (isActive) {
          statusLabel = expiresAt === null ? "Active - Never" : "Active - " + new Date(expiresAt).toLocaleDateString();
        } else if (isExpired) {
          statusLabel = "Expired - " + new Date(expiresAt!).toLocaleDateString();
        }
      }
      return {
        providerId: provider.id,
        providerLabel: provider.label,
        models: [...provider.models],
        isFreeProvider,
        hasKey,
        expiresAt,
        isExpired,
        isActive,
        statusLabel,
      };
    });
  }, [providerConfigMap, providerNow]);

  const filteredProviderOptions = useMemo(() => {
    if (!normalizedProviderQuery) {
      return providerOptions;
    }
    return providerOptions.filter((provider) => {
      if (provider.providerLabel.toLowerCase().includes(normalizedProviderQuery)) {
        return true;
      }
      return provider.models.some((modelId) => {
        const normalizedModelId = modelId.toLowerCase();
        const normalizedDisplayName = getModelDisplayName(modelId).toLowerCase();
        return normalizedModelId.includes(normalizedProviderQuery) || normalizedDisplayName.includes(normalizedProviderQuery);
      });
    });
  }, [normalizedProviderQuery, providerOptions]);

  const selectedModelProviderId = useMemo(() => {
    if (!selectedModel) {
      return null;
    }
    return API_PROVIDER_CATALOG.find((provider) => provider.models.includes(selectedModel))?.id ?? null;
  }, [selectedModel]);

  const fallbackProviderId = useMemo(
    () =>
      selectedModelProviderId ??
      providerOptions.find((provider) => provider.isActive)?.providerId ??
      providerOptions[0]?.providerId ??
      null,
    [providerOptions, selectedModelProviderId]
  );

  const resolvedActiveProviderId = useMemo(() => {
    if (providerOptions.some((provider) => provider.providerId === activeProviderId)) {
      return activeProviderId;
    }
    return fallbackProviderId;
  }, [activeProviderId, fallbackProviderId, providerOptions]);

  const defaultModelOption = useMemo(() => {
    const preferredProviderId = fallbackProviderId;
    const preferredProvider =
      (preferredProviderId
        ? providerOptions.find((provider) => provider.providerId === preferredProviderId && provider.models.length > 0)
        : null) ?? null;
    if (preferredProvider) {
      return {
        providerId: preferredProvider.providerId,
        providerLabel: preferredProvider.providerLabel,
        modelId: preferredProvider.models[0],
      };
    }

    const firstProviderWithModels = providerOptions.find((provider) => provider.models.length > 0);
    if (!firstProviderWithModels) {
      return null;
    }
    return {
      providerId: firstProviderWithModels.providerId,
      providerLabel: firstProviderWithModels.providerLabel,
      modelId: firstProviderWithModels.models[0],
    };
  }, [fallbackProviderId, providerOptions]);

  const effectiveSelectedModel = selectedModel ?? defaultModelOption?.modelId ?? null;
  const effectiveSelectedProviderId = selectedModelProviderId ?? defaultModelOption?.providerId ?? null;

  const panelProviderId = resolvedActiveProviderId;

  const activeProvider = useMemo(
    () =>
      providerOptions.find((provider) => provider.providerId === panelProviderId) ??
      providerOptions[0] ??
      null,
    [panelProviderId, providerOptions]
  );

  const selectedModelLabel = useMemo(() => {
    if (!effectiveSelectedModel) {
      return null;
    }
    for (const provider of providerOptions) {
      if (provider.models.includes(effectiveSelectedModel)) {
        return `${provider.providerLabel} Â· ${getModelDisplayName(effectiveSelectedModel)}`;
      }
    }
    return null;
  }, [effectiveSelectedModel, providerOptions]);

  const fallbackSelectionLabel = defaultModelOption
    ? `${defaultModelOption.providerLabel} Â· ${getModelDisplayName(defaultModelOption.modelId)}`
    : "Model routing";

  const filteredModels = useMemo(() => {
    if (!activeProvider) {
      return [] as string[];
    }
    if (!normalizedModelQuery) {
      return activeProvider.models;
    }
    return activeProvider.models.filter((modelId) => {
      const normalizedModelId = modelId.toLowerCase();
      const normalizedDisplayName = getModelDisplayName(modelId).toLowerCase();
      return normalizedModelId.includes(normalizedModelQuery) || normalizedDisplayName.includes(normalizedModelQuery);
    });
  }, [activeProvider, normalizedModelQuery]);

  const openProviderSettingsDialog = useCallback(
    (providerId: ApiProviderId) => {
      if (providerId === DEFAULT_MODEL_PROVIDER_ID) {
        return;
      }
      const config = providerConfigMap[providerId];
      const expiresAt = typeof config?.apiKeyExpiresAt === "number" ? config.apiKeyExpiresAt : null;
      onOpenProviderDialog?.();
      setProviderNow(Date.now());
      setSettingsProviderId(providerId);
      setSettingsApiKey("");
      setSettingsExpiration(deriveProviderExpirationOption(expiresAt));
      setSettingsError(null);
    },
    [onOpenProviderDialog, providerConfigMap]
  );

  const closeProviderSettingsDialog = useCallback(() => {
    setSettingsProviderId(null);
    setSettingsApiKey("");
    setSettingsError(null);
    setIsSavingProviderKey(false);
  }, []);

  const handleSaveProviderKey = useCallback(async () => {
    if (!settingsProviderId || isSavingProviderKey) {
      return;
    }

    const normalizedKey = settingsApiKey.trim();
    const existingDigest = providerConfigMap[settingsProviderId]?.apiKeySha256?.trim() ?? "";
    if (!normalizedKey && !existingDigest) {
      setSettingsError("Enter an API key first.");
      return;
    }

    setSettingsError(null);
    setIsSavingProviderKey(true);

    try {
      const digest = normalizedKey ? await computeSha256Hex(normalizedKey) : existingDigest;
      const expiresAt = resolveProviderApiKeyExpiryTimestamp(settingsExpiration);
      await onSaveProviderConfig(settingsProviderId, {
        apiKeySha256: digest,
        apiKeyExpiresAt: expiresAt,
      });
      closeProviderSettingsDialog();
    } catch {
      setSettingsError("Could not save API key configuration.");
      setIsSavingProviderKey(false);
    }
  }, [
    closeProviderSettingsDialog,
    isSavingProviderKey,
    onSaveProviderConfig,
    providerConfigMap,
    settingsApiKey,
    settingsExpiration,
    settingsProviderId,
  ]);

  const handleClearProviderKey = useCallback(async () => {
    if (!settingsProviderId) {
      return;
    }
    try {
      await onClearProviderConfig(settingsProviderId);
      closeProviderSettingsDialog();
    } catch {
      setSettingsError("Could not clear API key configuration.");
    }
  }, [closeProviderSettingsDialog, onClearProviderConfig, settingsProviderId]);

  useGSAP(
    () => {
      if (!isOpen || !dropdownPanelRef.current) {
        return;
      }

      const panel = dropdownPanelRef.current;
      gsap.fromTo(
        panel,
        { opacity: 0, y: 10, scale: 0.98, filter: "blur(8px)" },
        { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.3, ease: "power3.out" }
      );

      const providerRows = panel.querySelectorAll<HTMLElement>("[data-provider-row]");
      gsap.fromTo(
        providerRows,
        { opacity: 0, x: -9 },
        { opacity: 1, x: 0, duration: 0.24, stagger: 0.03, ease: "power2.out", delay: 0.04 }
      );
    },
    { dependencies: [isOpen], scope: menuRef }
  );

  useGSAP(
    () => {
      if (!isOpen || !modelListRef.current) {
        return;
      }

      const modelRows = modelListRef.current.querySelectorAll<HTMLElement>("[data-model-row]");
      gsap.fromTo(
        modelRows,
        { opacity: 0, y: 8, filter: "blur(5px)" },
        { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.24, stagger: 0.018, ease: "power2.out" }
      );
    },
    { dependencies: [activeProvider?.providerId, normalizedModelQuery, isOpen], scope: modelListRef }
  );

  useGSAP(
    () => {
      if (!settingsProviderId || !settingsPanelRef.current) {
        return;
      }

      if (settingsOverlayRef.current) {
        gsap.fromTo(
          settingsOverlayRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.24, ease: "power2.out" }
        );
      }

      gsap.fromTo(
        settingsPanelRef.current,
        { opacity: 0, y: 22, scale: 0.97, filter: "blur(8px)" },
        { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.34, ease: "back.out(1.4)", delay: 0.04 }
      );

      const fields = settingsPanelRef.current.querySelectorAll<HTMLElement>("[data-settings-field]");
      gsap.fromTo(
        fields,
        { opacity: 0, y: 9 },
        { opacity: 1, y: 0, duration: 0.24, stagger: 0.04, ease: "power2.out", delay: 0.1 }
      );
    },
    { dependencies: [settingsProviderId], scope: menuRef }
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (!menuRef.current?.contains(target)) {
        setIsOpen(false);
        setProviderSearchQuery("");
        setSearchQuery("");
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        setProviderSearchQuery("");
        setSearchQuery("");
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  return (
    <div ref={menuRef} className="relative pointer-events-auto">
      <button
        type="button"
        onClick={() => {
          setProviderSearchQuery("");
          setSearchQuery("");
          setProviderNow(Date.now());
          setIsOpen((current) => {
            const nextOpen = !current;
            if (nextOpen && fallbackProviderId) {
              setActiveProviderId(fallbackProviderId);
            }
            return nextOpen;
          });
        }}
        className="buttery-bounce inline-flex h-9 min-w-[290px] max-w-[440px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/14 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] px-3 text-[13px] font-medium text-white/84 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:bg-[linear-gradient(180deg,rgba(255,255,255,0.14),rgba(255,255,255,0.05))] hover:text-white"
        aria-label="Choose model"
        aria-expanded={isOpen}
      >
        <span className="truncate">
          {selectedModelLabel ?? fallbackSelectionLabel}
        </span>
        <ChevronDown
          className={cn("h-3.5 w-3.5 text-white/55 transition-transform duration-200", isOpen && "rotate-180")}
        />
      </button>

      {isOpen && (
        <div
          ref={dropdownPanelRef}
          className="absolute left-0 top-full z-50 mt-2 w-[620px] origin-top-left max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/12 bg-[#151517]/96 shadow-[0_22px_58px_rgba(0,0,0,0.58)] backdrop-blur-xl"
        >
          <div className="grid min-h-[386px] grid-cols-[262px_minmax(0,1fr)]">
            <div className="flex min-h-0 flex-col border-r border-white/10 p-2.5">
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/12 bg-black/25 px-2.5 py-2">
                <Search className="h-3.5 w-3.5 text-white/55" />
                <input
                  value={providerSearchQuery}
                  onChange={(event) => setProviderSearchQuery(event.target.value)}
                  placeholder="Search providers..."
                  className="w-full bg-transparent text-[13px] text-white outline-none placeholder:text-white/36"
                />
              </div>

              <div
                className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {filteredProviderOptions.length === 0 ? (
                  <p
                    data-provider-row
                    className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[12px] text-white/58"
                  >
                    No providers match your search.
                  </p>
                ) : (
                  filteredProviderOptions.map((provider) => {
                    const Icon =
                      provider.providerId === "free-model"
                        ? Sparkles
                        : provider.providerId === "openai"
                          ? Atom
                        : provider.providerId === "claude"
                          ? BrainCircuit
                          : provider.providerId === "openrouter"
                            ? Globe
                            : Atom;
                    const isVisibleProvider = provider.providerId === activeProvider?.providerId;
                    const isPinnedProvider = provider.providerId === resolvedActiveProviderId;
                    return (
                      <div
                        key={provider.providerId}
                        data-provider-row
                        className={cn(
                          "group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-[border-color,background-color,transform] duration-200",
                          isVisibleProvider
                            ? "border-[#f1b08a]/32 bg-[#f1b08a]/12"
                            : "border-transparent bg-white/[0.02] hover:border-white/12 hover:bg-white/[0.06] hover:translate-x-[1px]"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProviderId(provider.providerId);
                            setSearchQuery("");
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center rounded-md text-left"
                        >
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 text-[12.5px] font-medium text-white/88">
                              <Icon className="h-3.5 w-3.5 text-white/72" />
                              <span className="truncate">{provider.providerLabel}</span>
                            </span>
                            <span
                              className={cn(
                                "mt-0.5 block truncate pl-[1.35rem] text-[10.5px]",
                                provider.isActive
                                  ? "text-emerald-200/72"
                                  : provider.isExpired
                                    ? "text-amber-200/70"
                                    : "text-white/42"
                              )}
                            >
                              {provider.statusLabel}
                            </span>
                          </span>
                        </button>

                        {provider.isFreeProvider ? null : (
                          <button
                            type="button"
                            aria-label={`Configure ${provider.providerLabel} API key`}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              openProviderSettingsDialog(provider.providerId);
                            }}
                            className="buttery-bounce inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/12 bg-black/35 text-white/64 transition-colors hover:bg-white/[0.08] hover:text-white"
                          >
                            <Settings className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <ChevronDown
                          className={cn(
                            "h-3.5 w-3.5 -rotate-90 text-white/44 transition-colors",
                            isVisibleProvider && "text-white/68",
                            isPinnedProvider && "text-[#f7cfb3]"
                          )}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="p-3">
              {activeProvider ? (
                <>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-white/92">{activeProvider.providerLabel}</p>
                      <p className="text-[11px] text-white/48">{activeProvider.models.length} models available</p>
                    </div>
                    {activeProvider.isFreeProvider ? null : (
                      <button
                        type="button"
                        onClick={() => openProviderSettingsDialog(activeProvider.providerId)}
                        className="buttery-bounce inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2.5 text-[11px] font-medium text-white/78 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        API key
                      </button>
                    )}
                  </div>

                  {activeProvider.isActive ? (
                    <>
                      <div className="mb-2 flex items-center gap-2 rounded-lg border border-white/12 bg-black/25 px-2.5 py-2">
                        <Search className="h-3.5 w-3.5 text-white/55" />
                        <input
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                          placeholder={`Search ${activeProvider.providerLabel.toLowerCase()} models...`}
                          autoFocus
                          className="w-full bg-transparent text-[13px] text-white outline-none placeholder:text-white/36"
                        />
                      </div>
                      <div
                        ref={modelListRef}
                        className="max-h-[288px] overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                      >
                        {filteredModels.length === 0 ? (
                          <p
                            data-model-row
                            className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[12px] text-white/60"
                          >
                            No models match your search.
                          </p>
                        ) : (
                          <div className="space-y-1">
                            {filteredModels.map((modelId) => (
                              <button
                                data-model-row
                                key={`${activeProvider.providerId}-${modelId}`}
                                type="button"
                                onClick={() => {
                                  onSelectModel(activeProvider.providerId, modelId);
                                  setIsOpen(false);
                                  setProviderSearchQuery("");
                                  setSearchQuery("");
                                }}
                                className={cn(
                                  "buttery-bounce flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[13px] transition-[border-color,background-color,transform] duration-150",
                                  effectiveSelectedModel === modelId && effectiveSelectedProviderId === activeProvider.providerId
                                    ? "border-[#f1b08a]/35 bg-[#f1b08a]/14 text-[#f7cfb3]"
                                    : "border-transparent text-white/82 hover:border-white/[0.1] hover:bg-white/[0.06] hover:text-white hover:translate-x-[1px]"
                                )}
                              >
                                <span className="inline-flex h-3.5 w-3.5 items-center justify-center">
                                  {effectiveSelectedModel === modelId &&
                                  effectiveSelectedProviderId === activeProvider.providerId ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : null}
                                </span>
                                <span className="truncate">{getModelDisplayName(modelId)}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-black/25 p-4">
                      <p className="text-[12px] text-white/66">
                        {activeProvider.isExpired
                          ? "This provider key has expired. Update it to unlock models."
                          : "No API key found for this provider. Add one to unlock model selection."}
                      </p>
                      <button
                        type="button"
                        onClick={() => openProviderSettingsDialog(activeProvider.providerId)}
                        className="buttery-bounce mt-3 inline-flex h-9 cursor-pointer items-center rounded-lg border border-white/12 bg-white/[0.06] px-3 text-[12px] font-medium text-white/82 transition-colors hover:bg-white/[0.12] hover:text-white"
                      >
                        Configure API key
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {settingsProviderId && (
        <div
          ref={settingsOverlayRef}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeProviderSettingsDialog();
            }
          }}
        >
          <div
            ref={settingsPanelRef}
            className="w-full max-w-[540px] rounded-2xl border border-white/12 bg-[#121214] p-5 shadow-[0_24px_64px_rgba(0,0,0,0.62)] sm:p-6"
          >
            <div data-settings-field className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[20px] font-semibold tracking-tight text-white/92">
                  {API_PROVIDER_CATALOG.find((provider) => provider.id === settingsProviderId)?.label} API key
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-white/56">
                  Store only a SHA-256 digest in secure storage with your selected expiration window.
                </p>
              </div>
              <button
                type="button"
                onClick={closeProviderSettingsDialog}
                className="buttery-bounce inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/[0.03] text-white/72 transition-colors hover:bg-white/[0.08] hover:text-white"
                aria-label="Close provider key dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div data-settings-field className="mt-4">
              <label className="relative block">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/38" />
                <input
                  type="password"
                  value={settingsApiKey}
                  onChange={(event) => setSettingsApiKey(event.target.value)}
                  placeholder="Enter API key (leave blank to keep existing key digest)"
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#171717] pl-9 pr-3 text-[13px] text-white outline-none placeholder:text-white/32 focus:border-white/22"
                />
              </label>
            </div>

            <div data-settings-field className="mt-4">
              <p className="mb-2 text-[12px] font-medium text-white/70">Key expiration</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {PROVIDER_API_KEY_EXPIRATION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSettingsExpiration(option.value)}
                    className={cn(
                      "buttery-bounce inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-2 text-[11px] font-medium transition-colors",
                      settingsExpiration === option.value
                        ? "border-[#f1b08a]/35 bg-[#f1b08a]/14 text-[#f7cfb3]"
                        : "border-white/12 bg-white/[0.02] text-white/72 hover:bg-white/[0.08] hover:text-white"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div data-settings-field className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[12px] text-white/60">
              {formatProviderApiKeyExpiry(resolveProviderApiKeyExpiryTimestamp(settingsExpiration, providerNow))}
            </div>

            {settingsError && <p data-settings-field className="mt-3 text-[12px] text-red-200">{settingsError}</p>}

            <div data-settings-field className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClearProviderKey}
                className="buttery-bounce inline-flex h-10 cursor-pointer items-center rounded-lg border border-white/12 px-3 text-[12px] font-medium text-white/72 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                Clear saved key
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeProviderSettingsDialog}
                  className="buttery-bounce inline-flex h-10 cursor-pointer items-center rounded-lg border border-white/12 px-3 text-[12px] font-medium text-white/72 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingProviderKey}
                  onClick={() => void handleSaveProviderKey()}
                  className={cn(
                    "buttery-bounce inline-flex h-10 items-center rounded-lg px-3 text-[12px] font-semibold transition-colors",
                    isSavingProviderKey
                      ? "cursor-wait bg-white/20 text-white/70"
                      : "cursor-pointer bg-white text-black hover:bg-[#ececec]"
                  )}
                >
                  {isSavingProviderKey ? "Saving..." : "Save key"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChatComposer({
  value,
  onChange,
  onSend,
  isSending,
  isHero,
  placeholder,
  focusNonce,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  isSending: boolean;
  isHero: boolean;
  placeholder: string;
  focusNonce: number;
}) {
  const [isFocused, setIsFocused] = useState(false);
  const composerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const maxTextareaHeight = 152;

  useEffect(() => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    textarea.style.height = "auto";
    const nextHeight = Math.min(textarea.scrollHeight, maxTextareaHeight);
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxTextareaHeight ? "auto" : "hidden";
  }, [maxTextareaHeight, value]);

  useEffect(() => {
    if (!focusNonce || !textareaRef.current) {
      return;
    }
    textareaRef.current.focus();
  }, [focusNonce]);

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
        placeholder={placeholder || (isHero ? "How can I help you today?" : "Message Kora AI")}
        className="min-h-[40px] max-h-[152px] w-full resize-none bg-transparent text-[16px] leading-relaxed text-white placeholder:text-white/46 focus:outline-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      />

      <div className="mt-auto flex items-center justify-end pt-2.5">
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
  const [activeHeroPromptCategoryId, setActiveHeroPromptCategoryId] = useState<string | null>(null);
  const [hoveredHeroPrompt, setHoveredHeroPrompt] = useState<string | null>(null);
  const [composerFocusNonce, setComposerFocusNonce] = useState(0);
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
  const [deleteDialogState, setDeleteDialogState] = useState<{ threadId: string; title: string } | null>(null);
  const [deleteDialogError, setDeleteDialogError] = useState<string | null>(null);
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
  const [apiServicesPayload, setApiServicesPayload] = useState<ApiServicesStoragePayload | null>(null);
  const [selectedComposerModel, setSelectedComposerModel] = useState<string | null>(null);
  const [agentLiveStateText, setAgentLiveStateText] = useState<string | null>(null);
  const isSettingsView = activeView === "settings";
  const isFreshChat = isNewRoute && activeThreadId === null && !isLoadingMessages && !isSending;
  const showConversationLoader =
    isLoadingMessages || (!isNewRoute && isLoadingThreads && messages.length === 0 && !isSending);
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
  const showThinkingLoader =
    isSending && (activeStreamingAssistantMessage?.text.length ?? 0) === 0 && !agentLiveStateText;
  const composerPlaceholder = hoveredHeroPrompt
    ? hoveredHeroPrompt
    : isFreshChat
      ? "Describe the MCP server, integration, or workflow you want to build."
      : "Message Kora AI";
  const effectiveComposerModel = useMemo(() => {
    if (selectedComposerModel) {
      return selectedComposerModel;
    }

    const groups = buildComposerModelGroupsFromPayload(apiServicesPayload);
    const preferredProviderId = readSelectedProviderFromSession();
    if (preferredProviderId) {
      const preferredGroup = groups.find((group) => group.providerId === preferredProviderId);
      if (preferredGroup?.models[0]) {
        return preferredGroup.models[0];
      }
    }

    if (groups[0]?.models[0]) {
      return groups[0].models[0];
    }

    return DEFAULT_FREE_MODEL_ID;
  }, [apiServicesPayload, selectedComposerModel]);

  const syncScrollToBottomVisibility = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      setShowScrollToBottom(false);
      return;
    }

    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    setShowScrollToBottom(distanceFromBottom > 120);
  }, []);

  const handleSelectHeroPromptCategory = useCallback((categoryId: string) => {
    setActiveHeroPromptCategoryId((current) => (current === categoryId ? null : categoryId));
    setHoveredHeroPrompt(null);
  }, []);

  const handleHoverHeroPrompt = useCallback((prompt: string | null) => {
    setHoveredHeroPrompt(prompt);
  }, []);

  const handleSelectHeroPrompt = useCallback((prompt: string) => {
    setDraft(prompt);
    setHoveredHeroPrompt(null);
    setComposerFocusNonce((current) => current + 1);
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

  useEffect(() => {
    if (!isFreshChat) {
      setActiveHeroPromptCategoryId(null);
      setHoveredHeroPrompt(null);
    }
  }, [isFreshChat]);

  const pendingConversationIdSet = useMemo(
    () => new Set<string>(pendingConversationIds),
    [pendingConversationIds]
  );
  const isDeleteDialogPending = deleteDialogState ? pendingConversationIdSet.has(deleteDialogState.threadId) : false;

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

  const collapseSidebarForDialog = useCallback(() => {
    setIsSidebarExpanded(false);
  }, []);

  const applyComposerSelectionFromPayload = useCallback((payload: ApiServicesStoragePayload | null) => {
    const groups = buildComposerModelGroupsFromPayload(payload);
    const sessionSelectedModel = readSelectedModelFromSession();
    const sessionSelectedProvider = readSelectedProviderFromSession();

    setSelectedComposerModel((current) => {
      if (sessionSelectedModel && groups.some((group) => group.models.includes(sessionSelectedModel))) {
        return sessionSelectedModel;
      }
      if (current && groups.some((group) => group.models.includes(current))) {
        return current;
      }
      if (sessionSelectedProvider) {
        const preferredGroup = groups.find((group) => group.providerId === sessionSelectedProvider);
        if (preferredGroup?.models[0]) {
          return preferredGroup.models[0];
        }
      }
      return groups[0]?.models[0] ?? null;
    });
  }, []);

  const syncComposerModelGroups = useCallback(async () => {
    try {
      const response = await fetch("/api/user/api-services", { cache: "no-store" });
      if (!response.ok) {
        if (response.status === 401) {
          setApiServicesPayload(null);
          applyComposerSelectionFromPayload(null);
          return;
        }
        throw new Error(`Unable to load API services (${response.status}).`);
      }
      const payload = (await readJsonResponse<ApiServicesStoragePayload>(response)) ?? null;
      setApiServicesPayload(payload);
      applyComposerSelectionFromPayload(payload);
    } catch {
      setApiServicesPayload(null);
      applyComposerSelectionFromPayload(null);
    }
  }, [applyComposerSelectionFromPayload]);

  const handleSelectComposerModel = useCallback(
    (providerId: ApiProviderId, modelId: string) => {
      setSelectedComposerModel(modelId);
      writeSelectedModelToSession(providerId, modelId);
    },
    []
  );

  const handleSaveProviderConfig = useCallback(
    async (
      providerId: ApiProviderId,
      config: Pick<ApiProviderStoredConfig, "apiKeySha256" | "apiKeyExpiresAt">
    ) => {
      const response = await fetch("/api/user/api-services", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId,
          apiKeySha256: config.apiKeySha256,
          apiKeyExpiresAt: config.apiKeyExpiresAt ?? null,
        }),
      });
      if (!response.ok) {
        const payload = await readJsonResponse<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to save provider configuration.");
      }
      const payload = (await readJsonResponse<ApiServicesStoragePayload>(response)) ?? null;
      setApiServicesPayload(payload);
      applyComposerSelectionFromPayload(payload);
    },
    [applyComposerSelectionFromPayload]
  );

  const handleClearProviderConfig = useCallback(
    async (providerId: ApiProviderId) => {
      const response = await fetch("/api/user/api-services", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      if (!response.ok) {
        const payload = await readJsonResponse<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to clear provider configuration.");
      }
      const payload = (await readJsonResponse<ApiServicesStoragePayload>(response)) ?? null;
      setApiServicesPayload(payload);
      applyComposerSelectionFromPayload(payload);
    },
    [applyComposerSelectionFromPayload]
  );

  useEffect(() => {
    void syncComposerModelGroups();
    const handleStorageChange = (event: StorageEvent) => {
      if (
        event.key &&
        event.key !== SESSION_SELECTED_MODEL_KEY &&
        event.key !== SESSION_SELECTED_PROVIDER_KEY
      ) {
        return;
      }
      void syncComposerModelGroups();
    };
    const handleWindowFocus = () => {
      void syncComposerModelGroups();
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
      router.replace("/chat");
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

    collapseSidebarForDialog();
    setRenameDialogState({ threadId, currentTitle });
    setRenameDraftTitle(currentTitle);
    setRenameDialogError(null);
  }, [collapseSidebarForDialog]);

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

    collapseSidebarForDialog();
    setShareDialogState({ threadId, title });
    setShareDialogError(null);
    setShareExpirationOption("7d");
    setGeneratedShareLink(null);
    setGeneratedShareExpiresAt(null);
    setIsShareLinkCopied(false);
  }, [collapseSidebarForDialog]);

  const handleOpenDeleteConversation = useCallback((threadId: string, title: string) => {
    if (!threadId || pendingConversationIdsRef.current.has(threadId)) {
      return;
    }
    collapseSidebarForDialog();
    setDeleteDialogState({ threadId, title });
    setDeleteDialogError(null);
  }, [collapseSidebarForDialog]);

  const handleCloseDeleteDialog = useCallback(() => {
    if (!deleteDialogState || pendingConversationIdsRef.current.has(deleteDialogState.threadId)) {
      return;
    }
    setDeleteDialogState(null);
    setDeleteDialogError(null);
  }, [deleteDialogState]);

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
    collapseSidebarForDialog();
    setActiveView("chat");
    setFeedbackDialogError(null);
    if (feedbackDialogSuccessPriority) {
      resetFeedbackDialogForm();
    }
    setIsFeedbackDialogOpen(true);
  }, [collapseSidebarForDialog, feedbackDialogSuccessPriority, resetFeedbackDialogForm]);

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

  const handleConfirmDeleteConversation = useCallback(async () => {
    if (!deleteDialogState) {
      return;
    }

    const { threadId } = deleteDialogState;
    if (!startConversationAction(threadId)) {
      return;
    }

    const isDeletingActiveConversation = threadId === activeThreadId;
    if (isDeletingActiveConversation && (isSending || isStreamingRef.current)) {
      const message = "Please wait until the current response finishes before deleting this chat.";
      setErrorMessage(message);
      setDeleteDialogError(message);
      finishConversationAction(threadId);
      return;
    }

    try {
      setErrorMessage(null);
      setDeleteDialogError(null);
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
      setDeleteDialogState(null);

      if (isDeletingActiveConversation) {
        setActiveView("chat");
        setActiveThreadId(null);
        setMessages([]);
        setShowScrollToBottom(false);
        setHeroCopy((current) => pickRandomHeroCopy(current.id));
        router.replace("/chat");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to delete chat.";
      setErrorMessage(message);
      setDeleteDialogError(message);
    } finally {
      finishConversationAction(threadId);
    }
  }, [
    activeThreadId,
    deleteDialogState,
    finishConversationAction,
    isSending,
    router,
    setLastThreadsRefreshAt,
    setThreadsCache,
    startConversationAction,
  ]);

  const handleSend = useCallback(async () => {
    const content = draft.trim();
    if (!content || isSending) {
      return;
    }

    setErrorMessage(null);
    setDraft("");
    setAgentLiveStateText("Model is thinking...");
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

    if (activeThreadId) {
      setThreads((current) => {
        const existing = current.find((thread) => thread.id === activeThreadId);
        if (!existing) {
          return current;
        }

        const updatedAt = Date.now();
        const updatedThread: ThreadRecord = {
          ...existing,
          updatedAt,
          lastMessageAt: updatedAt,
        };

        return [updatedThread, ...current.filter((thread) => thread.id !== activeThreadId)];
      });
    }

    let resolvedThreadId = activeThreadId;
    let streamedText = "";
    let hasNavigatedToCreatedThread = false;
    let isAgentFlowRequest = false;
    let bufferedAgentText = "";
    let sawFinalDoneEvent = false;
    const fallbackEmptyResponse = "I couldn't generate a response right now. Please retry.";
    const fallbackErrorResponse = "I ran into a temporary issue while generating the response. Please retry.";

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: activeThreadId ?? undefined,
          message: content,
          model: effectiveComposerModel ?? undefined,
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
          const createdThreadId = event.threadId;
          resolvedThreadId = createdThreadId;
          const optimisticTimestamp = Date.now();
          const optimisticTitle = normalizeThreadTitleInput(content) || "New chat";
          setThreads((current) => {
            const existing = current.find((thread) => thread.id === createdThreadId);
            const nextThread: ThreadRecord = existing
              ? {
                  ...existing,
                  updatedAt: optimisticTimestamp,
                  lastMessageAt: optimisticTimestamp,
                }
              : {
                  id: createdThreadId,
                  title: optimisticTitle,
                  createdAt: optimisticTimestamp,
                  updatedAt: optimisticTimestamp,
                  lastMessageAt: optimisticTimestamp,
                };
            return [nextThread, ...current.filter((thread) => thread.id !== createdThreadId)];
          });
          setActiveThreadId(createdThreadId);
          router.replace(buildChatThreadRoute(createdThreadId));
          hasNavigatedToCreatedThread = true;
          return;
        }

        if (event.type === "token" && typeof event.token === "string") {
          if (isAgentFlowRequest) {
            bufferedAgentText += event.token;
            return;
          }

          streamedText += event.token;
          setMessages((current) =>
            current.map((message) =>
              message.id === optimisticAssistantId ? { ...message, text: streamedText } : message
            )
          );
          return;
        }

        if (event.type === "done" && typeof event.message === "string") {
          sawFinalDoneEvent = true;
          const finalText = event.message.trim();
          const resolvedFinalText = finalText.length > 0 ? finalText : bufferedAgentText.trim();

          if (resolvedFinalText.length > 0) {
            streamedText = resolvedFinalText;
            setMessages((current) =>
              current.map((message) =>
                message.id === optimisticAssistantId ? { ...message, text: resolvedFinalText } : message
              )
            );
          }
          setAgentLiveStateText(null);
          return;
        }

        if (event.type === "agent_mode") {
          isAgentFlowRequest = event.provider === "agent_server";
          if (isAgentFlowRequest) {
            setAgentLiveStateText("Running agent process...");
          }
          return;
        }

        if (event.type === "agent_status" && typeof event.message === "string") {
          const agentStatus = event.message.trim() || "Running agent process...";
          setAgentLiveStateText(agentStatus);
          return;
        }

        if (event.type === "agent_event" && event.event) {
          const agentEvent = event.event;
          isAgentFlowRequest = true;

          if (agentEvent.type === "status") {
            const statusMessage = agentEvent.message.trim();
            setAgentLiveStateText(statusMessage || "Running agent process...");
            return;
          }

          if (agentEvent.type === "tool_start") {
            const toolLabel = formatToolLabel(agentEvent.toolName, agentEvent.toolDisplayName);
            setAgentLiveStateText(`Running tool: ${toolLabel}...`);
            return;
          }

          if (agentEvent.type === "tool_result") {
            const toolLabel = formatToolLabel(agentEvent.toolName, agentEvent.toolDisplayName);
            setAgentLiveStateText(
              agentEvent.ok
                ? `Completed tool: ${toolLabel}.`
                : `Tool failed: ${toolLabel}. Recovering...`
            );
            return;
          }
        }

        if (event.type === "error") {
          const streamError = event.message ?? "Stream failed.";
          setAgentLiveStateText(streamError);
          throw new Error(streamError);
        }
      });

      if (!streamedText.trim()) {
        streamedText = fallbackEmptyResponse;
        setMessages((current) =>
          current.map((message) =>
            message.id === optimisticAssistantId ? { ...message, text: fallbackEmptyResponse } : message
          )
        );
      }

      if (resolvedThreadId) {
        if (isNewRoute && !hasNavigatedToCreatedThread) {
          router.replace(buildChatThreadRoute(resolvedThreadId));
        }
        await loadThreads({ preferredThreadId: resolvedThreadId, force: true, silent: true });
      } else {
        await loadThreads({ force: true, silent: true });
      }
    } catch (error) {
      const errorText = error instanceof Error ? error.message : "Unable to send message.";
      setErrorMessage(errorText);
      setAgentLiveStateText(null);

      setMessages((current) =>
        current.map((message) =>
          message.id === optimisticAssistantId
            ? {
                ...message,
                text: message.text.trim() ? message.text : fallbackErrorResponse,
              }
            : message
        )
      );

      if (resolvedThreadId) {
        await loadThreads({ preferredThreadId: resolvedThreadId, force: true, silent: true });
      } else {
        // Keep optimistic rows visible with error fallback text for better continuity.
      }
    } finally {
      setAgentLiveStateText(null);
      isStreamingRef.current = false;
      setIsSending(false);
    }
  }, [activeThreadId, draft, effectiveComposerModel, isNewRoute, isSending, loadThreads, router]);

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

  useGSAP(
    () => {
      if (!isFreshChat || !activeHeroPromptCategoryId || !containerRef.current) {
        return;
      }

      const card = containerRef.current.querySelector<HTMLElement>(
        `[data-hero-prompt-card="${activeHeroPromptCategoryId}"]`
      );
      if (!card) {
        return;
      }

      const promptItems = card.querySelectorAll<HTMLElement>("[data-hero-prompt-item]");
      gsap.fromTo(
        card,
        { opacity: 0, y: 8, scale: 0.93, filter: "blur(8px)" },
        { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.32, ease: "power3.out" }
      );

      if (promptItems.length > 0) {
        gsap.fromTo(
          promptItems,
          { opacity: 0, x: -8, y: 5 },
          { opacity: 1, x: 0, y: 0, duration: 0.24, stagger: 0.04, ease: "power2.out", delay: 0.04 }
        );
      }
    },
    { dependencies: [activeHeroPromptCategoryId, isFreshChat], scope: containerRef }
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
          handleOpenDeleteConversation(id, title);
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
          router.push(buildChatThreadRoute(id));
        }}
        onNewChat={() => {
          if (isSending) return;
          setActiveView("chat");
          setErrorMessage(null);
          setActiveThreadId(null);
          setMessages([]);
          setDraft("");
          setActiveHeroPromptCategoryId(null);
          setHoveredHeroPrompt(null);
          setHeroCopy((current) => pickRandomHeroCopy(current.id));
          if (!isNewRoute) {
            router.push("/chat");
          }
        }}
      />

      <main className="relative flex-1 min-h-0 min-w-0 overflow-hidden bg-[#0a0a0a]">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center px-4 py-5 sm:px-6">
          <div className="pointer-events-auto flex items-center">
            <HeaderModelPicker
              selectedModel={effectiveComposerModel}
              apiServicesPayload={apiServicesPayload}
              onSelectModel={handleSelectComposerModel}
              onSaveProviderConfig={handleSaveProviderConfig}
              onClearProviderConfig={handleClearProviderConfig}
              onOpenProviderDialog={collapseSidebarForDialog}
            />
          </div>
        </div>

        <div
          className={cn(
            "flex h-full min-h-0 flex-col px-2 pb-0 pt-14 sm:px-4 sm:pt-16 lg:px-6",
            isFreshChat && "justify-center"
          )}
        >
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
                className={cn(
                  "[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
                  isFreshChat ? "flex-none overflow-visible" : "flex-1 min-h-0 overflow-y-auto"
                )}
              >
            <div
              className={cn(
                "mx-auto w-full px-2 sm:px-4",
                chatWidthClass,
                isFreshChat ? "pb-2 pt-2 sm:pb-3 sm:pt-3" : "pb-10 pt-8"
              )}
            >
              {isFreshChat ? (
                <div className="chat-row mb-4 text-center sm:mb-5">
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
                        assistantInlineMeta={undefined}
                      />
                    );
                  })}

{agentLiveStateText && (
              <div className="chat-row mt-3 flex justify-start">
                <AgentStateShinyText label={agentLiveStateText} />
              </div>
            )}

            {showThinkingLoader && (
              <ChatLoadingIndicator label="Model is thinking..." variant="thinking" className="mt-6" />
            )}

{showConversationLoader && (
              <div className="chat-row mt-4 flex justify-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#17181a]/88 px-3.5 py-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white/60" />
                  <AnimatedShinyText
                    shimmerWidth={420}
                    shimmerDuration={2.8}
                    className="mx-0 max-w-none text-[12px] font-medium tracking-[0.01em]"
                    textClassName="text-white/48"
                  >
                    Loading chat
                  </AnimatedShinyText>
                </div>
              </div>
            )}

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
              "composer-shell mx-auto w-full shrink-0 px-0 pt-1.5 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:px-0 translate-y-0",
              composerWidthClass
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
              isSending={isSending}
              isHero={isFreshChat}
              placeholder={composerPlaceholder}
              focusNonce={composerFocusNonce}
            />
            {!isFreshChat && (
              <p className="mt-2 px-1 text-center text-[11.5px] text-white/45">
                Kora is AI and can make mistakes. Please double-check cited sources.
              </p>
            )}
            {isFreshChat && (
              <div className="mt-4 flex flex-wrap items-start justify-center gap-2.5 transition-[opacity,transform] duration-[450ms] ease-out">
                {heroPromptCategories.map((category) => {
                  const isActive = activeHeroPromptCategoryId === category.id;
                  return (
                    <div
                      key={category.id}
                      className={cn(
                        "transition-all duration-300 ease-out",
                        isActive ? "w-full max-w-[560px]" : "w-auto"
                      )}
                    >
                      {isActive ? (
                        <div
                          data-hero-prompt-card={category.id}
                          className="rounded-2xl border border-[#f1b08a]/34 bg-[#151618]/95 p-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.38)] backdrop-blur-xl"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectHeroPromptCategory(category.id)}
                            className="buttery-bounce flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.07]"
                          >
                            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-white/88">
                              <category.icon className="h-3.5 w-3.5 text-[#f5c3a4]" />
                              {category.label}
                            </span>
                            <ChevronDown className="h-3.5 w-3.5 -rotate-180 text-white/58" />
                          </button>

                          <div
                            className="mt-1.5 space-y-1"
                            onMouseLeave={() => handleHoverHeroPrompt(null)}
                          >
                            {category.prompts.map((prompt, index) => (
                              <button
                                key={`${category.id}-${index}`}
                                data-hero-prompt-item
                                type="button"
                                onMouseEnter={() => handleHoverHeroPrompt(prompt)}
                                onFocus={() => handleHoverHeroPrompt(prompt)}
                                onBlur={() => handleHoverHeroPrompt(null)}
                                onClick={() => handleSelectHeroPrompt(prompt)}
                                className="group flex w-full cursor-pointer items-start gap-2 rounded-xl border border-transparent px-2.5 py-2 text-left transition-all hover:border-white/12 hover:bg-white/[0.05] focus-visible:border-white/20 focus-visible:bg-white/[0.06] focus-visible:outline-none"
                              >
                                <span className="mt-[1px] text-[10.5px] font-semibold tracking-[0.14em] text-[#f5c3a4]/80">
                                  {String(index + 1).padStart(2, "0")}
                                </span>
                                <span className="text-[12.5px] leading-relaxed text-white/74 transition-colors group-hover:text-white/92">
                                  {prompt}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectHeroPromptCategory(category.id)}
                          className="buttery-bounce inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-3 text-[13px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
                        >
                          <category.icon className="h-3.5 w-3.5" />
                          <span>{category.label}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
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

      {deleteDialogState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#131315] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.5)]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-white">Delete chat</h2>
                <p className="mt-1 text-[12.5px] text-white/58">
                  Are you sure you want to delete this chat? This action cannot be undone.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseDeleteDialog}
                disabled={isDeleteDialogPending}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Close delete dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deleteDialogError ? <p className="mt-3 text-[12px] text-red-200">{deleteDialogError}</p> : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCloseDeleteDialog}
                disabled={isDeleteDialogPending}
                className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteConversation()}
                disabled={isDeleteDialogPending}
                className="inline-flex min-w-[130px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/15 px-3 py-2 text-[12px] font-semibold text-red-100 transition-colors hover:bg-red-500/24 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleteDialogPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                {isDeleteDialogPending ? "Deleting..." : "Delete chat"}
              </button>
            </div>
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

