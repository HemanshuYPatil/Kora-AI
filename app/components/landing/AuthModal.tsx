"use client";

import React, { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Github, Mail, Loader2 } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import { ConvexReactClient } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { signIn } from "next-auth/react";

interface AuthModalProps {
  trigger: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  callbackUrl?: string;
}

type AuthMode = "login" | "signup";
type AuthAction = "github" | "email" | "submit";

const githubEnabled = process.env.NEXT_PUBLIC_AUTH_GITHUB_ENABLED === "true";
const upsertWaitlistInterest = makeFunctionReference<"mutation">("waitlist:upsertInterest");
const convexClient = process.env.NEXT_PUBLIC_CONVEX_URL
  ? new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL)
  : null;

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function AuthModal({
  trigger,
  open: controlledOpen,
  onOpenChange,
  callbackUrl = "/",
}: AuthModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [activeAction, setActiveAction] = useState<AuthAction | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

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
      }
    },
    { dependencies: [open] }
  );

  useGSAP(
    () => {
      if (open) {
        gsap.fromTo(
          formRef.current,
          { opacity: 0, x: mode === "login" ? -10 : 10 },
          { opacity: 1, x: 0, duration: 0.3, ease: "power2.out" }
        );
      }
    },
    { dependencies: [mode], scope: contentRef }
  );

  const captureAuthIntent = async (normalizedEmail: string) => {
    if (!normalizedEmail || !convexClient) {
      return;
    }

    try {
      await convexClient.mutation(upsertWaitlistInterest, {
        email: normalizedEmail,
        mode,
        source: "auth_modal",
      });
    } catch (error) {
      console.error("Could not capture auth intent in Convex.", error);
    }
  };

  const handleCredentialsAuth = async (action: Exclude<AuthAction, "github">) => {
    if (isRedirecting) {
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setErrorMessage("Email and password are required.");
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    if (mode === "signup" && password.length < 8) {
      setErrorMessage("Password must be at least 8 characters.");
      return;
    }

    if (mode === "signup" && password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setErrorMessage(null);
    setActiveAction(action);
    setIsRedirecting(true);

    try {
      await captureAuthIntent(normalizedEmail);

      if (mode === "signup") {
        const registerResponse = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: normalizedEmail,
            password,
          }),
        });

        if (!registerResponse.ok) {
          const payload = (await registerResponse.json().catch(() => null)) as { error?: string } | null;
          setErrorMessage(payload?.error ?? "Unable to create account.");
          setIsRedirecting(false);
          setActiveAction(null);
          return;
        }
      }

      const result = await signIn("credentials", {
        email: normalizedEmail,
        password,
        callbackUrl,
        redirect: false,
      });

      if (!result || result.error) {
        setErrorMessage("Invalid email or password.");
        setIsRedirecting(false);
        setActiveAction(null);
        return;
      }

      window.location.assign(result.url || callbackUrl);
    } catch (error) {
      console.error("Credentials authentication failed.", error);
      setErrorMessage("Authentication failed. Please try again.");
      setIsRedirecting(false);
      setActiveAction(null);
    }
  };

  const handleGitHubAuth = async () => {
    if (isRedirecting) {
      return;
    }

    if (!githubEnabled) {
      setErrorMessage("GitHub authentication is not configured.");
      return;
    }

    setErrorMessage(null);
    setActiveAction("github");
    setIsRedirecting(true);

    try {
      await captureAuthIntent(email.trim().toLowerCase());
      await signIn("github", { callbackUrl });
    } catch (error) {
      console.error("GitHub authentication failed.", error);
      setErrorMessage("GitHub authentication failed. Please try again.");
      setIsRedirecting(false);
      setActiveAction(null);
    }
  };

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
                className="fixed left-1/2 top-1/2 z-[101] w-[95vw] max-w-[440px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[24px] border border-white/15 bg-[#0a0a0a] p-6 shadow-2xl md:p-8"
              >
                <Dialog.Title className="sr-only">
                  {mode === "login" ? "Sign in to Kora" : "Create a Kora account"}
                </Dialog.Title>
                <div className="flex items-center justify-between mb-10">
                  <div className="relative flex p-1 bg-white/5 rounded-full border border-white/10">
                    <div 
                      className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] bg-white rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                        mode === "login" ? "translate-x-0" : "translate-x-full"
                      }`}
                    />
                    <button
                      type="button"
                      disabled={isRedirecting}
                      onClick={() => {
                        setMode("login");
                        setErrorMessage(null);
                      }}
                      className={`relative z-10 px-6 py-1.5 text-[14px] font-bold transition-colors duration-300 ${
                        mode === "login" ? "text-black" : "text-white/50 hover:text-white"
                      } disabled:cursor-not-allowed disabled:opacity-65`}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      disabled={isRedirecting}
                      onClick={() => {
                        setMode("signup");
                        setErrorMessage(null);
                      }}
                      className={`relative z-10 px-6 py-1.5 text-[14px] font-bold transition-colors duration-300 ${
                        mode === "signup" ? "text-black" : "text-white/50 hover:text-white"
                      } disabled:cursor-not-allowed disabled:opacity-65`}
                    >
                      Sign up
                    </button>
                  </div>
                  <Dialog.Close asChild>
                    <button className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 transition-colors hover:bg-white/10">
                      <X className="h-5 w-5 text-white/70" />
                    </button>
                  </Dialog.Close>
                </div>

                <div ref={formRef} className="space-y-6">
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => void handleGitHubAuth()}
                      disabled={isRedirecting || !githubEnabled}
                      className="flex w-full h-12 cursor-pointer items-center justify-center gap-3 rounded-full border border-white/10 bg-white/5 font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {activeAction === "github" ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span className="sr-only">Loading</span>
                        </>
                      ) : !githubEnabled ? (
                        <>
                          <Github className="h-5 w-5" />
                          GitHub not configured
                        </>
                      ) : (
                        <>
                          <Github className="h-5 w-5" />
                          Continue with GitHub
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCredentialsAuth("email")}
                      disabled={isRedirecting}
                      className="flex w-full h-12 cursor-pointer items-center justify-center gap-3 rounded-full border border-white/10 bg-white/5 font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-wait disabled:opacity-70"
                    >
                      {activeAction === "email" ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span className="sr-only">Loading</span>
                        </>
                      ) : (
                        <>
                          <Mail className="h-5 w-5" />
                          Continue with Email
                        </>
                      )}
                    </button>
                  </div>

                  <div className="relative flex items-center py-2">
                    <div className="flex-grow border-t border-white/10"></div>
                    <span className="flex-shrink mx-4 text-white/20 text-[12px] uppercase tracking-widest font-bold">Or</span>
                    <div className="flex-grow border-t border-white/10"></div>
                  </div>

                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleCredentialsAuth("submit");
                    }}
                    className="space-y-4"
                  >
                    <div className="space-y-1.5">
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="Email address"
                        className="w-full h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-white placeholder:text-white/20 focus:border-white/20 focus:outline-none focus:ring-0"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Password"
                        className="w-full h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-white placeholder:text-white/20 focus:border-white/20 focus:outline-none focus:ring-0"
                      />
                    </div>
                    {mode === "signup" && (
                      <div className="space-y-1.5">
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          placeholder="Confirm Password"
                          className="w-full h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-white placeholder:text-white/20 focus:border-white/20 focus:outline-none focus:ring-0"
                        />
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={isRedirecting}
                      className="w-full h-12 mt-2 cursor-pointer rounded-full bg-white font-bold text-black transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
                    >
                      {activeAction === "submit" ? (
                        <span className="inline-flex items-center justify-center">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span className="sr-only">Loading</span>
                        </span>
                      ) : mode === "login" ? (
                        "Sign In"
                      ) : (
                        "Create Account"
                      )}
                    </button>
                  </form>

                  {errorMessage && (
                    <p className="text-center text-[12px] text-red-300/90">{errorMessage}</p>
                  )}

                  <p className="text-center text-[12px] text-white/45">
                    Authentication is powered by NextAuth. Email intent is captured in Convex.
                  </p>

                  <p className="text-center text-[13px] text-white/40 px-4 leading-relaxed">
                    By continuing, you agree to Kora AI&apos;s <br />
                    <span className="text-white/60 hover:underline cursor-pointer">Terms of Service</span> and <span className="text-white/60 hover:underline cursor-pointer">Privacy Policy</span>.
                  </p>
                </div>
              </div>
            </Dialog.Content>
          </>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
