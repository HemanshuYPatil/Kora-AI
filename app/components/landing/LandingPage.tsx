
"use client";

import Link from "next/link";
import Image from "next/image";
import React, { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { HowItWorksModal } from "./HowItWorksModal";
import { AuthModal } from "./AuthModal";
import { FeedbackModal } from "./FeedbackModal";

const coreFeatures = [
  {
    title: "Chat-to-Server",
    description:
      "Describe your tools in natural language and let Kora generate the full Python or TypeScript MCP server code instantly.",
  },
  {
    title: "One-Click Sync",
    description:
      "Use `npx kora` to automatically update your local AI agent configs for Claude, Cursor, Windsurf, and more.",
  },
  {
    title: "No-Cost Hosting",
    description:
      "Deploy your servers to Puter.com Cloud VFS with persistent storage and Convex database on the free tier.",
  },
] as const;

const capabilities = [
  {
    title: "Managed OAuth",
    description:
      "Kora handles complex authentication for services like Gmail and Slack behind a secure managed proxy.",
  },
  {
    title: "Remix Community",
    description: "Fork, adapt, and extend community-built MCP servers with a side-chat assistant to fit your needs.",
  },
  {
    title: "Private by Default",
    description:
      "Your tools and tokens are stored securely in your private Puter VFS. Optional local-only mode for max privacy.",
  },
  {
    title: "Live Sandbox",
    description: "Test your generated tools in a browser-based sandbox before deploying to your local environment.",
  },
  {
    title: "Persistent Workspaces",
    description:
      "Generated scripts are saved to your persistent cloud storage, ensuring your tools are always available.",
  },
  {
    title: "CLI Integration",
    description:
      "A powerful CLI that links your local machine with your Kora account for seamless tool connectivity.",
  },
] as const;

const testimonials: Array<{
  quote: string;
  statA: string;
  statALabel: string;
  statB: string;
  statBLabel: string;
  logo: "cloud" | "proline";
  image: string;
  imageObjectPosition?: string;
  reverse?: boolean;
}> = [
  {
    quote: '"Kora turned my complex API documentation into a working Claude tool in under 30 seconds."',
    statA: "1-Click",
    statALabel: "Deployment",
    statB: "$0",
    statBLabel: "Monthly Cost",
    logo: "cloud",
    image: "https://framerusercontent.com/images/7RHpKZj6narCuRdJVaTGSg7lc.png",
    imageObjectPosition: "center",
  },
  {
    quote: '"Finally, a way to sync my private Gmail and Notion tools across Cursor and Windsurf without copy-pasting JSON."',
    statA: "Zero",
    statALabel: "Code Written",
    statB: "100%",
    statBLabel: "Private",
    logo: "proline",
    image: "https://framerusercontent.com/images/OHZhFpUdcF0nt9woC1Sckli99I.png",
    imageObjectPosition: "center",
    reverse: true,
  },
] as const;

const carouselCards = [
  {
    title: "Gmail & Calendar",
    description: "Draft emails and schedule meetings directly from your AI agent.",
    image: "https://framerusercontent.com/images/nz2F1JADzV0oqknhUTE1HXOOE.png",
    objectPosition: "center",
  },
  {
    title: "GitHub & Jira",
    description: "Manage issues, PRs, and tickets with specialized tool definitions.",
    image: "https://framerusercontent.com/images/PuSPK9fNwHImxZIAp2iXhWuyjM.png",
    objectPosition: "85.2% 73.9%",
  },
  {
    title: "Slack & Discord",
    description: "Sync messages and automate notifications across your team channels.",
    image: "https://framerusercontent.com/images/2JQhaxBHmW5sc4O8xOEtc5ogk.png",
    objectPosition: "center",
  },
  {
    title: "Notion & CRM",
    description: "Access your documentation and customer data as native AI tools.",
    image: "https://framerusercontent.com/images/OnqxyFYEoh5exmWKiqzQBKkYkww.png",
    objectPosition: "61.1% 24.5%",
  },
  {
    title: "PostgreSQL & Redis",
    description: "Query your databases and cache directly within your coding workspace.",
    image: "https://framerusercontent.com/images/PtznMHqrZtglCoIBzXaSAeYmOA.png",
    objectPosition: "90.6% 43.9%",
  },
  {
    title: "Custom APIs",
    description: "Wrap any internal or public API into a standardized MCP interface.",
    image: "https://framerusercontent.com/images/R5j9ScFAjRa3FonjXaySdrJL7s.png",
    objectPosition: "center",
  },
  {
    title: "Docker & Shell",
    description: "Safely execute commands and manage containers with human-in-the-loop.",
    image: "https://framerusercontent.com/images/Ii6T85kG4jRmbsJpbF6NR7oUrY.png",
    objectPosition: "97% 20.5%",
  },
  {
    title: "Auto-Refresh",
    description: "Kora keeps your tools synced as your code and requirements evolve.",
    image: "https://framerusercontent.com/images/BMYxu31LNapGsUfkaKRxUXA6Nc.png",
    objectPosition: "33.8% 100%",
  },
] as const;

const faqs = [
  {
    question: "What is an MCP server?",
    answer: "The Model Context Protocol (MCP) is an open standard that enables AI models to interact with external tools and data sources safely and consistently.",
  },
  {
    question: "Is Kora really free?",
    answer: "Yes. Kora leverages the free tiers of Puter.com and Convex to provide a zero-cost infrastructure for generating and hosting your private MCP servers.",
  },
  {
    question: "Which AI agents are supported?",
    answer: "The Kora CLI currently supports Claude Desktop, Cursor, and Windsurf, with more local agents being added to the sync path regularly.",
  },
  {
    question: "Can I use my own API keys?",
    answer: "Absolutely. Kora allows you to securely manage your own keys or use our managed OAuth proxy for supported services like Google and Slack.",
  },
  {
    question: "Is my code private?",
    answer: "Yes. All generated code is saved to your private Puter VFS, and we offer a local-only mode for users with strict data sovereignty requirements.",
  },
] as const;

const sectionContainer = "mx-auto w-full max-w-[1400px] px-5 sm:px-[30px] lg:px-10";
const sectionHeading = "text-balance text-center text-[30px] font-medium leading-[1.2] tracking-[-0.04em] md:text-[36px]";
const pillBaseClass = "inline-flex h-11 cursor-pointer items-center justify-center rounded-full px-5 text-[16px] font-semibold leading-[1.4] transition-colors";
const pillGhostClass = "border border-white/15 text-white backdrop-blur-[5px]";

function BrandMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      <Image src="/kora-brand.png" alt="KORA AI" fill sizes="64px" className="object-contain" />
    </span>
  );
}

function usePillPressAnimation(ref: { current: HTMLElement | null }, disabled = false) {
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;

      const onPointerDown = () => {
        if (disabled) return;
        const tl = gsap.timeline();
        tl.to(el, {
          scale: 0.98,
          y: 2,
          duration: 0.1,
          ease: "power2.out",
        }).to(el, {
          scale: 1,
          y: 0,
          duration: 0.4,
          ease: "back.out(1.7)",
        });
      };

      el.addEventListener("pointerdown", onPointerDown, { passive: true });
      return () => {
        el.removeEventListener("pointerdown", onPointerDown);
      };
    },
    { scope: ref, dependencies: [disabled] }
  );
}

const PillButton = React.forwardRef<HTMLAnchorElement, { label: string; href: string; ghost?: boolean } & React.ComponentPropsWithoutRef<"a">>(
  ({ label, href, ghost = false, onClick, ...props }, forwardedRef) => {
    const internalRef = useRef<HTMLAnchorElement>(null);
    const combinedRef = useCallback(
      (node: HTMLAnchorElement | null) => {
        internalRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          (forwardedRef as React.MutableRefObject<HTMLAnchorElement | null>).current = node;
        }
      },
      [forwardedRef]
    );

    usePillPressAnimation(internalRef);

    return (
      <Link
        href={href}
        ref={combinedRef}
        onClick={onClick}
        {...props}
        className={`${pillBaseClass} ${
          ghost
            ? `${pillGhostClass} bg-white/[0.15] hover:bg-white/[0.22]`
            : "bg-[#fafafa] text-[#111111] hover:bg-[#e6e6e6]"
        }`}
      >
        {label}
      </Link>
    );
  }
);
PillButton.displayName = "PillButton";

function PillActionButton({
  label,
  ghost = false,
  onClick,
  disabled = false,
  ...props
}: {
  label: string;
  ghost?: boolean;
} & React.ComponentPropsWithoutRef<"button">) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  usePillPressAnimation(buttonRef, disabled);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      disabled={disabled}
      {...props}
      className={`${pillBaseClass} ${
        ghost
          ? `${pillGhostClass} bg-white/[0.15] hover:bg-white/[0.22]`
          : "bg-[#fafafa] text-[#111111] hover:bg-[#e6e6e6]"
      }`}
    >
      {label}
    </button>
  );
}

function PillIconButton({
  ariaLabel,
  onClick,
  disabled = false,
  children,
}: {
  ariaLabel: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  usePillPressAnimation(buttonRef, disabled);

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      className={`${pillBaseClass} h-11 w-11 px-0 ${pillGhostClass} border-[#4a4a4a] bg-[#1a1a1a] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200 hover:bg-[#2a2a2a] active:bg-[#353535] disabled:cursor-default disabled:opacity-50`}
    >
      {children}
    </button>
  );
}

function CoreIcon({ idx }: { idx: number }) {
  if (idx === 0) {
    return (
      <svg aria-hidden="true" viewBox="0 0 114 114" className="h-[114px] w-[114px] fill-none text-[#cccccc]">
        <path
          d="M 0 48 C 0 21.49 21.49 0 48 0 C 74.51 0 96 21.49 96 48 C 96 74.51 74.51 96 48 96 C 21.49 96 0 74.51 0 48 Z M 48 80.774 C 72.289 80.774 91.98 74.211 91.98 66.114 C 91.98 60.142 81.267 55.004 65.898 52.719 C 66.294 51.213 66.505 49.631 66.505 48 C 66.505 37.78 58.22 29.495 48 29.495 C 37.78 29.495 29.495 37.78 29.495 48 C 29.495 49.631 29.706 51.213 30.102 52.719 C 14.733 55.004 4.021 60.142 4.021 66.114 C 4.021 74.211 23.711 80.774 48 80.774 Z M 48 51.454 C 41.626 51.454 35.57 51.906 30.102 52.719 C 32.188 60.653 39.411 66.505 48 66.505 C 56.589 66.505 63.812 60.653 65.898 52.719 C 60.43 51.906 54.373 51.454 48 51.454 Z"
          transform="translate(9 9)"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    );
  }

  if (idx === 1) {
    return (
      <svg aria-hidden="true" viewBox="0 0 114 114" className="h-[114px] w-[114px] fill-none text-[#cccccc]">
        <path
          d="M 32 32 C 49.673 32 64 24.837 64 16 C 64 7.163 49.673 0 32 0 C 14.327 0 0 7.163 0 16 C 0 24.837 14.327 32 32 32 Z M 0 16 L 0 32 C 0 40.837 14.327 48 32 48 C 49.673 48 64 40.837 64 32 L 64 16 M 0 32 L 0 48 C 0 56.837 14.327 64 32 64 C 49.673 64 64 56.837 64 48 L 64 32 M 0 48 L 0 64 C 0 72.837 14.327 80 32 80 C 49.673 80 64 72.837 64 64 L 64 48 M 0 64 L 0 80 C 0 88.837 14.327 96 32 96 C 49.673 96 64 88.837 64 80 L 64 64 M 32 24 C 40.837 24 48 20.418 48 16 C 48 11.582 40.837 8 32 8 C 23.163 8 16 11.582 16 16 C 16 20.418 23.163 24 32 24 Z"
          transform="translate(25 9)"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 114 114" className="h-[114px] w-[114px] fill-none text-[#cccccc]">
      <path
        d="M 2.837 33.554 L 9.434 29.732 C 7.25 31.143 5.919 33.576 5.919 36.199 L 5.919 53.801 C 5.919 56.423 7.248 58.855 9.431 60.266 L 2.837 56.446 C 1.081 55.43 0 53.55 0 51.515 L 0 38.485 C 0 36.451 1.081 34.571 2.837 33.554 Z M 9.434 29.732 C 9.537 29.665 9.643 29.6 9.751 29.538 L 16.321 25.732 C 15.94 25.974 15.579 26.242 15.24 26.531 C 14.841 26.655 14.453 26.824 14.083 27.039 Z M 16.321 25.732 C 16.434 25.66 16.549 25.59 16.665 25.523 L 23.189 21.743 C 23.136 21.776 23.084 21.81 23.032 21.844 Z M 23.189 21.743 C 23.317 21.662 23.447 21.583 23.578 21.507 L 30.069 17.746 C 30.013 17.782 29.957 17.818 29.901 17.854 Z M 46.659 8.135 C 50.263 6.048 54.702 6.048 58.306 8.135 L 81.387 21.507 C 84.99 23.594 87.21 27.453 87.21 31.628 L 87.21 58.373 C 87.21 62.548 84.99 66.406 81.387 68.493 L 58.306 81.866 C 54.702 83.953 50.263 83.953 46.659 81.866 L 30.078 72.259 C 30.214 72.345 30.353 72.428 30.493 72.509 L 57.519 88.166 C 61.738 90.611 66.936 90.611 71.156 88.166 L 98.182 72.509 C 102.401 70.064 105 65.547 105 60.658 L 105 29.343 C 105 24.453 102.401 19.936 98.182 17.491 L 71.156 1.834 C 66.936 -0.611 61.738 -0.611 57.519 1.834 L 30.493 17.491 C 30.35 17.574 30.209 17.659 30.069 17.746 Z M 23.578 68.493 C 23.445 68.416 23.314 68.337 23.185 68.255 L 29.903 72.148 C 29.961 72.185 30.02 72.222 30.078 72.259 Z M 35.801 75.565 C 38.788 77.295 42.469 77.295 45.457 75.565 L 64.592 64.477 C 67.58 62.747 69.42 59.548 69.42 56.087 L 69.42 33.914 C 69.42 30.452 67.58 27.254 64.592 25.523 L 45.457 14.436 C 42.469 12.705 38.788 12.705 35.801 14.436 L 29.901 17.854 C 29.029 18.42 28.235 19.077 27.526 19.81 C 29.249 19.525 31.047 19.834 32.607 20.738 L 47.798 29.538 C 50.169 30.912 51.63 33.452 51.63 36.199 L 51.63 53.801 C 51.63 56.549 50.169 59.088 47.798 60.462 L 32.607 69.263 C 31.047 70.166 29.249 70.476 27.527 70.191 C 28.236 70.924 29.031 71.581 29.903 72.148 Z M 16.665 64.477 C 16.549 64.41 16.435 64.341 16.323 64.27 L 23.031 68.155 C 23.082 68.189 23.133 68.222 23.185 68.255 Z M 23.031 68.155 C 21.209 66.962 19.784 65.297 18.876 63.375 C 19.178 63.264 19.473 63.126 19.757 62.962 L 23.674 60.692 C 23.683 64.288 25.097 67.679 27.527 70.191 C 26.63 70.042 25.754 69.733 24.942 69.263 Z M 31.003 56.446 C 32.758 55.43 33.84 53.55 33.84 51.515 L 33.84 38.485 C 33.84 36.451 32.758 34.571 31.003 33.554 L 23.674 29.308 C 23.674 29.319 23.674 29.331 23.674 29.343 L 23.674 60.658 C 23.674 60.669 23.674 60.681 23.674 60.692 Z M 19.757 27.039 C 19.473 26.874 19.178 26.736 18.877 26.625 C 19.784 24.702 21.21 23.038 23.032 21.844 L 24.942 20.738 C 25.754 20.267 26.63 19.958 27.526 19.81 C 25.097 22.321 23.683 25.713 23.674 29.308 Z M 9.751 60.462 C 9.642 60.399 9.535 60.334 9.431 60.266 L 14.083 62.962 C 14.452 63.176 14.84 63.345 15.239 63.469 C 15.579 63.759 15.941 64.027 16.323 64.27 Z M 15.239 63.469 C 13.102 61.647 11.837 58.957 11.837 56.087 L 11.837 33.914 C 11.837 31.043 13.103 28.352 15.24 26.531 C 16.426 26.161 17.706 26.193 18.877 26.625 C 18.15 28.164 17.756 29.868 17.756 31.628 L 17.756 58.373 C 17.756 60.133 18.15 61.837 18.876 63.375 C 17.705 63.807 16.425 63.838 15.239 63.469 Z"
        transform="translate(5 12)"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CapabilityIcon({ idx }: { idx: number }) {
  const iconClass = "h-10 w-10 text-white/85";

  if (idx === 0) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="9" y="3.5" width="6" height="10" rx="3" />
        <path d="M6.5 10.5v1A5.5 5.5 0 0 0 12 17a5.5 5.5 0 0 0 5.5-5.5v-1" strokeLinecap="round" />
        <path d="M12 17v3.5M8.5 20.5h7" strokeLinecap="round" />
      </svg>
    );
  }

  if (idx === 1) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="3.5" y="6.5" width="13" height="11" rx="2" />
        <path d="m16.5 10 4-2v8l-4-2Z" />
        <path d="m9 10 3.2 2L9 14Z" />
      </svg>
    );
  }

  if (idx === 2) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
        <circle cx="8.5" cy="9" r="1.4" />
        <path d="m5.5 16 4-4 3 3 2-2 3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (idx === 3) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="4" y="3.5" width="16" height="17" rx="2" />
        <path d="M8 8.5h8M8 12h8M8 15.5h5" strokeLinecap="round" />
      </svg>
    );
  }

  if (idx === 4) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="m12 3.5 6.5 2.5v5.2c0 4.2-2.6 7.4-6.5 9.3-3.9-1.9-6.5-5.1-6.5-9.3V6L12 3.5Z" />
        <path d="m9.3 12.2 2 2 3.4-3.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.9">
      <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H11l-4 3v-3H7.5A2.5 2.5 0 0 1 5 12.5v-6Z" />
      <path
        d="M12 7.8 12.8 10l2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8L12 7.8Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloudWordmark({ className = "w-[188px]" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 96 20" className={className} fill="none">
      <path
        d="M42.352 17.95c-1.462 0-2.717-.253-3.766-.758-1.048-.505-1.905-1.162-2.569-1.97-.65-.808-1.13-1.689-1.44-2.641-.31-.953-.465-1.869-.465-2.75v-.476c0-.981.155-1.948.465-2.901.325-.952.819-1.818 1.484-2.598.664-.779 1.506-1.399 2.525-1.861 1.034-.477 2.252-.715 3.655-.715 1.462 0 2.732.26 3.81.78 1.093.505 1.964 1.226 2.614 2.164.65.924 1.041 2.007 1.174 3.248h-3.167c-.119-.722-.385-1.328-.798-1.819-.399-.505-.908-.88-1.529-1.125-.62-.26-1.321-.39-2.104-.39-.797 0-1.506.137-2.126.411-.62.26-1.138.635-1.551 1.126-.414.49-.731 1.067-.953 1.731-.206.664-.31 1.4-.31 2.208 0 .779.104 1.501.31 2.165.222.664.547 1.248.975 1.753.428.491.953.873 1.573 1.148.635.274 1.366.411 2.193.411 1.211 0 2.23-.289 3.057-.866.841-.592 1.351-1.414 1.529-2.468h3.168c-.148 1.126-.54 2.158-1.174 3.096-.635.938-1.506 1.688-2.614 2.251-1.108.563-2.429.845-3.965.845Z"
        fill="currentColor"
      />
      <path
        d="M51.563 17.538V1.734h3.079v15.804h-3.079Zm-1.506-13.552V1.734h4.585v2.252h-4.585Z"
        fill="currentColor"
      />
      <path
        d="M62.831 17.95c-1.063 0-2.001-.166-2.813-.498-.812-.332-1.499-.779-2.06-1.342-.561-.578-.989-1.227-1.285-1.949-.28-.721-.421-1.472-.421-2.251v-.455c0-.808.148-1.573.443-2.294.31-.736.746-1.386 1.307-1.949.576-.577 1.27-1.024 2.082-1.342.813-.332 1.728-.498 2.747-.498 1.019 0 1.935.166 2.747.498.812.318 1.499.765 2.06 1.342.576.563 1.012 1.213 1.307 1.949.295.721.443 1.486.443 2.294v.455c0 .779-.148 1.53-.443 2.251-.28.722-.701 1.371-1.262 1.949-.562.563-1.248 1.01-2.06 1.342-.812.332-1.742.498-2.791.498Zm0-2.576c.753 0 1.388-.159 1.905-.477.517-.332.909-.772 1.174-1.32.266-.563.399-1.198.399-1.905 0-.722-.14-1.357-.421-1.905-.266-.563-.664-1.003-1.196-1.321-.517-.332-1.137-.498-1.861-.498-.723 0-1.351.166-1.882.498-.517.318-.916.758-1.197 1.321-.28.548-.42 1.183-.42 1.905 0 .707.133 1.342.398 1.905.281.548.679.988 1.196 1.32.517.318 1.152.477 1.905.477Z"
        fill="currentColor"
      />
      <path
        d="M75.074 17.905c-1.388 0-2.466-.447-3.234-1.342-.753-.895-1.13-2.222-1.13-3.983V5.761h3.08v7.079c0 .721.206 1.299.62 1.732.413.418.975.628 1.683.628.709 0 1.285-.224 1.728-.672.458-.447.687-1.053.687-1.818V5.761h3.079v11.777H79.15v-5.001h.244c0 1.183-.155 2.172-.465 2.966-.311.793-.775 1.392-1.396 1.796-.62.404-1.395.606-2.326.606Z"
        fill="currentColor"
      />
      <path
        d="M89 17.927c-.842 0-1.617-.151-2.326-.454-.708-.303-1.321-.729-1.838-1.277-.517-.549-.916-1.184-1.197-1.906-.28-.735-.42-1.529-.42-2.381v-.455c0-.837.133-1.623.398-2.359.281-.736.665-1.378 1.152-1.927.502-.548 1.1-.974 1.794-1.277.709-.318 1.492-.476 2.349-.476.945 0 1.771.202 2.48.606.724.389 1.3.981 1.728 1.775.429.794.665 1.79.709 2.987l-.908-1.039V1.734H96v15.804h-2.437v-5.001h.532c-.044 1.198-.294 2.201-.752 3.009-.458.794-1.064 1.393-1.817 1.797-.738.389-1.58.584-2.526.584Zm.687-2.532c.605 0 1.159-.13 1.661-.39.502-.274.901-.664 1.196-1.169.31-.52.466-1.126.466-1.819v-.866c0-.692-.156-1.27-.466-1.731-.31-.477-.716-.837-1.218-1.083-.502-.26-1.049-.39-1.639-.39-.665 0-1.256.159-1.772.477-.503.303-.901.736-1.196 1.299-.281.562-.421 1.219-.421 1.97 0 .75.147 1.407.443 1.97.295.548.694.974 1.196 1.277.517.303 1.1.455 1.75.455Z"
        fill="currentColor"
      />
      <path
        d="M22.511 19.2c-1.064 0-1.72-.48-2.79-1.045-1.071-.566-4.168-2.842-4.168-5.675 0-1.922-.507-3.477-1.371-4.716-.857-1.229-2.017-2.081-3.225-2.682a12.63 12.63 0 0 0-1.791-.722c-.351-.114-.555-.483-.403-.813C9.73 1.455 11.883 0 14.384 0c3.405 0 6.165 2.697 6.165 6.025 0 .712-.127 1.395-.358 2.029.982-.647 2.166-1.025 3.44-1.025 3.405 0 6.165 2.697 6.165 6.025 0 4.005-3.602 6.146-7.285 6.146Z"
        fill="currentColor"
      />
      <path
        d="M0 12.552c0 3.176 2.142 5.822 4.981 6.407.438.156.911.242 1.404.242h9.578c.321 0 .461-.42.216-.623-1.674-1.384-2.918-3.335-2.918-6.098 0-1.517-.393-2.623-.973-3.454-.586-.84-1.41-1.469-2.371-1.947-.971-.483-2.024-.791-3.03-1.009A6.11 6.11 0 0 0 6.165 6.025C2.76 6.025 0 8.948 0 12.552Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ProlineWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-white ${className}`}>
      <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full border border-white/85" />
      <span className="text-[24px] font-semibold leading-none tracking-[0.08em]">PROLINE</span>
    </span>
  );
}

function AboutWord({ children }: { children: string }) {
  return (
    <span
      data-about-word
      style={{
        position: "relative",
        fontFamily: 'Geist, "Geist Placeholder", sans-serif',
        fontSize: "36px",
        fontStyle: "normal",
        fontWeight: 500,
        letterSpacing: "0px",
        lineHeight: "1.2em",
        textAlign: "left",
        color: "rgba(255,255,255,0.24)",
        opacity: 0.38,
        willChange: "color, opacity",
      }}
    >
      {children}
    </span>
  );
}

function AboutIcon({ kind }: { kind: "spark" | "human" | "chip" }) {
  if (kind === "spark") {
    return (
      <span data-about-icon style={{ display: "inline-flex", alignItems: "center", margin: "0 4px", opacity: 0.45, willChange: "opacity, transform" }}>
        <svg aria-hidden="true" viewBox="0 0 35.814 35.816" className="h-9 w-9 fill-white">
          <path d="M 27.706 13.042 L 23.844 11.328 C 20.854 9.988 18.493 7.551 17.248 4.521 L 15.779 0.985 C 15.507 0.328 14.918 0 14.328 0 C 13.739 0 13.15 0.328 12.878 0.985 L 11.411 4.521 C 10.164 7.551 7.803 9.988 4.813 11.328 L 0.951 13.042 C -0.317 13.605 -0.317 15.45 0.951 16.012 L 4.938 17.781 C 7.853 19.087 10.173 21.437 11.441 24.369 L 12.89 27.686 C 13.168 28.324 13.748 28.642 14.328 28.642 C 14.909 28.642 15.489 28.324 15.768 27.686 L 17.217 24.369 C 18.486 21.438 20.806 19.087 23.721 17.781 L 27.707 16.012 C 28.974 15.45 28.974 13.605 27.706 13.042 Z M 14.328 22.094 C 12.647 18.738 9.858 16.064 6.433 14.527 C 9.891 12.941 12.685 10.194 14.328 6.763 C 15.971 10.194 18.765 12.941 22.223 14.525 C 18.798 16.063 16.009 18.737 14.328 22.094 Z M 29.934 34.247 L 29.491 35.259 C 29.351 35.596 29.021 35.816 28.655 35.816 C 28.289 35.816 27.959 35.596 27.819 35.259 L 27.376 34.247 C 26.601 32.454 25.183 31.017 23.402 30.219 L 22.041 29.615 C 21.705 29.46 21.49 29.123 21.49 28.753 C 21.49 28.384 21.705 28.047 22.041 27.892 L 23.325 27.321 C 25.152 26.501 26.596 25.011 27.356 23.158 L 27.81 22.064 C 27.946 21.718 28.28 21.491 28.652 21.491 C 29.024 21.491 29.358 21.718 29.495 22.064 L 29.948 23.158 C 30.709 25.011 32.152 26.501 33.98 27.321 L 35.264 27.892 C 35.6 28.047 35.814 28.384 35.814 28.753 C 35.814 29.123 35.6 29.46 35.264 29.615 L 33.903 30.219 C 32.124 31.02 30.708 32.456 29.934 34.247 Z" />
        </svg>
      </span>
    );
  }

  if (kind === "human") {
    return (
      <span data-about-icon style={{ display: "inline-flex", alignItems: "center", margin: "0 4px", opacity: 0.45, willChange: "opacity, transform" }}>
        <svg aria-hidden="true" viewBox="0 0 31.926 36.056" className="h-9 w-9 fill-white">
          <path d="M 14.201 0 C 6.358 0 0 6.457 0 14.423 C 0 23.444 5.325 22.409 5.325 31.081 L 5.325 33.056 C 5.325 34.713 6.668 36.056 8.325 36.056 L 18.301 36.056 C 19.958 36.056 21.301 34.713 21.301 33.056 L 21.301 30.648 L 24.851 30.648 C 26.812 30.648 28.401 29.034 28.401 27.042 L 28.401 21.672 L 30.933 20.588 C 31.373 20.401 31.71 20.025 31.852 19.562 C 31.994 19.099 31.928 18.596 31.671 18.187 L 28.304 12.827 C 27.51 5.525 21.434 -0.001 14.201 0 Z M 14.201 3.606 C 19.63 3.598 24.192 7.748 24.78 13.229 L 24.872 14.064 L 25.318 14.77 L 27.452 18.165 L 27.02 18.353 L 24.851 19.281 L 24.851 27.042 L 17.751 27.042 L 17.751 32.451 L 8.875 32.451 L 8.875 31.081 C 8.875 25.659 7.07 23.013 5.62 20.887 C 4.418 19.124 3.55 17.851 3.55 14.423 C 3.55 8.459 8.329 3.606 14.201 3.606 Z M 11.021 9.014 C 9.829 9.014 8.861 9.997 8.861 11.208 L 8.861 17.637 C 8.861 18.848 9.829 19.831 11.021 19.831 L 17.737 19.831 C 18.717 19.831 19.512 19.024 19.512 18.028 L 19.512 11.208 C 19.512 9.997 18.544 9.014 17.351 9.014 Z M 12.424 12.587 L 15.974 12.587 L 15.974 16.193 L 12.424 16.193 Z" />
        </svg>
      </span>
    );
  }

  return (
    <span data-about-icon style={{ display: "inline-flex", alignItems: "center", margin: "0 4px", opacity: 0.45, willChange: "opacity, transform" }}>
      <svg aria-hidden="true" viewBox="0 0 36.164 36.164" className="h-9 w-9 fill-white">
        <path d="M 9.863 0 L 9.863 3.288 L 13.151 3.288 L 13.151 0 Z M 16.438 0 L 16.438 3.288 L 19.726 3.288 L 19.726 0 Z M 23.014 0 L 23.014 3.288 L 26.301 3.288 L 26.301 0 Z M 9.863 6.575 C 8.066 6.575 6.575 8.066 6.575 9.863 L 6.575 26.301 C 6.575 28.098 8.066 29.589 9.863 29.589 L 26.301 29.589 C 28.098 29.589 29.589 28.098 29.589 26.301 L 29.589 9.863 C 29.589 8.066 28.098 6.575 26.301 6.575 Z M 0 9.863 L 0 13.151 L 3.288 13.151 L 3.288 9.863 Z M 9.863 9.863 L 26.301 9.863 L 26.301 26.301 L 9.863 26.301 Z M 32.877 9.863 L 32.877 13.151 L 36.164 13.151 L 36.164 9.863 Z M 13.151 13.151 L 13.151 23.014 L 23.014 23.014 L 23.014 13.151 Z M 0 16.438 L 0 19.726 L 3.288 19.726 L 3.288 16.438 Z M 16.438 16.438 L 19.726 16.438 L 19.726 19.726 L 16.438 19.726 Z M 32.877 16.438 L 32.877 19.726 L 36.164 19.726 L 36.164 16.438 Z M 0 23.014 L 0 26.301 L 3.288 26.301 L 3.288 23.014 Z M 32.877 23.014 L 32.877 26.301 L 36.164 26.301 L 36.164 23.014 Z M 9.863 32.877 L 9.863 36.164 L 13.151 36.164 L 13.151 32.877 Z M 16.438 32.877 L 16.438 36.164 L 19.726 36.164 L 19.726 32.877 Z M 23.014 32.877 L 23.014 36.164 L 26.301 36.164 L 26.301 32.877 Z" />
      </svg>
    </span>
  );
}

function NextGenCard({ item }: { item: (typeof carouselCards)[number] }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      // Icon rotation: Plus to Cross
      gsap.to(iconRef.current, {
        rotate: isExpanded ? 45 : 0,
        duration: 0.4,
        ease: "power2.out",
      });

      // Overlay color change
      gsap.to(overlayRef.current, {
        backgroundColor: isExpanded ? "rgba(20, 20, 20, 0.85)" : "rgba(0, 0, 0, 0.3)",
        duration: 0.4,
        ease: "power2.out",
      });

      // Text movement
      if (isExpanded) {
        gsap.to(contentRef.current, {
          y: -40,
          duration: 0.5,
          ease: "power3.out",
        });
        gsap.fromTo(
          ".card-desc",
          { opacity: 0, y: 20 },
          { opacity: 1, y: 0, duration: 0.4, delay: 0.1, ease: "power2.out" }
        );
      } else {
        gsap.to(contentRef.current, {
          y: 0,
          duration: 0.5,
          ease: "power3.inOut",
        });
      }
    },
    { dependencies: [isExpanded], scope: cardRef }
  );

  return (
    <article
      ref={cardRef}
      onClick={() => setIsExpanded(!isExpanded)}
      className="nextgen-card group relative h-[400px] w-[318px] shrink-0 cursor-pointer overflow-hidden rounded-[16px]"
    >
      <div
        className="absolute inset-0 transition-transform duration-700 group-hover:scale-105"
        style={{
          backgroundImage: `url(${item.image})`,
          backgroundSize: "cover",
          backgroundPosition: item.objectPosition,
        }}
      />
      <div ref={overlayRef} className="absolute inset-0 bg-black/30 transition-colors duration-300" />
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.4),transparent_60%)]" />

      <div
        ref={iconRef}
        className="absolute right-4 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-[5px]"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-none stroke-current stroke-[1.9]">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </div>

      <div ref={contentRef} className="relative z-10 flex h-full flex-col justify-end px-6 pb-6">
        <h3 className="text-[32px] font-medium leading-[1.1] tracking-[-0.04em] text-white">{item.title}</h3>
        {isExpanded && (
          <p className="card-desc mt-4 text-[16px] font-normal leading-[1.5] text-white/90">
            {item.description}
          </p>
        )}
      </div>
    </article>
  );
}

export default function LandingPage() {
  const year = new Date().getFullYear();
  const containerRef = useRef<HTMLDivElement>(null);
  const carouselViewportRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [isPrimaryAuthOpen, setIsPrimaryAuthOpen] = useState(false);
  const [isPrimaryCtaLoading, setIsPrimaryCtaLoading] = useState(false);

  const updateCarouselNavState = useCallback(() => {
    const viewport = carouselViewportRef.current;
    if (!viewport) return;

    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const currentScroll = viewport.scrollLeft;
    const threshold = 2;

    setCanScrollPrev(currentScroll > threshold);
    setCanScrollNext(currentScroll < maxScroll - threshold);
  }, []);

  const handleCarouselNav = useCallback(
    (direction: "prev" | "next") => {
      const viewport = carouselViewportRef.current;
      if (!viewport) return;

      const firstCard = viewport.querySelector<HTMLElement>(".nextgen-card");
      const step = firstCard ? firstCard.offsetWidth + 16 : viewport.clientWidth * 0.9;
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const desired = viewport.scrollLeft + (direction === "next" ? step : -step);
      const target = Math.min(maxScroll, Math.max(0, desired));

      gsap.killTweensOf(viewport);
      gsap.to(viewport, {
        scrollLeft: target,
        duration: 0.62,
        ease: "power3.out",
        onUpdate: updateCarouselNavState,
        onComplete: updateCarouselNavState,
      });
    },
    [updateCarouselNavState]
  );

  useEffect(() => {
    const viewport = carouselViewportRef.current;
    if (!viewport) return;

    const onScroll = () => updateCarouselNavState();
    const onResize = () => updateCarouselNavState();

    updateCarouselNavState();
    viewport.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      viewport.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [updateCarouselNavState]);

  useEffect(() => {
    let isCancelled = false;

    const checkSession = async () => {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        if (!response.ok) return;
        const payload = (await response.json()) as { user?: unknown } | null;
        if (!isCancelled) {
          setHasSession(Boolean(payload?.user));
        }
      } catch {
        if (!isCancelled) {
          setHasSession(false);
        }
      }
    };

    void checkSession();
    return () => {
      isCancelled = true;
    };
  }, []);

  const handlePrimaryCtaClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();

      if (isPrimaryCtaLoading) {
        return;
      }

      const checkSession = async () => {
        setIsPrimaryCtaLoading(true);

        try {
          const response = await fetch("/api/auth/session", { cache: "no-store" });
          const payload = response.ok ? ((await response.json()) as { user?: unknown } | null) : null;
          const sessionExists = Boolean(payload?.user);

          setHasSession(sessionExists);

          if (sessionExists) {
            window.location.assign("/chat");
            return;
          }

          setIsPrimaryAuthOpen(true);
        } catch {
          setHasSession(false);
          setIsPrimaryAuthOpen(true);
        } finally {
          setIsPrimaryCtaLoading(false);
        }
      };

      void checkSession();
    },
    [isPrimaryCtaLoading]
  );

  useGSAP(
    () => {
      gsap.from(".hero-animate", {
        y: 30,
        opacity: 0,
        duration: 1,
        stagger: 0.15,
        ease: "power4.out",
        delay: 0.2,
      });

      gsap.to(".hero-video", {
        scrollTrigger: {
          trigger: "section.relative",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
        y: 100,
      });

      // Borrowed pattern from C:\Business Projects\alter.ai\app\components\ButtonBounce.tsx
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

      const aboutWords = gsap.utils.toArray<HTMLElement>("[data-about-word]");
      const aboutIcons = gsap.utils.toArray<HTMLElement>("[data-about-icon]");

      if (aboutWords.length > 0) {
        gsap.set(aboutIcons, { scale: 0.92, transformOrigin: "50% 50%" });

        const aboutTimeline = gsap.timeline({
          scrollTrigger: {
            trigger: "#about",
            start: "top 78%",
            end: "bottom 56%",
            scrub: 0.25,
          },
        });

        aboutTimeline.to(
          aboutWords,
          {
            color: "rgba(255,255,255,1)",
            opacity: 1,
            duration: 0.75,
            stagger: {
              each: 0.028,
              from: "start",
            },
            ease: "none",
          },
          0
        );

        aboutTimeline.to(
          aboutIcons,
          {
            opacity: 1,
            scale: 1,
            duration: 0.6,
            stagger: {
              each: 0.07,
              from: "start",
            },
            ease: "none",
          },
          0.08
        );
      }

      gsap.from("#pricing .core-card", {
        scrollTrigger: {
          trigger: "#pricing",
          start: "top 78%",
        },
        y: 18,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: "power2.out",
      });

      gsap.from("#study-cases .study-heading", {
        scrollTrigger: {
          trigger: "#study-cases",
          start: "top 84%",
        },
        y: 20,
        opacity: 0,
        filter: "blur(6px)",
        duration: 0.85,
        ease: "power2.out",
      });

      const studyCards = gsap.utils.toArray<HTMLElement>("#study-cases .study-card");
      studyCards.forEach((card, index) => {
        const flash = card.querySelector<HTMLElement>(".study-flash");
        const media = card.querySelector<HTMLElement>(".study-media");

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: card,
            start: "top 88%",
            once: true,
          },
          delay: index * 0.08,
        });

        tl.fromTo(
          card,
          {
            y: 28,
            opacity: 0,
            filter: "blur(9px) brightness(1.18)",
          },
          {
            y: 0,
            opacity: 1,
            filter: "blur(0px) brightness(1)",
            duration: 0.96,
            ease: "power3.out",
          }
        );

        if (media) {
          tl.fromTo(
            media,
            { scale: 1.03 },
            {
              scale: 1,
              duration: 0.96,
              ease: "power3.out",
            },
            0
          );
        }

        if (flash) {
          tl.fromTo(
            flash,
            {
              opacity: 0,
              xPercent: -16,
            },
            {
              opacity: 0.28,
              xPercent: 0,
              duration: 0.34,
              ease: "power2.out",
            },
            0.12
          ).to(
            flash,
            {
              opacity: 0,
              duration: 0.62,
              ease: "power2.out",
            },
            0.42
          );
        }
      });

      return () => {
        document.removeEventListener("pointerdown", onPointerDown);
      };
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="relative overflow-x-clip bg-black text-white">
      <section className="relative isolate overflow-hidden border-b border-[#1a1a1a]">
        <video
          src="https://framerusercontent.com/assets/iWlVr4qV5BuFxjhc6g7QcPK5o.mp4"
          className="hero-video absolute inset-0 h-full w-full object-fill"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
        <div className="absolute inset-0 bg-black/60" />

        <div className={`${sectionContainer} relative z-10 flex min-h-[820px] flex-col pb-16 pt-4 md:min-h-[885px]`}>
          <header className="flex items-center justify-between py-4">
            <Link href="/" className="inline-flex cursor-pointer items-center gap-2.5 text-[17px] font-semibold tracking-[0em]">
              <BrandMark className="h-6 w-6 text-white" />
              KORA AI
            </Link>

            <div className="hidden lg:block">
              {hasSession ? (
                <PillButton label="Get started" href="/chat" ghost />
              ) : (
                <AuthModal
                  trigger={<PillActionButton label="Get started" ghost />}
                />
              )}
            </div>
          </header>

          <div className="flex flex-1 items-center justify-center pb-10 pt-8">
            <div className="flex w-full max-w-[860px] flex-col items-center">
              <div className="flex flex-col items-center text-center">
                <Link
                  href="/"
                  className="hero-animate inline-flex h-[38px] cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/[0.02] px-3.5 text-[14px] font-medium leading-[1.3] text-white/80 backdrop-blur-[5px] transition-colors hover:bg-white/[0.08]"
                >
                  <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 fill-white/85">
                    <path d="M6 0.8 7.3 4.7 11.2 6 7.3 7.3 6 11.2 4.7 7.3 0.8 6 4.7 4.7 6 0.8Z" />
                  </svg>
                  Announcing API 2.0
                </Link>

                <h1 className="hero-animate mt-6 text-balance text-center text-[40px] font-medium leading-[1.16] tracking-[-0.04em] md:text-[64px]">
                  The <span className="font-serif-display">Wix</span> of MCP Servers.
                </h1>

                <p className="hero-animate mt-6 max-w-[700px] text-balance text-center text-[16px] font-normal leading-[1.4] text-white/80 md:text-[18px]">
                  Generate, host, and sync private MCP servers to your local AI agents in seconds. No code, zero cost, one click.
                </p>
              </div>

              <div className="hero-animate mt-10 flex flex-wrap items-center justify-center gap-2">
                <AuthModal
                  open={isPrimaryAuthOpen}
                  onOpenChange={setIsPrimaryAuthOpen}
                  callbackUrl="/chat"
                  trigger={
                    <PillActionButton
                      label="Let's Go"
                      onClick={handlePrimaryCtaClick}
                      disabled={isPrimaryCtaLoading}
                    />
                  }
                />
                <HowItWorksModal
                  trigger={<PillActionButton label="How it works" ghost />}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <main>
        <section id="about" className="py-[96px] lg:py-[200px] xl:py-[248px]">
          <div className={sectionContainer}>
            <div className="mx-auto max-w-[860px]" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.3em 0.4em" }}>
              <AboutWord>We</AboutWord>
              <AboutWord>believe</AboutWord>
              <AboutWord>connecting</AboutWord>
              <AboutWord>AI</AboutWord>
              <AboutIcon kind="spark" />
              <AboutWord>to</AboutWord>
              <AboutWord>your</AboutWord>
              <AboutWord>data</AboutWord>
              <AboutWord>should</AboutWord>
              <AboutWord>be</AboutWord>
              <AboutWord>instant.</AboutWord>

              <div style={{ width: "100%", height: "1.4em" }} />
              <div style={{ width: "100%", height: "1.4em" }} />

              <AboutWord>By</AboutWord>
              <AboutWord>removing</AboutWord>
              <AboutWord>the</AboutWord>
              <AboutWord>friction</AboutWord>
              <AboutWord>of</AboutWord>
              <AboutWord>OAuth,</AboutWord>
              <AboutWord>hosting,</AboutWord>
              <AboutWord>and</AboutWord>
              <AboutWord>configuration,</AboutWord>
              <AboutWord>we</AboutWord>
              <AboutWord>empower</AboutWord>
              <AboutWord>developers</AboutWord>
              <AboutIcon kind="human" />
              <AboutWord>to</AboutWord>
              <AboutWord>build</AboutWord>
              <AboutWord>private</AboutWord>
              <AboutWord>toolsets</AboutWord>
              <AboutWord>that</AboutWord>
              <AboutWord>work</AboutWord>
              <AboutWord>seamlessly</AboutWord>
              <AboutWord>anywhere.</AboutWord>

              <div style={{ width: "100%", height: "1.4em" }} />
              <div style={{ width: "100%", height: "1.4em" }} />

              <AboutWord>With</AboutWord>
              <AboutWord>zero-cost</AboutWord>
              <AboutIcon kind="chip" />
              <AboutWord>infrastructure</AboutWord>
              <AboutWord>that</AboutWord>
              <AboutWord>scales</AboutWord>
              <AboutWord>with</AboutWord>
              <AboutWord>your</AboutWord>
              <AboutWord>needs,</AboutWord>
              <AboutWord>Kora</AboutWord>
              <AboutWord>is</AboutWord>
              <AboutWord>the</AboutWord>
              <AboutWord>bridge</AboutWord>
              <AboutWord>between</AboutWord>
              <AboutWord>local</AboutWord>
              <AboutWord>intelligence</AboutWord>
              <AboutWord>and</AboutWord>
              <AboutWord>cloud</AboutWord>
              <AboutWord>capabilities.</AboutWord>
            </div>
          </div>
        </section>

        <section id="pricing" className="py-[96px] lg:py-[196px]">
          <div className={`${sectionContainer} flex flex-col items-center gap-16 lg:gap-24`}>
            <h2 className={`${sectionHeading} max-w-[700px]`}>The core of smarter innovation</h2>

            <div className="grid w-full overflow-hidden rounded-[16px] border border-[#1a1a1a] md:grid-cols-3">
              {coreFeatures.map((feature, idx) => (
                <article
                  key={feature.title}
                  className={`core-card flex min-h-[430px] flex-col justify-between bg-black p-8 transition-colors duration-300 hover:bg-[#050505] ${
                    idx > 0 ? "border-t border-[#1a1a1a] md:border-l md:border-t-0" : ""
                  }`}
                >
                  <div className="flex flex-col gap-6 pb-10">
                    <CoreIcon idx={idx} />
                    <div className="flex flex-col gap-2">
                      <h3 className="text-[18px] font-medium leading-[1.4]">{feature.title}</h3>
                      <p className="text-[16px] font-normal leading-[1.4] text-white/80">{feature.description}</p>
                    </div>
                  </div>

                  <Link
                    href="#pricing"
                    className={`buttery-bounce inline-flex h-11 w-fit items-center rounded-full border border-white/15 px-5 text-[16px] font-semibold leading-[1.4] ${
                      idx === 0 ? "bg-white/[0.15]" : "bg-transparent"
                    }`}
                  >
                    Get started
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="py-[96px] lg:py-[196px]">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-16 px-5 sm:px-[30px] lg:gap-24 lg:px-10">
            <h2 className={`${sectionHeading} max-w-[760px]`}>Explore the powerful AI features that drive business growth</h2>

            <div className="grid w-full overflow-hidden rounded-[16px] border border-[#1a1a1a] md:grid-cols-2">
              {capabilities.map((item, idx) => (
                <article
                  key={item.title}
                  className={`flex flex-col gap-6 p-10 ${
                    idx > 0 ? "border-t border-[#1a1a1a]" : ""
                  } ${idx >= 2 ? "md:border-t md:border-[#1a1a1a]" : "md:border-t-0"} ${
                    idx % 2 === 1 ? "md:border-l md:border-[#1a1a1a]" : "md:border-l-0"
                  }`}
                >
                  <CapabilityIcon idx={idx} />
                  <div className="flex flex-col gap-2">
                    <h3 className="text-[16px] font-medium leading-[1.4]">{item.title}</h3>
                    <p className="text-[16px] font-normal leading-[1.4] text-white/80">{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="study-cases" className="py-[96px] lg:py-[196px]">
          <div className={`${sectionContainer} flex flex-col items-center`}>
            <h2 className={`study-heading ${sectionHeading} max-w-[700px]`}>Meet the companies working more efficiently with AI</h2>

            <div className="mt-16 w-full space-y-20 lg:mt-24 lg:space-y-[264px]">
              {testimonials.map((item) => (
                <article key={item.quote} className="study-card relative grid items-center gap-14 lg:grid-cols-2 lg:gap-[226px]">
                  <div className={`flex flex-col gap-12 ${item.reverse ? "lg:order-2" : "lg:order-1"}`}>
                    <p className="max-w-[530px] text-balance text-[28px] font-medium leading-[1.2] tracking-[-0.04em] md:text-[32px]">
                      {item.quote}
                    </p>

                    <div className="flex flex-wrap gap-10 md:gap-[100px]">
                      <div>
                        <p className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em]">{item.statA}</p>
                        <p className="mt-1 text-[15px] font-medium leading-[1.4] text-white/80">{item.statALabel}</p>
                      </div>
                      <div>
                        <p className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em]">{item.statB}</p>
                        <p className="mt-1 text-[15px] font-medium leading-[1.4] text-white/80">{item.statBLabel}</p>
                      </div>
                    </div>

                    <div>
                      <PillButton label="Get started" href="#pricing" ghost />
                    </div>
                  </div>

                  <div className={`${item.reverse ? "lg:order-1" : "lg:order-2"}`}>
                    <div className="study-media relative aspect-square w-full max-w-[564px] overflow-hidden rounded-[16px]">
                      <Image
                        src={item.image}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 564px, 100vw"
                        className="object-cover"
                        style={{ objectPosition: item.imageObjectPosition ?? "center" }}
                      />
                      <div className="study-flash pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.2),rgba(255,255,255,0)_58%)] opacity-0" />
                      <div className="absolute inset-0 bg-black/20" />
                      <div className="relative z-10 flex h-full items-center justify-center">
                        {item.logo === "cloud" ? (
                          <CloudWordmark className="w-[196px] text-[#fafafa]" />
                        ) : (
                          <ProlineWordmark />
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="changelog" className="py-[96px] lg:py-[300px]">
          <div className={`${sectionContainer} flex flex-col gap-16 lg:gap-24`}>
            <div className="flex items-end justify-between gap-6">
              <h2 className="text-balance text-[30px] font-medium leading-[1.2] tracking-[-0.04em] md:text-[36px]">Next-gen AI features</h2>
              <div className="hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  aria-label="Previous"
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15"
                  onClick={() => {
                    const el = document.querySelector(".carousel-viewport");
                    el?.scrollBy({ left: -334, behavior: "smooth" });
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-white/85 stroke-[1.9]">
                    <path d="m15 5-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Next"
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.15]"
                  onClick={() => {
                    const el = document.querySelector(".carousel-viewport");
                    el?.scrollBy({ left: 334, behavior: "smooth" });
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-white/90 stroke-[1.9]">
                    <path d="m9 5 7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="carousel-viewport no-scrollbar -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
              <div className="nextgen-track flex w-max gap-4 pb-1 pt-5">
                {carouselCards.map((item) => (
                  <NextGenCard key={item.title} item={item} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="contact" className="py-[96px] lg:py-[200px]">
          <div className={`${sectionContainer} flex flex-col items-center`}>
            <h2 className={sectionHeading}>Weve got answers</h2>

            <div className="mt-16 w-full max-w-[768px]">
              {faqs.map((faq, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === faqs.length - 1;

                return (
                  <details
                    key={faq.question}
                    className={`group w-full bg-black ${
                      isFirst ? "rounded-t-[16px]" : ""
                    } ${isLast ? "rounded-b-[16px] border-b border-[#111111]" : ""} border-l border-r border-t border-[#1a1a1a]`}
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-6 py-6 text-[16px] font-medium leading-[1.4]">
                      <span>{faq.question}</span>
                      <span aria-hidden className="relative h-[14px] w-[14px] text-white">
                        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-current transition-transform duration-200 group-open:scale-y-0" />
                        <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-current" />
                      </span>
                    </summary>
                    <p className="max-w-[640px] px-6 pb-6 pt-0 text-[15px] font-normal leading-[1.6] text-white/80 transition-all duration-200 group-open:pt-1">
                      {faq.answer}
                    </p>
                  </details>
                );
              })}
            </div>

            <div className="mt-10">
              <FeedbackModal
                hasSession={hasSession}
                trigger={<PillActionButton label="Share product feedback" ghost />}
              />
            </div>
          </div>
        </section>

        <section className="relative h-[500px] overflow-hidden py-[300px]">
          <video
            src="https://framerusercontent.com/assets/j9ikamCpeUjzKj02RjLij5mfhRw.mp4"
            className="absolute left-1/2 top-1/2 h-[320px] w-[130%] -translate-x-1/2 -translate-y-1/2 object-cover opacity-70"
            autoPlay
            muted
            loop
            playsInline
          />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0),rgba(0,0,0,0.42),rgba(0,0,0,0))]" />

          <div className={`${sectionContainer} relative z-10 flex flex-col items-center text-center`}>
            <h2 className="text-balance text-[36px] font-medium leading-[1.2] tracking-[-0.04em] md:text-[48px]">
              Ready to automate <span className="font-serif-display">everything?</span>
            </h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              <AuthModal
                trigger={<PillActionButton label="Get started" />}
              />
              <HowItWorksModal
                trigger={<PillActionButton label="Learn more" ghost />}
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1a1a1a] py-8">
        <div className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-2 px-5 text-center sm:px-[30px] lg:px-10">
          <p className="inline-flex items-center gap-2 text-[16px] font-semibold leading-[1.3]">
            <BrandMark className="h-4 w-4 text-white" />
            KORA AI
          </p>
          <p className="text-[14px] font-medium leading-[1.5] text-white/75">Speed, scale, and smarts - deployed.</p>
          <p className="text-[13px] font-medium leading-[1.4] text-white/55">{year} KORA AI. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
