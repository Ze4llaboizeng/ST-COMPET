import { getActor } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Trophy, ShieldCheck, LockKeyhole } from "lucide-react";
export const dynamic = "force-dynamic";
export default async function Home() {
  const actor = await getActor();
  if (actor) redirect("/dashboard");
  return <main className="login-wrap"><div className="login-card">
    <div className="brand-badge"><Trophy size={27}/></div>
    <div className="eyebrow">JUDGING WORKSPACE</div>
    <h1>ST-COMPET<span className="brand-dot">.</span></h1>
    <p className="muted">ระบบให้คะแนนการแข่งขันสำหรับกรรมการและผู้จัดงานเท่านั้น</p>
    <div className="login-points"><div><ShieldCheck size={18}/> เฉพาะบัญชีกรรมการที่ได้รับอนุญาต</div><div><LockKeyhole size={18}/> คะแนนและรายงานไม่เปิดสาธารณะ</div></div>
    <a className="btn primary login-btn" href="/api/auth/signin/discord">เข้าสู่ระบบด้วย Discord <span>↗</span></a>
    <small>หากยังไม่ได้รับสิทธิ์ โปรดติดต่อผู้จัดการแข่งขัน</small>
  </div></main>;
}