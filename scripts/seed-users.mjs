import { readFileSync, mkdirSync, chmodSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync } from "node:crypto";

const filename = process.argv[2] || "ST-COMPET-credentials.json";
const raw = JSON.parse(readFileSync(filename, "utf8"));
const accounts = raw.users;
if (!Array.isArray(accounts) || !accounts.length) throw new Error("Expected { users: [...] }");

const dbPath = process.env.SQLITE_PATH || "./data/st-compet.sqlite";
const file = isAbsolute(dbPath) ? dbPath : resolve(process.cwd(), dbPath);
mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
const sql = new DatabaseSync(file, { timeout: 5000 });
try {
  sql.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  sql.exec(readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8"));
  sql.exec("BEGIN IMMEDIATE");
  try {
    const insert = sql.prepare(`INSERT INTO users (username, display_name, password_hash, role)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (username) DO UPDATE SET
        display_name = excluded.display_name,
        password_hash = excluded.password_hash,
        role = excluded.role,
        failed_attempts = 0, locked_until = NULL`);
    for (const account of accounts) {
      const username = String(account.username || "").trim().toLowerCase();
      if (username === "admin") {
        console.log("Skipping obsolete admin account; Zeallll is admin now");
        continue;
      }
      const displayName = String(account.display_name || account.displayName || "").trim();
      const password = String(account.password || "");
      if (!/^[a-z0-9_-]{2,40}$/.test(username) || !displayName ||
          password.length < 12 || password.length > 128) {
        throw new Error("Invalid user or password for account: " + username);
      }
      const role = username === "zeallll" ? "admin" : "judge";
      const salt = randomBytes(16).toString("hex");
      const hash = "scrypt:" + salt + ":" + scryptSync(password, salt, 64).toString("hex");
      insert.run(username, displayName, hash, role);
      console.log("Account ready:", displayName, "[" + role + "]");
    }
    sql.prepare("DELETE FROM users WHERE username = 'admin' AND role = 'admin'").run();
    sql.exec("COMMIT");
  } catch (error) {
    sql.exec("ROLLBACK");
    throw error;
  }
  try { chmodSync(file, 0o600); } catch { /* Not all filesystems support chmod */ }
  console.log("SQLite database:", file);
  console.log("IMPORTANT: Keep credentials private; seeding again resets passwords.");
} finally {
  sql.close();
}
