import "server-only";

import type { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GitHubProvider from "next-auth/providers/github";
import { compare } from "bcryptjs";
import crypto from "node:crypto";
import type { JWT } from "next-auth/jwt";
import {
  getAuthUserByEmail,
  hashSessionToken,
  markCredentialsLogin,
  revokeAuthSession,
  upsertAuthSession,
  upsertOAuthUser,
} from "@/lib/convex-auth-store";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type ExtendedJwt = JWT & {
  userId?: string;
  sessionTokenId?: string;
  sessionExpiresAt?: number;
  provider?: string;
};

const providers: AuthOptions["providers"] = [
  CredentialsProvider({
    name: "Credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email = credentials?.email?.trim().toLowerCase();
      const password = credentials?.password;

      if (!email || !password) {
        return null;
      }

      const user = await getAuthUserByEmail(email);
      if (!user || !user.passwordHash) {
        return null;
      }

      const isValidPassword = await compare(password, user.passwordHash);
      if (!isValidPassword) {
        return null;
      }

      await markCredentialsLogin(user.id);

      return {
        id: user.id,
        email: user.email,
        name: user.name ?? user.email.split("@")[0],
        image: user.image,
      };
    },
  }),
];

if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.unshift(
    GitHubProvider({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    })
  );
}

export const authOptions: AuthOptions = {
  providers,
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: "/",
  },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "github") {
        try {
          const email = user.email?.trim().toLowerCase();
          const providerAccountId = account.providerAccountId;
          if (!email || !providerAccountId) {
            return false;
          }

          const ensuredUser = await upsertOAuthUser({
            provider: "github",
            providerAccountId,
            email,
            name: user.name,
            image: user.image,
          });

          user.id = ensuredUser.userId;
          user.email = ensuredUser.email;
        } catch (error) {
          console.error("OAuth sign-in failed.", error);
          return false;
        }
      }

      return true;
    },
    async jwt({ token, user, account }) {
      const extendedToken = token as ExtendedJwt;

      if (user?.id) {
        extendedToken.userId = String(user.id);
      }

      if (account?.provider) {
        extendedToken.provider = account.provider;
      }

      if (!extendedToken.sessionTokenId) {
        extendedToken.sessionTokenId = crypto.randomUUID();
      }

      const isSessionRefreshDue =
        typeof extendedToken.sessionExpiresAt !== "number" ||
        extendedToken.sessionExpiresAt - Date.now() < 60 * 60 * 1000;

      if (extendedToken.userId && extendedToken.sessionTokenId && (user || isSessionRefreshDue)) {
        const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
        extendedToken.sessionExpiresAt = expiresAt;

        await upsertAuthSession({
          userId: extendedToken.userId,
          sessionTokenHash: hashSessionToken(extendedToken.sessionTokenId),
          provider: extendedToken.provider ?? account?.provider ?? "credentials",
          expiresAt,
        });
      }

      return extendedToken;
    },
    async session({ session, token }) {
      const extendedToken = token as ExtendedJwt;
      if (session.user) {
        (session.user as typeof session.user & { id?: string }).id = extendedToken.userId;
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      const token = ("token" in message ? message.token : null) as ExtendedJwt | null;
      if (!token?.sessionTokenId) {
        return;
      }

      await revokeAuthSession(hashSessionToken(token.sessionTokenId));
    },
  },
};
