import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { RUBRIC, isValidSubScores, isValidDraftSubScores, calculateCategoryTotals, MAX_PANEL_TOTAL } from "../lib/rubric.ts";
import { deleteProjectsSafely } from "../lib/project-deletion.ts";
import { readScoringWindow } from "../lib/scoring-window.ts";

const tmp = mkdtempSync(join(tmpdir(), "st-compet-test-"));
const db = new DatabaseSync(join(tmp, "test.sqlite"));
try {
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8"));
  assert.equal(readScoringWindow(db).locked, false);
  db.prepare("UPDATE settings SET closes_at=1000 WHERE id=1").run();
  assert.equal(readScoringWindow(db, 999).locked, false);
  assert.equal(readScoringWindow(db, 1000).locked, true);
  assert.equal(readScoringWindow(db, 1001).locked, true);
  db.prepare("UPDATE settings SET locked=1 WHERE id=1").run();
  assert.equal(readScoringWindow(db, 999).locked, true);
  db.prepare("UPDATE settings SET locked=0, closes_at=NULL WHERE id=1").run();
  assert.equal(readScoringWindow(db).locked, false);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM projects").get().count, 11);
  assert.equal(RUBRIC.length, 3);
  assert.deepEqual(RUBRIC.map(group => group.criteria.length), [6, 6, 6]);

  const subScores = Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => 10));
  assert.equal(isValidSubScores(subScores), true);
  assert.deepEqual(calculateCategoryTotals(subScores), [60, 60, 60]);
  assert.equal(calculateCategoryTotals(subScores).reduce((a, b) => a + b, 0), 180);
  for (const invalid of [
    [[1]], // missing fields
    Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => 11)),
    Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => -1)),
    Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => 1.5)),
    Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => "10")),
    Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => null))
  ]) {
    assert.equal(isValidSubScores(invalid), false);
  }

  db.prepare("INSERT INTO users(username, display_name, password_hash, role) VALUES(?, ?, ?, ?)").run("zeallll", "Zeallll", "hash", "admin");
  // Existing 3-category scores are retained without invented subcriteria.
  db.prepare("INSERT INTO scores(username, project_id, category_1, category_2, category_3, reason) VALUES(?, ?, ?, ?, ?, ?)")
    .run("zeallll", "A01", 55, 50, 60, "เหตุผลเก่า");
  assert.equal(db.prepare("SELECT sub_scores FROM scores WHERE username = ?").get("zeallll").sub_scores, null);

  const encoded = JSON.stringify(subScores);
  db.prepare("UPDATE scores SET category_1=?, category_2=?, category_3=?, sub_scores=?, reason=? WHERE username=? AND project_id=?")
    .run(60, 60, 60, encoded, "", "zeallll", "A01");
  db.prepare("INSERT INTO score_history(username, project_id, category_1, category_2, category_3, reason, sub_scores) VALUES(?, ?, ?, ?, ?, ?, ?)")
    .run("zeallll", "A01", 60, 60, 60, "", encoded);
  assert.deepEqual(JSON.parse(db.prepare("SELECT sub_scores FROM scores WHERE username = ?").get("zeallll").sub_scores), subScores);
  assert.equal(db.prepare("SELECT reason FROM scores WHERE username = ?").get("zeallll").reason, "");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM score_history").get().count, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM scores WHERE sub_scores IS NOT NULL").get().count, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM projects").get().count, 11);
  // Drafts may be incomplete. Persisting them never updates published scores or history.
  const partial = Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => ""));
  partial[0][0] = "8";
  partial[1][3] = "0";
  assert.equal(isValidDraftSubScores(partial), true);
  assert.equal(isValidDraftSubScores(partial.map(group => group.map(v => v || "11"))), false);
  assert.equal(isValidDraftSubScores(partial.map(group => group.map(v => v || "-1"))), false);
  assert.equal(isValidDraftSubScores(partial.map(group => group.map(v => v || "1.5"))), false);
  const before = db.prepare("SELECT category_1, category_2, category_3, reason, sub_scores FROM scores WHERE username = 'zeallll' AND project_id = 'A01'").get();
  const historyBefore = db.prepare("SELECT COUNT(*) AS n FROM score_history").get().n;
  db.prepare("INSERT INTO score_drafts(username, project_id, sub_scores, reason) VALUES (?, ?, ?, ?)")
    .run("zeallll", "A01", JSON.stringify(partial), "บันทึกร่างก่อน");
  db.prepare("UPDATE score_drafts SET sub_scores = ?, reason = ? WHERE username = ? AND project_id = ?")
    .run(JSON.stringify(partial), "แก้ร่าง", "zeallll", "A01");
  assert.deepEqual(db.prepare("SELECT category_1, category_2, category_3, reason, sub_scores FROM scores WHERE username = 'zeallll' AND project_id = 'A01'").get(), before);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM score_history").get().n, historyBefore);

  // Five judges × 180 = 900. SUM uses saved score rows, never draft values.
  for (const username of ["valtia", "gaiglom", "popko", "judge"]) {
    db.prepare("INSERT INTO users(username, display_name, password_hash, role) VALUES (?, ?, ?, ?)").run(username, username, "hash", "judge");
    db.prepare("INSERT INTO scores(username, project_id, category_1, category_2, category_3, reason, sub_scores) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(username, "A01", 60, 60, 60, "", JSON.stringify(subScores));
  }
  const report = db.prepare(`SELECT project_id, SUM(category_1) AS c1, SUM(category_2) AS c2,
    SUM(category_3) AS c3, COUNT(*) AS judges FROM scores GROUP BY project_id`).get();
  assert.deepEqual([report.c1, report.c2, report.c3], [300, 300, 300]);
  assert.equal(report.c1 + report.c2 + report.c3, MAX_PANEL_TOTAL);
  assert.equal(report.judges, 5);
  assert.deepEqual(db.prepare("SELECT category_1, category_2, category_3, reason, sub_scores FROM scores WHERE username = 'zeallll' AND project_id = 'A01'").get(), before);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM score_history").get().n, historyBefore);
  db.prepare("DELETE FROM score_drafts WHERE username = ? AND project_id = ?").run("zeallll", "A01");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM score_drafts").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scores").get().n, 5);
  // Disqualification is reversible and never deletes scores or history.
  db.prepare("UPDATE projects SET disqualified = 1 WHERE id = 'A01'").run();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scores WHERE project_id IN (SELECT id FROM projects WHERE disqualified = 0)").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scores WHERE project_id = 'A01'").get().n, 5);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM score_history").get().n, historyBefore);
  db.prepare("UPDATE projects SET disqualified = 0 WHERE id = 'A01'").run();
  assert.equal(db.prepare("SELECT SUM(category_1 + category_2 + category_3) AS n FROM scores WHERE project_id IN (SELECT id FROM projects WHERE disqualified = 0)").get().n, MAX_PANEL_TOTAL);
  // Bulk deletion must be all-or-nothing and preserve scores, history and drafts.
  assert.throws(() => deleteProjectsSafely(db, []), /กรุณาเลือก/);
  assert.throws(() => deleteProjectsSafely(db, ["A02", "A02"]), /กรุณาเลือก/);
  assert.throws(() => deleteProjectsSafely(db, ["A02", "A01"]), /คะแนน/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE id = 'A02'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scores WHERE project_id = 'A01'").get().n, 5);

  // Draft-only project is protected.
  db.prepare("INSERT INTO score_drafts(username, project_id, sub_scores, reason) VALUES (?, ?, ?, ?)")
    .run("zeallll", "A03", JSON.stringify(partial), "ยังไม่เสร็จ");
  assert.throws(() => deleteProjectsSafely(db, ["A03"]), /ฉบับร่าง/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM score_drafts WHERE project_id = 'A03'").get().n, 1);

  // A project with only historical scores is also protected.
  db.prepare("INSERT INTO score_history(username, project_id, category_1, category_2, category_3, reason) VALUES (?, ?, ?, ?, ?, ?)")
    .run("zeallll", "A04", 12, 23, 34, "เก็บประวัติไว้");
  assert.throws(() => deleteProjectsSafely(db, ["A04"]), /ประวัติ/);

  assert.throws(() => deleteProjectsSafely(db, ["A02", "MISSING"]), /ไม่พบผลงาน/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE id = 'A02'").get().n, 1);

  assert.equal(deleteProjectsSafely(db, ["A02", "A05"]), 2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE id IN ('A02','A05')").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE id IN ('A01','A03','A04')").get().n, 3);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scores").get().n, 5);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM score_history").get().n, historyBefore + 1);
  console.log("SQLite smoke test passed: 900 panel totals, isolated drafts, and safe atomic bulk deletion");
} finally {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
}
