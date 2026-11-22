"use client";

import { useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import { BarChart3, ClipboardPenLine, Settings2, LogOut, Trophy, CheckCircle2, Clock3, Lock, Unlock, Plus, Trash2, Search, Printer, ShieldCheck, Users, ArrowRight, Save, AlertCircle, CalendarDays, LayoutDashboard } from "lucide-react";
import type { Project, OwnScore, ScoreDraft, Summary, JudgeProgress, ReasonSummary } from "@/lib/db";
import { RUBRIC, isValidSubScores, isValidDraftSubScores, JUDGE_COUNT } from "@/lib/rubric";

type Actor = { username: string; displayName: string; role: "admin" | "judge" };
type Props = { actor: Actor; projects: Project[]; own: OwnScore[]; drafts: ScoreDraft[]; summary: Summary[]; progress: JudgeProgress[]; reasonSummaries: ReasonSummary[]; locked: boolean };
type Tab = "board" | "judge" | "report" | "admin";
function blankSubScores(): string[][] {
  return RUBRIC.map(group => group.criteria.map(() => ""));
}
function restoredSubScores(score: OwnScore): string[][] {
  if (!score.sub_scores) return blankSubScores();
  try {
    const parsed: unknown = JSON.parse(score.sub_scores);
    if (isValidSubScores(parsed)) return parsed.map(group => group.map(String));
  } catch { /* Keep historic category totals, but never infer subcriterion scores. */ }
  return blankSubScores();
}
function restoredDraft(draft: ScoreDraft): string[][] {
  try {
    const parsed: unknown = JSON.parse(draft.sub_scores);
    if (isValidDraftSubScores(parsed)) return parsed;
  } catch { /* Ignore corrupted draft. */ }
  return blankSubScores();
}
function total(s: { category_1: number | null; category_2: number | null; category_3: number | null }) {
  return (Number(s.category_1) || 0) + (Number(s.category_2) || 0) + (Number(s.category_3) || 0);
}
function fmt(n: number) { return n.toFixed(2); }

export default function Dashboard({ actor, projects, own, drafts, summary, progress, reasonSummaries, locked }: Props) {
  const [tab, setTab] = useState<Tab>("board");
  const [selected, setSelected] = useState(projects[0]?.id || "");
  const [scores, setScores] = useState<Record<string, string[][]>>(() => ({
    ...Object.fromEntries(own.map(s => [s.project_id, restoredSubScores(s)])),
    ...Object.fromEntries(drafts.map(d => [d.project_id, restoredDraft(d)]))
  }));
  const [reasons, setReasons] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(own.map(s => [s.project_id, s.reason || ""])),
    ...Object.fromEntries(drafts.map(d => [d.project_id, d.reason || ""]))
  }));
  const [showReasons, setShowReasons] = useState(false);
  const [reasonFilter, setReasonFilter] = useState<"all" | "with" | "without">("all");
  const [saved, setSaved] = useState<string[]>(own.map(s => s.project_id));
  const [draftSaved, setDraftSaved] = useState<string[]>(drafts.map(d => d.project_id));
  const [group, setGroup] = useState("ทั้งหมด");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [isLocked, setIsLocked] = useState(locked);
  const [projectForm, setProjectForm] = useState({id: "", name: "", group: ""});
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [accountForm, setAccountForm] = useState({ username: "", displayName: "", password: "" });

  const deletableProjects = projects.filter(p => !p.has_scoring_data);
  const allDeletableSelected = deletableProjects.length > 0 &&
    deletableProjects.every(p => selectedProjectIds.includes(p.id));
  const groups = useMemo(() => ["ทั้งหมด", ...Array.from(new Set(projects.map(p => p.group_name)))], [projects]);
  const scoreMap = useMemo(() => new Map(summary.map(s => [s.project_id, s])), [summary]);
  const reasonMap = useMemo(() => new Map(reasonSummaries.map(s => [s.project_id, s.reasons])), [reasonSummaries]);
  const visible = useMemo(() => projects.filter(p =>
    (group === "ทั้งหมด" || p.group_name === group) &&
    (reasonFilter === "all" || (reasonFilter === "with" ? (reasonMap.get(p.id)?.length || 0) > 0 : !reasonMap.get(p.id)?.length)) &&
    (p.id.toLowerCase().includes(search.toLowerCase()) || p.name.toLowerCase().includes(search.toLowerCase()))
  ), [projects, group, search, reasonFilter, reasonMap]);
  const current = projects.find(p => p.id === selected);
  const values = scores[selected] || blankSubScores();
  const parsedValues = values.map(group => group.map(v => v.trim() === "" ? NaN : Number(v)));
  const categoryTotals = parsedValues.map(group => group.reduce((sum, v) => sum + (Number.isInteger(v) && v >= 0 && v <= 10 ? v : 0), 0));
  const currentTotal = categoryTotals.reduce((sum, score) => sum + score, 0);
  const filledCount = parsedValues.flat().filter(v => Number.isInteger(v) && v >= 0 && v <= 10).length;
  const oldScore = own.find(s => s.project_id === selected && !s.sub_scores);
  const completed = saved.length;
  const allFinished = progress.filter(j => j.completed >= projects.length).length;
  const submittedToday = progress.filter(j => j.today_count > 0).length;
  const pendingToday = progress.filter(j => j.today_count === 0);
  const judges = useMemo(() => {
    const order = ["Valtia", "Zeallll", "Gaiglom", "POPKO", "JUDGE"];
    return [...progress].sort((a,b) => {
      const ia = order.findIndex(x => x.toLowerCase() === a.display_name.toLowerCase());
      const ib = order.findIndex(x => x.toLowerCase() === b.display_name.toLowerCase());
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.display_name.localeCompare(b.display_name);
    });
  }, [progress]);
  async function request(endpoint: string, body: Record<string, unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "เกิดข้อผิดพลาด");
      return true;
    } catch (error) {
      setNotice({text: error instanceof Error ? error.message : "เกิดข้อผิดพลาด", bad: true});
      return false;
    } finally { setBusy(false); }
  }
  async function saveDraft() {
    if (!isValidDraftSubScores(values)) {
      setNotice({text:"คะแนนฉบับร่างต้องเป็นจำนวนเต็ม 0–10 หรือเว้นว่างเท่านั้น",bad:true}); return;
    }
    if (await request("/api/score/draft", {projectId:selected,subScores:values,reason:reasons[selected] || ""})) {
      setDraftSaved(old => old.includes(selected) ? old : [...old,selected]);
      setNotice({text:"บันทึกฉบับร่างแล้ว กลับมาแก้ต่อภายหลังได้ และยังไม่ถูกนำไปรวมคะแนน"});
    }
  }
  async function save() {
    if (!isValidSubScores(parsedValues)) {
      setNotice({text:"กรอกคะแนนให้ครบทั้ง 18 ข้อย่อย ข้อละจำนวนเต็ม 0 ถึง 10 คะแนน", bad:true}); return;
    }
    if (await request("/api/score", {projectId:selected,subScores:parsedValues,reason:reasons[selected] || ""})) {
      setSaved(s => s.includes(selected) ? s : [...s, selected]);
      setDraftSaved(old => old.filter(id => id !== selected));
      setNotice({text:"บันทึกคะแนนเรียบร้อย สามารถกลับมาแก้ไขได้ก่อนปิดรับคะแนน"});
      window.setTimeout(() => window.location.reload(), 700);
    }
  }
  async function deleteSelectedProjects() {
    if (!selectedProjectIds.length) return;
    const names = projects.filter(p => selectedProjectIds.includes(p.id)).map(p => `${p.id} ${p.name}`);
    if (!window.confirm(`ยืนยันลบผลงาน ${selectedProjectIds.length} รายการ?\n\n${names.join("\\n")}\n\nลบแล้วไม่สามารถกู้คืนรายการผลงานได้ ระบบจะปฏิเสธการลบหากรายการใดมีคะแนน ประวัติ หรือฉบับร่าง`)) return;
    await adminAction({ action: "deleteProjects", ids: selectedProjectIds });
  }
  async function adminAction(payload: Record<string,unknown>) {
    if (await request("/api/admin", payload)) window.location.reload();
  }
  function selectNext() {
    const next = projects.find(p => !saved.includes(p.id));
    if (next) setSelected(next.id);
  }

  return <div className="dashboard">
    <aside className="sidebar screen-only">
      <div className="side-brand"><div className="brand-icon"><Trophy size={21}/></div><div>ST-COMPET<small>JUDGING SYSTEM</small></div></div>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav">
        <button className={tab==="board"?"active":""} onClick={()=>setTab("board")}><LayoutDashboard size={18}/> กระดานวันนี้ <span className="side-count">{submittedToday}/{progress.length}</span></button>
        <button className={tab==="judge"?"active":""} onClick={()=>setTab("judge")}><ClipboardPenLine size={18}/> ลงคะแนน <span className="side-count">{completed}/{projects.length}</span></button>
        <button className={tab==="report"?"active":""} onClick={()=>setTab("report")}><BarChart3 size={18}/> สรุปคะแนน</button>
        {actor.role==="admin"&&<button className={tab==="admin"?"active":""} onClick={()=>setTab("admin")}><Settings2 size={18}/> จัดการระบบ</button>}
      </nav>
      <div className="side-bottom"><div className="user-card">
        <div className="avatar-fallback">{actor.displayName.charAt(0).toUpperCase()}</div>
        <div className="user-info"><strong>{actor.displayName}</strong><span>{actor.role==="admin"?"กรรมการ / ผู้ดูแลระบบ":"กรรมการ"}</span></div>
      </div><button className="signout" onClick={()=>signOut({callbackUrl:"/"})}><LogOut size={17}/> ออกจากระบบ</button></div>
    </aside>

    <main className="main-content">
      <header className="topbar screen-only"><div className="mobile-brand"><Trophy size={20}/> ST-COMPET</div><div className="top-title">ระบบจัดการคะแนนการแข่งขัน</div><div className={"status-pill "+(isLocked?"status-locked":"status-open")}>{isLocked?<Lock size={14}/>:<span className="live-dot"/>}{isLocked?"ปิดรับคะแนนแล้ว":"เปิดรับคะแนน"}</div></header>
      <div className="mobile-tabs screen-only"><button className={tab==="board"?"active":""} onClick={()=>setTab("board")}>กระดานวันนี้</button><button className={tab==="judge"?"active":""} onClick={()=>setTab("judge")}>ลงคะแนน</button><button className={tab==="report"?"active":""} onClick={()=>setTab("report")}>สรุปคะแนน</button>{actor.role==="admin"&&<button className={tab==="admin"?"active":""} onClick={()=>setTab("admin")}>จัดการ</button>}</div>
      <div className="content">
        {notice&&<div className={"notice screen-only "+(notice.bad?"notice-bad":"notice-ok")} role="status">{notice.bad?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>} {notice.text}<button onClick={()=>setNotice(null)}>×</button></div>}
        {tab==="board"&&<>
          <div className="page-heading"><div><span className="eyebrow">TODAY'S CHECK-IN</span><h1>กระดานกรรมการวันนี้</h1><p>เช็กว่าใครบันทึกหรือแก้คะแนนแล้ววันนี้ ตามเวลาประเทศไทย</p></div><div className="today-date"><CalendarDays size={16}/>{new Intl.DateTimeFormat("th-TH",{timeZone:"Asia/Bangkok",day:"numeric",month:"long",year:"numeric"}).format(new Date())}</div></div>
          <div className="stats-grid">
            <div className="stat"><div className="stat-icon blue"><Users size={20}/></div><span>กรรมการทั้งหมด</span><strong>{progress.length}<small> คน</small></strong></div>
            <div className="stat"><div className="stat-icon green"><CheckCircle2 size={20}/></div><span>กรอกคะแนนแล้ววันนี้</span><strong>{submittedToday}<small> คน</small></strong></div>
            <div className="stat"><div className="stat-icon amber"><Clock3 size={20}/></div><span>ยังไม่กรอกวันนี้</span><strong>{pendingToday.length}<small> คน</small></strong></div>
          </div>
          <section className="panel today-board"><div className="panel-head today-board-head"><div><h2>สถานะคณะกรรมการ</h2><p>รายชื่อที่ยังไม่กรอกวันนี้จะอยู่ด้านล่างด้วยสถานะสีส้ม</p></div><span>อัปเดตเมื่อโหลดหน้าเว็บ</span></div>
            <div className="today-judges">{judges.map(j=><div className="today-judge" key={j.username}>
              <div className={"today-person-icon "+(j.today_count>0?"today-person-done":"")}>{j.display_name.slice(0,1).toUpperCase()}</div>
              <div className="today-judge-info"><strong>{j.display_name}</strong><span>คะแนนสะสมที่ลงครบแล้ว {j.completed}/{projects.length} ผลงาน</span></div>
              <div className="today-count">กรอกวันนี้ <strong>{j.today_count}/{projects.length}</strong></div>
              <span className={"today-state "+(j.today_count>0?"today-success":"today-pending")}>{j.today_count>0?<><CheckCircle2 size={15}/> กรอกแล้ววันนี้</>:<><Clock3 size={15}/> ยังไม่กรอกวันนี้</>}</span>
            </div>)}</div>
          </section>
          {pendingToday.length>0?<div className="pending-callout"><Clock3 size={18}/><div><strong>ยังไม่กรอกคะแนนวันนี้ ({pendingToday.length} คน)</strong><p>{pendingToday.map(j=>j.display_name).join(" • ")}</p></div></div>:<div className="all-done-callout"><CheckCircle2 size={18}/> ทุกคนบันทึกคะแนนอย่างน้อยหนึ่งครั้งแล้ววันนี้</div>}
          <p className="report-note">* กรอกแล้ววันนี้ หมายถึงมีการบันทึกหรือแก้คะแนนอย่างน้อย 1 ผลงานภายในวันนี้ ไม่ได้หมายความว่าให้คะแนนครบทั้ง 11 ผลงาน ระบบนับจากประวัติการบันทึกตามเวลา Asia/Bangkok</p>
        </>}

        {tab==="judge"&&<>
          <div className="page-heading"><div><span className="eyebrow">JUDGING PANEL</span><h1>ลงคะแนนผลงาน</h1><p>เกณฑ์ 18 ข้อ ข้อละ 10 คะแนน บันทึกฉบับร่างได้โดยไม่เปลี่ยนคะแนนจริง จนกดส่งคะแนน</p></div></div>
          <div className="stats-grid">
            <div className="stat"><div className="stat-icon blue"><ClipboardPenLine size={20}/></div><span>ผลงานทั้งหมด</span><strong>{projects.length}<small> ผลงาน</small></strong></div>
            <div className="stat"><div className="stat-icon green"><CheckCircle2 size={20}/></div><span>ให้คะแนนแล้ว</span><strong>{completed}<small> ผลงาน</small></strong></div>
            <div className="stat"><div className="stat-icon amber"><Clock3 size={20}/></div><span>ยังไม่ได้ให้คะแนน</span><strong>{Math.max(0,projects.length-completed)}<small> ผลงาน</small></strong></div>
          </div>
          <div className="judge-layout">
            <section className="panel project-list-panel"><div className="panel-head"><h2>รายการผลงาน</h2><span>{completed}/{projects.length} เสร็จแล้ว</span></div>
              <div className="progress-track"><div style={{width:`${projects.length ? completed/projects.length*100 : 0}%`}}/></div>
              <div className="project-list">{projects.map(p=><button key={p.id} className={"project-option "+(selected===p.id?"selected":"")} onClick={()=>{setSelected(p.id);setNotice(null);}}>
                <div className="project-code">{p.id}</div><div className="project-meta"><strong>{p.name}</strong><span>{p.group_name}</span></div>{draftSaved.includes(p.id)?<span className="draft-chip">ฉบับร่าง</span>:saved.includes(p.id)?<CheckCircle2 className="done-icon" size={18}/>:<ArrowRight size={16} className="arrow-icon"/>}
              </button>)}</div>
            </section>
            <section className="panel editor-panel">{current?<><div className="editor-top"><div><span className="eyebrow">SCORE ENTRY</span><h2>{current.name}</h2><div className="inline-meta"><span className="tag">{current.id}</span><span>{current.group_name}</span></div></div><span className={"entry-state "+(saved.includes(selected)?"entry-done":"")}>{draftSaved.includes(selected)?"บันทึกร่างแล้ว":saved.includes(selected)?"ให้คะแนนแล้ว":"รอลงคะแนน"}</span></div>
              {oldScore&&<div className="rubric-legacy-note" role="note"><AlertCircle size={18}/> ผลงานนี้เคยให้คะแนนแบบรวมหมวดแล้ว ({oldScore.category_1} + {oldScore.category_2} + {oldScore.category_3} คะแนน) คะแนนเก่ายังเก็บไว้และถูกนำมารวมในคะแนนเต็ม 900 ตามยอดเดิม โดยไม่เปลี่ยนข้อมูล หากต้องการให้คะแนนตามเกณฑ์ย่อยใหม่จึงค่อยลงครบ 18 ข้อ</div>}
              <div className="rubric-progress">กรอกแล้ว <strong>{filledCount}/18 ข้อย่อย</strong> <span>ทุกข้อให้คะแนนเต็ม 10 และกรอก 0 ได้</span></div>
              <div className="score-fields">
                {RUBRIC.map((group, groupIndex) => <section className="rubric-group" key={groupIndex}>
                  <div className="rubric-group-heading">
                    <div><span>หมวดที่ {groupIndex + 1}</span><h3>{group.title}</h3></div>
                    <strong>{categoryTotals[groupIndex]} <small>/ 60</small></strong>
                  </div>
                  <div className="rubric-criteria">
                    {group.criteria.map((criterion, criterionIndex) => <div className="rubric-criterion" key={criterionIndex}>
                      <label htmlFor={`score-${groupIndex}-${criterionIndex}`}><span>{groupIndex + 1}.{criterionIndex + 1}</span> {criterion}</label>
                      <div className="score-input-wrap">
                        <input id={`score-${groupIndex}-${criterionIndex}`} type="number" min="0" max="10" step="1"
                          inputMode="numeric" disabled={isLocked || busy} placeholder="0–10"
                          value={values[groupIndex]?.[criterionIndex] ?? ""}
                          onChange={e => {
                            const next = values.map(group => [...group]);
                            next[groupIndex][criterionIndex] = e.target.value;
                            setScores(old => ({ ...old, [selected]: next }));
                            setDraftSaved(old => old.filter(id => id !== selected));
                          }}/>
                        <span>/ 10</span>
                      </div>
                    </div>)}
                  </div>
                </section>)}
              </div>
              <div className="judge-reason">
                <label htmlFor="score-reason">เหตุผลประกอบการให้คะแนน <span>(ไม่บังคับ)</span></label>
                <textarea id="score-reason" rows={4} maxLength={1000} placeholder="อธิบายเหตุผลเพิ่มเติมได้ตามต้องการ..." disabled={isLocked||busy}
                  value={reasons[selected] || ""} onChange={e=>{setReasons(old=>({...old,[selected]:e.target.value}));setDraftSaved(old=>old.filter(id=>id!==selected));}}/>
                <div className="reason-help">เว้นว่างได้ • {(reasons[selected] || "").length}/1,000 ตัวอักษร</div>
              </div>
              <div className="score-footer"><div><span>คะแนนรวมของคุณ</span><strong>{currentTotal} <small>/ 180</small></strong>{filledCount<18&&<span>คะแนนชั่วคราว (ยังกรอกไม่ครบ)</span>}</div><div className="score-actions"><button disabled={busy||isLocked} className="btn outline" onClick={saveDraft}><Save size={17}/> บันทึกฉบับร่าง</button><button disabled={busy||isLocked} className="btn primary" onClick={save}><Save size={17}/>{busy?"กำลังบันทึก...":saved.includes(selected)?"อัปเดตคะแนน":"ส่งคะแนนจริง"}</button></div></div>
              {isLocked?<p className="hint"><Lock size={15}/> ปิดรับคะแนนแล้ว ไม่สามารถแก้ไขได้</p>:<p className="hint"><ShieldCheck size={15}/> ฉบับร่างเก็บแยกจากคะแนนจริง จะไม่เปลี่ยนคะแนนเดิมหรือรายงานจนกดส่งคะแนนจริง</p>}
              {completed<projects.length&&<button className="next-link" onClick={selectNext}>ไปยังผลงานที่ยังไม่ได้ให้คะแนน <ArrowRight size={16}/></button>}
            </>:<div className="empty-state">ยังไม่มีผลงานในระบบ กรุณาให้แอดมินเพิ่มผลงาน</div>}</section>
          </div>
        </>}

        {tab==="report"&&<>
          <div className="page-heading report-heading"><div><span className="eyebrow">SCORING OVERVIEW</span><h1>สรุปผลคะแนน</h1><p>ผลรวมคะแนนที่บันทึกจริงของกรรมการทั้ง 5 คนต่อผลงาน เต็ม 900 คะแนน</p></div><button className="btn outline screen-only" onClick={()=>window.print()}><Printer size={17}/> พิมพ์ / บันทึก PDF</button></div>
          <div className="report-banner"><div className="banner-icon"><BarChart3 size={24}/></div><div><strong>รายงานคะแนนการแข่งขัน</strong><p>คะแนนรวมกรรมการ 5 คน เต็ม 900 คะแนน • คนละ 180 คะแนน</p></div><div className="banner-date">ST-COMPET</div></div>
          <div className="filter-bar screen-only"><div className="searchbox"><Search size={17}/><input aria-label="ค้นหาผลงาน" placeholder="ค้นหาชื่อหรือรหัสผลงาน" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="filter-select"><span>กลุ่มผลงาน</span><select value={group} onChange={e=>setGroup(e.target.value)}>{groups.map(g=><option key={g} value={g}>{g}</option>)}</select></div><div className="reason-filter screen-only"><label htmlFor="report-reason-filter">กรองเหตุผล</label><select id="report-reason-filter" value={reasonFilter} onChange={e=>setReasonFilter(e.target.value as "all" | "with" | "without")}>
            <option value="all">ทุกผลงาน</option><option value="with">มีเหตุผลประกอบ</option><option value="without">ไม่มีเหตุผลประกอบ</option>
          </select></div>
          <label className="reason-toggle screen-only"><input type="checkbox" checked={showReasons} onChange={e=>setShowReasons(e.target.checked)}/> แสดงเหตุผลในรายงาน</label>
          <span className="filter-count">{visible.length} ผลงาน</span></div>
          <div className="panel table-panel"><div className="table-scroll"><table className="score-table"><thead><tr><th>ผลงาน</th><th>กลุ่ม</th><th>ความน่าสนใจ <small>/300</small></th><th>ความคิดสร้างสรรค์ <small>/300</small></th><th>ความสมบูรณ์ <small>/300</small></th><th>คะแนนรวม <small>/900</small></th><th>กรรมการ</th>{showReasons&&<th className="report-reasons-col">เหตุผลประกอบคะแนน (ไม่ระบุชื่อ)</th>}</tr></thead><tbody>{visible.map(p=>{const s=scoreMap.get(p.id);return <tr key={p.id}><td><div className="report-project"><span className="report-id">{p.id}</span><strong>{p.name}</strong></div></td><td><span className="group-tag">{p.group_name}</span></td><td>{s?fmt(Number(s.category_1)):"—"}</td><td>{s?fmt(Number(s.category_2)):"—"}</td><td>{s?fmt(Number(s.category_3)):"—"}</td><td><strong className="total-cell">{s?fmt(total(s)):"—"}</strong></td><td><span className={"count-badge "+(s && Number(s.judge_count)>=JUDGE_COUNT?"complete":"")}>{s?.judge_count||0}/{JUDGE_COUNT}</span></td>{showReasons&&<td className="reason-report-cell">{(reasonMap.get(p.id)||[]).length ? <ul>{(reasonMap.get(p.id)||[]).map((text,i)=><li key={i}>{text}</li>)}</ul> : <span className="muted">ไม่ระบุเหตุผล</span>}</td>}</tr>})}</tbody></table>{!visible.length&&<div className="empty-state">ไม่พบผลงานที่ค้นหา</div>}</div></div>
          <p className="report-note">* รายงานรวมคะแนนที่ส่งจริงของกรรมการแต่ละคนโดยตรง (0–180 ต่อคน รวมสูงสุด 900 จาก 5 คน) รวมคะแนนเก่าแบบ 3 ช่องตามยอดเดิมโดยไม่แก้ข้อมูล • ฉบับร่างไม่ถูกนำมาคิดคะแนน • เหตุผลไม่ระบุชื่อและซ่อนไว้เป็นค่าเริ่มต้น</p>
        </>}

        {tab==="admin"&&actor.role==="admin"&&<>
          <div className="page-heading"><div><span className="eyebrow">ADMINISTRATION</span><h1>จัดการระบบ</h1><p>เพิ่มผลงานและกรรมการ พร้อมควบคุมสถานะการลงคะแนน</p></div></div>
          <section className="panel admin-section"><div className="admin-section-title"><div><h2>สถานะการลงคะแนน</h2><p>เมื่อปิดรับคะแนน กรรมการทุกคนจะไม่สามารถส่งหรือแก้คะแนนได้</p></div><button disabled={busy} className={"btn "+(isLocked?"primary":"outline")} onClick={()=>adminAction({action:"lock",locked:!isLocked})}>{isLocked?<Unlock size={17}/>:<Lock size={17}/>} {isLocked?"เปิดรับคะแนนอีกครั้ง":"ปิดรับคะแนน"}</button></div><div className="admin-stats"><span>กรรมการให้ครบแล้ว <b>{allFinished}/{progress.length}</b></span><span>ผลงานทั้งหมด <b>{projects.length}</b></span></div></section>
          <div className="admin-grid"><section className="panel admin-section"><div className="admin-section-title"><div><h2>จัดการผลงาน</h2><p>ใช้รหัสเดิมเพื่อแก้ไขชื่อหรือกลุ่ม</p></div></div>
            <form className="admin-form" onSubmit={e=>{e.preventDefault();adminAction({action:"project",...projectForm});}}><label>รหัสผลงาน<input required placeholder="เช่น A12" value={projectForm.id} onChange={e=>setProjectForm(x=>({...x,id:e.target.value}))}/></label><label>ชื่อผลงาน<input required placeholder="ชื่อผลงาน" value={projectForm.name} onChange={e=>setProjectForm(x=>({...x,name:e.target.value}))}/></label><label>กลุ่มผลงาน<input required placeholder="เช่น กลุ่มมัธยม" value={projectForm.group} onChange={e=>setProjectForm(x=>({...x,group:e.target.value}))}/></label><button disabled={busy} className="btn primary" type="submit"><Plus size={17}/> เพิ่ม / บันทึกผลงาน</button></form>
            <div className="bulk-project-toolbar">
              <label><input type="checkbox" checked={allDeletableSelected} disabled={busy||!deletableProjects.length}
                onChange={e=>setSelectedProjectIds(e.target.checked?deletableProjects.map(p=>p.id):[])}/> เลือกทั้งหมดที่ลบได้</label>
              <span>เลือกแล้ว {selectedProjectIds.length} รายการ</span>
              <button type="button" className="btn bulk-delete-btn" disabled={busy||selectedProjectIds.length===0}
                onClick={deleteSelectedProjects}><Trash2 size={15}/> ลบที่เลือก ({selectedProjectIds.length})</button>
            </div>
            <p className="bulk-project-hint">เพื่อป้องกันคะแนนสูญหาย ระบบจะไม่ให้ลบผลงานที่มีคะแนน ประวัติการให้คะแนน หรือฉบับร่าง แม้จะเลือกหลายรายการก็ตาม</p>
            <div className="admin-items admin-project-items">{projects.map(p=><div key={p.id}>
              <input className="project-delete-checkbox" type="checkbox" aria-label={`เลือก ${p.id} ${p.name} เพื่อลบ`}
                title={p.has_scoring_data?"มีคะแนน ประวัติ หรือฉบับร่างอยู่ จึงลบไม่ได้":"เลือกผลงานเพื่อลบ"}
                checked={selectedProjectIds.includes(p.id)}
                disabled={busy||Boolean(p.has_scoring_data)}
                onChange={e=>setSelectedProjectIds(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/>
              <span className="mini-code">{p.id}</span>
              <div><strong>{p.name}</strong><small>{p.group_name}{p.has_scoring_data?" • มีข้อมูลคะแนนหรือฉบับร่าง (ป้องกันการลบ)":""}</small></div>
              <button title="แก้ไข" disabled={busy} onClick={()=>setProjectForm({id:p.id,name:p.name,group:p.group_name})}>แก้ไข</button>
              <button aria-label={`ลบ ${p.name}`} title={p.has_scoring_data?"ไม่สามารถลบผลงานที่มีคะแนนหรือประวัติได้":"ลบผลงานนี้"}
                className="delete-btn" disabled={busy||Boolean(p.has_scoring_data)}
                onClick={()=>{if(window.confirm(`ยืนยันลบ ${p.id} ${p.name}? ลบแล้วกู้คืนรายการไม่ได้`))adminAction({action:"deleteProject",id:p.id});}}>
                <Trash2 size={16}/>
              </button>
            </div>)}</div>
          </section>
          <section className="panel admin-section"><div className="admin-section-title"><div><h2>กรรมการและความคืบหน้า</h2><p>เพิ่มหรือเปลี่ยนรหัสผ่านด้วยชื่อผู้ใช้ (อย่างน้อย 12 ตัวอักษร)</p></div><Users size={20}/></div>
            <form className="judge-form account-form" onSubmit={e=>{e.preventDefault();adminAction({action:"addJudge",...accountForm});}}>
              <input placeholder="ชื่อผู้ใช้ เช่น Valtia" value={accountForm.username} onChange={e=>setAccountForm(x=>({...x,username:e.target.value}))} required autoComplete="off"/>
              <input placeholder="ชื่อที่แสดง เช่น Valtia" value={accountForm.displayName} onChange={e=>setAccountForm(x=>({...x,displayName:e.target.value}))} required/>
              <input placeholder="รหัสผ่านใหม่ 12 ตัวอักษรขึ้นไป" type="password" minLength={12} value={accountForm.password} onChange={e=>setAccountForm(x=>({...x,password:e.target.value}))} required autoComplete="new-password"/>
              <button disabled={busy} className="btn primary" type="submit"><Plus size={17}/> เพิ่ม / เปลี่ยนรหัส</button>
            </form>
            <div className="admin-items">{progress.map(j=><div key={j.username}><div className="judge-avatar">{j.display_name.charAt(0).toUpperCase()}</div><div><strong>{j.display_name}</strong><small>{j.completed}/{projects.length} ผลงาน • @{j.username} • วันนี้ {j.today_count} ผลงาน</small></div><span className={"progress-dot "+(j.completed===projects.length?"complete":"")}/><button aria-label={`ถอดสิทธิ์ ${j.display_name}`} className="delete-btn" onClick={()=>{if(confirm(`ถอดกรรมการ ${j.display_name} และลบคะแนนทั้งหมดของกรรมการคนนี้?`))adminAction({action:"removeJudge",username:j.username});}}><Trash2 size={16}/></button></div>)}</div>
          </section></div>
        </>}
      </div>
    </main>
  </div>;
}