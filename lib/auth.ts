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
      const row = sql.prepare("SELECT username, display_name, password_hash, locked_until FROM users WHERE username = ?").get(username);
      if (!row) return null;
      if (row.locked_until && Number(row.locked_until) > Date.now()) return null;
      if (!verifyPassword(password, String(row.password_hash))) {
        const lockExpiresAt = Date.now() + 15 * 60 * 1000;
        sql.prepare(`UPDATE users SET failed_attempts = failed_attempts + 1,
          locked_until = CASE WHEN failed_attempts + 1 >= 8 THEN ? ELSE NULL END
          WHERE username = ?`).run(lockExpiresAt, username);
        return null;
      }
      sql.prepare("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE username = ?").run(username);
      return { id: String(row.username), name: String(row.display_name) };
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
  const username = (session?.user as { username?: string } | undefined)?.username;
  if (!username) return null;
  const actor = db().prepare("SELECT username, display_name, role FROM users WHERE username = ?").get(username);
  if (!actor) return null;
  return { username, displayName: String(actor.display_name), role: String(actor.role) as "admin" | "judge" };
}
