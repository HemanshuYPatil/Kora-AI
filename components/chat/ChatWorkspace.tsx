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
const SIDEBAR_REFRESH_INTERVAL_MS = 5_000;
const settingsSections = [
  { id: "general", label: "General" },
  { id: "account", label: "Account" },
  { id: "privacy", label: "Privacy" },
  { id: "billing", label: "Billing" },
  { id: "capabilities", label: "Capabilities" },
  { id: "connectors", label: "Connectors" },
  { id: "claude-code", label: "Claude Code" },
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
};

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
}: {
  isExpanded: boolean;
  setIsExpanded: (val: boolean) => void;
  conversations: SidebarConversation[];
  isLoading: boolean;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  isSettingsView: boolean;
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
            {conversations.map((chat) => (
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
                      <DropdownMenuItem className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white">
                        <Pin className="mr-2 h-4 w-4 text-white" />
                        <span>{chat.pinned ? "Unpin chat" : "Pin chat"}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white">
                        <Pencil className="mr-2 h-4 w-4 text-white" />
                        <span>Rename</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white">
                        <Share2 className="mr-2 h-4 w-4 text-white" />
                        <span>Share</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="my-1 bg-white/10" />
                      <DropdownMenuItem className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-[13px] text-red-400 focus:border-red-500/20 focus:bg-red-500/10 focus:text-red-300">
                        <Trash2 className="mr-2 h-4 w-4 text-white" />
                        <span>Delete</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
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
            <DropdownMenuItem className="buttery-bounce cursor-pointer rounded-lg border border-transparent px-3 py-2.5 text-[13px] text-white/85 focus:border-white/[0.1] focus:bg-white/[0.08] focus:text-white">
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
    privacy: null,
    billing: null,
    capabilities: null,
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

          <div ref={setSectionRef("privacy")} data-section="privacy" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Privacy</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Control data visibility and retention preferences for your workspace.
            </p>
          </div>

          <div ref={setSectionRef("billing")} data-section="billing" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Billing</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Subscription details, payment methods, and invoice history.
            </p>
          </div>

          <div ref={setSectionRef("capabilities")} data-section="capabilities" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Capabilities</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Enable or disable advanced workspace capabilities.
            </p>
          </div>

          <div ref={setSectionRef("connectors")} data-section="connectors" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Connectors</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Integrations and external services connected to your workspace.
            </p>
          </div>

          <div ref={setSectionRef("claude-code")} data-section="claude-code" className={sectionCardClass}>
            <h2 className="text-[22px] font-semibold tracking-tight text-white/92">Claude Code</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/58">
              Configure coding preferences and code-assistant behavior.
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
  isSending,
  isHero,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  isSending: boolean;
  isHero: boolean;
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
          <button
            type="button"
            className="buttery-bounce inline-flex h-8 cursor-pointer items-center rounded-full px-3 text-[12px] font-medium text-white/62 transition-colors hover:bg-white/10 hover:text-white"
          >
            OpenRouter
          </button>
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
  const isSettingsView = activeView === "settings";
  const hasResolvedThreadForRoute = isNewRoute || (!isLoadingThreads && Boolean(activeThreadId));
  const isFreshChat = hasResolvedThreadForRoute && messages.length === 0 && !isLoadingMessages && !isSending;
  const showConversationLoader =
    isLoadingMessages || (!isNewRoute && isLoadingThreads && messages.length === 0 && !isSending);
  const showExecutionTrace = process.env.NEXT_PUBLIC_CHAT_SHOW_EXECUTION_TRACE === "true";
  const shouldShowScrollToBottom =
    !isFreshChat && !showConversationLoader && messages.length > 0 && showScrollToBottom;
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

  const conversations = useMemo<SidebarConversation[]>(
    () =>
      threads.map((thread, index) => ({
        id: thread.id,
        title: thread.title,
        updatedAt: formatRelativeTime(thread.updatedAt),
        pinned: index < 2,
        active: thread.id === activeThreadId,
      })),
    [threads, activeThreadId]
  );

  const loadThreads = useCallback(
    async (options?: LoadThreadsOptions) => {
      const preferredThreadId = options?.preferredThreadId;
      const silent = options?.silent ?? false;
      const requestId = ++threadsRequestRef.current;
      if (!silent) {
        setIsLoadingThreads(true);
      }

      try {
        const response = await fetch("/api/chat/threads?limit=60", { cache: "no-store" });
        const payload = await readJsonResponse<{ error?: string; threads?: ThreadRecord[] }>(response);

        if (!response.ok) {
          throw new Error(payload?.error ?? "Unable to load chats.");
        }

        if (requestId !== threadsRequestRef.current) {
          return;
        }

        const nextThreads = payload?.threads ?? [];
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
      } catch (error) {
        if (requestId === threadsRequestRef.current) {
          if (!silent) {
            setErrorMessage(error instanceof Error ? error.message : "Unable to load chats.");
          } else {
            console.warn("Background chat list refresh failed.", error);
          }
        }
      } finally {
        if (requestId === threadsRequestRef.current && !silent) {
          setIsLoadingThreads(false);
        }
      }
    },
    [chatIDHash, isNewRoute]
  );

  const loadMessages = useCallback(async (threadId: string) => {
    const requestId = ++messagesRequestRef.current;
    setIsLoadingMessages(true);

    try {
      const response = await fetch(`/api/chat/messages?threadId=${encodeURIComponent(threadId)}`, {
        cache: "no-store",
      });
      const payload = await readJsonResponse<{
        error?: string;
        messages?: Array<{
          id: string;
          role: "user" | "assistant" | "system";
          content: string;
          createdAt: number;
        }>;
      }>(response);

      if (!response.ok) {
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
    } catch (error) {
      if (requestId === messagesRequestRef.current) {
        setErrorMessage(error instanceof Error ? error.message : "Unable to load messages.");
      }
    } finally {
      if (requestId === messagesRequestRef.current) {
        setIsLoadingMessages(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    const refreshThreads = () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      void loadThreads({ preferredThreadId: activeThreadId, silent: true });
    };

    const intervalId = window.setInterval(refreshThreads, SIDEBAR_REFRESH_INTERVAL_MS);
    const onFocus = () => refreshThreads();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshThreads();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [activeThreadId, loadThreads]);

  useEffect(() => {
    if (!chatIDHash || isLoadingThreads) {
      return;
    }

    const hasMatch = threads.some((thread) => encodeChatIdHash(thread.id) === chatIDHash);
    if (!hasMatch) {
      setActiveThreadId(null);
      setMessages([]);
      router.replace("/new");
    }
  }, [chatIDHash, isLoadingThreads, router, threads]);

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

    setIsLoadingMessages(true);
    setMessages([]);
    setShowScrollToBottom(false);
    void loadMessages(activeThreadId);
  }, [activeThreadId, loadMessages]);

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

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: activeThreadId ?? undefined,
          message: content,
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
        if (isNewRoute) {
          router.replace(`/chat/${encodeChatIdHash(resolvedThreadId)}`);
        }
        await loadThreads({ preferredThreadId: resolvedThreadId });
      } else {
        await loadThreads();
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to send message.");

      if (resolvedThreadId) {
        await loadThreads({ preferredThreadId: resolvedThreadId });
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
  }, [activeThreadId, draft, isNewRoute, isSending, loadThreads, router]);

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
        onSelectConversation={(id) => {
          if (isSending) return;
          if (id === activeThreadId) return;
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
    </div>
  );
}
