"use client";

import { useRef, useState } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import {
  Plus,
  Cpu,
  ArrowRight,
  Menu,
  SquarePen,
  Search,
  Server,
  Pin,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

const recentConversations = [
  { id: "c1", title: "Build Free No-Code MCP SaaS", pinned: true },
  { id: "c2", title: "SaaS Ideas for Startup Growth", pinned: true },
  { id: "c3", title: "Advanced MCP Server Creation Platf...", pinned: false },
  { id: "c4", title: "AI Business Growth Application Ideas", pinned: false },
  { id: "c5", title: "Mastering Veo 3 Video Prompts", pinned: false },
  { id: "c6", title: "Alter.AI Marketing Strategy Analysis", pinned: false },
  { id: "c7", title: "Free Instagram Marketing Tools", pinned: false },
  { id: "c8", title: "Gemini CLI Auto-Approve Not Working", pinned: false },
  { id: "c9", title: "Update Incorrect Credit Card Email", pinned: false },
  { id: "c10", title: "Office Word MCP Server Setup", pinned: false },
] as const;

const statusPhrases = [
  "Systems nominal. Drama temporarily out of service.",
  "All green lights. Catastrophe postponed until further notice.",
  "Everything is stable, which feels suspicious.",
  "No incidents detected. Yes, we checked twice.",
  "Platform is humming. Coffee is still mandatory.",
  "All systems normal. Expectations responsibly lowered.",
  "Nothing is on fire. Yet. Progress.",
  "Uptime excellent, ego calibrated, chaos deferred.",
  "Diagnostics passed. Miracles not included.",
  "Control center online. Panic button remains decorative.",
  "Engines smooth. Deadlines less so.",
  "Signals clean. Vibes professionally chaotic.",
  "Performance healthy. Your inbox, probably not.",
  "Telemetry crisp. Human decisions still in beta.",
  "Everything responds instantly, unlike stakeholders.",
  "Status: operational. Mood: politely sarcastic.",
  "No alarms. Just ambition and mild overconfidence.",
  "System ready. Consequences loading in background.",
  "Servers synchronized. Sleep schedule unsynchronized.",
  "All checks passed. Now let's pretend this was easy.",
] as const;

const phraseOrderStorageKey = "kora.dashboard.status-phrase-order.v1";
const phraseCursorStorageKey = "kora.dashboard.status-phrase-cursor.v1";

function createShuffledIndices(length: number) {
  const order = Array.from({ length }, (_, index) => index);

  for (let index = order.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
  }

  return order;
}

function parseStoredOrder(value: string | null, length: number) {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length !== length) return null;

    const hasOnlyValidIndices = parsed.every(
      (item) => Number.isInteger(item) && item >= 0 && item < length
    );
    if (!hasOnlyValidIndices) return null;
    if (new Set(parsed).size !== length) return null;

    return parsed as number[];
  } catch {
    return null;
  }
}

function getNextStatusPhraseIndex(length: number) {
  if (typeof window === "undefined") {
    return 0;
  }

  let order =
    parseStoredOrder(window.localStorage.getItem(phraseOrderStorageKey), length) ??
    createShuffledIndices(length);

  const storedCursor = Number.parseInt(
    window.localStorage.getItem(phraseCursorStorageKey) ?? "0",
    10
  );
  let cursor = Number.isNaN(storedCursor) ? 0 : storedCursor;
  if (cursor < 0 || cursor >= order.length) {
    cursor = 0;
  }

  const nextIndex = order[cursor] ?? 0;
  cursor += 1;

  if (cursor >= order.length) {
    order = createShuffledIndices(length);
    cursor = 0;
  }

  window.localStorage.setItem(phraseOrderStorageKey, JSON.stringify(order));
  window.localStorage.setItem(phraseCursorStorageKey, String(cursor));

  return nextIndex;
}

function DashboardSidebar({
  isExpanded,
  setIsExpanded,
}: {
  isExpanded: boolean;
  setIsExpanded: (val: boolean) => void;
}) {
  const sidebarRef = useRef<HTMLDivElement>(null);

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

  return (
    <aside
      ref={sidebarRef}
      className={cn(
        "z-40 flex h-full shrink-0 flex-col overflow-hidden border-r border-white/[0.03] bg-[#0d0d0d] will-change-[flex-basis] transition-[flex-basis] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      )}
      style={{ flexBasis: isExpanded ? 300 : 60 }}
    >
      {/* Top Header */}
      <div className="flex h-14 w-full shrink-0 items-center px-2.5">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="sidebar-anim flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/5 hover:text-white"
        >
          <Menu size={20} className="sidebar-icon" />
        </button>
        <div
          className={cn(
            "ml-auto overflow-hidden transition-all duration-300 ease-out",
            isExpanded ? "w-10 opacity-100" : "w-0 opacity-0 pointer-events-none"
          )}
        >
          <button className="sidebar-anim flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/5 hover:text-white">
            <Search size={20} className="sidebar-icon" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {/* New Chat Section */}
        <div className="mb-2">
          <button
            className="sidebar-anim group relative flex h-10 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/90 transition-all hover:bg-white/[0.08]"
          >
            <span className="pointer-events-none absolute left-0 top-0 flex h-10 w-10 items-center justify-center">
              <SquarePen size={20} className="sidebar-icon shrink-0" />
            </span>
            <span
              className={cn(
                "ml-10 truncate whitespace-nowrap pr-3 text-[14px] font-medium transition-all duration-300 ease-out",
                isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
              )}
            >
              New chat
            </span>
          </button>
        </div>

        {/* MCP Servers */}
        <div className="mb-6">
          <button
            className="sidebar-anim group relative flex h-10 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/70 transition-all hover:bg-white/5 hover:text-white"
          >
              <span className="pointer-events-none absolute left-0 top-0 flex h-10 w-10 items-center justify-center">
                <Server size={20} className="sidebar-icon shrink-0" />
              </span>
              <span
                className={cn(
                  "ml-10 truncate whitespace-nowrap pr-3 text-[14px] font-medium transition-all duration-300 ease-out",
                  isExpanded ? "max-w-[220px] translate-x-0 pl-3 opacity-100" : "max-w-0 -translate-x-1 pl-0 opacity-0"
                )}
              >
                MCP Servers
              </span>
          </button>
        </div>

        {/* Chats Section */}
        <div
          className={cn(
            "sidebar-anim space-y-0.5 overflow-hidden transition-all duration-300 ease-out",
            isExpanded ? "max-h-[1200px] opacity-100" : "pointer-events-none max-h-0 opacity-0"
          )}
        >
          <h3 className="mb-2 px-3 text-[14px] font-semibold text-white/90">Chats</h3>
          {recentConversations.map((chat) => (
            <button
              key={chat.id}
              className="sidebar-anim group flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-[14px] text-white/60 transition-colors hover:bg-white/5 hover:text-white overflow-hidden"
            >
              <span className="truncate pr-4 leading-relaxed">{chat.title}</span>
              {chat.pinned && (
                <Pin size={14} className="sidebar-icon shrink-0 text-white/20 group-hover:text-white/40" fill="currentColor" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto flex w-full shrink-0 justify-center border-t border-white/[0.03] p-2.5">
        <button
          className="sidebar-anim group relative flex h-11 w-full cursor-pointer items-center overflow-hidden rounded-xl text-white/70 transition-colors hover:bg-white/5 hover:text-white"
        >
          <span className="pointer-events-none absolute left-0 top-0 flex h-11 w-10 items-center justify-center">
            <Settings size={20} className="sidebar-icon shrink-0" />
          </span>
          <span
            className={cn(
              "ml-10 truncate whitespace-nowrap pr-3 text-[14px] font-medium transition-all duration-300 ease-out",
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

function CommandBar() {
  const [isFocused, setIsFocused] = useState(false);
  const [value, setValue] = useState("");
  const barRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (!barRef.current) return;
    
    gsap.to(barRef.current, {
      borderColor: isFocused ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.1)",
      backgroundColor: isFocused ? "rgba(26,26,26,0.8)" : "rgba(26,26,26,0.5)",
      duration: 0.3,
      ease: "power2.out"
    });
  }, { dependencies: [isFocused], scope: barRef });

  return (
    <div className="relative mx-auto w-full max-w-2xl px-4 sm:px-0">
      <div 
        ref={barRef}
        className="relative flex w-full flex-col overflow-hidden rounded-[26px] border border-white/10 bg-[#1a1a1a]/50 backdrop-blur-xl transition-all duration-300"
      >
        <div className="px-5 pt-2">
             <textarea
                rows={1}
                value={value}
                onChange={(e) => {
                    setValue(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${e.target.scrollHeight}px`;
                }}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder="How can Kora help you today?"
                className="min-h-[60px] w-full resize-none bg-transparent py-4 text-[17px] font-normal leading-relaxed text-white placeholder:text-white/20 focus:outline-none"
             />
        </div>
        
        <div className="flex h-[52px] items-center justify-between px-3 pb-3">
            <div className="flex items-center gap-1">
                <button className="group flex h-9 w-9 items-center justify-center rounded-full text-white/40 transition-all hover:bg-white/5 hover:text-white">
                    <Plus className="h-5 w-5 transition-transform duration-200 group-hover:rotate-90" />
                </button>
                <div className="h-4 w-[1px] bg-white/5 mx-1" />
                <button className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-white/30 transition-colors hover:bg-white/5 hover:text-white/60">
                    <Cpu className="h-3.5 w-3.5" />
                    <span>Select Model</span>
                </button>
            </div>
            
            <button 
                disabled={!value.trim()}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-300 ${
                    value.trim() 
                    ? "bg-white text-black scale-100 opacity-100 shadow-[0_0_15px_rgba(255,255,255,0.2)]" 
                    : "bg-white/10 text-white/45 scale-95 opacity-90 cursor-not-allowed"
                }`}
            >
                <ArrowRight className={`h-4 w-4 transition-all duration-300 ${value.trim() ? "translate-x-0 opacity-100" : "translate-x-0 opacity-70"}`} />
            </button>
        </div>
      </div>
      
    </div>
  );
}

export default function DashboardPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [statusPhraseIndex] = useState(() => getNextStatusPhraseIndex(statusPhrases.length));

  useGSAP(
    () => {
      const tl = gsap.timeline();

      tl.fromTo(
        ".hero-text",
        { opacity: 0, y: 30, filter: "blur(10px)" },
        { opacity: 1, y: 0, filter: "blur(0px)", duration: 1, ease: "power4.out", stagger: 0.15 }
      );

      tl.fromTo(
        ".status-phrase",
        { opacity: 0, y: 18, filter: "blur(8px)" },
        { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.9, ease: "power3.out" },
        "-=0.55"
      );

      tl.fromTo(
        ".command-bar",
        { opacity: 0, scale: 0.95, y: 10 },
        { opacity: 1, scale: 1, y: 0, duration: 0.8, ease: "back.out(1.7)" },
        "-=0.6"
      );

    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="relative flex h-screen w-full bg-black overflow-hidden">
      <DashboardSidebar isExpanded={isSidebarExpanded} setIsExpanded={setIsSidebarExpanded} />

      <main className="flex-1 h-full overflow-y-auto relative">
        <div className="flex h-full w-full flex-col items-center justify-center px-6">
          <h1 className="hero-text mb-4 text-center text-[40px] font-medium leading-[1.1] tracking-[-0.04em] text-white sm:text-[56px] lg:text-[64px]">
            Good afternoon, <span className="font-serif-display text-white/90">Hemanth</span>
          </h1>
          <p className="status-phrase mb-12 max-w-xl text-center text-[18px] leading-[1.5] text-white/60 sm:text-[19px]">
            {statusPhrases[statusPhraseIndex]}
          </p>

          <div className="command-bar w-full">
              <CommandBar />
          </div>
        </div>
      </main>
    </div>
  );
}
