import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getServerSession } from "next-auth";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";

export const authOptions: NextAuthOptions = {
  providers: [CredentialsProvider({
    name: "ชื่อผู้ใช้และรหัสผ่าน",
    credentials: {
      username: { label: "ชื่อผู้ใช้", type: "text" },
      password: { label: "รหัสผ่าน", type: "password" }
    },
    async authorize(credentials) {
      const username = String(credentials?.username || "").trim().toLowerCase();
      const password = String(credentials?.password || "");
      if (!/^[a-z0-9_-]{2,40}$/.test(username) || !password || password.length > 128) return null;
      const sql = db();
      const found = await sql`SELECT username, display_name, password_hash, locked_until FROM users WHERE username = ${username}`;
      if (!found.length) return null;
      const account = found[0];
      if (account.locked_until && new Date(String(account.locked_until)).getTime() > Date.now()) return null;
      if (!verifyPassword(password, String(account.password_hash))) {
        await sql`UPDATE users SET failed_attempts = failed_attempts + 1,
          locked_until = CASE WHEN failed_attempts + 1 >= 8 THEN now() + INTERVAL '15 minutes' ELSE NULL END
          WHERE username = ${username}`;
        return null;
      }
      await sql`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE username = ${username}`;
      return { id: String(account.username), name: String(account.display_name) };
    }
  })],
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.username = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user) (session.user as typeof session.user & { username: string }).username =
        String(token.username || token.sub || "");
      return session;
    }
  },
  pages: { signIn: "/", error: "/" }
};

export async function getActor() {
  const session = await getServerSession(authOptions);
  const username = (session?.user as (typeof session.user & { username?: string }) | undefined)?.username;
  if (!username) return null;
  const rows = await db()`SELECT username, display_name, role FROM users WHERE username = ${username}`;
  if (!rows.length) return null;
  return { username, displayName: String(rows[0].display_name), role: String(rows[0].role) as "admin" | "judge" };
}
