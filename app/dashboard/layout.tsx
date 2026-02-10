import { redirect } from "next/navigation";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const authUser = await getAuthenticatedChatUser();
  if (!authUser) {
    redirect("/");
  }

  return (
    <div className="h-screen w-full overflow-hidden bg-black text-white selection:bg-white/20">
      {children}
    </div>
  );
}
