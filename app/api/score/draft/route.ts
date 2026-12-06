import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { readScoringWindow } from "@/lib/scoring-window";
import { isValidDraftSubScores } from "@/lib/rubric";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const { projectId, subScores, reason } = body as Record<string, unknown>;
  if (typeof projectId !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(projectId)) {
    return NextResponse.json({ error: "รหัสผลงานไม่ถูกต้อง" }, { status: 400 });
  }
  if (!isValidDraftSubScores(subScores)) {
    return NextResponse.json({ error: "คะแนนฉบับร่างต้องเว้นว่างหรือเป็นจำนวนเต็ม 0–10 เท่านั้น" }, { status: 400 });
  }
  if (typeof reason !== "string" || reason.length > 1000) {
    return NextResponse.json({ error: "เหตุผลต้องยาวไม่เกิน 1,000 ตัวอักษร" }, { status: 400 });
  }

  const sql = db();
  try {
    sql.exec("BEGIN IMMEDIATE");
    try {
      if (readScoringWindow(sql).locked) throw new Error("LOCKED");
      const project = sql.prepare("SELECT disqualified FROM projects WHERE id = ?").get(projectId);
      if (!project) throw new Error("NOT_FOUND");
      if (project.disqualified) throw new Error("DISQUALIFIED");
      // This intentionally writes only score_drafts, never scores or score_history.
      sql.prepare(`INSERT INTO score_drafts (username, project_id, sub_scores, reason)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (username, project_id) DO UPDATE SET
        sub_scores = excluded.sub_scores, reason = excluded.reason,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
        .run(actor.username, projectId, JSON.stringify(subScores), reason);
      sql.exec("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (error) {
      sql.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json(
      { error: message === "LOCKED" ? "ปิดรับคะแนนแล้ว" : message === "DISQUALIFIED" ? "ผลงานไม่ผ่านเงื่อนไข" : message === "NOT_FOUND" ? "ไม่พบผลงาน" : "ไม่สามารถบันทึกฉบับร่างได้" },
      { status: message === "LOCKED" ? 423 : message === "DISQUALIFIED" ? 403 : message === "NOT_FOUND" ? 404 : 500 }
    );
  }
}
