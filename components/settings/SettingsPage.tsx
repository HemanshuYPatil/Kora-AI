"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

const settingSections = [
  { id: "general", label: "General" },
  { id: "account", label: "Account" },
  { id: "privacy", label: "Privacy" },
  { id: "billing", label: "Billing" },
  { id: "capabilities", label: "Capabilities" },
  { id: "connectors", label: "Connectors" },
  { id: "claude-code", label: "Claude Code" },
] as const;

type SettingsSectionId = (typeof settingSections)[number]["id"];

const workFunctionOptions = [
  "Engineering",
  "Design",
  "Product",
  "Marketing",
  "Operations",
  "Student",
] as const;

function SectionPlaceholder({ title }: { title: string }) {
  return (
    <div className="rounded-2xl bg-[#111111] p-6 sm:p-8">
      <h2 className="text-[28px] font-semibold tracking-tight text-white/92">{title}</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-white/56">
        This section is prepared for detailed settings and follows the same theme as General.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [transitionDirection, setTransitionDirection] = useState<"up" | "down">("down");
  const [fullName, setFullName] = useState("Hemanshu");
  const [preferredName, setPreferredName] = useState("Hemanshu");
  const [workFunction, setWorkFunction] = useState("");
  const [responsePreference, setResponsePreference] = useState("");
  const [notifyOnCompletion, setNotifyOnCompletion] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const sectionViewportRef = useRef<HTMLDivElement>(null);

  const initials = useMemo(() => {
    const trimmed = fullName.trim();
    if (!trimmed) return "U";
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    if (tokens.length === 1) return tokens[0]?.slice(0, 1).toUpperCase() ?? "U";
    return `${tokens[0]?.slice(0, 1) ?? ""}${tokens[1]?.slice(0, 1) ?? ""}`.toUpperCase();
  }, [fullName]);

  const activeLabel = settingSections.find((item) => item.id === activeSection)?.label ?? "General";
  const inputClassName =
    "h-11 w-full rounded-xl border border-white/10 bg-[#171717] px-3 text-[15px] text-white outline-none placeholder:text-white/35 focus:border-white/22";
  const sectionIds = useMemo(() => settingSections.map((section) => section.id), []);

  const setSection = useCallback(
    (nextSection: SettingsSectionId) => {
      setActiveSection((current) => {
        if (current === nextSection) return current;
        const currentIndex = sectionIds.indexOf(current);
        const nextIndex = sectionIds.indexOf(nextSection);
        setTransitionDirection(nextIndex > currentIndex ? "down" : "up");
        return nextSection;
      });
    },
    [sectionIds]
  );

  useEffect(() => {
    const activeTab = navRef.current?.querySelector<HTMLButtonElement>(`button[data-section-tab="${activeSection}"]`);
    activeTab?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [activeSection]);

  useEffect(() => {
    sectionViewportRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [activeSection]);

  return (
    <main className="h-screen w-full overflow-y-auto bg-[#0a0a0a] text-white [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
      <div className="mx-auto w-full max-w-[1220px] px-6 pb-12 pt-14 sm:px-8 sm:pt-16">
        <div className="mono-fade-up flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[40px] font-semibold tracking-tight text-white/92 sm:text-[44px]">Settings</h1>
          <button
            type="button"
            onClick={() => router.push("/new")}
            className="buttery-bounce cursor-pointer inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[13px] font-medium text-white/78 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to chat
          </button>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="mono-fade-up-delay lg:sticky lg:top-4 lg:h-fit">
            <nav
              ref={navRef}
              className="no-scrollbar flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0"
            >
              {settingSections.map((section) => (
                <button
                  key={section.id}
                  data-section-tab={section.id}
                  type="button"
                  onClick={() => setSection(section.id)}
                  className={cn(
                    "buttery-bounce cursor-pointer inline-flex min-w-max items-center rounded-lg px-3 py-2.5 text-left text-[15px] font-medium transition-colors lg:flex lg:w-full lg:min-w-0",
                    activeSection === section.id
                      ? "bg-black text-white"
                      : "text-white/68 hover:bg-white/[0.05] hover:text-white/92"
                  )}
                >
                  {section.label}
                </button>
              ))}
            </nav>
          </aside>

          <div
            ref={sectionViewportRef}
            className="mono-fade-up-delay-2 no-scrollbar max-h-[min(74vh,760px)] overflow-y-auto pr-1 lg:max-h-[calc(100dvh-13.75rem)]"
          >
            <div
              key={activeSection}
              className={cn(
                "animate-in fade-in-0 duration-300",
                transitionDirection === "down" ? "slide-in-from-bottom-1" : "slide-in-from-top-1"
              )}
            >
              {activeSection !== "general" ? (
                <SectionPlaceholder title={activeLabel} />
              ) : (
                <section>
                  <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Profile</h2>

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
                        className={`${inputClassName} cursor-pointer appearance-none pr-10`}
                      >
                        <option value="" disabled>
                          Select your work function
                        </option>
                        {workFunctionOptions.map((option) => (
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
                      value={responsePreference}
                      onChange={(event) => setResponsePreference(event.target.value)}
                      placeholder="e.g. Ask clarifying questions before detailed answers."
                      className="w-full resize-none rounded-xl border border-white/10 bg-[#171717] px-3 py-2.5 text-[15px] text-white outline-none placeholder:text-white/35 focus:border-white/22"
                    />
                  </label>

                  <div className="mt-7 h-px bg-white/10" />

                  <section className="mt-6">
                    <h3 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Notifications</h3>
                    <div className="mt-5 flex items-center justify-between gap-6 px-1 py-1">
                      <div>
                        <p className="text-[17px] font-medium text-white/88">Response completions</p>
                        <p className="mt-1 text-[14px] text-white/52">
                          Get notified when Kora finishes longer responses.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyOnCompletion}
                        onClick={() => setNotifyOnCompletion((current) => !current)}
                        className={cn(
                          "buttery-bounce cursor-pointer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                          notifyOnCompletion ? "bg-white/85" : "bg-black"
                        )}
                      >
                        <span
                          className={cn(
                            "block h-4 w-4 rounded-full bg-black transition-transform",
                            notifyOnCompletion ? "translate-x-6" : "translate-x-1 bg-white"
                          )}
                        />
                      </button>
                    </div>
                  </section>

                  <div className="mt-7 h-px bg-white/10" />

                  <section className="mt-6 pb-1">
                    <h3 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Appearance</h3>
                    <button
                      type="button"
                      className="buttery-bounce mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white/[0.03] px-4 py-2.5 text-[15px] font-medium text-white/85"
                    >
                      <Check className="h-4 w-4 text-white/80" />
                      Dark mode
                    </button>
                  </section>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
