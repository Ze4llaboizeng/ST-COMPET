import type { DatabaseSync } from "node:sqlite";

export function readScoringWindow(sql: DatabaseSync, serverNow = Date.now()) {
  const row = sql.prepare("SELECT locked, closes_at FROM settings WHERE id = 1").get();
  if (!row) throw new Error("ไม่พบการตั้งค่าการลงคะแนน");
  const closesAt = row.closes_at === null ? null : Number(row.closes_at);
  return { locked: Boolean(row.locked) || (closesAt !== null && closesAt <= serverNow), closesAt, serverNow };
}

export type ScoringWindow = ReturnType<typeof readScoringWindow>;
