import { redirect } from "next/navigation";

export default async function ChatThreadPage({
  params,
}: {
  params: Promise<{ chatIDHash: string }>;
}) {
  const { chatIDHash } = await params;
  redirect(`/chat?chat=${encodeURIComponent(chatIDHash)}`);
}
