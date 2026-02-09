import ChatWorkspace from "@/components/chat/ChatWorkspace";

export default async function ChatThreadPage({
  params,
}: {
  params: Promise<{ chatIDHash: string }>;
}) {
  const { chatIDHash } = await params;

  return <ChatWorkspace chatIDHash={chatIDHash} />;
}
