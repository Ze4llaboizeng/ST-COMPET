import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || actor.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = await req.json();
    const sql = db();
    switch (body.action) {
      case "project": {
        const id = String(body.id || "").trim().toUpperCase();
        const name = String(body.name || "").trim();
        const group = String(body.group || "ทั่วไป").trim();
        if (!/^[A-Z0-9_-]{1,20}$/.test(id) || !name || name.length > 120 || group.length > 80 || !group) throw new Error("ข้อมูลผลงานไม่ถูกต้อง");
        await sql`INSERT INTO projects (id, name, group_name) VALUES (${id}, ${name}, ${group})
          ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, group_name = EXCLUDED.group_name`;
        break;
      }
      case "deleteProject": {
        const id = String(body.id || "");
        await sql`DELETE FROM projects WHERE id = ${id}`;
        break;
      }
      case "addJudge": {
        const id = String(body.discordId || "").trim();
        if (!/^\d{16,22}$/.test(id)) throw new Error("Discord User ID ไม่ถูกต้อง");
        await sql`INSERT INTO users (discord_id, display_name, role) VALUES (${id}, ${"Judge " + id.slice(-4)}, 'judge')
          ON CONFLICT (discord_id) DO NOTHING`;
        break;
      }
      case "removeJudge": {
        const id = String(body.discordId || "");
        await sql`DELETE FROM users WHERE discord_id = ${id} AND role = 'judge'`;
        break;
      }
      case "lock": {
        if (typeof body.locked !== "boolean") throw new Error("สถานะไม่ถูกต้อง");
        await sql`UPDATE settings SET locked = ${body.locked} WHERE id = 1`;
        break;
      }
      default: throw new Error("ไม่รู้จักคำสั่ง");
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" }, { status: 400 });
  }
}