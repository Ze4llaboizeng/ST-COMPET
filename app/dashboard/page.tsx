import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { db, type Project, type OwnScore, type Summary, type JudgeProgress, type ReasonSummary } from "@/lib/db";
import Dashboard from "./Dashboard";
export const dynamic = "force-dynamic";
export default async function DashboardPage() {
  const actor = await getActor();
  if (!actor) redirect("/");
  const sql = db();
  const [projects, own, summary, settings, progress, reasonSummaries] = await Promise.all([
    sql`SELECT id, name, group_name FROM projects ORDER BY id`,
    ["judge","admin"].includes(actor.role)
      ? sql`SELECT project_id, category_1, category_2, category_3, reason FROM scores WHERE username = ${actor.username}`
      : Promise.resolve([]),
    sql`SELECT project_id, ROUND(AVG(category_1)::numeric, 2)::float8 AS category_1,
        ROUND(AVG(category_2)::numeric, 2)::float8 AS category_2,
        ROUND(AVG(category_3)::numeric, 2)::float8 AS category_3,
        COUNT(*)::int AS judge_count FROM scores GROUP BY project_id`,
    sql`SELECT locked FROM settings WHERE id = 1`,
    sql`SELECT u.username, u.display_name, u.role,
      COUNT(DISTINCT s.project_id)::int AS completed,
      COUNT(DISTINCT h.project_id)::int AS today_count,
      MAX(h.changed_at)::text AS last_today_at
      FROM users u
      LEFT JOIN scores s ON s.username = u.username
      LEFT JOIN score_history h ON h.username = u.username
        AND (h.changed_at AT TIME ZONE 'Asia/Bangkok')::date = (now() AT TIME ZONE 'Asia/Bangkok')::date
      WHERE u.role IN ('judge', 'admin')
      GROUP BY u.username, u.display_name, u.role
      ORDER BY u.display_name`,
    sql`SELECT project_id, ARRAY_AGG(reason ORDER BY md5(reason)) AS reasons
      FROM scores WHERE NULLIF(BTRIM(reason), '') IS NOT NULL GROUP BY project_id`
  ]);
  return <Dashboard actor={actor} projects={projects as unknown as Project[]} own={own as unknown as OwnScore[]}
    summary={summary as unknown as Summary[]} progress={progress as unknown as JudgeProgress[]}
    reasonSummaries={reasonSummaries as unknown as ReasonSummary[]}
    locked={Boolean(settings[0]?.locked)} />;
}
