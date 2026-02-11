import "server-only";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { getAuthUserByEmail } from "@/lib/convex-auth-store";

type SessionUser = {
  id?: string | null;
  email?: string | null;
};

export async function getAuthenticatedChatUser() {
  const session = await getServerSession(authOptions);
  const sessionUser = session?.user as SessionUser | undefined;
  const sessionUserId = sessionUser?.id?.trim();
  const email = sessionUser?.email?.trim().toLowerCase();

  if (sessionUserId) {
    return {
      userId: sessionUserId,
      email: email ?? "",
    };
  }

  if (email) {
    const user = await getAuthUserByEmail(email);
    if (!user) {
      return null;
    }

    return {
      userId: user.id,
      email: user.email,
    };
  }

  return null;
}
