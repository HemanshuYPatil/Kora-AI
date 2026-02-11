import { redirect } from "next/navigation";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import SessionProviderWrapper from "../chat/SessionProviderWrapper";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const authUser = await getAuthenticatedChatUser();
  if (!authUser) {
    redirect("/");
  }

  return (
    <SessionProviderWrapper>
      <div className="h-screen w-full overflow-hidden bg-black text-white selection:bg-white/20">
        {children}
      </div>
    </SessionProviderWrapper>
  );
}
