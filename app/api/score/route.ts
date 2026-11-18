import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const projectId = String(body.projectId || "");
    const values = [body.category1, body.category2, body.category3];
    if (values.some(v => !Number.isInteger(v) || v < 0 || v > 60)) {
      return NextResponse.json({ error: "คะแนนแต่ละหัวข้อต้องเป็นจำนวนเต็ม 0–60" }, { status: 400 });
    }
    const [a, b, c] = values as number[];
    const rawReason = body.reason ?? "";
    if (typeof rawReason !== "string" || rawReason.length > 1000) {
      return NextResponse.json({ error: "เหตุผลต้องยาวไม่เกิน 1,000 ตัวอักษร" }, { status: 400 });
    }
    const reason = rawReason.trim();
    const sql = db();
    sql.exec("BEGIN IMMEDIATE");
    try {
      const settings = sql.prepare("SELECT locked FROM settings WHERE id = 1").get();
      if (settings?.locked) throw new Error("LOCKED");
      if (!sql.prepare("SELECT id FROM projects WHERE id = ?").get(projectId)) throw new Error("PROJECT_NOT_FOUND");
      sql.prepare(`INSERT INTO scores (username, project_id, category_1, category_2, category_3, reason)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (username, project_id) DO UPDATE SET
        category_1 = excluded.category_1, category_2 = excluded.category_2,
        category_3 = excluded.category_3, reason = excluded.reason,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
        .run(actor.username, projectId, a, b, c, reason);
      sql.prepare(`INSERT INTO score_history (username, project_id, category_1, category_2, category_3, reason)
        VALUES (?, ?, ?, ?, ?, ?)`).run(actor.username, projectId, a, b, c, reason);
      sql.exec("COMMIT");
    } catch (error) {
      sql.exec("ROLLBACK");
      throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    return NextResponse.json(
      { error: reason === "LOCKED" ? "ปิดรับคะแนนแล้ว" : reason === "PROJECT_NOT_FOUND" ? "ไม่พบผลงาน" : "บันทึกไม่สำเร็จ" },
      { status: reason === "LOCKED" ? 423 : 400 }
    );
  }
}
