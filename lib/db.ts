import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync, chmodSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { parseProjectUrl } from "./project-url";

let client: DatabaseSync | undefined;

// SQLite is an on-disk file. Only run one ST-COMPET server process against it.
export function db(): DatabaseSync {
  if (!client) {
    const configured = process.env.SQLITE_PATH || "./data/st-compet.sqlite";
    const path = isAbsolute(configured) ? configured : resolve(process.cwd(), configured);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const connection = new DatabaseSync(path, { timeout: 5000 });
    connection.exec("PRAGMA foreign_keys = ON;");
    connection.exec("PRAGMA journal_mode = WAL;");
    connection.exec("PRAGMA busy_timeout = 5000;");
    const schema = readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8");
    connection.exec(schema);
    // CREATE TABLE IF NOT EXISTS leaves existing tables unchanged.
    connection.exec("BEGIN IMMEDIATE");
    try {
      for (const table of ["scores", "score_history"]) {
        const existing = connection.prepare(`PRAGMA table_info(${table})`).all();
        if (!existing.some(col => col.name === "sub_scores")) {
          connection.exec(`ALTER TABLE ${table} ADD COLUMN sub_scores TEXT`);
        }
      }
      const projectColumns = connection.prepare("PRAGMA table_info(projects)").all();
      if (!projectColumns.some(col => col.name === "disqualified")) {
        connection.exec("ALTER TABLE projects ADD COLUMN disqualified INTEGER NOT NULL DEFAULT 0 CHECK (disqualified IN (0, 1))");
      }
      if (!projectColumns.some(col => col.name === "project_url")) {
        connection.exec("ALTER TABLE projects ADD COLUMN project_url TEXT");
        const legacyProjects = connection.prepare("SELECT id, group_name FROM projects").all() as { id: string; group_name: string }[];
        const updateProject = connection.prepare("UPDATE projects SET project_url = ? WHERE id = ?");
        for (const project of legacyProjects) {
          const url = parseProjectUrl(project.group_name);
          if (url) updateProject.run(url, project.id);
        }
      }
      if (!connection.prepare("PRAGMA table_info(settings)").all().some(col => col.name === "closes_at")) {
        connection.exec("ALTER TABLE settings ADD COLUMN closes_at INTEGER");
      }
      connection.exec("COMMIT");
    } catch (error) {
      connection.exec("ROLLBACK");
      throw error;
    }
    try { chmodSync(path, 0o600); } catch { /* FS may not support POSIX permissions */ }
    client = connection;
  }
  return client;
}

export type Project = { id: string; name: string; project_url: string | null; has_scoring_data: number; disqualified: number };
export type ScoreDraft = { project_id: string; sub_scores: string; reason: string };
export type OwnScore = { project_id: string; category_1: number; category_2: number; category_3: number; reason: string; sub_scores: string | null };
export type Summary = { project_id: string; category_1: number | null; category_2: number | null; category_3: number | null; judge_count: number };
export type ReasonSummary = { project_id: string; reasons: string[] };
export type JudgeProgress = { username: string; display_name: string; role: "admin" | "judge"; completed: number; today_count: number; last_today_at: string | null };
