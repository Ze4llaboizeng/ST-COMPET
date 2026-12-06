import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { db, type Project, type OwnScore, type ScoreDraft, type Summary, type JudgeProgress, type ReasonSummary } from "@/lib/db";
import Dashboard from "./Dashboard";
import { readScoringWindow } from "@/lib/scoring-window";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const actor = await getActor();
  if (!actor) redirect("/");
  const sql = db();
  const projects = sql.prepare(`SELECT p.id, p.name, CASE WHEN p.disqualified = 0 OR ? = 'admin' THEN p.project_url ELSE NULL END AS project_url, p.disqualified,
  CASE WHEN EXISTS (SELECT 1 FROM scores s WHERE s.project_id = p.id)
     OR EXISTS (SELECT 1 FROM score_history h WHERE h.project_id = p.id)
     OR EXISTS (SELECT 1 FROM score_drafts d WHERE d.project_id = p.id)
    THEN 1 ELSE 0 END AS has_scoring_data
  FROM projects p ORDER BY p.id`).all(actor.role).map(row => ({ ...row })) as unknown as Project[];
  const own = sql.prepare(`SELECT project_id, category_1, category_2, category_3, reason, sub_scores
    FROM scores WHERE username = ? AND project_id IN (SELECT id FROM projects WHERE disqualified = 0)`).all(actor.username).map(row => ({ ...row })) as unknown as OwnScore[];
  const drafts = sql.prepare("SELECT project_id, sub_scores, reason FROM score_drafts WHERE username = ? AND project_id IN (SELECT id FROM projects WHERE disqualified = 0)").all(actor.username).map(row => ({ ...row })) as unknown as ScoreDraft[];
  const summary = sql.prepare(`SELECT project_id,
    SUM(category_1) AS category_1,
    SUM(category_2) AS category_2,
    SUM(category_3) AS category_3,
    COUNT(*) AS judge_count FROM scores WHERE project_id IN (SELECT id FROM projects WHERE disqualified = 0) GROUP BY project_id`).all().map(row => ({ ...row })) as unknown as Summary[];
  const progress = sql.prepare(`SELECT u.username, u.display_name, u.role,
    (SELECT COUNT(*) FROM scores s WHERE s.username = u.username AND s.project_id IN (SELECT id FROM projects WHERE disqualified = 0)) AS completed,
    (SELECT COUNT(DISTINCT h.project_id) FROM score_history h WHERE h.username = u.username AND h.project_id IN (SELECT id FROM projects WHERE disqualified = 0)
      AND date(h.changed_at, '+7 hours') = date('now', '+7 hours')) AS today_count,
    (SELECT MAX(h.changed_at) FROM score_history h WHERE h.username = u.username AND h.project_id IN (SELECT id FROM projects WHERE disqualified = 0)
      AND date(h.changed_at, '+7 hours') = date('now', '+7 hours')) AS last_today_at
    FROM users u WHERE u.role IN ('judge', 'admin')
    ORDER BY u.display_name`).all().map(row => ({ ...row })) as unknown as JudgeProgress[];
  const reasonRows = sql.prepare(`SELECT project_id, reason FROM scores
    WHERE TRIM(reason) <> '' AND project_id IN (SELECT id FROM projects WHERE disqualified = 0) ORDER BY project_id, RANDOM()`).all() as Array<{ project_id: string; reason: string }>;
  const groups = new Map<string, string[]>();
  for (const row of reasonRows) {
    if (!groups.has(row.project_id)) groups.set(row.project_id, []);
    groups.get(row.project_id)!.push(row.reason);
  }
  const reasonSummaries: ReasonSummary[] = [...groups].map(([project_id, reasons]) => ({ project_id, reasons }));
  return <Dashboard actor={actor} projects={projects} own={own} drafts={drafts}
    summary={summary} progress={progress} reasonSummaries={reasonSummaries}
    scoringWindow={readScoringWindow(sql)} />;
}
