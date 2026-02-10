import SharedChatPage from "@/components/chat/SharedChatPage";

export default async function SharePage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  return <SharedChatPage shareToken={shareToken} />;
}
