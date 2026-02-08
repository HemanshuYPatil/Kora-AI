import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth-options";
import { DashboardHeader } from "./components/DashboardHeader";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    redirect("/");
  }

  const displayName =
    session.user.name?.trim() || session.user.email.split("@")[0] || "User";

  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-black text-white selection:bg-white/20">
      <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.05),rgba(255,255,255,0)_40%)]" />
      <DashboardHeader name={displayName} image={session.user.image ?? undefined} />
      <main className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}
