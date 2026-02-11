"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  Github,
  HardDrive,
  Loader2,
  LogOut,
  Mail,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const settingSections = [
  { id: "general", label: "General" },
  { id: "account", label: "Account" },
  { id: "connectors", label: "Integrations" },
  { id: "claude-code", label: "Kora CLI Studio" },
] as const;

type SettingsSectionId = (typeof settingSections)[number]["id"];

type AccountProfile = {
  userId: string;
  email: string;
  name: string;
  preferredName: string;
  workFunction: string;
  responsePreference: string;
  notifyOnCompletion: boolean;
  marketingEmails: boolean;
  productUpdates: boolean;
  provider: string;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
};

type AccountSession = {
  id: string;
  provider: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  isCurrent: boolean;
};

type GmailConnectionStatus = {
  providerId: "gmail";
  email: string;
  scope: string;
  createdAt: number;
  updatedAt: number;
  accessTokenExpiresAt: number | null;
  hasRefreshToken: boolean;
  status: "connected" | "expired";
};

const integrationItems: ReadonlyArray<{
  id: string;
  name: string;
  icon: LucideIcon;
  category: string;
}> = [
  { id: "google-drive", name: "Google Drive", icon: HardDrive, category: "Storage" },
  { id: "gmail", name: "Gmail", icon: Mail, category: "Communication" },
  { id: "google-calendar", name: "Google Calendar", icon: CalendarDays, category: "Productivity" },
  { id: "github", name: "GitHub", icon: Github, category: "Development" },
];

const workFunctionOptions = ["Engineering", "Design", "Product", "Marketing", "Operations", "Student"] as const;
const ACCOUNT_DELETE_CONFIRM_TEXT = "DELETE";

async function readJsonResponse<T>(response: Response): Promise<T | null> {
  const raw = await response.text().catch(() => "");
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function normalizeName(input: string) {
  return input.replace(/\s+/g, " ").trim();
}

function formatDateTime(value: number | null | undefined) {
  if (typeof value !== "number") return "--";
  return new Date(value).toLocaleString();
}

function providerLabel(provider: string) {
  if (provider === "credentials") return "Email + Password";
  if (provider === "github") return "GitHub";
  return provider || "Unknown";
}

function getIntegrationCallbackMessage(status: string, reason: string) {
  if (status === "connected") return "Gmail connected successfully.";
  if (status === "disconnected") return "Gmail disconnected.";
  if (status === "cancelled") return "Gmail connection was cancelled.";
  if (status === "error") {
    if (reason === "already-linked") return "This Gmail account is already linked to another user.";
    if (reason === "state") return "Connection check failed. Please try again.";
    if (reason === "unauthorized") return "Please sign in again and retry.";
    if (reason === "config") return "Google OAuth is not configured yet.";
    if (reason === "provider") return "Google returned an OAuth error. Please retry.";
    return "Unable to connect Gmail. Please retry.";
  }
  return "";
}

export default function SettingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const navRef = useRef<HTMLDivElement>(null);
  const sectionViewportRef = useRef<HTMLDivElement>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  const profileMessageTimerRef = useRef<number | null>(null);

  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [transitionDirection, setTransitionDirection] = useState<"up" | "down">("down");
  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [workFunction, setWorkFunction] = useState("");
  const [responsePreference, setResponsePreference] = useState("");
  const [notifyOnCompletion, setNotifyOnCompletion] = useState(false);
  const [marketingEmails, setMarketingEmails] = useState(true);
  const [productUpdates, setProductUpdates] = useState(true);
  const [integrationSearchQuery, setIntegrationSearchQuery] = useState("");

  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [pendingSessionAction, setPendingSessionAction] = useState<string | "all" | null>(null);
  const [didCopyOrganizationId, setDidCopyOrganizationId] = useState(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteConfirmValue, setDeleteConfirmValue] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingAllChats, setIsDeletingAllChats] = useState(false);
  const [deleteAllChatsMessage, setDeleteAllChatsMessage] = useState<string | null>(null);
  const [gmailConnection, setGmailConnection] = useState<GmailConnectionStatus | null>(null);
  const [isLoadingGmailConnection, setIsLoadingGmailConnection] = useState(true);
  const [pendingIntegrationAction, setPendingIntegrationAction] = useState<"gmail-connect" | "gmail-disconnect" | null>(null);
  const [integrationMessage, setIntegrationMessage] = useState<string | null>(null);
  const [integrationMessageTone, setIntegrationMessageTone] = useState<"success" | "error" | "info">("info");

  const sectionIds = useMemo(() => settingSections.map((section) => section.id), []);
  const organizationId = profile?.userId ?? "";

  const initials = useMemo(() => {
    const trimmed = fullName.trim();
    if (!trimmed) return "U";
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    if (tokens.length === 1) return tokens[0]?.slice(0, 1).toUpperCase() ?? "U";
    return `${tokens[0]?.slice(0, 1) ?? ""}${tokens[1]?.slice(0, 1) ?? ""}`.toUpperCase();
  }, [fullName]);

  const filteredIntegrationItems = useMemo(() => {
    const query = integrationSearchQuery.trim().toLowerCase();
    if (!query) return integrationItems;
    return integrationItems.filter(
      (integration) =>
        integration.name.toLowerCase().includes(query) ||
        integration.category.toLowerCase().includes(query)
    );
  }, [integrationSearchQuery]);

  const loadGmailConnection = useCallback(async () => {
    setIsLoadingGmailConnection(true);
    try {
      const response = await fetch("/api/user/integrations/gmail", { cache: "no-store" });
      const payload = await readJsonResponse<{
        connection?: GmailConnectionStatus | null;
        error?: string;
      }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Unable to load Gmail connection.");
      }
      setGmailConnection(payload?.connection ?? null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load Gmail connection.");
      setGmailConnection(null);
    } finally {
      setIsLoadingGmailConnection(false);
    }
  }, []);

  const loadAccountSettings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/user/account", { cache: "no-store" });
      const payload = await readJsonResponse<{ profile?: AccountProfile; sessions?: AccountSession[]; error?: string }>(response);
      if (!response.ok || !payload?.profile) {
        throw new Error(payload?.error ?? "Unable to load account settings.");
      }

      const nextProfile = payload.profile;
      const nextName = normalizeName(nextProfile.name) || nextProfile.email.split("@")[0] || "User";
      const nextPreferredName =
        normalizeName(nextProfile.preferredName) || nextName.split(" ")[0] || nextName;
      setProfile(nextProfile);
      setSessions(payload.sessions ?? []);
      setFullName(nextName);
      setPreferredName(nextPreferredName);
      setWorkFunction(nextProfile.workFunction ?? "");
      setResponsePreference(nextProfile.responsePreference ?? "");
      setNotifyOnCompletion(nextProfile.notifyOnCompletion ?? false);
      setMarketingEmails(nextProfile.marketingEmails ?? true);
      setProductUpdates(nextProfile.productUpdates ?? true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load account settings.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccountSettings();
  }, [loadAccountSettings]);

  useEffect(() => {
    void loadGmailConnection();
  }, [loadGmailConnection]);

  useEffect(() => {
    const activeTab = navRef.current?.querySelector<HTMLButtonElement>(`button[data-section-tab="${activeSection}"]`);
    activeTab?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [activeSection]);

  useEffect(() => {
    sectionViewportRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [activeSection]);

  useEffect(() => {
    const integration = searchParams.get("integration");
    const status = searchParams.get("status") ?? "";
    const reason = searchParams.get("reason") ?? "";
    const section = searchParams.get("section");
    if (integration !== "gmail" && section !== "connectors") {
      return;
    }

    if (section === "connectors" || integration === "gmail") {
      setActiveSection("connectors");
    }

    const message = getIntegrationCallbackMessage(status, reason);
    if (message) {
      setIntegrationMessage(message);
      setIntegrationMessageTone(status === "connected" || status === "disconnected" ? "success" : status === "error" ? "error" : "info");
      void loadGmailConnection();
    }

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("integration");
    nextParams.delete("status");
    nextParams.delete("reason");
    nextParams.delete("section");
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `/settings?${nextQuery}` : "/settings");
  }, [loadGmailConnection, router, searchParams]);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current) window.clearTimeout(copyResetTimerRef.current);
      if (profileMessageTimerRef.current) window.clearTimeout(profileMessageTimerRef.current);
    };
  }, []);

  const setSection = useCallback((nextSection: SettingsSectionId) => {
    setActiveSection((current) => {
      if (current === nextSection) return current;
      const currentIndex = sectionIds.indexOf(current);
      const nextIndex = sectionIds.indexOf(nextSection);
      setTransitionDirection(nextIndex > currentIndex ? "down" : "up");
      return nextSection;
    });
  }, [sectionIds]);

  const handleSaveProfile = useCallback(async () => {
    if (!profile || isSavingProfile) return;
    const nextName = normalizeName(fullName);
    const nextPreferredName = normalizeName(preferredName);
    const nextWorkFunction = workFunction.trim();
    const nextResponsePreference = responsePreference.trim();
    if (!nextName) {
      setError("Name cannot be empty.");
      return;
    }
    if (!nextPreferredName) {
      setError("Preferred name cannot be empty.");
      return;
    }

    setIsSavingProfile(true);
    setError(null);
    setProfileMessage(null);
    try {
      const response = await fetch("/api/user/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nextName,
          preferredName: nextPreferredName,
          workFunction: nextWorkFunction,
          responsePreference: nextResponsePreference,
          notifyOnCompletion,
          marketingEmails,
          productUpdates,
        }),
      });
      const payload = await readJsonResponse<{ profile?: AccountProfile; error?: string }>(response);
      if (!response.ok || !payload?.profile) {
        throw new Error(payload?.error ?? "Unable to save profile.");
      }
      setProfile(payload.profile);
      setFullName(payload.profile.name);
      setPreferredName(payload.profile.preferredName || payload.profile.name.split(" ")[0] || payload.profile.name);
      setWorkFunction(payload.profile.workFunction ?? "");
      setResponsePreference(payload.profile.responsePreference ?? "");
      setNotifyOnCompletion(payload.profile.notifyOnCompletion ?? false);
      setMarketingEmails(payload.profile.marketingEmails ?? true);
      setProductUpdates(payload.profile.productUpdates ?? true);
      setProfileMessage("Profile saved.");
      if (profileMessageTimerRef.current) window.clearTimeout(profileMessageTimerRef.current);
      profileMessageTimerRef.current = window.setTimeout(() => setProfileMessage(null), 1600);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save profile.");
    } finally {
      setIsSavingProfile(false);
    }
  }, [
    fullName,
    isSavingProfile,
    marketingEmails,
    notifyOnCompletion,
    preferredName,
    productUpdates,
    profile,
    responsePreference,
    workFunction,
  ]);

  const handleCopyOrganizationId = useCallback(async () => {
    if (!organizationId) return;
    try {
      await navigator.clipboard.writeText(organizationId);
      setDidCopyOrganizationId(true);
      if (copyResetTimerRef.current) window.clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = window.setTimeout(() => setDidCopyOrganizationId(false), 1400);
    } catch {
      setDidCopyOrganizationId(false);
    }
  }, [organizationId]);

  const handleConnectGmail = useCallback(() => {
    if (pendingIntegrationAction) return;
    setPendingIntegrationAction("gmail-connect");
    setIntegrationMessage(null);
    setIntegrationMessageTone("info");
    setError(null);
    if (typeof window !== "undefined") {
      window.location.assign("/api/user/integrations/gmail/connect");
    }
  }, [pendingIntegrationAction]);

  const handleDisconnectGmail = useCallback(async () => {
    if (pendingIntegrationAction) return;
    setPendingIntegrationAction("gmail-disconnect");
    setIntegrationMessage(null);
    setIntegrationMessageTone("info");
    setError(null);
    try {
      const response = await fetch("/api/user/integrations/gmail", {
        method: "DELETE",
      });
      const payload = await readJsonResponse<{ ok?: boolean; error?: string }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Unable to disconnect Gmail.");
      }
      setGmailConnection(null);
      setIntegrationMessage("Gmail disconnected.");
      setIntegrationMessageTone("success");
    } catch (disconnectError) {
      setError(disconnectError instanceof Error ? disconnectError.message : "Unable to disconnect Gmail.");
    } finally {
      setPendingIntegrationAction(null);
    }
  }, [pendingIntegrationAction]);

  const handleTerminateSession = useCallback(async (session: AccountSession) => {
    if (pendingSessionAction || isDeletingAccount || isDeletingAllChats) return;
    setPendingSessionAction(session.id);
    setError(null);
    try {
      const response = await fetch("/api/user/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      });
      const payload = await readJsonResponse<{ sessions?: AccountSession[]; error?: string }>(response);
      if (!response.ok || !payload?.sessions) {
        throw new Error(payload?.error ?? "Unable to terminate session.");
      }
      setSessions(payload.sessions);
      if (session.isCurrent) {
        await signOut({ callbackUrl: "/" });
      }
    } catch (sessionError) {
      setError(sessionError instanceof Error ? sessionError.message : "Unable to terminate session.");
    } finally {
      setPendingSessionAction(null);
    }
  }, [isDeletingAccount, isDeletingAllChats, pendingSessionAction]);

  const handleLogoutAll = useCallback(async () => {
    if (pendingSessionAction || isDeletingAccount || isDeletingAllChats) return;
    setPendingSessionAction("all");
    setError(null);
    try {
      const response = await fetch("/api/user/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      const payload = await readJsonResponse<{ sessions?: AccountSession[]; error?: string }>(response);
      if (!response.ok || !payload?.sessions) {
        throw new Error(payload?.error ?? "Unable to log out.");
      }
      setSessions(payload.sessions);
      await signOut({ callbackUrl: "/" });
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Unable to log out.");
      setPendingSessionAction(null);
    }
  }, [isDeletingAccount, isDeletingAllChats, pendingSessionAction]);

  const handleDeleteAllChats = useCallback(async () => {
    if (isDeletingAllChats || isDeletingAccount || pendingSessionAction) return;

    setIsDeletingAllChats(true);
    setDeleteAllChatsMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/chat/threads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      const payload = await readJsonResponse<{
        deletedThreads?: number;
        deletedMessages?: number;
        deletedShares?: number;
        error?: string;
      }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Unable to delete chats.");
      }

      const deletedThreads = payload?.deletedThreads ?? 0;
      setDeleteAllChatsMessage(
        deletedThreads > 0
          ? `Deleted ${deletedThreads} chat${deletedThreads === 1 ? "" : "s"}.`
          : "No chats found."
      );

      if (typeof window !== "undefined") {
        window.localStorage.removeItem("kora.chat.pinned-thread-ids");
      }
    } catch (deleteAllChatsError) {
      setError(deleteAllChatsError instanceof Error ? deleteAllChatsError.message : "Unable to delete chats.");
    } finally {
      setIsDeletingAllChats(false);
    }
  }, [isDeletingAccount, isDeletingAllChats, pendingSessionAction]);

  const handleDeleteAccount = useCallback(async () => {
    if (isDeletingAccount || isDeletingAllChats) return;
    if (deleteConfirmValue !== ACCOUNT_DELETE_CONFIRM_TEXT) {
      setDeleteError(`Type ${ACCOUNT_DELETE_CONFIRM_TEXT} to confirm.`);
      return;
    }

    setIsDeletingAccount(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/user/account", { method: "DELETE" });
      const payload = await readJsonResponse<{ error?: string }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Unable to delete account.");
      }
      await signOut({ callbackUrl: "/" });
    } catch (accountDeleteError) {
      setDeleteError(accountDeleteError instanceof Error ? accountDeleteError.message : "Unable to delete account.");
      setIsDeletingAccount(false);
    }
  }, [deleteConfirmValue, isDeletingAccount, isDeletingAllChats]);

  if (isLoading && !profile && !error) {
    return (
      <main className="h-[100dvh] w-full overflow-hidden bg-[#0a0a0a] text-white [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex h-full w-full items-center justify-center px-6">
          <div className="inline-flex items-center gap-3 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-3 text-[14px] text-white/82">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading settings...
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="h-[100dvh] w-full overflow-hidden bg-[#0a0a0a] text-white [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex h-full w-full flex-col px-6 pb-6 pt-8 sm:px-8 sm:pt-10">
        <div className="mono-fade-up flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[40px] font-semibold tracking-tight text-white/92 sm:text-[44px]">Settings</h1>
          <button
            type="button"
            onClick={() => router.push("/chat")}
            className="buttery-bounce cursor-pointer inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[13px] font-medium text-white/78 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to chat
          </button>
        </div>

        {error && <p className="mt-3 text-[13px] text-red-200">{error}</p>}

        <div className="mt-6 grid min-h-0 flex-1 gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="mono-fade-up-delay lg:sticky lg:top-4 lg:h-fit">
            <nav ref={navRef} className="no-scrollbar flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0">
              {settingSections.map((section) => (
                <button
                  key={section.id}
                  data-section-tab={section.id}
                  type="button"
                  onClick={() => setSection(section.id)}
                  className={cn("buttery-bounce cursor-pointer inline-flex min-w-max items-center rounded-lg px-3 py-2.5 text-left text-[15px] font-medium transition-colors lg:flex lg:w-full lg:min-w-0", activeSection === section.id ? "bg-black text-white" : "text-white/68 hover:bg-white/[0.05] hover:text-white/92")}
                >
                  {section.label}
                </button>
              ))}
            </nav>
          </aside>

          <div ref={sectionViewportRef} className="mono-fade-up-delay-2 no-scrollbar h-full min-h-0 overflow-y-auto pr-1">
            <div key={activeSection} className={cn("animate-in fade-in-0 duration-300", transitionDirection === "down" ? "slide-in-from-bottom-1" : "slide-in-from-top-1")}>
              {activeSection === "general" && (
                <section className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Profile</h2>
                    <button type="button" onClick={() => void handleSaveProfile()} disabled={isLoading || isSavingProfile || !profile} className="buttery-bounce inline-flex min-w-[120px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/18 px-3 py-2 text-[12px] font-medium text-white/85 transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-60">
                      {isSavingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      {isSavingProfile ? "Saving..." : "Save"}
                    </button>
                  </div>
                  {profileMessage && <p className="text-[12.5px] text-emerald-200">{profileMessage}</p>}
                  <label className="block"><span className="mb-2 block text-[15px] font-medium text-white/78">Full name</span><div className="flex h-11 items-center rounded-xl border border-white/10 bg-[#171717] pl-2 pr-3"><span className="mr-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#242424] text-[12px] font-semibold text-white/88">{initials}</span><input value={fullName} onChange={(event) => setFullName(event.target.value)} className="h-full w-full bg-transparent text-[15px] text-white outline-none placeholder:text-white/35" placeholder="Enter full name" /></div></label>
                  <label className="block"><span className="mb-2 block text-[15px] font-medium text-white/78">What should Kora call you?</span><input value={preferredName} onChange={(event) => setPreferredName(event.target.value)} className="h-11 w-full rounded-xl border border-white/10 bg-[#171717] px-3 text-[15px] text-white outline-none placeholder:text-white/35 focus:border-white/22" placeholder="Enter preferred name" /></label>
                  <label className="block"><span className="mb-2 block text-[15px] font-medium text-white/78">What best describes your work?</span><div className="relative"><select value={workFunction} onChange={(event) => setWorkFunction(event.target.value)} className="h-11 w-full cursor-pointer appearance-none rounded-xl border border-white/10 bg-[#171717] px-3 pr-10 text-[15px] text-white outline-none focus:border-white/22"><option value="" disabled>Select your work function</option>{workFunctionOptions.map((option) => <option key={option} value={option}>{option}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" /></div></label>
                  <label className="block"><span className="mb-1.5 block text-[15px] font-medium text-white/78">What personal preferences should Kora consider in responses?</span><textarea rows={4} value={responsePreference} onChange={(event) => setResponsePreference(event.target.value)} className="w-full resize-none rounded-xl border border-white/10 bg-[#171717] px-3 py-2.5 text-[15px] text-white outline-none placeholder:text-white/35 focus:border-white/22" placeholder="e.g. Ask clarifying questions before detailed answers." /></label>
                  <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.015] p-4">
                    <div>
                      <h3 className="text-[19px] font-semibold text-white/90">Notifications</h3>
                      <p className="mt-1 text-[13px] text-white/52">Choose what Kora can send you.</p>
                    </div>
                    <div className="flex items-center justify-between gap-6"><div><p className="text-[17px] font-medium text-white/88">Response completions</p><p className="mt-1 text-[14px] text-white/52">Get notified when Kora finishes longer responses.</p></div><button type="button" role="switch" aria-checked={notifyOnCompletion} onClick={() => setNotifyOnCompletion((current) => !current)} className={cn("buttery-bounce cursor-pointer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", notifyOnCompletion ? "bg-white/85" : "bg-black")}><span className={cn("block h-4 w-4 rounded-full bg-black transition-transform", notifyOnCompletion ? "translate-x-6" : "translate-x-1 bg-white")} /></button></div>
                    <div className="flex items-center justify-between gap-6"><div><p className="text-[17px] font-medium text-white/88">Marketing emails</p><p className="mt-1 text-[14px] text-white/52">News, feature highlights, and occasional offers.</p></div><button type="button" role="switch" aria-checked={marketingEmails} onClick={() => setMarketingEmails((current) => !current)} className={cn("buttery-bounce cursor-pointer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", marketingEmails ? "bg-white/85" : "bg-black")}><span className={cn("block h-4 w-4 rounded-full bg-black transition-transform", marketingEmails ? "translate-x-6" : "translate-x-1 bg-white")} /></button></div>
                    <div className="flex items-center justify-between gap-6"><div><p className="text-[17px] font-medium text-white/88">Product updates</p><p className="mt-1 text-[14px] text-white/52">Release notes, platform changes, and service updates.</p></div><button type="button" role="switch" aria-checked={productUpdates} onClick={() => setProductUpdates((current) => !current)} className={cn("buttery-bounce cursor-pointer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", productUpdates ? "bg-white/85" : "bg-black")}><span className={cn("block h-4 w-4 rounded-full bg-black transition-transform", productUpdates ? "translate-x-6" : "translate-x-1 bg-white")} /></button></div>
                  </section>
                </section>
              )}

              {activeSection === "account" && (
                <section className="space-y-6">
                  <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Account</h2>
                  {isLoading && <p className="text-[13px] text-white/58">Loading account data...</p>}
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">Log out of all devices</p><button type="button" onClick={() => void handleLogoutAll()} disabled={pendingSessionAction !== null || isDeletingAccount || isDeletingAllChats || isLoading} className="buttery-bounce inline-flex min-w-[148px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/18 px-7 py-3 text-[15px] font-medium tracking-tight text-white/92 transition-colors hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-60">{pendingSessionAction === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}{pendingSessionAction === "all" ? "Logging out..." : "Log out"}</button></div>
                  <div className="grid gap-2"><div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">Delete all chats</p><button type="button" onClick={() => void handleDeleteAllChats()} disabled={pendingSessionAction !== null || isDeletingAccount || isDeletingAllChats || isLoading} className="buttery-bounce inline-flex min-w-[172px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-7 py-3 text-[15px] font-medium tracking-tight text-red-100 transition-colors hover:bg-red-500/24 disabled:cursor-not-allowed disabled:opacity-60">{isDeletingAllChats ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{isDeletingAllChats ? "Deleting..." : "Delete chats"}</button></div>{deleteAllChatsMessage ? <p className="text-[12.5px] text-emerald-200">{deleteAllChatsMessage}</p> : null}</div>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">Delete your account</p><button type="button" onClick={() => { setIsDeleteDialogOpen(true); setDeleteConfirmValue(""); setDeleteError(null); }} disabled={isDeletingAccount || isDeletingAllChats || isLoading} className="buttery-bounce inline-flex min-w-[172px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/90 bg-white px-7 py-3 text-[15px] font-medium tracking-tight text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"><Trash2 className="h-4 w-4" />Delete account</button></div>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><p className="text-[17px] leading-tight tracking-tight text-white/94 sm:text-[18px]">Organization ID</p><button type="button" onClick={() => void handleCopyOrganizationId()} disabled={!organizationId} className="buttery-bounce inline-flex h-14 w-full cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111111] px-4 text-left sm:w-auto sm:min-w-[520px] disabled:cursor-not-allowed disabled:opacity-60"><span className="truncate text-[15px] tracking-tight text-white/75">{organizationId || "Unavailable"}</span>{didCopyOrganizationId ? <Check className="h-5 w-5 shrink-0 text-white/85" /> : <Copy className="h-5 w-5 shrink-0 text-white/66" />}</button></div>
                  <section className="pt-2">
                    <h3 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Active sessions</h3>
                    {sessions.length === 0 && !isLoading ? <p className="mt-4 text-[13px] text-white/58">No active sessions.</p> : null}
                    <div className="mt-5 overflow-x-auto">
                      <table className="min-w-[920px] w-full border-collapse">
                        <thead><tr className="border-b border-white/12 text-left"><th className="pb-4 pr-4 text-[14px] font-medium text-white/88">Device</th><th className="pb-4 pr-4 text-[14px] font-medium text-white/88">Location</th><th className="pb-4 pr-4 text-[14px] font-medium text-white/88">Created</th><th className="pb-4 pr-4 text-[14px] font-medium text-white/88">Updated</th><th className="pb-4 pr-4 text-[14px] font-medium text-white/88">Expires</th><th className="pb-4 pl-2 text-right text-[14px] font-medium text-white/88">Action</th></tr></thead>
                        <tbody>
                          {sessions.map((session) => {
                            const isPending = pendingSessionAction === session.id || pendingSessionAction === "all";
                            return (
                              <tr key={session.id} className="border-b border-white/10">
                                <td className="py-5 pr-4"><div className="flex items-center gap-3"><span className="text-[15px] text-white/92">{providerLabel(session.provider)}</span>{session.isCurrent ? <span className="rounded-md border border-white/14 bg-[#0f0f0f] px-2 py-1 text-[11px] font-medium text-white/80">Current</span> : null}</div></td>
                                <td className="py-5 pr-4 text-[15px] text-white/58">{session.isCurrent ? "Current browser" : "Unknown"}</td>
                                <td className="py-5 pr-4 text-[15px] text-white/58">{formatDateTime(session.createdAt)}</td>
                                <td className="py-5 pr-4 text-[15px] text-white/58">{formatDateTime(session.updatedAt)}</td>
                                <td className="py-5 pr-4 text-[15px] text-white/58">{formatDateTime(session.expiresAt)}</td>
                                <td className="py-5 pl-2 text-right"><button type="button" onClick={() => void handleTerminateSession(session)} disabled={isPending || isDeletingAccount || isDeletingAllChats} className={cn("buttery-bounce inline-flex min-w-[108px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60", session.isCurrent ? "border-white/18 bg-white/[0.03] text-white/80 hover:bg-white/[0.08]" : "border-red-500/30 bg-red-500/14 text-red-100 hover:bg-red-500/24")}>{isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{isPending ? "Working..." : session.isCurrent ? "Log out" : "Terminate"}</button></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </section>
              )}

              {activeSection === "connectors" && (
                <section className="space-y-4">
                  <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Integrations</h2>
                  <p className="max-w-[760px] text-[14px] leading-relaxed text-white/56">
                    Connect your Gmail account to let Kora securely read mailbox data and send replies.
                    Tokens are encrypted before storage.
                  </p>
                  {integrationMessage ? <p className={cn("text-[12.5px]", integrationMessageTone === "success" ? "text-emerald-200" : integrationMessageTone === "error" ? "text-red-200" : "text-white/70")}>{integrationMessage}</p> : null}
                  <label className="relative block max-w-[420px]"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" /><input value={integrationSearchQuery} onChange={(event) => setIntegrationSearchQuery(event.target.value)} placeholder="Search integrations" className="h-10 w-full rounded-lg border border-white/10 bg-[#171717] pl-9 pr-3 text-[13px] text-white outline-none placeholder:text-white/35 focus:border-white/22" /></label>
                  <div className="grid gap-2">
                    {filteredIntegrationItems.map((integration) => {
                      const Icon = integration.icon;
                      const isGmail = integration.id === "gmail";
                      const isConnecting = pendingIntegrationAction === "gmail-connect";
                      const isDisconnecting = pendingIntegrationAction === "gmail-disconnect";
                      return (
                        <div key={integration.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
                          <div className="flex items-center gap-3"><span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-black/25 text-white/60"><Icon className="h-4.5 w-4.5" /></span><div><p className="text-[14px] font-medium text-white/88">{integration.name}</p><p className="text-[12px] text-white/50">{isGmail && gmailConnection ? `Connected as ${gmailConnection.email}` : integration.category}</p>{isGmail && gmailConnection?.status === "expired" ? <p className="mt-1 text-[11px] text-amber-200/85">Access token expired. Refresh token is stored securely.</p> : null}</div></div>
                          {isGmail ? (
                            <div className="flex items-center gap-2">
                              {isLoadingGmailConnection ? (
                                <span className="rounded-full border border-white/14 bg-black/25 px-2.5 py-1 text-[11px] uppercase tracking-[0.06em] text-white/58">Checking</span>
                              ) : gmailConnection ? (
                                <span className="rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] uppercase tracking-[0.06em] text-emerald-100">Connected</span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  if (gmailConnection) {
                                    void handleDisconnectGmail();
                                    return;
                                  }
                                  handleConnectGmail();
                                }}
                                disabled={isLoadingGmailConnection || isConnecting || isDisconnecting}
                                className={cn(
                                  "buttery-bounce inline-flex cursor-pointer items-center justify-center rounded-full border px-3 py-1 text-[11px] font-medium uppercase tracking-[0.06em] transition-colors disabled:cursor-not-allowed disabled:opacity-65",
                                  gmailConnection
                                    ? "border-red-500/35 bg-red-500/15 text-red-100 hover:bg-red-500/24"
                                    : "border-white/20 bg-white/[0.05] text-white/80 hover:bg-white/[0.12] hover:text-white"
                                )}
                              >
                                {isConnecting || isDisconnecting ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
                                {gmailConnection
                                  ? isDisconnecting
                                    ? "Disconnecting..."
                                    : "Disconnect"
                                  : isConnecting
                                    ? "Connecting..."
                                    : "Connect"}
                              </button>
                            </div>
                          ) : (
                            <span className="rounded-full border border-white/14 bg-black/25 px-2.5 py-1 text-[11px] uppercase tracking-[0.06em] text-white/58">Coming soon</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {activeSection === "claude-code" && (
                <section>
                  <h2 className="text-[30px] font-semibold tracking-tight text-white/92 sm:text-[34px]">Kora CLI Studio</h2>
                  <p className="mt-3 max-w-[760px] text-[15px] leading-relaxed text-white/56">
                    CLI workflows and terminal-native controls are not available yet. This section will be enabled in a future update.
                  </p>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>

      {isDeleteDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#131315] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.5)]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-white">Delete account</h2>
                <p className="mt-1 text-[12.5px] text-white/58">This marks your account deleted and clears chats, sessions, shared links, and API keys.</p>
              </div>
              <button type="button" onClick={() => { if (!isDeletingAccount) setIsDeleteDialogOpen(false); }} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <label className="block text-[12px] font-medium text-white/68" htmlFor="delete-account-confirm">Type <span className="font-semibold text-white">{ACCOUNT_DELETE_CONFIRM_TEXT}</span> to confirm</label>
            <input id="delete-account-confirm" value={deleteConfirmValue} onChange={(event) => { setDeleteConfirmValue(event.target.value); if (deleteError) setDeleteError(null); }} className="mt-2 w-full rounded-lg border border-white/14 bg-black/25 px-3 py-2 text-[14px] text-white outline-none focus:border-red-500/45 focus:ring-2 focus:ring-red-500/20" placeholder={ACCOUNT_DELETE_CONFIRM_TEXT} autoFocus />
            {deleteError ? <p className="mt-3 text-[12px] text-red-200">{deleteError}</p> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => { if (!isDeletingAccount) setIsDeleteDialogOpen(false); }} disabled={isDeletingAccount} className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-60">Cancel</button>
              <button type="button" onClick={() => void handleDeleteAccount()} disabled={isDeletingAccount} className="inline-flex min-w-[152px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/15 px-3 py-2 text-[12px] font-semibold text-red-100 transition-colors hover:bg-red-500/24 disabled:cursor-not-allowed disabled:opacity-60">{isDeletingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}{isDeletingAccount ? "Deleting..." : "Delete account"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
