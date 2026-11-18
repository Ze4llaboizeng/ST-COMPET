import { readFile } from "node:fs/promises";
import { randomBytes, scryptSync } from "node:crypto";
import postgres from "postgres";

const filename = process.argv[2] || "ST-COMPET-credentials.json";
if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL. Set it in .env.local");
const raw = JSON.parse(await readFile(filename, "utf8"));
const accounts = raw.users;
if (!Array.isArray(accounts) || !accounts.length) throw new Error("Expected { users: [...] }");
const sql = postgres(process.env.DATABASE_URL, {
  ssl: process.env.DATABASE_SSL === "false" ? false : "require"
});
try {
  for (const account of accounts) {
    const username = String(account.username || "").trim().toLowerCase();
    const displayName = String(account.display_name || "").trim();
    const password = String(account.password || "");
    const role = account.role;
    if (!/^[a-z0-9_-]{2,40}$/.test(username) || !displayName ||
        password.length < 12 || password.length > 128 || !["admin", "judge"].includes(role)) {
      throw new Error("Invalid account record for: " + username);
    }
    const salt = randomBytes(16).toString("hex");
    const hash = "scrypt:" + salt + ":" + scryptSync(password, salt, 64).toString("hex");
    await sql`INSERT INTO users (username, display_name, password_hash, role)
      VALUES (${username}, ${displayName}, ${hash}, ${role})
      ON CONFLICT (username) DO UPDATE SET display_name = EXCLUDED.display_name,
      password_hash = EXCLUDED.password_hash, role = EXCLUDED.role,
      failed_attempts = 0, locked_until = NULL`;
    console.log("Account created/updated:", displayName, "[" + role + "]");
  }
  const legacy = await sql`DELETE FROM users WHERE username = 'admin' AND role = 'admin' RETURNING username`;
  if (legacy.length) console.log("Removed obsolete separate admin account");
  console.log("Finished. Delete the local credentials file from the app server after distributing passwords.");
} finally { await sql.end(); }
