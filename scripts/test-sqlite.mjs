import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { RUBRIC, isValidSubScores, calculateCategoryTotals } from "../lib/rubric.ts";

const tmp = mkdtempSync(join(tmpdir(), "st-compet-test-"));
const db = new DatabaseSync(join(tmp, "test.sqlite"));
try {
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8"));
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
  console.log("SQLite rubric test passed: 18 criteria, 10-point limits, 180 totals, legacy compatibility and history");
} finally {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
}
