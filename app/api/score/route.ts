import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const actor = await getActor();
    if (!actor || !["judge", "admin"].includes(actor.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const body = await req.json();
    const projectId = String(body.projectId || "");
    const values = [body.category1, body.category2, body.category3];
    if (values.some((v) => !Number.isInteger(v) || v < 0 || v > 60)) {
      return NextResponse.json({ error: "คะแนนแต่ละหัวข้อต้องเป็นจำนวนเต็ม 0–60" }, { status: 400 });
    }
    const [a, b, c] = values as number[];
    const reason = body.reason === undefined ? '' : body.reason;
    if (typeof reason !== 'string' || reason.length > 1000) return NextResponse.json({ error: 'เหตุผลต้องยาวไม่เกิน 1,000 ตัวอักษร' }, { status: 400 });
    const cleanedReason = reason.trim();
    const sql = db();
    await sql.begin(async (tx) => {
      const settings = await tx`SELECT locked FROM settings WHERE id = 1 FOR UPDATE`;
      if (settings[0]?.locked) throw new Error("LOCKED");
      const projects = await tx`SELECT id FROM projects WHERE id = ${projectId}`;
      if (!projects.length) throw new Error("PROJECT_NOT_FOUND");
      await tx`INSERT INTO scores (username, project_id, category_1, category_2, category_3, reason)
        VALUES (${actor.username}, ${projectId}, ${a}, ${b}, ${c}, ${cleanedReason})
        ON CONFLICT (username, project_id) DO UPDATE SET
          category_1 = EXCLUDED.category_1, category_2 = EXCLUDED.category_2,
          category_3 = EXCLUDED.category_3, reason = EXCLUDED.reason, updated_at = now()`;
      await tx`INSERT INTO score_history (username, project_id, category_1, category_2, category_3, reason)
        VALUES (${actor.username}, ${projectId}, ${a}, ${b}, ${c}, ${cleanedReason})`;
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: reason === "LOCKED" ? "ปิดรับคะแนนแล้ว" : reason === "PROJECT_NOT_FOUND" ? "ไม่พบผลงาน" : "บันทึกไม่สำเร็จ" }, { status: reason === "LOCKED" ? 423 : 400 });
  }
}