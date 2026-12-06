"use client";

import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { signOut } from "next-auth/react";
import FloatingScoreSheet from "./FloatingScoreSheet";
import { useScoringWindow } from "./useScoringWindow";
import type { ScoringWindow } from "@/lib/scoring-window";
import { BarChart3, ClipboardPenLine, Settings2, LogOut, MessagesSquare, CheckCircle2, Clock3, Lock, Unlock, Plus, Trash2, Search, Printer, ArrowRight, AlertCircle, LayoutDashboard, ExternalLink, ChevronDown, Filter } from "lucide-react";
import type { Project, OwnScore, ScoreDraft, Summary, JudgeProgress, ReasonSummary } from "@/lib/db";
import { RUBRIC, isValidSubScores, isValidDraftSubScores, JUDGE_COUNT } from "@/lib/rubric";

type Actor = { username: string; displayName: string; role: "admin" | "judge" };
type Props = { actor: Actor; projects: Project[]; own: OwnScore[]; drafts: ScoreDraft[]; summary: Summary[]; progress: JudgeProgress[]; reasonSummaries: ReasonSummary[]; scoringWindow: ScoringWindow };
type Tab = "board" | "judge" | "report" | "admin";
const navigation = [
  { id: "board", label: "วันนี้", icon: LayoutDashboard },
  { id: "judge", label: "ลงคะแนน", icon: ClipboardPenLine },
  { id: "report", label: "สรุปคะแนน", icon: BarChart3 },
  { id: "admin", label: "จัดการ", icon: Settings2 }
] as const;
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

const reportColumns = [
  { key: "project", label: "ผลงาน", numeric: false },
  { key: "link", label: "ลิงก์ผลงาน", numeric: false },
  { key: "category_1", label: "ความน่าสนใจ", numeric: true, unit: "/300" },
  { key: "category_2", label: "ความคิดสร้างสรรค์", numeric: true, unit: "/300" },
  { key: "category_3", label: "ความสมบูรณ์", numeric: true, unit: "/300" },
  { key: "total", label: "คะแนนรวม", numeric: true, unit: "/900" },
  { key: "judges", label: "กรรมการ", numeric: true },
  { key: "status", label: "สถานะ", numeric: false },
  { key: "reasons", label: "เหตุผลประกอบคะแนน (ไม่ระบุชื่อ)", numeric: false }
] as const;
type ReportColumn = typeof reportColumns[number]["key"];
type ReportValue = string | number | null;
type ReportRow = { project: Project; cells: Record<ReportColumn, ReportValue> };
type ReportFilters = Partial<Record<ReportColumn, ReportValue[]>>;
type ReportSort = { key: ReportColumn; direction: "asc" | "desc" };
function compareReportValues(a: ReportValue, b: ReportValue) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "th", { numeric: true });
}
function reportValueLabel(key: ReportColumn, value: ReportValue) {
  if (value === null) return "ยังไม่มีข้อมูล / ถูกซ่อน";
  if (key === "judges") return value + "/" + JUDGE_COUNT;
  return typeof value === "number" ? fmt(value) : value;
}

function ReportFilterMenu({ column, options, selected, sort, onApply, onSort, onClose, anchor }: {
  column: typeof reportColumns[number]; options: ReportValue[]; selected?: ReportValue[];
  sort: ReportSort | null; onApply: (values: ReportValue[] | undefined) => void;
  onSort: (direction: "asc" | "desc" | null) => void; onClose: () => void; anchor: HTMLElement;
}) {
  const [draft, setDraft] = useState<ReportValue[]>(() => selected ?? options);
  const [query, setQuery] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 8, top: 8, width: 280, maxHeight: 440 });
  useEffect(() => {
    function place() {
      const r = anchor.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 16);
      const below = window.innerHeight - r.bottom - 8;
      const above = r.top - 8;
      const maxHeight = Math.min(460, window.innerHeight - 16);
      const top = below >= Math.min(350, maxHeight) ? r.bottom + 4 : above >= Math.min(350, maxHeight) ? Math.max(8, r.top - maxHeight - 4) : 8;
      setPosition({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top, width, maxHeight: Math.min(maxHeight, window.innerHeight - top - 8) });
    }
    place();
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !menu.current?.contains(e.target) && !anchor.contains(e.target)) onClose();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); onClose(); anchor.focus(); }
    }
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    menu.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [anchor, onClose]);
  const matches = options.filter(value => reportValueLabel(column.key, value).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const allChecked = matches.length > 0 && matches.every(value => draft.includes(value));
  function finish() { onClose(); anchor.focus(); }
  return createPortal(<div ref={menu} className="excel-filter-menu screen-only" role="dialog" aria-label={"ตัวกรอง " + column.label} style={{position:"fixed", ...position}}>
    <strong>{column.label}</strong>
    <div className="excel-filter-sort">
      <button type="button" aria-pressed={sort?.key===column.key&&sort.direction==="asc"} onClick={()=>{onSort("asc");finish();}}>{column.numeric?"↑ น้อยไปมาก":"↑ เรียง A–Z / ก–ฮ"}</button>
      <button type="button" aria-pressed={sort?.key===column.key&&sort.direction==="desc"} onClick={()=>{onSort("desc");finish();}}>{column.numeric?"↓ มากไปน้อย":"↓ เรียง Z–A / ฮ–ก"}</button>
      {sort?.key===column.key&&<button type="button" onClick={()=>{onSort(null);finish();}}>ยกเลิกการเรียง</button>}
    </div>
    <button type="button" className="excel-filter-clear" disabled={selected===undefined} onClick={()=>{onApply(undefined);finish();}}>ล้างตัวกรองคอลัมน์นี้</button>
    <input type="search" aria-label="ค้นหาค่าในคอลัมน์" placeholder="ค้นหาค่า..." value={query} onChange={e=>setQuery(e.target.value)}/>
    <label className="excel-filter-option"><input type="checkbox" checked={allChecked} ref={el=>{if(el)el.indeterminate=!allChecked&&matches.some(value=>draft.includes(value));}} disabled={!matches.length} onChange={e=>setDraft(old=>e.target.checked?[...new Set([...old,...matches])]:old.filter(value=>!matches.includes(value)))}/> {query.trim()?"เลือกผลการค้นหาทั้งหมด":"เลือกทั้งหมด"}</label>
    <div className="excel-filter-values">
      {matches.map(value=><label className="excel-filter-option" key={value===null?"null":typeof value+":"+value}><input type="checkbox" checked={draft.includes(value)} onChange={e=>setDraft(old=>e.target.checked?[...old,value]:old.filter(v=>v!==value))}/><span>{reportValueLabel(column.key,value)}</span></label>)}
      {!matches.length&&<span className="muted">ไม่พบค่า</span>}
    </div>
    <div className="excel-filter-actions"><button className="btn outline" type="button" onClick={finish}>ยกเลิก</button><button className="btn primary" type="button" onClick={()=>{onApply(options.every(value=>draft.includes(value))?undefined:draft);finish();}}>ตกลง</button></div>
  </div>, document.body);
}

function ProjectLink({ project }: { project: Project }) {
  if (!project.project_url) return <span className="project-link-missing">ยังไม่มีลิงก์</span>;
  return <a className="link project-link" href={project.project_url} target="_blank" rel="noreferrer noopener"
    aria-label={`เปิดผลงาน ${project.name} ในแท็บใหม่`}>เปิดผลงาน <ExternalLink size={14} aria-hidden="true"/></a>;
}

const WindowLabel = createContext("");
function ScoringWindowLabel() {
  return useContext(WindowLabel);
}

export default function Dashboard({ scoringWindow, ...props }: Props) {
  const { isLocked, countdown, closesAt, markClosed } = useScoringWindow(scoringWindow);
  const label = isLocked ? "ปิดรับคะแนนแล้ว" : countdown ? `เหลือ ${countdown}` : "เปิดรับคะแนน";
  return <WindowLabel.Provider value={label}>
    <DashboardContent {...props} isLocked={isLocked} closesAt={closesAt} markClosed={markClosed}/>
  </WindowLabel.Provider>;
}

const DashboardContent = memo(function DashboardContent({ actor, projects, own, drafts, summary, progress, reasonSummaries, isLocked, closesAt, markClosed }:
  Omit<Props, "scoringWindow"> & { isLocked: boolean; closesAt: number | null; markClosed: () => void }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("board");
  const eligibleProjects = useMemo(() => projects.filter(p => !p.disqualified), [projects]);
  const saved = useMemo(() => new Set(own.map(s => s.project_id)), [own]);
  const [selectedId, setSelected] = useState(() => eligibleProjects.find(p => !saved.has(p.id))?.id ?? eligibleProjects[0]?.id);
  const current = eligibleProjects.find(p => p.id === selectedId) ?? eligibleProjects[0];
  const selected = current?.id ?? "";
  const [edits, setEdits] = useState(new Map<string, { values: string[][]; reason: string; draftSaved: boolean }>());
  const draftMap = useMemo(() => new Map(drafts.map(d => [d.project_id, d])), [drafts]);
  const draft = draftMap.get(selected);
  const submitted = own.find(s => s.project_id === selected);
  const storedValues = useMemo(() => draft ? restoredDraft(draft) : submitted ? restoredSubScores(submitted) : blankSubScores(), [draft, submitted]);
  const edit = edits.get(selected);
  const values = edit?.values ?? storedValues;
  const reason = edit?.reason ?? draft?.reason ?? submitted?.reason ?? "";
  function updateEntry(nextValues: string[][], nextReason: string, draftSaved = false) {
    setEdits(old => new Map(old).set(selected, { values: nextValues, reason: nextReason, draftSaved }));
  }
  function hasDraft(id: string) {
    return edits.get(id)?.draftSaved ?? draftMap.has(id);
  }
  const [showReasons, setShowReasons] = useState(false);
  const [reasonFilter, setReasonFilter] = useState<"all" | "with" | "without">("all");
  const [search, setSearch] = useState("");
  const [columnFilters, setColumnFilters] = useState<ReportFilters>({});
  const [reportSort, setReportSort] = useState<ReportSort | null>(null);
  const [openFilter, setOpenFilter] = useState<{ key: ReportColumn; anchor: HTMLElement } | null>(null);
  const closeFilter = useCallback(()=>setOpenFilter(null), []);
  const [sending, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = sending || refreshing;
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [projectForm, setProjectForm] = useState({id: "", name: "", url: ""});
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [accountForm, setAccountForm] = useState({ username: "", displayName: "", password: "" });
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLElement>(null);
  const projectIdInput = useRef<HTMLInputElement>(null);

  const deletableProjects = projects.filter(p => !p.has_scoring_data);
  const allDeletableSelected = deletableProjects.length > 0 &&
    deletableProjects.every(p => selectedProjectIds.includes(p.id));
  const scoreMap = useMemo(() => new Map(summary.map(s => [s.project_id, s])), [summary]);
  const reasonMap = useMemo(() => new Map(reasonSummaries.map(s => [s.project_id, s.reasons])), [reasonSummaries]);
  const reportRows = useMemo<ReportRow[]>(() => projects.map(project => {
    const score = project.disqualified ? undefined : scoreMap.get(project.id);
    return { project, cells: {
      project: project.id + " · " + project.name,
      link: project.disqualified ? null : project.project_url ? "มีลิงก์" : "ยังไม่มีลิงก์",
      category_1: score ? Number(score.category_1) : null,
      category_2: score ? Number(score.category_2) : null,
      category_3: score ? Number(score.category_3) : null,
      total: score ? total(score) : null,
      judges: project.disqualified ? null : Number(score?.judge_count || 0),
      status: project.disqualified ? "ไม่ผ่านเงื่อนไข" : "มีสิทธิ์แข่งขัน",
      reasons: project.disqualified ? null : reasonMap.get(project.id)?.length ? "มีเหตุผลประกอบ" : "ไม่มีเหตุผลประกอบ"
    }};
  }), [projects, scoreMap, reasonMap]);
  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    const rows = reportRows.filter(({project, cells}) =>
      (reasonFilter === "all" || (reasonFilter === "with" ? cells.reasons === "มีเหตุผลประกอบ" : cells.reasons === "ไม่มีเหตุผลประกอบ")) &&
      (project.id.toLocaleLowerCase().includes(q) || project.name.toLocaleLowerCase().includes(q)) &&
      reportColumns.every(({key}) => columnFilters[key] === undefined || columnFilters[key]!.includes(cells[key]))
    );
    if (reportSort) rows.sort((a,b) => {
      if (reportSort.key!=="status" && Boolean(a.project.disqualified)!==Boolean(b.project.disqualified)) return Number(a.project.disqualified)-Number(b.project.disqualified);
      const av = a.cells[reportSort.key], bv = b.cells[reportSort.key];
      if (av === null || bv === null) return compareReportValues(av,bv);
      return compareReportValues(av,bv) * (reportSort.direction === "asc" ? 1 : -1);
    });
    return rows.map(row=>row.project);
  }, [reportRows, search, reasonFilter, columnFilters, reportSort]);
  const filterCount = Object.values(columnFilters).filter(values=>values!==undefined).length;
  const displayedColumns = reportColumns.filter(column=>column.key!=="reasons"||showReasons);
  function filterButton(column: typeof reportColumns[number], mobile = false) {
    const active = columnFilters[column.key] !== undefined;
    const sorted = reportSort?.key === column.key;
    return <button type="button" className={"excel-filter-trigger screen-only"+(active?" active":"")} aria-label={"กรอง "+column.label} aria-expanded={openFilter?.key===column.key} title={"กรอง "+column.label} onClick={e=>{const anchor=e.currentTarget;setOpenFilter(old=>old?.key===column.key&&old.anchor===anchor?null:{key:column.key,anchor});}}>
      {mobile&&column.label}{sorted&&<span aria-hidden="true">{reportSort?.direction==="asc"?"↑":"↓"}</span>}{active?<Filter size={14}/>:<ChevronDown size={14}/>}
    </button>;
  }
  const parsedValues = values.map(group => group.map(v => v.trim() === "" ? NaN : Number(v)));
  const categoryTotals = parsedValues.map(group => group.reduce((sum, v) => sum + (Number.isInteger(v) && v >= 0 && v <= 10 ? v : 0), 0));
  const currentTotal = categoryTotals.reduce((sum, score) => sum + score, 0);
  const filledByCategory = parsedValues.map(group => group.filter(v => Number.isInteger(v) && v >= 0 && v <= 10).length);
  const filledCount = filledByCategory.reduce((sum, count) => sum + count, 0);
  const oldScore = submitted?.sub_scores ? undefined : submitted;
  const completed = saved.size;
  const allFinished = progress.filter(j => j.completed >= eligibleProjects.length).length;
  const submittedToday = progress.filter(j => j.today_count > 0).length;
  const nextProject = eligibleProjects.find(p => p.id !== selected && !saved.has(p.id));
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
      if (response.status === 423) markClosed();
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
    if (await request("/api/score/draft", {projectId:selected,subScores:values,reason})) {
      updateEntry(values, reason, true);
      setNotice({text:"บันทึกฉบับร่างแล้ว กลับมาแก้ต่อภายหลังได้ และยังไม่ถูกนำไปรวมคะแนน"});
    }
  }
  async function save() {
    if (!isValidSubScores(parsedValues)) {
      const invalid = Array.from(editor.current?.querySelectorAll<HTMLInputElement>("input[type=number]") ?? [])
        .find(input => input.value === "" || !input.validity.valid);
      const group = invalid?.closest("details");
      if (group) group.open = true;
      invalid?.focus();
      setNotice({text:"กรอกคะแนนให้ครบทั้ง 18 ข้อย่อย ข้อละจำนวนเต็ม 0 ถึง 10 คะแนน", bad:true}); return;
    }
    if (await request("/api/score", {projectId:selected,subScores:parsedValues,reason})) {
      setNotice({text:"บันทึกคะแนนเรียบร้อย สามารถกลับมาแก้ไขได้ก่อนปิดรับคะแนน"});
      startTransition(() => {
        router.refresh();
        setEdits(old => {
          const next = new Map(old);
          next.delete(selected);
          return next;
        });
      });
    }
  }
  async function deleteSelectedProjects() {
    if (!selectedProjectIds.length) return;
    const names = projects.filter(p => selectedProjectIds.includes(p.id)).map(p => `${p.id} ${p.name}`);
    if (!window.confirm(`ยืนยันลบผลงาน ${selectedProjectIds.length} รายการ?\n\n${names.join("\n")}\n\nลบแล้วไม่สามารถกู้คืนรายการผลงานได้ ระบบจะปฏิเสธการลบหากรายการใดมีคะแนน ประวัติ หรือฉบับร่าง`)) return;
    await adminAction({ action: "deleteProjects", ids: selectedProjectIds });
  }
  async function adminAction(payload: Record<string,unknown>) {
    if (await request("/api/admin", payload)) window.location.reload();
  }
  function switchTab(next: Tab) {
    if (next === tab) return;
    setOpenFilter(null);
    setTab(next);
    window.scrollTo(0, 0);
  }

  function selectProject(id: string) {
    setSelected(id);
    setNotice(null);
  }

  const navItems = navigation.filter(item => item.id !== "admin" || actor.role === "admin");
  const feedback = notice && <div className={"notice screen-only "+(notice.bad?"notice-bad":"notice-ok")}>
    {notice.bad?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}
    <span role="status">{notice.text}</span>
    <button type="button" aria-label="ปิดข้อความแจ้งเตือน" onClick={()=>setNotice(null)}>×</button>
  </div>;

  return <div className="dashboard">
    <aside className="sidebar screen-only">
      <div className="side-brand"><div className="brand-icon"><MessagesSquare size={21}/></div>ST-COMPET</div>
      <nav className="side-nav" aria-label="เมนูหลัก">
        {navItems.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={tab===id?"page":undefined} onClick={()=>switchTab(id)}><Icon size={18}/> {label}</button>)}
      </nav>
      <div className="side-bottom"><div className="user-card">
        <div className="avatar-fallback">{actor.displayName.charAt(0).toUpperCase()}</div>
        <div className="user-info"><strong>{actor.displayName}</strong><span>{actor.role==="admin"?"กรรมการ / ผู้ดูแลระบบ":"กรรมการ"}</span></div>
      </div><button className="signout" onClick={()=>signOut({callbackUrl:"/"})}><LogOut size={17}/> ออกจากระบบ</button></div>
    </aside>

    <main className="main-content">
      <header className="topbar screen-only">
        <div className="mobile-brand"><MessagesSquare size={18}/> <span>ST-COMPET<small>ประกวด SillyTavern</small></span></div>
        <div className="top-title">การประกวดผลงาน SillyTavern</div>
        <div className={"status-pill "+(isLocked?"status-locked":"status-open")}>{isLocked?<Lock size={14}/>:closesAt!==null?<Clock3 size={14}/>:<span className="live-dot"/>}<ScoringWindowLabel/></div>
        <button className="btn mobile-signout" type="button" aria-label="ออกจากระบบ" title="ออกจากระบบ" onClick={()=>signOut({callbackUrl:"/"})}><LogOut size={18}/></button>
      </header>
      <nav className="mobile-tabs screen-only" aria-label="เมนูหลัก">
        {navItems.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={tab===id?"page":undefined} onClick={()=>switchTab(id)}><Icon size={17}/> {label}</button>)}
      </nav>
      <div className="content">
        {tab!=="judge"&&feedback}
        {tab==="board"&&<>
          <div className="board-layout">
          <section className="personal-score card-surface">
            <div className="board-title">
              <p>{new Intl.DateTimeFormat("th-TH",{timeZone:"Asia/Bangkok",day:"numeric",month:"long",year:"numeric"}).format(new Date())}</p>
              <h1>กระดานกรรมการวันนี้</h1>
            </div>
            <div className="board-progress">
              <h2>ผลงานที่คุณส่งคะแนนแล้ว</h2>
              <p className="personal-total">{completed}<span> / {eligibleProjects.length} ผลงาน</span></p>
              <progress aria-label="ผลงานที่คุณส่งคะแนนแล้ว" value={completed} max={eligibleProjects.length || 1}/>
            </div>
            {eligibleProjects.length>0&&<button className="btn board-action" onClick={()=>switchTab("judge")}>
              {isLocked || completed===eligibleProjects.length ? "ดูคะแนนของฉัน" : "ไปลงคะแนน"} <ArrowRight size={17}/>
            </button>}
          </section>
          <div>
          <section className="panel today-board"><div className="panel-head today-board-head"><h2>บันทึกคะแนนวันนี้</h2><strong>{submittedToday}/{progress.length} คน</strong></div>
            <div className="today-judges">{judges.map(j=><div className="today-judge" key={j.username}>
              <div className={"today-person-icon "+(j.today_count>0?"today-person-done":"")}>{j.display_name.slice(0,1).toUpperCase()}</div>
              <div className="today-judge-info"><strong>{j.display_name}</strong><span>ให้คะแนนแล้ว {j.completed}/{eligibleProjects.length} ผลงาน</span></div>
              <span className={"today-state "+(j.today_count>0?"today-success":"today-pending")}>{j.today_count>0?<><CheckCircle2 size={15}/> วันนี้ {j.today_count} ผลงาน</>:<><Clock3 size={15}/> ยังไม่กรอกวันนี้</>}</span>
            </div>)}</div>
          </section>
          <p className="report-note">นับผลงานที่ส่งหรือแก้คะแนนวันนี้ตามเวลาประเทศไทย</p>
          </div></div>
        </>}

        {tab==="judge"&&<>
          <div className="page-heading"><h1>ลงคะแนนผลงาน</h1></div>
          <div className="judge-layout">
            {eligibleProjects.length>0&&<section className="panel project-list-panel"><div className="panel-head"><h2>เลือกผลงาน</h2><span>ส่งแล้ว {completed}/{eligibleProjects.length}</span></div>
              <div className="progress-track" aria-hidden="true"><div style={{width:`${completed/eligibleProjects.length*100}%`}}/></div>
              <select className="project-select" aria-label="เลือกผลงาน" value={selected} onChange={e=>selectProject(e.target.value)}>
                {eligibleProjects.map(p=><option key={p.id} value={p.id}>{p.id} · {p.name}{hasDraft(p.id)?" (ฉบับร่าง)":saved.has(p.id)?" (ส่งแล้ว)":""}</option>)}
              </select>
              <div className="project-list">{eligibleProjects.map(p=><button key={p.id} className={"project-option "+(selected===p.id?"selected":"")} aria-pressed={selected===p.id} onClick={()=>selectProject(p.id)}>
                <div className="project-code">{p.id}</div><div className="project-meta"><strong>{p.name}</strong></div>{hasDraft(p.id)?<span className="draft-chip">ฉบับร่าง</span>:saved.has(p.id)?<CheckCircle2 className="done-icon" size={18}/>:<ArrowRight size={16} className="arrow-icon"/>}
              </button>)}</div>
            </section>}
            {current ? <FloatingScoreSheet projectName={current.name} timeLabel={closesAt !== null || isLocked ? <ScoringWindowLabel/> : null} projectLink={<ProjectLink project={current}/>}
              heading={<div className="sheet-title">
                <div className="inline-meta"><span className="tag">{current.id}</span>
                  <span className={"entry-state "+(saved.has(selected)&&!hasDraft(selected)?"entry-done":"")}>{hasDraft(selected)?"ฉบับร่าง":saved.has(selected)?"ส่งแล้ว":"รอลงคะแนน"}</span>
                </div>
                <h2 ref={editorHeading} tabIndex={-1}>{current.name}</h2>
              </div>}>
            <section className="panel editor-panel" ref={editor}>
              {oldScore&&<div className="rubric-legacy-note" role="note"><AlertCircle size={18}/> ผลงานนี้เคยให้คะแนนแบบรวมหมวดแล้ว ({oldScore.category_1} + {oldScore.category_2} + {oldScore.category_3} คะแนน) คะแนนเก่ายังเก็บไว้และถูกนำมารวมในคะแนนเต็ม 900 ตามยอดเดิม โดยไม่เปลี่ยนข้อมูล หากต้องการให้คะแนนตามเกณฑ์ย่อยใหม่จึงค่อยลงครบ 18 ข้อ</div>}
              <div className="rubric-progress"><strong>กรอกแล้ว {filledCount}/18 ข้อ</strong> <span>ข้อละ 0–10 คะแนน</span>
                <progress value={filledCount} max={18} aria-label="ความคืบหน้าในการกรอกคะแนน"/>
              </div>
              <div className="score-fields">
                {RUBRIC.map((group, groupIndex) => <details className="collapse collapse-arrow rubric-group" key={groupIndex} open={groupIndex===0}>
                  <summary className="collapse-title rubric-group-heading">
                    <span>{group.title}</span>
                    <span className="rubric-count">{filledByCategory[groupIndex]}/{group.criteria.length} ข้อ</span>
                  </summary>
                  <div className="collapse-content rubric-criteria">
                    {group.criteria.map((criterion, criterionIndex) => <div className="rubric-criterion" key={criterionIndex}>
                      <label htmlFor={`score-${groupIndex}-${criterionIndex}`}><span>{groupIndex + 1}.{criterionIndex + 1}</span> {criterion}</label>
                      <div className="score-input-wrap">
                        <input id={`score-${groupIndex}-${criterionIndex}`} type="number" min="0" max="10" step="1"
                          inputMode="numeric" disabled={isLocked || busy}
                          value={values[groupIndex]?.[criterionIndex] ?? ""}
                          onChange={e => {
                            const next = values.map(group => [...group]);
                            next[groupIndex][criterionIndex] = e.target.value;
                            updateEntry(next, reason);
                          }}/>
                        <span>/ 10</span>
                      </div>
                    </div>)}
                    <p className="rubric-total">คะแนนหมวดนี้ <strong>{categoryTotals[groupIndex]}/60</strong></p>
                  </div>
                </details>)}
              </div>
              <details className="collapse collapse-arrow judge-reason">
                <summary className="collapse-title">เหตุผลประกอบ <span>{reason ? "มีข้อความ" : "ไม่บังคับ"}</span></summary>
                <div className="collapse-content">
                <textarea aria-label="เหตุผลประกอบการให้คะแนน" rows={4} maxLength={1000} disabled={isLocked||busy}
                  value={reason} onChange={e=>updateEntry(values, e.target.value)}/>
                <div className="reason-help">{reason.length}/1,000 ตัวอักษร</div>
                </div>
              </details>
              <div className="score-footer"><div><span>{filledCount<18?"คะแนนชั่วคราว":"คะแนนรวมของคุณ"}</span><strong>{currentTotal} <small>/ 180</small></strong></div><div className="score-actions"><button disabled={busy||isLocked} className="btn outline" onClick={saveDraft}>บันทึกฉบับร่าง</button><button disabled={busy||isLocked} className="btn primary" onClick={save}>{busy?"กำลังบันทึก…":saved.has(selected)?"อัปเดตคะแนน":"ส่งคะแนนจริง"}</button></div></div>
              {feedback}
              {isLocked?<p className="hint"><Lock size={15}/> ปิดรับคะแนนแล้ว</p>:<p className="hint">รายงานใช้เฉพาะคะแนนที่ส่งจริง</p>}
              {nextProject&&<button className="next-link" onClick={e=>{
                selectProject(nextProject.id);
                const heading = e.currentTarget.ownerDocument.querySelector<HTMLElement>(".floating-sheet header strong");
                (heading ?? editorHeading.current)?.focus();
              }}>ไปยังผลงานที่ยังไม่ได้ให้คะแนน <ArrowRight size={16}/></button>}
            </section>
            </FloatingScoreSheet> : <div className="panel empty-state">ไม่มีผลงานที่มีสิทธิ์ลงคะแนน</div>}
          </div>
        </>}

        {tab==="report"&&<>
          <div className="page-heading report-heading"><h1>สรุปผลคะแนน</h1><button className="btn outline screen-only" onClick={()=>window.print()}><Printer size={17}/> พิมพ์ / PDF</button></div>
          <div className="report-banner"><div><strong>รายงานคะแนนการแข่งขัน</strong><p>คะแนนรวมกรรมการ 5 คน เต็ม 900 คะแนน</p></div></div>
          <div className="report-controls screen-only">
            <div className="report-search-row">
              <div className="searchbox"><Search size={17}/><input type="search" aria-label="ค้นหาผลงาน" placeholder="ค้นหาชื่อหรือรหัสผลงาน" value={search} onChange={e=>setSearch(e.target.value)}/></div>
              <span className="filter-count">{visible.length}/{projects.length} ผลงาน</span>
            </div>
            <div className="excel-filter-toolbar">
              <span>{filterCount ? `กรอง ${filterCount} คอลัมน์` : "เลือกกรองจากหัวคอลัมน์"}{reportSort?" · กำลังเรียงข้อมูล":""}</span>
              <button type="button" className="btn outline" disabled={!filterCount&&!reportSort&&!search&&reasonFilter==="all"} onClick={()=>{setColumnFilters({});setReportSort(null);setSearch("");setReasonFilter("all");setOpenFilter(null);}}>ล้างตัวกรองทั้งหมด</button>
            </div>
            <div className="excel-mobile-filters">{displayedColumns.map(column=><span key={column.key}>{filterButton(column,true)}</span>)}</div>
            <details className="collapse collapse-arrow report-filters">
              <summary className="collapse-title">ตัวกรองรายงาน{(reasonFilter!=="all"||showReasons)&&<span>กำลังใช้</span>}</summary>
              <div className="collapse-content filter-bar">
                <label className="reason-filter">กรองเหตุผล<select value={reasonFilter} onChange={e=>setReasonFilter(e.target.value as typeof reasonFilter)}>
                  <option value="all">ทุกผลงาน</option><option value="with">มีเหตุผลประกอบ</option><option value="without">ไม่มีเหตุผลประกอบ</option>
                </select></label>
                <label className="reason-toggle"><input type="checkbox" checked={showReasons} onChange={e=>{setShowReasons(e.target.checked);if(!e.target.checked){setColumnFilters(old=>({...old,reasons:undefined}));setReportSort(old=>old?.key==="reasons"?null:old);setOpenFilter(null);}}}/> แสดงเหตุผลในรายงาน</label>
              </div>
            </details>
          </div>
          <div className="panel table-panel"><div className="table-scroll">
            <table className="score-table" role="table" aria-label="ผลคะแนนที่ส่งจริง">
              <thead role="rowgroup"><tr role="row">
                {displayedColumns.map(column=><th key={column.key} role="columnheader" scope="col" className={column.key==="reasons"?"report-reasons-col":undefined} aria-sort={reportSort?.key===column.key?(reportSort.direction==="asc"?"ascending":"descending"):undefined}>
                  {column.label} {"unit" in column&&<small>{column.unit}</small>} {filterButton(column)}
                </th>)}
              </tr></thead>
              <tbody role="rowgroup">{visible.map(p=>{
                const s=p.disqualified?undefined:scoreMap.get(p.id);
                const reasons=p.disqualified?undefined:reasonMap.get(p.id);
                return <tr key={p.id} role="row" className={p.disqualified?"disqualified-row":undefined}>
                  <td role="cell"><div className="report-project"><span className="report-id">{p.id}</span><strong>{p.name}</strong></div></td>
                  <td role="cell">{p.disqualified?<span className="muted">—</span>:<ProjectLink project={p}/>}</td>
                  <td role="cell"><span className="mobile-cell-label" aria-hidden="true">น่าสนใจ /300</span>{s?fmt(Number(s.category_1)):"—"}</td>
                  <td role="cell"><span className="mobile-cell-label" aria-hidden="true">สร้างสรรค์ /300</span>{s?fmt(Number(s.category_2)):"—"}</td>
                  <td role="cell"><span className="mobile-cell-label" aria-hidden="true">สมบูรณ์ /300</span>{s?fmt(Number(s.category_3)):"—"}</td>
                  <td role="cell"><span className="mobile-cell-label" aria-hidden="true">รวม /900</span><strong className="total-cell">{s?fmt(total(s)):"—"}</strong></td>
                  <td role="cell"><span className="mobile-cell-label" aria-hidden="true">กรรมการ</span><span className={"count-badge "+(s && Number(s.judge_count)>=JUDGE_COUNT?"complete":"")}>{p.disqualified?"—":(s?.judge_count||0)+"/"+JUDGE_COUNT}</span></td>
                  <td role="cell" className="eligibility-cell"><span className="mobile-cell-label" aria-hidden="true">สถานะ</span><span className={p.disqualified?"eligibility-badge disqualified":"eligibility-badge"}>{p.disqualified?"ไม่ผ่านเงื่อนไข":"มีสิทธิ์แข่งขัน"}</span></td>
                  {showReasons&&<td role="cell" className="reason-report-cell"><span className="mobile-cell-label" aria-hidden="true">เหตุผลประกอบคะแนน</span>{p.disqualified?"—":reasons?.length ? <ul>{reasons.map((text,i)=><li key={i}>{text}</li>)}</ul> : <span className="muted">ไม่ระบุเหตุผล</span>}</td>}
                </tr>;
              })}</tbody>
            </table>
            {!visible.length&&<div className="empty-state">ไม่พบผลงานที่ตรงกับตัวกรอง</div>}
          </div></div>
          {openFilter&&<ReportFilterMenu key={openFilter.key} column={reportColumns.find(c=>c.key===openFilter.key)!} anchor={openFilter.anchor}
            options={[...new Set(reportRows.map(row=>row.cells[openFilter.key]))].sort(compareReportValues)}
            selected={columnFilters[openFilter.key]} sort={reportSort}
            onApply={values=>setColumnFilters(old=>({...old,[openFilter.key]:values}))}
            onSort={direction=>setReportSort(direction?{key:openFilter.key,direction}:null)}
            onClose={closeFilter}/>}
          <p className="report-note">รายงานรวมเฉพาะคะแนนที่ส่งจริงของผลงานที่มีสิทธิ์แข่งขัน ผลงานที่ไม่ผ่านเงื่อนไขจะซ่อนคะแนนและเหตุผลโดยไม่ลบข้อมูลเดิม</p>
        </>}

        {tab==="admin"&&actor.role==="admin"&&<>
          <div className="page-heading"><h1>จัดการระบบ</h1></div>
          <section className="panel admin-section">
            <div className="admin-section-title"><div><h2>สถานะการลงคะแนน</h2><p>เมื่อถึงเวลาปิด ระบบจะหยุดรับทั้งคะแนนจริงและฉบับร่าง</p></div>
              <button disabled={busy} className={"btn "+(isLocked?"primary":"outline")} onClick={()=>adminAction({action:"lock",locked:!isLocked})}>{isLocked?<Unlock size={17}/>:<Lock size={17}/>} {isLocked?"เปิดแบบไม่กำหนดเวลา":"ปิดรับคะแนนทันที"}</button>
            </div>
            <form className="deadline-form" onSubmit={e=>{
              e.preventDefault();
              const localTime = new FormData(e.currentTarget).get("deadline");
              const deadline = Date.parse(localTime + "+07:00");
              if (!Number.isFinite(deadline)) { setNotice({text:"กรุณาระบุวันและเวลาปิดรับคะแนน",bad:true}); return; }
              void adminAction({ action:"lock", locked:false, closesAt:deadline });
            }}>
              <label>ปิดรับคะแนนวันที่ (เวลาไทย)
                <input type="datetime-local" name="deadline" required key={closesAt}
                  defaultValue={closesAt===null?"":new Date(closesAt+7*3600000).toISOString().slice(0,16)}/>
              </label>
              <button className="btn primary" disabled={busy}>{isLocked?"เปิดรับถึงเวลานี้":"บันทึกเวลาปิด"}</button>
              {!isLocked&&closesAt!==null&&<button type="button" className="btn outline" disabled={busy} onClick={()=>adminAction({action:"lock",locked:false})}>ยกเลิกเวลาปิด</button>}
            </form>
            <div className="admin-stats"><span>กรรมการให้ครบแล้ว <b>{allFinished}/{progress.length}</b></span><span>ผลงานทั้งหมด <b>{projects.length}</b></span></div>
          </section>
          <div className="admin-grid"><details className="panel admin-section collapse collapse-arrow">
            <summary className="collapse-title">จัดการผลงาน <span>{projects.length} ผลงาน</span></summary>
            <div className="collapse-content">
            <form className="admin-form" onSubmit={e=>{e.preventDefault();adminAction({action:"project",...projectForm});}}><label>รหัสผลงาน<input ref={projectIdInput} required placeholder="เช่น A12" value={projectForm.id} onChange={e=>setProjectForm(x=>({...x,id:e.target.value}))}/></label><label>ชื่อผลงาน<input required value={projectForm.name} onChange={e=>setProjectForm(x=>({...x,name:e.target.value}))}/></label><label>ลิงก์ผลงาน<input type="url" placeholder="https://" value={projectForm.url} onChange={e=>setProjectForm(x=>({...x,url:e.target.value}))}/></label><button disabled={busy} className="btn primary" type="submit"><Plus size={17}/> เพิ่ม / บันทึกผลงาน</button></form>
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
              <div><strong>{p.name}</strong><ProjectLink project={p}/>{p.disqualified?<small className="eligibility-badge disqualified">ไม่ผ่านเงื่อนไข</small>:null}{p.has_scoring_data&&<small>มีข้อมูลคะแนนหรือฉบับร่าง (ป้องกันการลบ)</small>}</div>
              <button disabled={busy} onClick={()=>{setProjectForm({id:p.id,name:p.name,url:p.project_url??""});projectIdInput.current?.focus();}}>แก้ไข</button>
              <button type="button" className="eligibility-action" disabled={busy} onClick={()=>{if(window.confirm(p.disqualified?`คืนสิทธิ์ให้ ${p.id} ${p.name}? คะแนนเดิมจะแสดงอีกครั้ง`:`ตัดสิทธิ์ ${p.id} ${p.name}? คะแนนและเหตุผลจะถูกซ่อน แต่ข้อมูลเดิมไม่ถูกลบ`))void adminAction({action:"setDisqualified",id:p.id,disqualified:!p.disqualified});}}>{p.disqualified?"คืนสิทธิ์":"ตัดสิทธิ์"}</button>
              <button aria-label={`ลบ ${p.name}`} title={p.has_scoring_data?"ไม่สามารถลบผลงานที่มีคะแนนหรือประวัติได้":"ลบผลงานนี้"}
                className="delete-btn" disabled={busy||Boolean(p.has_scoring_data)}
                onClick={()=>{if(window.confirm(`ยืนยันลบ ${p.id} ${p.name}? ลบแล้วกู้คืนรายการไม่ได้`))adminAction({action:"deleteProject",id:p.id});}}>
                <Trash2 size={16}/>
              </button>
            </div>)}</div>
            </div>
          </details>
          <details className="panel admin-section collapse collapse-arrow">
            <summary className="collapse-title">กรรมการ <span>{progress.length} คน</span></summary>
            <div className="collapse-content">
            <form className="judge-form account-form" onSubmit={e=>{e.preventDefault();adminAction({action:"addJudge",...accountForm});}}>
              <label>ชื่อผู้ใช้<input value={accountForm.username} onChange={e=>setAccountForm(x=>({...x,username:e.target.value}))} required autoComplete="off"/></label>
              <label>ชื่อที่แสดง<input value={accountForm.displayName} onChange={e=>setAccountForm(x=>({...x,displayName:e.target.value}))} required/></label>
              <label>รหัสผ่านใหม่ (อย่างน้อย 12 ตัวอักษร)<input type="password" minLength={12} value={accountForm.password} onChange={e=>setAccountForm(x=>({...x,password:e.target.value}))} required autoComplete="new-password"/></label>
              <button disabled={busy} className="btn primary" type="submit"><Plus size={17}/> เพิ่ม / เปลี่ยนรหัส</button>
            </form>
            <div className="admin-items">{progress.map(j=><div key={j.username}><div className="judge-avatar">{j.display_name.charAt(0).toUpperCase()}</div><div><strong>{j.display_name}</strong><small>{j.completed}/{eligibleProjects.length} ผลงาน • @{j.username} • วันนี้ {j.today_count} ผลงาน</small></div><span className={"progress-dot "+(j.completed===eligibleProjects.length?"complete":"")}/><button aria-label={`ถอดสิทธิ์ ${j.display_name}`} className="delete-btn" onClick={()=>{if(confirm(`ถอดกรรมการ ${j.display_name} และลบคะแนนทั้งหมดของกรรมการคนนี้?`))adminAction({action:"removeJudge",username:j.username});}}><Trash2 size={16}/></button></div>)}</div>
            </div>
          </details></div>
        </>}
      </div>
    </main>
  </div>;
});
