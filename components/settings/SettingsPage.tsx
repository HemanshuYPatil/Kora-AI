"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  X,
  ExternalLink,
  Github,
  HardDrive,
  KeyRound,
  Mail,
  MoreHorizontal,
  ShieldCheck,
  Atom,
  BrainCircuit,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  API_PROVIDER_CATALOG,
  API_SERVICES_STORAGE_KEY,
  getDefaultModelForProvider,
  type ApiProviderId,
  type ApiProviderStoredConfig,
  type ApiServicesStoragePayload,
} from "@/lib/api-services";

const settingSections = [
  { id: "general", label: "General" },
  { id: "account", label: "Account" },
  { id: "api-services", label: "API Services" },
  { id: "connectors", label: "Integrations" },
  { id: "claude-code", label: "Kora CLI Studio" },
] as const;

type SettingsSectionId = (typeof settingSections)[number]["id"];
type ApiProviderConfig = {
  apiKey: string;
  apiKeySha256: string;
  selectedModel: string;
  customModel: string;
};
type ApiServicesInitialState = {
  usePersonalApiService: boolean;
  preferredProvider: ApiProviderId | "";
  providers: Record<ApiProviderId, ApiProviderConfig>;
};

const workFunctionOptions = [
  "Engineering",
  "Design",
  "Product",
  "Marketing",
  "Operations",
  "Student",
] as const;

const accountActiveSessions = [
  {
    device: "Chrome (Windows)",
    location: "Nagpur, Maharashtra, IN",
    created: "Feb 4, 2026, 8:29 AM",
    updated: "Feb 10, 2026, 6:42 AM",
    isCurrent: true,
  },
  {
    device: "Chrome (Windows)",
    location: "Narnaund, Haryana, IN",
    created: "Dec 23, 2025, 11:02 AM",
    updated: "Jan 19, 2026, 3:54 PM",
    isCurrent: false,
  },
] as const;

const apiProviderUi: ReadonlyArray<{
  id: ApiProviderId;
  icon: LucideIcon;
  helperText: string;
}> = [
  {
    id: "openai",
    icon: Sparkles,
    helperText: "Use your OpenAI API credential.",
  },
  {
    id: "claude",
    icon: BrainCircuit,
    helperText: "Use your Anthropic API credential.",
  },
  {
    id: "gemini",
    icon: Atom,
    helperText: "Use your Google Gemini API credential.",
  },
] as const;

const defaultApiProviderConfig: Record<ApiProviderId, ApiProviderConfig> = {
  openai: {
    apiKey: "",
    apiKeySha256: "",
    selectedModel: getDefaultModelForProvider("openai"),
    customModel: "",
  },
  claude: {
    apiKey: "",
    apiKeySha256: "",
    selectedModel: getDefaultModelForProvider("claude"),
    customModel: "",
  },
  gemini: {
    apiKey: "",
    apiKeySha256: "",
    selectedModel: getDefaultModelForProvider("gemini"),
    customModel: "",
  },
};

function cloneDefaultApiProviderConfig(): Record<ApiProviderId, ApiProviderConfig> {
  return {
    openai: { ...defaultApiProviderConfig.openai },
    claude: { ...defaultApiProviderConfig.claude },
    gemini: { ...defaultApiProviderConfig.gemini },
  };
}

function readInitialApiServicesState(): ApiServicesInitialState {
  const providers = cloneDefaultApiProviderConfig();
  if (typeof window === "undefined") {
    return {
      usePersonalApiService: false,
      preferredProvider: "",
      providers,
    };
  }

  try {
    const raw = window.localStorage.getItem(API_SERVICES_STORAGE_KEY);
    if (!raw) {
      return {
        usePersonalApiService: false,
        preferredProvider: "",
        providers,
      };
    }

    const parsed = JSON.parse(raw) as ApiServicesStoragePayload;
    if (parsed.providers && typeof parsed.providers === "object") {
      for (const provider of API_PROVIDER_CATALOG) {
        const persisted = parsed.providers?.[provider.id];
        if (!persisted || typeof persisted !== "object") continue;
        providers[provider.id] = {
          apiKey: "",
          apiKeySha256:
            typeof persisted.apiKeySha256 === "string" ? persisted.apiKeySha256 : providers[provider.id].apiKeySha256,
          selectedModel:
            typeof persisted.selectedModel === "string" && persisted.selectedModel.trim()
              ? persisted.selectedModel
              : providers[provider.id].selectedModel,
          customModel: typeof persisted.customModel === "string" ? persisted.customModel : providers[provider.id].customModel,
        };
      }
    }

    const configuredProviderIds = (Object.keys(providers) as ApiProviderId[]).filter((providerId) =>
      providers[providerId].apiKey.trim() || providers[providerId].apiKeySha256.trim()
    );
    const canEnablePersonalApiService = configuredProviderIds.length > 0;
    const preferredProviderCandidate = parsed.preferredProvider ?? "";
    const preferredProvider: ApiProviderId | "" =
      preferredProviderCandidate &&
      configuredProviderIds.includes(preferredProviderCandidate) &&
      API_PROVIDER_CATALOG.some((provider) => provider.id === preferredProviderCandidate)
        ? preferredProviderCandidate
        : "";

    return {
      usePersonalApiService: Boolean(parsed.usePersonalApiService) && canEnablePersonalApiService,
      preferredProvider,
      providers,
    };
  } catch {
    return {
      usePersonalApiService: false,
      preferredProvider: "",
      providers,
    };
  }
}

async function computeSha256Hex(value: string) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(value);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  const digestArray = Array.from(new Uint8Array(digest));
  return digestArray.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const integrationItems = [
  { name: "Google Drive", icon: HardDrive },
  { name: "Gmail", icon: Mail },
  { name: "Google Calendar", icon: CalendarDays },
  { name: "GitHub", icon: Github },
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
  const [initialApiServicesState] = useState<ApiServicesInitialState>(() => readInitialApiServicesState());
  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [transitionDirection, setTransitionDirection] = useState<"up" | "down">("down");
  const [fullName, setFullName] = useState("Hemanshu");
  const [preferredName, setPreferredName] = useState("Hemanshu");
  const [workFunction, setWorkFunction] = useState("");
  const [responsePreference, setResponsePreference] = useState("");
  const [notifyOnCompletion, setNotifyOnCompletion] = useState(false);
  const [usePersonalApiService, setUsePersonalApiService] = useState<boolean>(initialApiServicesState.usePersonalApiService);
  const [preferredProvider, setPreferredProvider] = useState<ApiProviderId | "">(initialApiServicesState.preferredProvider);
  const [apiProviders, setApiProviders] = useState<Record<ApiProviderId, ApiProviderConfig>>(initialApiServicesState.providers);
  const [didCopyOrganizationId, setDidCopyOrganizationId] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const sectionViewportRef = useRef<HTMLDivElement>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  const apiKeyHashRequestRef = useRef<Record<ApiProviderId, number>>({
    openai: 0,
    claude: 0,
    gemini: 0,
  });
  const organizationId = "7d58dad5-0918-4bff-bbaa-8acf46d21581";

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
  const configuredApiProviderIds = useMemo(
    () =>
      (Object.keys(apiProviders) as ApiProviderId[]).filter(
        (providerId) => apiProviders[providerId].apiKey.trim() || apiProviders[providerId].apiKeySha256.trim()
      ),
    [apiProviders]
  );
  const configuredApiProviderCount = configuredApiProviderIds.length;
  const canEnablePersonalApiService = configuredApiProviderCount > 0;
  const effectiveUsePersonalApiService = usePersonalApiService && canEnablePersonalApiService;
  const effectivePreferredProvider =
    preferredProvider && configuredApiProviderIds.includes(preferredProvider) ? preferredProvider : "";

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

  useEffect(() => {
    const persistedProviders: Record<ApiProviderId, ApiProviderStoredConfig> = {
      openai: {
        apiKeySha256: apiProviders.openai.apiKeySha256,
        selectedModel: apiProviders.openai.selectedModel,
        customModel: apiProviders.openai.customModel,
      },
      claude: {
        apiKeySha256: apiProviders.claude.apiKeySha256,
        selectedModel: apiProviders.claude.selectedModel,
        customModel: apiProviders.claude.customModel,
      },
      gemini: {
        apiKeySha256: apiProviders.gemini.apiKeySha256,
        selectedModel: apiProviders.gemini.selectedModel,
        customModel: apiProviders.gemini.customModel,
      },
    };
    const payload: ApiServicesStoragePayload = {
      usePersonalApiService: effectiveUsePersonalApiService,
      preferredProvider: effectivePreferredProvider,
      providers: persistedProviders,
    };
    try {
      window.localStorage.setItem(API_SERVICES_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore localStorage write failures.
    }
  }, [apiProviders, effectivePreferredProvider, effectiveUsePersonalApiService]);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  const handleCopyOrganizationId = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(organizationId);
      setDidCopyOrganizationId(true);
      if (copyResetTimerRef.current) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        setDidCopyOrganizationId(false);
      }, 1400);
    } catch {
      setDidCopyOrganizationId(false);
    }
  }, [organizationId]);

  const updateApiProvider = useCallback((providerId: ApiProviderId, patch: Partial<ApiProviderConfig>) => {
    setApiProviders((current) => ({
      ...current,
      [providerId]: {
        ...current[providerId],
        ...patch,
      },
    }));
  }, []);

  const handleApiKeyInputChange = useCallback(async (providerId: ApiProviderId, nextApiKey: string) => {
    setApiProviders((current) => ({
      ...current,
      [providerId]: {
        ...current[providerId],
        apiKey: nextApiKey,
        apiKeySha256: nextApiKey.trim() ? current[providerId].apiKeySha256 : "",
      },
    }));

    apiKeyHashRequestRef.current[providerId] += 1;
    const requestVersion = apiKeyHashRequestRef.current[providerId];
    if (!nextApiKey.trim()) {
      return;
    }

    try {
      const digest = await computeSha256Hex(nextApiKey.trim());
      if (apiKeyHashRequestRef.current[providerId] !== requestVersion) {
        return;
      }
      setApiProviders((current) => {
        if (current[providerId].apiKey !== nextApiKey) {
          return current;
        }
        return {
          ...current,
          [providerId]: {
            ...current[providerId],
            apiKeySha256: digest,
          },
        };
      });
    } catch {
      // Keep existing digest state if hash generation fails.
    }
  }, []);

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
              {activeSection === "general" ? (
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
              ) : activeSection === "account" ? (
                <section className="pb-2">
                  <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Account</h2>

                  <div className="mt-7 space-y-6">
                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">
                        Log out of all devices
                      </p>
                      <button
                        type="button"
                        className="buttery-bounce cursor-pointer rounded-xl border border-white/18 px-7 py-3 text-[15px] font-medium tracking-tight text-white/92 transition-colors hover:bg-white/[0.04]"
                      >
                        Log out
                      </button>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">
                        Delete your account
                      </p>
                      <button
                        type="button"
                        className="buttery-bounce cursor-pointer rounded-xl border border-white/90 bg-white px-7 py-3 text-[15px] font-medium tracking-tight text-black transition-opacity hover:opacity-90"
                      >
                        Delete account
                      </button>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">Organization ID</p>
                      <button
                        type="button"
                        onClick={() => void handleCopyOrganizationId()}
                        className="buttery-bounce cursor-pointer inline-flex h-14 w-full items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111111] px-4 text-left sm:w-auto sm:min-w-[520px]"
                        aria-label="Copy organization ID"
                      >
                        <span className="truncate text-[15px] tracking-tight text-white/75">{organizationId}</span>
                        {didCopyOrganizationId ? (
                          <Check className="h-5 w-5 shrink-0 text-white/85" />
                        ) : (
                          <Copy className="h-5 w-5 shrink-0 text-white/66" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-9 h-px bg-white/10" />

                  <section className="mt-8">
                    <h3 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Active sessions</h3>

                    <div className="mt-5 overflow-x-auto">
                      <table className="min-w-[860px] w-full border-collapse">
                        <thead>
                          <tr className="border-b border-white/12 text-left">
                            <th className="pb-4 pr-4 text-[14px] font-medium leading-none tracking-tight text-white/88">
                              Device
                            </th>
                            <th className="pb-4 pr-4 text-[14px] font-medium leading-none tracking-tight text-white/88">
                              Location
                            </th>
                            <th className="pb-4 pr-4 text-[14px] font-medium leading-none tracking-tight text-white/88">
                              Created
                            </th>
                            <th className="pb-4 pr-4 text-[14px] font-medium leading-none tracking-tight text-white/88">
                              Updated
                            </th>
                            <th className="pb-4 pl-2" />
                          </tr>
                        </thead>
                        <tbody>
                          {accountActiveSessions.map((session) => (
                            <tr key={`${session.device}-${session.location}-${session.created}`} className="border-b border-white/10">
                              <td className="py-5 pr-4">
                                <div className="flex items-center gap-3">
                                  <span className="text-[15px] leading-none tracking-tight text-white/92">{session.device}</span>
                                  {session.isCurrent ? (
                                    <span className="rounded-md border border-white/14 bg-[#0f0f0f] px-2 py-1 text-[11px] font-medium leading-none tracking-tight text-white/80">
                                      Current
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="py-5 pr-4 text-[15px] leading-none tracking-tight text-white/58">{session.location}</td>
                              <td className="py-5 pr-4 text-[15px] leading-none tracking-tight text-white/58">{session.created}</td>
                              <td className="py-5 pr-4 text-[15px] leading-none tracking-tight text-white/58">{session.updated}</td>
                              <td className="py-5 pl-2 text-right">
                                <button
                                  type="button"
                                  className="buttery-bounce cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/55 transition-colors hover:bg-white/[0.06] hover:text-white/85"
                                  aria-label="Session actions"
                                >
                                  <MoreHorizontal className="h-5 w-5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </section>
              ) : activeSection === "api-services" ? (
                <section className="pb-2">
                  <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">API Services</h2>
                  <p className="mt-2 max-w-[760px] text-[15px] leading-relaxed text-white/56">
                    Add your own provider API keys for OpenAI, Claude, and Gemini. Model selection unlocks only after a
                    valid key is entered for that provider.
                  </p>
                  <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] px-4 py-3">
                    <p className="flex items-start gap-2 text-[13px] leading-relaxed text-emerald-100/90">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-200/90" />
                      <span>
                        We take key safety seriously. This settings panel stores only SHA-256 one-way digests in browser
                        storage. Raw API keys are not persisted here, so admins and Kora cannot recover them from stored
                        data.
                      </span>
                    </p>
                  </div>

                  <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-[15px] font-medium text-white/88">Use personal API service</p>
                        <p className="mt-1 text-[13px] text-white/54">
                          Kora switches from the shared service only when this is enabled and at least one provider is
                          configured.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={effectiveUsePersonalApiService}
                        disabled={!canEnablePersonalApiService}
                        onClick={() => {
                          if (!canEnablePersonalApiService) return;
                          setUsePersonalApiService((current) => !current);
                        }}
                        className={cn(
                          "buttery-bounce cursor-pointer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                          effectiveUsePersonalApiService ? "bg-white/85" : "bg-black",
                          !canEnablePersonalApiService && "cursor-not-allowed opacity-55"
                        )}
                      >
                        <span
                          className={cn(
                            "block h-4 w-4 rounded-full bg-black transition-transform",
                            effectiveUsePersonalApiService ? "translate-x-6" : "translate-x-1 bg-white"
                          )}
                        />
                      </button>
                    </div>

                    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
                      <div>
                        <p className="text-[13px] text-white/60">
                          Providers configured:{" "}
                          <span className="font-medium text-white/86">{configuredApiProviderCount}</span>
                        </p>
                      </div>
                      <label className="block">
                        <span className="mb-2 block text-[13px] font-medium text-white/68">Default provider</span>
                        <select
                          value={effectivePreferredProvider}
                          disabled={!effectiveUsePersonalApiService || configuredApiProviderCount === 0}
                          onChange={(event) => {
                            const next = event.target.value as ApiProviderId | "";
                            setPreferredProvider(next);
                          }}
                          className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-white/10 bg-[#171717] px-3 pr-9 text-[14px] text-white outline-none disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <option value="">Select provider</option>
                          {configuredApiProviderIds.map((providerId) => {
                            const provider = API_PROVIDER_CATALOG.find((item) => item.id === providerId);
                            return (
                              <option key={providerId} value={providerId}>
                                {provider?.label ?? providerId}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.015]">
                    {apiProviderUi.map((provider, index) => {
                      const Icon = provider.icon;
                      const providerState = apiProviders[provider.id];
                      const providerLabel = API_PROVIDER_CATALOG.find((item) => item.id === provider.id)?.label ?? provider.id;
                      const hasApiKey = providerState.apiKey.trim().length > 0 || providerState.apiKeySha256.trim().length > 0;
                      return (
                        <div
                          key={provider.id}
                          className={cn(
                            "grid gap-3 px-4 py-4 sm:grid-cols-[240px_minmax(0,1fr)] sm:items-center",
                            index < apiProviderUi.length - 1 && "border-b border-white/10"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-[#131313] text-white/80">
                              <Icon className="h-4.5 w-4.5" />
                            </span>
                            <div>
                              <p className="text-[14px] font-medium text-white/90">{providerLabel}</p>
                              <p className="mt-1 text-[12px] text-white/52">{provider.helperText}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="relative min-w-0 flex-1">
                              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                              <input
                                type="password"
                                value={providerState.apiKey}
                                onChange={(event) => {
                                  const nextApiKey = event.target.value;
                                  void handleApiKeyInputChange(provider.id, nextApiKey);
                                }}
                                placeholder={
                                  providerState.apiKeySha256
                                    ? "Saved (SHA-256 digest). Re-enter to update key."
                                    : `Enter ${providerLabel} API key`
                                }
                                className="h-10 w-full rounded-xl border border-white/10 bg-[#171717] pl-9 pr-3 text-[13px] text-white outline-none placeholder:text-white/32 focus:border-white/22"
                              />
                            </div>
                            {hasApiKey ? (
                              <button
                                type="button"
                                onClick={() => {
                                  updateApiProvider(provider.id, {
                                    apiKey: "",
                                    apiKeySha256: "",
                                  });
                                  if (preferredProvider === provider.id) {
                                    setPreferredProvider("");
                                  }
                                }}
                                className="buttery-bounce inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-white/12 px-3 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/[0.06] hover:text-white"
                              >
                                <X className="mr-1 h-3.5 w-3.5" />
                                Clear
                              </button>
                            ) : (
                              <span className="rounded-full border border-white/14 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-white/58">
                                Missing
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="mt-4 text-[12.5px] text-white/46">
                    Model selection is now in chat composer. Only models from configured providers are shown there, grouped
                    by provider.
                  </p>
                </section>
              ) : activeSection === "connectors" ? (
                <section className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Integrations</h2>
                      <p className="mt-2 max-w-[700px] text-[15px] leading-relaxed text-white/56">
                        Allow Kora to reference other apps and services for more context.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="buttery-bounce cursor-pointer rounded-xl border border-white/18 px-5 py-2.5 text-[15px] font-medium text-white/92 transition-colors hover:bg-white/[0.04]"
                    >
                      Browse integrations
                    </button>
                  </div>

                  <div className="mt-7 space-y-4">
                    {integrationItems.map((integration) => {
                      const Icon = integration.icon;
                      return (
                        <div key={integration.name} className="flex items-center justify-between gap-4 py-2">
                          <div className="flex min-w-0 items-center gap-4">
                            <div
                              aria-hidden
                              className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02] text-white/58 grayscale"
                            >
                              <Icon className="h-6 w-6 opacity-80" />
                            </div>
                            <p className="truncate text-[17px] tracking-tight text-white/52 sm:text-[18px]">
                              {integration.name}
                            </p>
                          </div>

                          <button
                            type="button"
                            className="buttery-bounce inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/18 px-5 py-2.5 text-[15px] font-medium tracking-tight text-white/92 transition-colors hover:bg-white/[0.04]"
                          >
                            Connect
                            <ExternalLink className="h-4 w-4 text-white/75" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : activeSection === "claude-code" ? (
                <section className="pb-2">
                  <div className="flex items-center gap-3">
                    <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Kora CLI Studio</h2>
                    <span className="rounded-full border border-white/16 bg-white/[0.04] px-3 py-1 text-[12px] font-medium text-white/70">
                      Coming soon
                    </span>
                  </div>
                  <p className="mt-3 max-w-[760px] text-[15px] leading-relaxed text-white/56">
                    CLI workflows and terminal-native controls are not available yet. This section will be enabled in a
                    future update.
                  </p>
                </section>
              ) : (
                <SectionPlaceholder title={activeLabel} />
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
