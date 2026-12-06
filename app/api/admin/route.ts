import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { deleteProjectsSafely } from "@/lib/project-deletion";
import { parseProjectUrl } from "@/lib/project-url";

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
        if (!/^[A-Z0-9_-]{1,20}$/.test(id) || !name || name.length > 120) throw new Error("ข้อมูลผลงานไม่ถูกต้อง");
        const linkError = "ลิงก์ผลงานต้องเป็น URL ที่ขึ้นต้นด้วย http:// หรือ https:// และไม่มีชื่อผู้ใช้หรือรหัสผ่าน";
        if (body.url !== undefined && typeof body.url !== "string") throw new Error(linkError);
        const value = (body.url ?? "").trim();
        const projectUrl = parseProjectUrl(value);
        if (value && !projectUrl) throw new Error(linkError);
        sql.prepare(`INSERT INTO projects (id, name, project_url) VALUES (?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET name = excluded.name,
          project_url = CASE WHEN ? THEN excluded.project_url ELSE projects.project_url END`)
          .run(id, name, projectUrl, Number(body.url !== undefined));
        break;
      }
      case "setDisqualified": {
        if (typeof body.id !== "string" || typeof body.disqualified !== "boolean") throw new Error("ข้อมูลสถานะผลงานไม่ถูกต้อง");
        const result = sql.prepare("UPDATE projects SET disqualified = ? WHERE id = ?").run(Number(body.disqualified), body.id);
        if (!result.changes) throw new Error("ไม่พบผลงาน");
        break;
      }
      case "deleteProject": {
        deleteProjectsSafely(sql, [body.id]);
        break;
      }
      case "deleteProjects": {
        deleteProjectsSafely(sql, body.ids);
        break;
      }
      case "addJudge": {
        const username = String(body.username || "").trim().toLowerCase();
        const displayName = String(body.displayName || "").trim();
        const password = String(body.password || "");
        if (!/^[a-z0-9_-]{2,40}$/.test(username) || !displayName || displayName.length > 80 ||
          password.length < 12 || password.length > 128) throw new Error("ระบุชื่อผู้ใช้และรหัสผ่านอย่างน้อย 12 ตัวอักษร");
        const passwordHash = hashPassword(password);
        sql.prepare(`INSERT INTO users (username, display_name, password_hash, role)
          VALUES (?, ?, ?, 'judge')
          ON CONFLICT (username) DO UPDATE SET display_name = excluded.display_name,
          password_hash = excluded.password_hash, failed_attempts = 0, locked_until = NULL
          WHERE users.role = 'judge' OR users.username = ?`)
          .run(username, displayName, passwordHash, actor.username);
        break;
      }
      case "removeJudge": {
        const username = String(body.username || "");
        sql.prepare("DELETE FROM users WHERE username = ? AND role = 'judge'").run(username);
        break;
      }
      case "lock": {
        if (typeof body.locked !== "boolean") throw new Error("สถานะไม่ถูกต้อง");
        const closesAt = body.closesAt ?? null;
        if (closesAt !== null && (body.locked || !Number.isSafeInteger(closesAt) ||
          closesAt <= Date.now() || closesAt > 253402300799999)) {
          throw new Error("กรุณาเลือกเวลาปิดรับคะแนนในอนาคต");
        }
        sql.prepare("UPDATE settings SET locked = ?, closes_at = ? WHERE id = 1").run(body.locked ? 1 : 0, closesAt);
        break;
      }
      default: throw new Error("ไม่รู้จักคำสั่ง");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "เกิดข้อผิดพลาด" }, { status: 400 });
  }
}
