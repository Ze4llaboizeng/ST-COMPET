"use client";

import { useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import { BarChart3, ClipboardPenLine, Settings2, LogOut, Trophy, CheckCircle2, Clock3, Lock, Unlock, Plus, Trash2, Search, Printer, ShieldCheck, Users, ArrowRight, Save, AlertCircle } from "lucide-react";
import type { Project, OwnScore, Summary, JudgeProgress } from "@/lib/db";

type Actor = { discordId: string; displayName: string; role: "admin" | "judge"; image: string | null };
type Props = { actor: Actor; projects: Project[]; own: OwnScore[]; summary: Summary[]; progress: JudgeProgress[]; locked: boolean };
type Tab = "judge" | "report" | "admin";
const categories = ["หัวข้อการตัดสินที่ 1", "หัวข้อการตัดสินที่ 2", "หัวข้อการตัดสินที่ 3"];
function total(s: { category_1: number | null; category_2: number | null; category_3: number | null }) {
  return (Number(s.category_1) || 0) + (Number(s.category_2) || 0) + (Number(s.category_3) || 0);
}
function fmt(n: number) { return n.toFixed(2); }

export default function Dashboard({ actor, projects, own, summary, progress, locked }: Props) {
  const [tab, setTab] = useState<Tab>(actor.role === "admin" ? "report" : "judge");
  const [selected, setSelected] = useState(projects[0]?.id || "");
  const [scores, setScores] = useState<Record<string, [string, string, string]>>(() => Object.fromEntries(own.map(s => [s.project_id, [String(s.category_1), String(s.category_2), String(s.category_3)]])));
  const [saved, setSaved] = useState<string[]>(own.map(s => s.project_id));
  const [group, setGroup] = useState("ทั้งหมด");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [isLocked, setIsLocked] = useState(locked);
  const [projectForm, setProjectForm] = useState({id: "", name: "", group: ""});
  const [judgeId, setJudgeId] = useState("");

  const groups = useMemo(() => ["ทั้งหมด", ...Array.from(new Set(projects.map(p => p.group_name)))], [projects]);
  const scoreMap = useMemo(() => new Map(summary.map(s => [s.project_id, s])), [summary]);
  const visible = useMemo(() => projects.filter(p =>
    (group === "ทั้งหมด" || p.group_name === group) &&
    (p.id.toLowerCase().includes(search.toLowerCase()) || p.name.toLowerCase().includes(search.toLowerCase()))
  ), [projects, group, search]);
  const current = projects.find(p => p.id === selected);
  const values = scores[selected] || ["", "", ""];
  const currentTotal = values.reduce((sum, v) => sum + (Number(v) || 0), 0);
  const completed = saved.length;
  const allFinished = progress.filter(j => j.role === "judge" && j.completed >= projects.length).length;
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
  async function save() {
    const n = values.map(v => v.trim() === "" ? NaN : Number(v));
    if (n.some(v => !Number.isInteger(v) || v < 0 || v > 60)) {
      setNotice({text:"กรอกคะแนนทั้ง 3 หัวข้อเป็นจำนวนเต็ม 0 ถึง 60", bad:true}); return;
    }
    if (await request("/api/score", {projectId:selected,category1:n[0],category2:n[1],category3:n[2]})) {
      setSaved(s => s.includes(selected) ? s : [...s, selected]);
      setNotice({text:"บันทึกคะแนนเรียบร้อย สามารถกลับมาแก้ไขได้ก่อนปิดรับคะแนน"});
      window.setTimeout(() => window.location.reload(), 700);
    }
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
        {actor.role==="judge"&&<button className={tab==="judge"?"active":""} onClick={()=>setTab("judge")}><ClipboardPenLine size={18}/> ลงคะแนน <span className="side-count">{completed}/{projects.length}</span></button>}
        <button className={tab==="report"?"active":""} onClick={()=>setTab("report")}><BarChart3 size={18}/> สรุปคะแนน</button>
        {actor.role==="admin"&&<button className={tab==="admin"?"active":""} onClick={()=>setTab("admin")}><Settings2 size={18}/> จัดการระบบ</button>}
      </nav>
      <div className="side-bottom"><div className="user-card">
        {actor.image ? <img src={actor.image} alt="" /> : <div className="avatar-fallback">{actor.displayName.charAt(0).toUpperCase()}</div>}
        <div className="user-info"><strong>{actor.displayName}</strong><span>{actor.role==="admin"?"Administrator":"Judge"}</span></div>
      </div><button className="signout" onClick={()=>signOut({callbackUrl:"/"})}><LogOut size={17}/> ออกจากระบบ</button></div>
    </aside>

    <main className="main-content">
      <header className="topbar screen-only"><div className="mobile-brand"><Trophy size={20}/> ST-COMPET</div><div className="top-title">ระบบจัดการคะแนนการแข่งขัน</div><div className={"status-pill "+(isLocked?"status-locked":"status-open")}>{isLocked?<Lock size={14}/>:<span className="live-dot"/>}{isLocked?"ปิดรับคะแนนแล้ว":"เปิดรับคะแนน"}</div></header>
      <div className="mobile-tabs screen-only">{actor.role==="judge"&&<button className={tab==="judge"?"active":""} onClick={()=>setTab("judge")}>ลงคะแนน</button>}<button className={tab==="report"?"active":""} onClick={()=>setTab("report")}>สรุปคะแนน</button>{actor.role==="admin"&&<button className={tab==="admin"?"active":""} onClick={()=>setTab("admin")}>จัดการ</button>}</div>
      <div className="content">
        {notice&&<div className={"notice screen-only "+(notice.bad?"notice-bad":"notice-ok")} role="status">{notice.bad?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>} {notice.text}<button onClick={()=>setNotice(null)}>×</button></div>}
        {tab==="judge"&&actor.role==="judge"&&<>
          <div className="page-heading"><div><span className="eyebrow">JUDGING PANEL</span><h1>ลงคะแนนผลงาน</h1><p>กรอกคะแนนแต่ละหัวข้อ และกลับมาแก้ไขได้ทุกเมื่อก่อนปิดรับคะแนน</p></div></div>
          <div className="stats-grid">
            <div className="stat"><div className="stat-icon blue"><ClipboardPenLine size={20}/></div><span>ผลงานทั้งหมด</span><strong>{projects.length}<small> ผลงาน</small></strong></div>
            <div className="stat"><div className="stat-icon green"><CheckCircle2 size={20}/></div><span>ให้คะแนนแล้ว</span><strong>{completed}<small> ผลงาน</small></strong></div>
            <div className="stat"><div className="stat-icon amber"><Clock3 size={20}/></div><span>ยังไม่ได้ให้คะแนน</span><strong>{Math.max(0,projects.length-completed)}<small> ผลงาน</small></strong></div>
          </div>
          <div className="judge-layout">
            <section className="panel project-list-panel"><div className="panel-head"><h2>รายการผลงาน</h2><span>{completed}/{projects.length} เสร็จแล้ว</span></div>
              <div className="progress-track"><div style={{width:`${projects.length ? completed/projects.length*100 : 0}%`}}/></div>
              <div className="project-list">{projects.map(p=><button key={p.id} className={"project-option "+(selected===p.id?"selected":"")} onClick={()=>{setSelected(p.id);setNotice(null);}}>
                <div className="project-code">{p.id}</div><div className="project-meta"><strong>{p.name}</strong><span>{p.group_name}</span></div>{saved.includes(p.id)?<CheckCircle2 className="done-icon" size={18}/>:<ArrowRight size={16} className="arrow-icon"/>}
              </button>)}</div>
            </section>
            <section className="panel editor-panel">{current?<><div className="editor-top"><div><span className="eyebrow">SCORE ENTRY</span><h2>{current.name}</h2><div className="inline-meta"><span className="tag">{current.id}</span><span>{current.group_name}</span></div></div><span className={"entry-state "+(saved.includes(selected)?"entry-done":"")}>{saved.includes(selected)?"ให้คะแนนแล้ว":"รอลงคะแนน"}</span></div>
              <div className="score-fields">{categories.map((label,i)=><div className="score-field" key={i}><div><label htmlFor={`score-${i}`}>{label}</label><span>เต็ม 60 คะแนน</span></div><div className="score-input-wrap"><input id={`score-${i}`} type="number" min="0" max="60" step="1" disabled={isLocked||busy} placeholder="0" value={values[i]} onChange={e=>{const next=[...values] as [string,string,string];next[i]=e.target.value;setScores(old=>({...old,[selected]:next}));}}/><span>/ 60</span></div></div>)}</div>
              <div className="score-footer"><div><span>คะแนนรวมของคุณ</span><strong>{currentTotal} <small>/ 180</small></strong></div><button disabled={busy||isLocked} className="btn primary" onClick={save}><Save size={17}/>{busy?"กำลังบันทึก...":saved.includes(selected)?"อัปเดตคะแนน":"บันทึกคะแนน"}</button></div>
              {isLocked?<p className="hint"><Lock size={15}/> ปิดรับคะแนนแล้ว ไม่สามารถแก้ไขได้</p>:<p className="hint"><ShieldCheck size={15}/> ระบบบันทึกประวัติทุกครั้งที่แก้ไข คะแนนล่าสุดจะถูกนำไปใช้คำนวณ</p>}
              {completed<projects.length&&<button className="next-link" onClick={selectNext}>ไปยังผลงานที่ยังไม่ได้ให้คะแนน <ArrowRight size={16}/></button>}
            </>:<div className="empty-state">ยังไม่มีผลงานในระบบ กรุณาให้แอดมินเพิ่มผลงาน</div>}</section>
          </div>
        </>}

        {tab==="report"&&<>
          <div className="page-heading report-heading"><div><span className="eyebrow">SCORING OVERVIEW</span><h1>สรุปผลคะแนน</h1><p>ค่าเฉลี่ยคะแนนจากกรรมการในแต่ละหัวข้อ กรองกลุ่มผลงานได้ตามต้องการ</p></div><button className="btn outline screen-only" onClick={()=>window.print()}><Printer size={17}/> พิมพ์ / บันทึก PDF</button></div>
          <div className="report-banner"><div className="banner-icon"><BarChart3 size={24}/></div><div><strong>รายงานคะแนนการแข่งขัน</strong><p>คะแนนเฉลี่ยเต็ม 180 คะแนน • 3 หัวข้อ หัวข้อละ 60 คะแนน</p></div><div className="banner-date">ST-COMPET</div></div>
          <div className="filter-bar screen-only"><div className="searchbox"><Search size={17}/><input aria-label="ค้นหาผลงาน" placeholder="ค้นหาชื่อหรือรหัสผลงาน" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="filter-select"><span>กลุ่มผลงาน</span><select value={group} onChange={e=>setGroup(e.target.value)}>{groups.map(g=><option key={g} value={g}>{g}</option>)}</select></div><span className="filter-count">{visible.length} ผลงาน</span></div>
          <div className="panel table-panel"><div className="table-scroll"><table className="score-table"><thead><tr><th>ผลงาน</th><th>กลุ่ม</th><th>หัวข้อ 1 <small>/60</small></th><th>หัวข้อ 2 <small>/60</small></th><th>หัวข้อ 3 <small>/60</small></th><th>คะแนนรวม <small>/180</small></th><th>กรรมการ</th></tr></thead><tbody>{visible.map(p=>{const s=scoreMap.get(p.id);return <tr key={p.id}><td><div className="report-project"><span className="report-id">{p.id}</span><strong>{p.name}</strong></div></td><td><span className="group-tag">{p.group_name}</span></td><td>{s?fmt(Number(s.category_1)):"—"}</td><td>{s?fmt(Number(s.category_2)):"—"}</td><td>{s?fmt(Number(s.category_3)):"—"}</td><td><strong className="total-cell">{s?fmt(total(s)):"—"}</strong></td><td><span className={"count-badge "+(s && Number(s.judge_count)>=5?"complete":"")}>{s?.judge_count||0}/5</span></td></tr>})}</tbody></table>{!visible.length&&<div className="empty-state">ไม่พบผลงานที่ค้นหา</div>}</div></div>
          <p className="report-note">* คะแนนแสดงเป็นค่าเฉลี่ยจากกรรมการที่ส่งคะแนนแล้ว อาจเปลี่ยนแปลงได้ก่อนปิดรับคะแนน กรรมการที่ยังไม่ส่งคะแนนจะไม่ถูกนับเป็นศูนย์</p>
        </>}

        {tab==="admin"&&actor.role==="admin"&&<>
          <div className="page-heading"><div><span className="eyebrow">ADMINISTRATION</span><h1>จัดการระบบ</h1><p>เพิ่มผลงานและกรรมการ พร้อมควบคุมสถานะการลงคะแนน</p></div></div>
          <section className="panel admin-section"><div className="admin-section-title"><div><h2>สถานะการลงคะแนน</h2><p>เมื่อปิดรับคะแนน กรรมการทุกคนจะไม่สามารถส่งหรือแก้คะแนนได้</p></div><button disabled={busy} className={"btn "+(isLocked?"primary":"outline")} onClick={()=>adminAction({action:"lock",locked:!isLocked})}>{isLocked?<Unlock size={17}/>:<Lock size={17}/>} {isLocked?"เปิดรับคะแนนอีกครั้ง":"ปิดรับคะแนน"}</button></div><div className="admin-stats"><span>กรรมการให้ครบแล้ว <b>{allFinished}/{progress.filter(j => j.role === "judge").length}</b></span><span>ผลงานทั้งหมด <b>{projects.length}</b></span></div></section>
          <div className="admin-grid"><section className="panel admin-section"><div className="admin-section-title"><div><h2>จัดการผลงาน</h2><p>ใช้รหัสเดิมเพื่อแก้ไขชื่อหรือกลุ่ม</p></div></div>
            <form className="admin-form" onSubmit={e=>{e.preventDefault();adminAction({action:"project",...projectForm});}}><label>รหัสผลงาน<input required placeholder="เช่น A12" value={projectForm.id} onChange={e=>setProjectForm(x=>({...x,id:e.target.value}))}/></label><label>ชื่อผลงาน<input required placeholder="ชื่อผลงาน" value={projectForm.name} onChange={e=>setProjectForm(x=>({...x,name:e.target.value}))}/></label><label>กลุ่มผลงาน<input required placeholder="เช่น กลุ่มมัธยม" value={projectForm.group} onChange={e=>setProjectForm(x=>({...x,group:e.target.value}))}/></label><button disabled={busy} className="btn primary" type="submit"><Plus size={17}/> เพิ่ม / บันทึกผลงาน</button></form>
            <div className="admin-items">{projects.map(p=><div key={p.id}><span className="mini-code">{p.id}</span><div><strong>{p.name}</strong><small>{p.group_name}</small></div><button title="แก้ไข" onClick={()=>setProjectForm({id:p.id,name:p.name,group:p.group_name})}>แก้ไข</button><button aria-label={`ลบ ${p.name}`} className="delete-btn" onClick={()=>{if(confirm(`ลบ ${p.id} และคะแนนทั้งหมดของผลงานนี้?`))adminAction({action:"deleteProject",id:p.id});}}><Trash2 size={16}/></button></div>)}</div>
          </section>
          <section className="panel admin-section"><div className="admin-section-title"><div><h2>กรรมการและความคืบหน้า</h2><p>เพิ่มสิทธิ์ด้วย Discord User ID</p></div><Users size={20}/></div>
            <form className="judge-form" onSubmit={e=>{e.preventDefault();adminAction({action:"addJudge",discordId:judgeId});}}><input placeholder="Discord User ID (ตัวเลข)" value={judgeId} onChange={e=>setJudgeId(e.target.value)} required/><button disabled={busy} className="btn primary" type="submit"><Plus size={17}/> เพิ่ม</button></form>
            <div className="admin-items">{progress.map(j=><div key={j.discord_id}><div className="judge-avatar">{j.display_name.charAt(0).toUpperCase()}</div><div><strong>{j.display_name} {j.role==="admin"&&<span className="mini-role">ADMIN</span>}</strong><small>{j.completed}/{projects.length} ผลงาน • {j.discord_id}</small></div><span className={"progress-dot "+(j.completed===projects.length?"complete":"")}/>{j.role==="judge"&&<button aria-label={`ถอดสิทธิ์ ${j.display_name}`} className="delete-btn" onClick={()=>{if(confirm(`ถอดกรรมการ ${j.display_name} และลบคะแนนที่เคยให้ทั้งหมด?`))adminAction({action:"removeJudge",discordId:j.discord_id});}}><Trash2 size={16}/></button>}</div>)}</div>
          </section></div>
        </>}
      </div>
    </main>
  </div>;
}