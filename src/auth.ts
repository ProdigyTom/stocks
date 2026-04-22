import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "@/lib/db";
import { authConfig } from "./auth.config";

const testProvider =
  process.env.NODE_ENV !== "production"
    ? [
        Credentials({
          id: "test-credentials",
          credentials: { email: { type: "text" }, name: { type: "text" }, id: { type: "text" } },
          authorize: async (credentials) => {
            if (!credentials?.email) return null;
            return {
              id: credentials.id as string,
              email: credentials.email as string,
              name: (credentials.name as string) ?? "Test User",
            };
          },
        }),
      ]
    : [];

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(db as any),
  providers: [Google, ...testProvider],
  session: { strategy: "jwt" },
  callbacks: {
    ...authConfig.callbacks,
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
