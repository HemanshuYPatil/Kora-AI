import "server-only";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { getAuthUserByEmail } from "@/lib/convex-auth-store";

type SessionUser = {
  id?: string;
  email?: string | null;
};

export async function getAuthenticatedChatUser() {
  const session = await getServerSession(authOptions);
  const sessionUser = session?.user as SessionUser | undefined;
  const email = sessionUser?.email?.trim().toLowerCase();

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

  if (sessionUser?.id) {
    return {
      userId: sessionUser.id,
      email: email ?? "",
    };
  }

  return null;
}
