import type { DatabaseSync } from "node:sqlite";

/** Delete only projects with no current scores, no historical scores, and no drafts.
 * All IDs are checked and deleted inside one transaction. Any failure rolls back all.
 */
export function deleteProjectsSafely(sql: DatabaseSync, ids: unknown): number {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 ||
      ids.some((id: unknown) => typeof id !== "string" || !/^[A-Z0-9_-]{1,20}$/.test(id)) ||
      new Set(ids).size !== ids.length) {
    throw new Error("กรุณาเลือกผลงานที่ถูกต้องอย่างน้อย 1 รายการ (ไม่เกิน 500 รายการ)");
  }

  sql.exec("BEGIN IMMEDIATE");
  try {
    const getProject = sql.prepare("SELECT id FROM projects WHERE id = ?");
    const hasScore = sql.prepare("SELECT 1 FROM scores WHERE project_id = ? LIMIT 1");
    const hasHistory = sql.prepare("SELECT 1 FROM score_history WHERE project_id = ? LIMIT 1");
    const hasDraft = sql.prepare("SELECT 1 FROM score_drafts WHERE project_id = ? LIMIT 1");
    const del = sql.prepare("DELETE FROM projects WHERE id = ?");
    for (const id of ids as string[]) {
      if (!getProject.get(id)) throw new Error(`ไม่พบผลงาน ${id} กรุณารีเฟรชหน้าแล้วเลือกใหม่`);
      if (hasScore.get(id) || hasHistory.get(id) || hasDraft.get(id)) {
        throw new Error(`ลบ ${id} ไม่ได้ เพราะมีคะแนน ประวัติการให้คะแนน หรือฉบับร่างอยู่ ระบบจะเก็บข้อมูลเหล่านี้ไว้เพื่อความปลอดภัย`);
      }
    }
    for (const id of ids as string[]) {
      if (del.run(id).changes !== 1) throw new Error(`ไม่สามารถลบผลงาน ${id} ได้`);
    }
    sql.exec("COMMIT");
    return ids.length;
  } catch (error) {
    sql.exec("ROLLBACK");
    throw error;
  }
}
