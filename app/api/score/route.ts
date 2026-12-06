import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { readScoringWindow } from "@/lib/scoring-window";
import { calculateCategoryTotals, isValidSubScores } from "@/lib/rubric";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!await getActor()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(readScoringWindow(db()), { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const projectId = String(body.projectId || "");
    if (!isValidSubScores(body.subScores)) {
      return NextResponse.json({ error: "ต้องกรอกคะแนนย่อยครบทั้ง 18 ข้อ โดยแต่ละข้อเป็นจำนวนเต็ม 0–10" }, { status: 400 });
    }
    const [a, b, c] = calculateCategoryTotals(body.subScores);
    const subScoresJson = JSON.stringify(body.subScores);
    const rawReason = body.reason ?? "";
    if (typeof rawReason !== "string" || rawReason.length > 1000) {
      return NextResponse.json({ error: "เหตุผลต้องยาวไม่เกิน 1,000 ตัวอักษร" }, { status: 400 });
    }
    const reason = rawReason.trim();
    const sql = db();
    sql.exec("BEGIN IMMEDIATE");
    try {
      if (readScoringWindow(sql).locked) throw new Error("LOCKED");
      const project = sql.prepare("SELECT disqualified FROM projects WHERE id = ?").get(projectId);
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      if (project.disqualified) throw new Error("DISQUALIFIED");
      sql.prepare(`INSERT INTO scores (username, project_id, category_1, category_2, category_3, reason, sub_scores)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (username, project_id) DO UPDATE SET
        category_1 = excluded.category_1, category_2 = excluded.category_2,
        category_3 = excluded.category_3, reason = excluded.reason,
        sub_scores = excluded.sub_scores,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
        .run(actor.username, projectId, a, b, c, reason, subScoresJson);
      sql.prepare(`INSERT INTO score_history
        (username, project_id, category_1, category_2, category_3, reason, sub_scores)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(actor.username, projectId, a, b, c, reason, subScoresJson);
      // Once fully submitted, the separate draft is no longer needed.
      sql.prepare("DELETE FROM score_drafts WHERE username = ? AND project_id = ?").run(actor.username, projectId);
      sql.exec("COMMIT");
    } catch (error) {
      sql.exec("ROLLBACK");
      throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    return NextResponse.json(
      { error: reason === "LOCKED" ? "ปิดรับคะแนนแล้ว" : reason === "DISQUALIFIED" ? "ผลงานไม่ผ่านเงื่อนไข" : reason === "PROJECT_NOT_FOUND" ? "ไม่พบผลงาน" : "บันทึกไม่สำเร็จ" },
      { status: reason === "LOCKED" ? 423 : reason === "DISQUALIFIED" ? 403 : 400 }
    );
  }
}
