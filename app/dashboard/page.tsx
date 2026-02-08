"use client";

import { useRef, useState } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import {
  Plus,
  Cpu,
  ArrowRight,
  MoreHorizontal,
} from "lucide-react";

const serverCards = [
  {
    id: "s1",
    name: "gmail-summary",
    runtime: "TypeScript",
    status: "Healthy",
    endpoint: "https://gmail-summary.kora.site/mcp",
    tools: 4,
    lastDeploy: "2m ago",
    uptime: "99.9%",
    latency: "45ms",
  },
  {
    id: "s2",
    name: "slack-triage",
    runtime: "Python",
    status: "Healthy",
    endpoint: "https://slack-triage.kora.site/mcp",
    tools: 7,
    lastDeploy: "11m ago",
    uptime: "99.5%",
    latency: "120ms",
  },
  {
    id: "s3",
    name: "notion-kb",
    runtime: "TypeScript",
    status: "Paused",
    endpoint: "https://notion-kb.kora.site/mcp",
    tools: 3,
    lastDeploy: "1h ago",
    uptime: "98.2%",
    latency: "-",
  },
  {
    id: "s4",
    name: "linear-sync",
    runtime: "Go",
    status: "Healthy",
    endpoint: "https://linear-sync.kora.site/mcp",
    tools: 12,
    lastDeploy: "3h ago",
    uptime: "100%",
    latency: "22ms",
  },
];

function ServerCard({ server }: { server: (typeof serverCards)[0] }) {
  const isHealthy = server.status === "Healthy";
  
  return (
    <div className="group relative flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#1a1a1a] bg-black p-6 transition-colors duration-300 hover:bg-[#050505]">
      <div className="mb-6 flex items-start justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/80">
             <Cpu className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[17px] font-medium leading-[1.3] text-white tracking-tight">{server.name}</h3>
            <p className="text-[14px] text-white/55">{server.runtime}</p>
          </div>
        </div>
        <button className="text-white/40 hover:text-white transition-colors">
            <MoreHorizontal className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4 border-t border-[#1a1a1a] pt-5">
        <div className="space-y-1.5">
           <p className="text-[11px] font-medium uppercase tracking-wider text-white/40">Status</p>
           <div className="flex items-center gap-2">
             <span className="relative flex h-2 w-2">
               {isHealthy && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>}
               <span className={`relative inline-flex h-2 w-2 rounded-full ${isHealthy ? "bg-emerald-500" : "bg-amber-500"}`}></span>
             </span>
             <span className={`text-[13px] font-medium ${isHealthy ? "text-white/90" : "text-amber-500"}`}>{server.status}</span>
           </div>
        </div>
        <div className="space-y-1.5">
           <p className="text-[11px] font-medium uppercase tracking-wider text-white/40">Latency</p>
           <p className="text-[13px] font-medium text-white/90 font-mono">{server.latency}</p>
        </div>
        <div className="space-y-1.5">
           <p className="text-[11px] font-medium uppercase tracking-wider text-white/40">Uptime</p>
           <p className="text-[13px] font-medium text-white/90 font-mono">{server.uptime}</p>
        </div>
      </div>
    </div>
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
                    : "bg-white/5 text-white/20 scale-90 opacity-50 cursor-not-allowed"
                }`}
            >
                <ArrowRight className={`h-4 w-4 transition-transform duration-300 ${value.trim() ? "translate-x-0" : "-translate-x-1 opacity-0"}`} />
            </button>
        </div>
      </div>
      
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {["Create new server", "Check health", "View logs", "List endpoints"].map((action, i) => (
          <button
            key={i}
            className="buttery-bounce inline-flex h-8 items-center rounded-full border border-white/5 bg-white/[0.02] px-3.5 text-[12px] font-medium text-white/40 transition-all hover:border-white/10 hover:bg-white/[0.04] hover:text-white/80"
          >
            {action}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const tl = gsap.timeline();
      
      tl.fromTo(
        ".hero-text",
        { opacity: 0, y: 30, filter: "blur(10px)" },
        { opacity: 1, y: 0, filter: "blur(0px)", duration: 1, ease: "power4.out", stagger: 0.15 }
      );

      tl.fromTo(
        ".command-bar",
        { opacity: 0, scale: 0.95, y: 10 },
        { opacity: 1, scale: 1, y: 0, duration: 0.8, ease: "back.out(1.7)" },
        "-=0.6"
      );

      tl.fromTo(
        ".content-fade",
        { opacity: 0, y: 40 },
        { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.1 },
        "-=0.4"
      );
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="min-h-full w-full p-6 pb-20 sm:p-10 lg:p-14 max-w-[1600px] mx-auto">
      <div className="mx-auto flex max-w-4xl flex-col items-center justify-center pt-8 sm:pt-16">
        <h1 className="hero-text mb-4 text-center text-[40px] font-medium leading-[1.1] tracking-[-0.04em] text-white sm:text-[56px] lg:text-[64px]">
          Good afternoon, <span className="font-serif-display text-white/90">Hemanth</span>
        </h1>
        <p className="hero-text mb-12 text-center text-[18px] leading-[1.5] text-white/60 max-w-xl">
          System operational. All systems normal. <br className="hidden sm:block" />
          Ready for your next command.
        </p>

        <div className="command-bar w-full mb-20">
            <CommandBar />
        </div>
      </div>

      <div className="mx-auto w-full space-y-20">
        
        {/* Servers Section */}
        <section className="content-fade">
            <div className="mb-8 flex items-end justify-between border-b border-[#1a1a1a] pb-6">
                <div>
                    <h2 className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em] text-white">Active Runtimes</h2>
                    <p className="mt-1 text-[15px] text-white/55">Manage your deployed MCP agents</p>
                </div>
                <button className="buttery-bounce inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-5 text-[15px] font-semibold text-white hover:bg-white/[0.08] transition-colors">
                    <Plus className="h-4 w-4" />
                    <span>Deploy New</span>
                </button>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {serverCards.map((server, i) => (
                    <ServerCard key={server.id} server={server} />
                ))}
            </div>
        </section>
      </div>
    </div>
  );
}

