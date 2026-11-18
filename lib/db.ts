import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;
export function db() {
  if (!client) {
    if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
    client = postgres(process.env.DATABASE_URL, {
      ssl: process.env.DATABASE_SSL === "false" ? false : "require",
      max: 5,
      idle_timeout: 20
    });
  }
  return client;
}

export type Project = { id: string; name: string; group_name: string };
export type OwnScore = { project_id: string; category_1: number; category_2: number; category_3: number; reason: string };
export type Summary = { project_id: string; category_1: number | null; category_2: number | null; category_3: number | null; judge_count: number };
export type ReasonSummary = { project_id: string; reasons: string[] };
export type JudgeProgress = { username: string; display_name: string; role: "admin" | "judge"; completed: number; today_count: number; last_today_at: string | null };
