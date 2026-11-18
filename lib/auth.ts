import type { NextAuthOptions } from "next-auth";
import DiscordProvider from "next-auth/providers/discord";
import { getServerSession } from "next-auth";
import { db } from "@/lib/db";

export const authOptions: NextAuthOptions = {
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID || "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET || "",
      authorization: { params: { scope: "identify" } }
    })
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async signIn({ user }) {
      const id = user.id;
      if (!/^\d{16,22}$/.test(id)) return false;
      const admins = (process.env.ADMIN_DISCORD_IDS || "").split(",").map(x => x.trim());
      const sql = db();
      if (admins.includes(id)) {
        await sql`INSERT INTO users (discord_id, display_name, role)
          VALUES (${id}, ${user.name || "Admin"}, 'admin')
          ON CONFLICT (discord_id) DO UPDATE SET display_name = EXCLUDED.display_name, role = 'admin'`;
        return true;
      }
      const found = await sql`SELECT discord_id FROM users WHERE discord_id = ${id}`;
      if (!found.length) return false;
      await sql`UPDATE users SET display_name = ${user.name || "Judge"} WHERE discord_id = ${id}`;
      return true;
    },
    async jwt({ token, user }) {
      if (user?.id) token.discordId = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user) (session.user as typeof session.user & { discordId: string }).discordId =
        String(token.discordId || token.sub || "");
      return session;
    }
  },
  pages: { error: "/" }
};

export async function getActor() {
  const session = await getServerSession(authOptions);
  const discordId = (session?.user as (typeof session.user & {discordId?: string}) | undefined)?.discordId;
  if (!discordId) return null;
  const admins = (process.env.ADMIN_DISCORD_IDS || "").split(",").map(x => x.trim());
  const sql = db();
  if (admins.includes(discordId)) {
    await sql`INSERT INTO users (discord_id, display_name, role)
      VALUES (${discordId}, ${session?.user?.name || "Admin"}, 'admin')
      ON CONFLICT (discord_id) DO UPDATE SET role = 'admin'`;
  }
  const rows = await sql`SELECT discord_id, display_name, role FROM users WHERE discord_id = ${discordId}`;
  if (!rows.length) return null;
  return { discordId, displayName: String(rows[0].display_name), role: String(rows[0].role) as "admin" | "judge", image: session?.user?.image || null };
}
