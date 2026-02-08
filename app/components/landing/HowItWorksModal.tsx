"use client";

import React, { useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";

const steps = [
  {
    number: "01",
    title: "Describe your tools",
    description: "Start a chat and describe what you need. \"I want an MCP server that reads my latest Gmail drafts and summarizes them in Notion.\"",
  },
  {
    number: "02",
    title: "AI Generation",
    description: "Kora uses Gemini 2.0 to write optimized Python or TypeScript code. It handles the JSON-RPC boilerplate and security logic automatically.",
  },
  {
    number: "03",
    title: "One-Click Deploy",
    description: "Your server is hosted instantly on Puter.com Cloud VFS. You get a live SSE endpoint without managing any infrastructure.",
  },
  {
    number: "04",
    title: "Seamless Sync",
    description: "Run `npx kora connect` on your machine. We detect your local AI agents (Claude, Cursor, Windsurf) and inject the tool config.",
  },
];

interface HowItWorksModalProps {
  trigger: React.ReactNode;
}

export function HowItWorksModal({ trigger }: HowItWorksModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);

  useGSAP(
    () => {
      if (open) {
        gsap.fromTo(
          overlayRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.4, ease: "power2.out" }
        );
        gsap.fromTo(
          contentRef.current,
          { opacity: 0, scale: 0.95, y: 20 },
          { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: "back.out(1.7)", delay: 0.1 }
        );
        gsap.from(".step-item", {
          opacity: 0,
          y: 20,
          stagger: 0.1,
          duration: 0.5,
          ease: "power2.out",
          delay: 0.3,
        });
      }
    },
    { dependencies: [open] }
  );

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal forceMount>
        {open && (
          <>
            <Dialog.Overlay asChild>
              <div
                ref={overlayRef}
                className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm"
              />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <div
                ref={contentRef}
                className="fixed left-1/2 top-1/2 z-[101] w-[95vw] max-w-[600px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[24px] border border-white/15 bg-[#0a0a0a] p-6 shadow-2xl md:p-10"
              >
                <div className="flex items-center justify-between mb-8">
                  <Dialog.Title className="text-[24px] font-medium tracking-tight text-white">
                    How Kora Works
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 transition-colors hover:bg-white/10">
                      <X className="h-5 w-5 text-white/70" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="space-y-8">
                  {steps.map((step) => (
                    <div key={step.number} className="step-item flex gap-6">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[14px] font-bold text-white/40">
                        {step.number}
                      </div>
                      <div className="space-y-1.5">
                        <h4 className="text-[17px] font-semibold text-white">
                          {step.title}
                        </h4>
                        <p className="text-[15px] leading-relaxed text-white/60 font-normal">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-12 flex justify-center">
                  <Dialog.Close asChild>
                    <button className="inline-flex h-12 cursor-pointer items-center justify-center rounded-full bg-white px-8 text-[16px] font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98]">
                      Got it, let&apos;s build
                    </button>
                  </Dialog.Close>
                </div>
              </div>
            </Dialog.Content>
          </>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
