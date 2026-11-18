import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const runtime = "nodejs";

// Invoke daily from a scheduler with Authorization: Bearer <CRON_SECRET>.
// The app never sends raw score values to Discord.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const token = process.env.DISCORD_BOT_TOKEN;
  const channel = process.env.DISCORD_REMINDER_CHANNEL_ID;
  if (!token || !channel) return NextResponse.json({ error: "Set bot token and channel" }, { status: 503 });

  const sql = db();
  const state = await sql`SELECT locked FROM settings WHERE id = 1`;
  if (state[0]?.locked) return NextResponse.json({ ok: true, status: "locked" });
  const projects = await sql`SELECT id FROM projects`;
  if (!projects.length) return NextResponse.json({ ok: true, status: "no projects" });
  const pending = await sql`SELECT u.discord_id, COUNT(s.project_id)::int AS completed
    FROM users u LEFT JOIN scores s ON s.discord_id = u.discord_id
    WHERE u.role IN ('judge', 'admin')
    GROUP BY u.discord_id HAVING COUNT(s.project_id) < ${projects.length}`;
  if (!pending.length) return NextResponse.json({ ok: true, status: "everyone completed" });

  // Atomic claim prevents double-send when scheduler retries concurrently; if Discord fails, release the claim.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const claim = await sql`INSERT INTO reminder_runs (reminder_date) VALUES (${today}::date)
    ON CONFLICT DO NOTHING RETURNING reminder_date`;
  if (!claim.length) return NextResponse.json({ ok: true, status: "already sent" });
  const mentions = pending.map((row) => `<@${row.discord_id}> (${Number(row.completed)}/${projects.length})`).join(" ");
  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${channel}/messages`, {
      method: "POST",
      headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `🔔 แจ้งเตือนให้คะแนนประจำวันที่ ${today}\nยังให้คะแนนไม่ครบ: ${mentions}\nกรุณาเข้าสู่เว็บ ST-COMPET เพื่อให้คะแนนต่อ`,
        allowed_mentions: { parse: [], users: pending.map((r) => String(r.discord_id)) }
      })
    });
    if (!res.ok) throw new Error(`Discord API status ${res.status}`);
    return NextResponse.json({ ok: true, pending: pending.length });
  } catch (e) {
    await sql`DELETE FROM reminder_runs WHERE reminder_date = ${today}::date`;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Discord error" }, { status: 502 });
  }
}