"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GitFork, LogOut, Share, Workflow } from "lucide-react";
import { signOut } from "next-auth/react";

type DashboardHeaderProps = {
  name: string;
  image?: string;
};

const navTabs = [
  { label: "Servers", view: "servers" },
  { label: "Playground", view: "playground" },
  { label: "Guides", view: "guides" },
] as const;

function getViewHref(view: string) {
  if (view === "servers") {
    return "/dashboard";
  }
  return `/dashboard?view=${view}`;
}

export function DashboardHeader({ name, image }: DashboardHeaderProps) {
  const searchParams = useSearchParams();
  const currentView = searchParams.get("view") ?? "servers";

  return (
    <header className="relative flex h-[72px] items-center justify-between border-b border-[#1a1a1a] px-6 md:px-10">
      <div className="inline-flex items-center gap-2.5 text-[17px] font-semibold tracking-[0em] text-white">
        {/* Replicating the BrandMark component visually if not available, or using the existing structure but styled */}
         <span className="relative inline-block h-5 w-5 shrink-0">
             {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/kora-brand.png" alt="KORA AI" className="h-full w-full object-contain" />
        </span>
        KORA AI
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Fork project"
          className="buttery-bounce inline-flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
        >
          <Workflow className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Share project"
          className="buttery-bounce inline-flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
        >
          <Share className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Git history"
          className="buttery-bounce inline-flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
        >
          <GitFork className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: "/" })}
          aria-label="Sign out"
          className="buttery-bounce inline-flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
        >
          <LogOut className="h-[18px] w-[18px]" />
        </button>

        <div className="ml-2 flex items-center pl-2 border-l border-[#1a1a1a]">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={name}
              className="h-[32px] w-[32px] rounded-full border border-white/15 object-cover"
            />
          ) : (
            <div className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-full bg-white/[0.1] text-[12px] font-semibold text-white ring-1 ring-inset ring-white/10">
              {name.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
