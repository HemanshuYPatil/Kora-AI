import ChatWorkspace from "@/components/chat/ChatWorkspace";

export default async function ChatIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ chat?: string | string[] }>;
}) {
  const resolvedSearchParams = await searchParams;
  const rawChatHash = resolvedSearchParams.chat;
  const chatIDHash =
    typeof rawChatHash === "string" ? rawChatHash : Array.isArray(rawChatHash) ? rawChatHash[0] : undefined;

  return <ChatWorkspace chatIDHash={chatIDHash} />;
}
