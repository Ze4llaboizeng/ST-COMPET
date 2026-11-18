import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";

const tmp = mkdtempSync(join(tmpdir(), "st-compet-test-"));
const db = new DatabaseSync(join(tmp, "test.sqlite"));
try {
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8"));
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM projects").get().count, 11);
  db.prepare("INSERT INTO users(username, display_name, password_hash, role) VALUES(?, ?, ?, ?)").run("zeallll", "Zeallll", "hash", "admin");
  db.prepare("INSERT INTO scores(username, project_id, category_1, category_2, category_3, reason) VALUES(?, ?, ?, ?, ?, ?)")
    .run("zeallll", "A01", 55, 50, 60, "ข้อเสนอแนะ");
  db.prepare("INSERT INTO score_history(username, project_id, category_1, category_2, category_3, reason) VALUES(?, ?, ?, ?, ?, ?)")
    .run("zeallll", "A01", 55, 50, 60, "ข้อเสนอแนะ");
  db.prepare("UPDATE scores SET category_1 = ?, reason = ? WHERE username = ? AND project_id = ?")
    .run(56, "", "zeallll", "A01");
  assert.equal(db.prepare("SELECT category_1 FROM scores WHERE username = ?").get("zeallll").category_1, 56);
  assert.equal(db.prepare("SELECT reason FROM scores WHERE username = ?").get("zeallll").reason, "");
  assert.equal(db.prepare("SELECT reason FROM score_history WHERE username = ?").get("zeallll").reason, "ข้อเสนอแนะ");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM scores").get().count, 1);
  console.log("SQLite smoke test passed: projects, score updates, optional reason and history");
} finally {
  db.close();
  rmSync(tmp, { recursive: true, force: true });
}
