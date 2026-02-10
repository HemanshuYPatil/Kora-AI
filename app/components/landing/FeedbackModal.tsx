"use client";

import React, { useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, Sparkles, X } from "lucide-react";
import { ConvexReactClient } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { gsap, useGSAP } from "@/lib/gsap";

type FeedbackType = "bug" | "feature_request" | "ux" | "performance" | "integration" | "general";
type ImprovementArea = "onboarding" | "tool_generation" | "deployment" | "agent_sync" | "dashboard" | "other";

interface FeedbackModalProps {
  trigger: React.ReactNode;
  hasSession?: boolean;
}

const feedbackOptions: Array<{ value: FeedbackType; label: string }> = [
  { value: "feature_request", label: "Feature" },
  { value: "bug", label: "Bug" },
  { value: "ux", label: "UX" },
  { value: "performance", label: "Performance" },
  { value: "integration", label: "Integration" },
  { value: "general", label: "General" },
];

const areaOptions: Array<{ value: ImprovementArea; label: string }> = [
  { value: "onboarding", label: "Onboarding" },
  { value: "tool_generation", label: "Tool generation" },
  { value: "deployment", label: "Deployment" },
  { value: "agent_sync", label: "Agent sync" },
  { value: "dashboard", label: "Dashboard" },
  { value: "other", label: "Other" },
];

const scoreButtons = [1, 2, 3, 4, 5] as const;
const submitFeedback = makeFunctionReference<"mutation">("feedback:submitFeedback");
const convexClient = process.env.NEXT_PUBLIC_CONVEX_URL
  ? new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL)
  : null;

function isValidOptionalEmail(value: string) {
  if (!value.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim().toLowerCase());
}

export function FeedbackModal({ trigger, hasSession = false }: FeedbackModalProps) {
  const [open, setOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("feature_request");
  const [improvementArea, setImprovementArea] = useState<ImprovementArea>("tool_generation");
  const [rating, setRating] = useState(4);
  const [impactScore, setImpactScore] = useState(3);
  const [urgencyScore, setUrgencyScore] = useState(3);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successPriority, setSuccessPriority] = useState<"low" | "medium" | "high" | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const messageLength = useMemo(() => message.trim().length, [message]);

  useGSAP(
    () => {
      if (!open) return;

      gsap.fromTo(overlayRef.current, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power2.out" });
      gsap.fromTo(
        contentRef.current,
        { opacity: 0, y: 18, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.46, ease: "back.out(1.4)", delay: 0.06 }
      );
      gsap.from(".feedback-field", {
        opacity: 0,
        y: 12,
        duration: 0.36,
        stagger: 0.04,
        ease: "power2.out",
        delay: 0.15,
      });
    },
    { dependencies: [open], scope: contentRef }
  );

  const resetForm = () => {
    setFeedbackType("feature_request");
    setImprovementArea("tool_generation");
    setRating(4);
    setImpactScore(3);
    setUrgencyScore(3);
    setName("");
    setEmail("");
    setMessage("");
    setErrorMessage(null);
    setSuccessPriority(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedName = name.trim();
    const normalizedMessage = message.trim();

    if (!normalizedMessage) {
      setErrorMessage("Please share your feedback before submitting.");
      return;
    }

    if (normalizedMessage.length < 12) {
      setErrorMessage("Please add at least 12 characters so we can act on it.");
      return;
    }

    if (!isValidOptionalEmail(normalizedEmail)) {
      setErrorMessage("Please provide a valid email address.");
      return;
    }

    if (!convexClient) {
      setErrorMessage("Feedback service is unavailable right now. Please try again shortly.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const result = await convexClient.mutation(submitFeedback, {
        name: normalizedName || undefined,
        email: normalizedEmail || undefined,
        feedbackType,
        improvementArea,
        rating,
        impactScore,
        urgencyScore,
        message: normalizedMessage,
        source: "landing_feedback_modal",
        pagePath: typeof window !== "undefined" ? window.location.pathname : undefined,
        sessionState: hasSession ? "authenticated" : "guest",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      });

      setSuccessPriority(result.improvementPriority);
    } catch (error) {
      console.error("Feedback submission failed.", error);
      setErrorMessage("Could not submit feedback. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setErrorMessage(null);
        }
      }}
    >
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal forceMount>
        {open && (
          <>
            <Dialog.Overlay asChild>
              <div ref={overlayRef} className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <div
                ref={contentRef}
                className="fixed left-1/2 top-1/2 z-[101] w-[95vw] max-w-[650px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[24px] border border-white/15 bg-[#0a0a0a] p-6 shadow-2xl md:p-8"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_6%_0%,rgba(255,255,255,0.13),transparent_42%),radial-gradient(circle_at_100%_100%,rgba(255,255,255,0.08),transparent_38%)]" />

                <div className="relative z-10">
                  <div className="feedback-field mb-7 flex items-center justify-between">
                    <div>
                      <Dialog.Title className="text-[26px] font-medium tracking-[-0.02em] text-white">Product feedback</Dialog.Title>
                      <p className="mt-1 text-[14px] text-white/60">
                        Tell us what to improve. We score each submission for roadmap priority.
                      </p>
                    </div>
                    <Dialog.Close asChild>
                      <button className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 transition-colors hover:bg-white/10">
                        <X className="h-5 w-5 text-white/75" />
                      </button>
                    </Dialog.Close>
                  </div>

                  {successPriority ? (
                    <div className="feedback-field rounded-[20px] border border-white/12 bg-white/[0.03] p-7 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/5">
                        <Sparkles className="h-6 w-6 text-white/85" />
                      </div>
                      <h4 className="mt-4 text-[22px] font-medium text-white">Feedback received</h4>
                      <p className="mx-auto mt-2 max-w-[460px] text-[14px] leading-relaxed text-white/65">
                        Thanks. Your feedback has been logged and tagged with <span className="font-semibold text-white/85">{successPriority}</span> improvement priority.
                      </p>
                      <div className="mt-6 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={resetForm}
                          className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/20"
                        >
                          Submit another
                        </button>
                        <Dialog.Close asChild>
                          <button
                            type="button"
                            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-white px-5 text-[15px] font-semibold text-black transition-colors hover:bg-[#e8e8e8]"
                          >
                            Close
                          </button>
                        </Dialog.Close>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-5">
                      <div className="feedback-field grid gap-3 md:grid-cols-2">
                        <input
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          maxLength={100}
                          placeholder="Name (optional)"
                          className="h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-[14px] text-white placeholder:text-white/30 focus:border-white/20 focus:outline-none"
                        />
                        <input
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          maxLength={120}
                          placeholder="Email (optional)"
                          className="h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-[14px] text-white placeholder:text-white/30 focus:border-white/20 focus:outline-none"
                        />
                      </div>

                      <div className="feedback-field">
                        <p className="mb-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-white/45">Feedback type</p>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {feedbackOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => setFeedbackType(option.value)}
                              className={`h-10 rounded-full border px-3 text-[13px] font-medium transition-colors ${
                                feedbackType === option.value
                                  ? "border-white/70 bg-white text-black"
                                  : "border-white/12 bg-white/[0.03] text-white/72 hover:bg-white/[0.1]"
                              }`}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="feedback-field">
                        <p className="mb-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-white/45">Improvement area</p>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {areaOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => setImprovementArea(option.value)}
                              className={`h-10 rounded-xl border px-3 text-[13px] font-medium transition-colors ${
                                improvementArea === option.value
                                  ? "border-white/70 bg-white text-black"
                                  : "border-white/12 bg-white/[0.03] text-white/72 hover:bg-white/[0.1]"
                              }`}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="feedback-field grid gap-3 md:grid-cols-3">
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/45">Overall rating</p>
                          <div className="flex items-center gap-1">
                            {scoreButtons.map((score) => (
                              <button
                                key={`rating-${score}`}
                                type="button"
                                onClick={() => setRating(score)}
                                className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold transition-colors ${
                                  score <= rating ? "bg-white text-black" : "bg-white/8 text-white/70 hover:bg-white/16"
                                }`}
                              >
                                {score}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/45">Impact</p>
                          <div className="flex items-center gap-1">
                            {scoreButtons.map((score) => (
                              <button
                                key={`impact-${score}`}
                                type="button"
                                onClick={() => setImpactScore(score)}
                                className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold transition-colors ${
                                  score <= impactScore ? "bg-white text-black" : "bg-white/8 text-white/70 hover:bg-white/16"
                                }`}
                              >
                                {score}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/45">Urgency</p>
                          <div className="flex items-center gap-1">
                            {scoreButtons.map((score) => (
                              <button
                                key={`urgency-${score}`}
                                type="button"
                                onClick={() => setUrgencyScore(score)}
                                className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold transition-colors ${
                                  score <= urgencyScore ? "bg-white text-black" : "bg-white/8 text-white/70 hover:bg-white/16"
                                }`}
                              >
                                {score}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="feedback-field">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/45">Feedback details</p>
                          <span className={`text-[12px] ${messageLength < 12 ? "text-white/35" : "text-white/60"}`}>{messageLength}/2000</span>
                        </div>
                        <textarea
                          value={message}
                          onChange={(event) => setMessage(event.target.value)}
                          maxLength={2000}
                          rows={5}
                          placeholder="What happened, what you expected, and what would make this better."
                          className="w-full resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[14px] leading-relaxed text-white placeholder:text-white/30 focus:border-white/20 focus:outline-none"
                        />
                      </div>

                      {errorMessage && <p className="feedback-field text-[13px] text-red-300/90">{errorMessage}</p>}

                      <div className="feedback-field flex flex-wrap items-center justify-between gap-3 pt-1">
                        <p className="text-[12px] text-white/45">Stored securely in Convex for roadmap planning.</p>
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="inline-flex h-12 min-w-[180px] cursor-pointer items-center justify-center rounded-full bg-white px-6 text-[15px] font-bold text-black transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
                        >
                          {isSubmitting ? (
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Sending...
                            </span>
                          ) : (
                            "Send feedback"
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </Dialog.Content>
          </>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

