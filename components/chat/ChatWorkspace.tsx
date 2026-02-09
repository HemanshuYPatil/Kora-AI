"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { gsap, useGSAP } from "@/lib/gsap";
import {
  Plus,
  ArrowUp,
  ChevronDown,
  Menu,
  SquarePen,
  Search,
  Server,
  Pin,
  Settings,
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
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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

function formatChatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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

const chatWidthClass = "max-w-[860px]";
const composerWidthClass = "max-w-[780px]";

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
                        {row.state === "running" && <Loader2 className="h-3 w-3 animate-spin text-[#f1b08a]" />}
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
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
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
}: {
  isExpanded: boolean;
  setIsExpanded: (val: boolean) => void;
  conversations: SidebarConversation[];
  isLoading: boolean;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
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
        "z-40 flex h-full shrink-0 flex-col overflow-hidden border-r border-white/[0.03] bg-[#0d0d0d] will-change-[flex-basis] transition-[flex-basis] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      )}
      style={{ flexBasis: isExpanded ? 300 : 60 }}
    >
      <div className="flex h-14 w-full shrink-0 items-center px-2.5">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="sidebar-anim buttery-bounce flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/5 hover:text-white"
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
            className="sidebar-anim buttery-bounce flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/5 hover:text-white"
          >
            <Search size={20} className="sidebar-icon buttery-bounce" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="mb-2">
          <button
            type="button"
            onClick={onNewChat}
            className="sidebar-anim buttery-bounce group relative flex h-10 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/90 transition-all hover:bg-white/[0.08]"
          >
            <span className="pointer-events-none absolute left-0 top-0 flex h-10 w-10 items-center justify-center">
              <SquarePen size={20} className="sidebar-icon buttery-bounce shrink-0" />
            </span>
            <span
              className={cn(
                "ml-10 truncate whitespace-nowrap pr-3 text-[14px] font-medium",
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
            className="sidebar-anim buttery-bounce group relative flex h-10 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/70 transition-all hover:bg-white/5 hover:text-white"
          >
            <span className="pointer-events-none absolute left-0 top-0 flex h-10 w-10 items-center justify-center">
              <Server size={20} className="sidebar-icon buttery-bounce shrink-0" />
            </span>
            <span
              className={cn(
                "ml-10 truncate whitespace-nowrap pr-3 text-[14px] font-medium",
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
            <h3 className="mb-2 px-3 text-[14px] font-semibold text-white/90">Chats</h3>
            {conversations.map((chat) => (
              <div
                key={chat.id}
                className={cn(
                  "sidebar-anim group flex w-full items-center rounded-xl text-[14px] transition-colors hover:bg-white/5 hover:text-white",
                  chat.active ? "bg-white/[0.08] text-white" : "text-white/60"
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectConversation(chat.id)}
                  className="buttery-bounce min-w-0 flex-1 cursor-pointer px-3 py-2 text-left"
                >
                  <span className="block truncate pr-2 leading-relaxed">{chat.title}</span>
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
                      className="w-40 border-white/10 bg-[#111111] p-1 text-white shadow-[0_14px_34px_rgba(0,0,0,0.45)] data-[state=open]:animate-none data-[state=closed]:animate-none"
                    >
                      <DropdownMenuItem className="cursor-pointer rounded-md px-2.5 py-2 text-[13px] text-white/85 focus:bg-white/[0.08] focus:text-white">
                        <Pencil className="mr-2 h-4 w-4" />
                        <span>Rename</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="cursor-pointer rounded-md px-2.5 py-2 text-[13px] text-white/85 focus:bg-white/[0.08] focus:text-white">
                        <Share2 className="mr-2 h-4 w-4" />
                        <span>Share</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-white/10" />
                      <DropdownMenuItem className="cursor-pointer rounded-md px-2.5 py-2 text-[13px] text-red-400 focus:bg-red-500/10 focus:text-red-300">
                        <Trash2 className="mr-2 h-4 w-4" />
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

      <div className="mt-auto flex w-full shrink-0 justify-center border-t border-white/[0.03] p-2.5">
        <button
          type="button"
          className="sidebar-anim buttery-bounce group relative flex h-11 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/70 transition-colors hover:bg-white/5 hover:text-white"
        >
          <span className="pointer-events-none absolute left-0 top-0 flex h-11 w-10 items-center justify-center">
            <Settings size={20} className="sidebar-icon buttery-bounce shrink-0" />
          </span>
          <span
            className={cn(
              "ml-10 truncate whitespace-nowrap pr-3 text-[14px] font-medium",
              sidebarTransitionClass,
              isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
            )}
          >
            Settings & help
          </span>
        </button>
      </div>
    </aside>
  );
}

function ChatMessageItem({ message }: { message: MessageRecord }) {
  const isUser = message.role === "user";

  return (
    <div className={cn("chat-row flex", isUser ? "justify-end" : "justify-start")}>
      {isUser ? (
        <div className="max-w-[430px] rounded-2xl border border-white/10 bg-[#282A2C] px-4 py-2.5 text-[14px] font-medium leading-[1.4] text-white">
          {message.text}
        </div>
      ) : (
        <div className="max-w-[760px]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">
            Kora Agent | {formatChatTime(message.createdAt)}
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-[1.6] text-white/90">
            {message.text}
          </p>
        </div>
      )}
    </div>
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
  const maxTextareaHeight = 180;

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
    <div ref={composerRef} className="rounded-2xl border border-white/10 bg-[#171717]/90 px-4 py-4 backdrop-blur-xl">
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
        className="min-h-[40px] max-h-[180px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-white placeholder:text-white/50 focus:outline-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      />

      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          className="buttery-bounce inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Attach tool input"
        >
          <Plus className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="buttery-bounce inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[12px] font-medium text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          >
            OpenRouter
          </button>
          <button
            type="button"
            onClick={onSend}
            disabled={!value.trim() || isSending}
            className={cn(
              "buttery-bounce inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-all",
              value.trim() && !isSending
                ? "bg-white text-black"
                : "cursor-not-allowed bg-white/10 text-white/35"
            )}
            aria-label="Send message"
          >
            {isSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function FeedbackRow() {
  return (
    <div className="chat-row mt-3 flex items-center gap-1">
      {[
        { id: "copy", icon: Copy, label: "Copy" },
        { id: "up", icon: ThumbsUp, label: "Like" },
        { id: "down", icon: ThumbsDown, label: "Dislike" },
        { id: "retry", icon: RotateCcw, label: "Regenerate" },
      ].map((item) => (
        <button
          key={item.id}
          type="button"
          className="buttery-bounce inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/[0.08] hover:text-white/80"
          aria-label={item.label}
        >
          <item.icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}

export default function ChatWorkspace({ chatIDHash }: { chatIDHash?: string }) {
  const router = useRouter();
  const isNewRoute = !chatIDHash;
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const threadsRequestRef = useRef(0);
  const messagesRequestRef = useRef(0);

  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [threads, setThreads] = useState<ThreadRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState("");
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [heroCopy, setHeroCopy] = useState<HeroCopy>(heroCopyOptions[0]!);
  const isFreshChat = messages.length === 0 && !isLoadingMessages && !isSending;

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
    async (preferredThreadId?: string | null) => {
      const requestId = ++threadsRequestRef.current;
      setIsLoadingThreads(true);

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
          if (isNewRoute) {
            return null;
          }
          if (preferredThreadId && nextThreads.some((thread) => thread.id === preferredThreadId)) {
            return preferredThreadId;
          }
          if (current && nextThreads.some((thread) => thread.id === current)) {
            return current;
          }
          return nextThreads[0]?.id ?? null;
        });
      } catch (error) {
        if (requestId === threadsRequestRef.current) {
          setErrorMessage(error instanceof Error ? error.message : "Unable to load chats.");
        }
      } finally {
        if (requestId === threadsRequestRef.current) {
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
      return;
    }

    if (isSending) {
      return;
    }

    setIsLoadingMessages(true);
    setMessages([]);
    void loadMessages(activeThreadId);
  }, [activeThreadId, isSending, loadMessages]);

  useEffect(() => {
    if (!viewportRef.current) {
      return;
    }

    viewportRef.current.scrollTo({
      top: viewportRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isSending]);

  const handleSend = useCallback(async () => {
    const content = draft.trim();
    if (!content || isSending) {
      return;
    }

    setErrorMessage(null);
    setDraft("");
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
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Unable to send message.");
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
        await loadThreads(resolvedThreadId);
        await loadMessages(resolvedThreadId);
      } else {
        await loadThreads();
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to send message.");

      if (resolvedThreadId) {
        await loadThreads(resolvedThreadId);
        await loadMessages(resolvedThreadId);
      } else {
        setMessages((current) =>
          current.filter(
            (message) => message.id !== optimisticUserId && message.id !== optimisticAssistantId
          )
        );
      }
    } finally {
      setIsSending(false);
    }
  }, [activeThreadId, draft, isNewRoute, isSending, loadMessages, loadThreads, router]);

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
    <div ref={containerRef} className="relative flex h-screen w-full overflow-hidden bg-[#0a0a0a]">
      <DashboardSidebar
        isExpanded={isSidebarExpanded}
        setIsExpanded={setIsSidebarExpanded}
        conversations={conversations}
        isLoading={isLoadingThreads}
        onSelectConversation={(id) => {
          if (id === activeThreadId) return;
          setErrorMessage(null);
          setIsLoadingMessages(true);
          setMessages([]);
          setActiveThreadId(id);
          router.push(`/chat/${encodeChatIdHash(id)}`);
        }}
        onNewChat={() => {
          setErrorMessage(null);
          setActiveThreadId(null);
          setMessages([]);
          setHeroCopy((current) => pickRandomHeroCopy(current.id));
          if (!isNewRoute) {
            router.push("/new");
          }
        }}
      />

      <main className="relative flex-1 overflow-hidden bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.06),rgba(0,0,0,0)_42%)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center px-4 py-5 sm:px-6">
          <span className="text-[17px] font-semibold uppercase tracking-[0.12em] text-white/80">Kora AI</span>
        </div>

        <div className="flex h-full flex-col px-2 pb-4 pt-14 sm:px-4 sm:pt-16 lg:px-6">
          <section
            ref={viewportRef}
            className="flex-1 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className={cn("mx-auto w-full px-2 pb-10 pt-8 sm:px-4", chatWidthClass)}>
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
                <div className="space-y-5">
                  {messages.map((message) => (
                    <ChatMessageItem key={message.id} message={message} />
                  ))}

                  {isLoadingMessages && (
                    <div className="chat-row flex items-center gap-2 text-[13px] text-white/55">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading conversation...
                    </div>
                  )}

                  {isSending && <ToolExecutionPanel />}
                </div>
              )}

              {messages.length > 0 && !isSending && <FeedbackRow />}
            </div>
          </section>

          <div
              className={cn(
              "composer-shell mx-auto w-full px-2 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:px-4",
              composerWidthClass,
              isFreshChat ? "-translate-y-[22vh] sm:-translate-y-[24vh]" : "translate-y-0"
            )}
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
        </div>
      </main>
    </div>
  );
}
