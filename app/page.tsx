"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowRight, Drama, MessagesSquare, Sparkle } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const result = await signIn("credentials", { username, password, redirect: false });
      if (result?.error || !result?.ok) { setError("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกพักชั่วคราว"); return; }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("เกิดข้อผิดพลาดในการเข้าสู่ระบบ");
    } finally { setBusy(false); }
  }
  return <main className="login-wrap"><div className="login-card">
    <div className="login-identity card-surface">
      <div className="brand-badge"><MessagesSquare size={25}/></div>
      <div className="character-print" aria-hidden="true"><Sparkle size={14}/><Drama size={78} strokeWidth={1.2}/><Sparkle size={14}/></div>
      <div className="login-brand"><strong className="login-wordmark">ST-COMPET</strong><span>การประกวดผลงาน SillyTavern</span></div>
    </div>
    <div className="login-fields">
    <h1>เข้าสู่ระบบ</h1>
    <p>สำหรับกรรมการและผู้จัดการแข่งขัน</p>
    <form onSubmit={login} className="login-form">
      <label htmlFor="username">ชื่อผู้ใช้</label>
      <input id="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={e=>setUsername(e.target.value)}/>
      <label htmlFor="password">รหัสผ่าน</label>
      <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>
      {error&&<div className="login-error" role="alert">{error}</div>}
      <button className="btn primary login-btn" disabled={busy} type="submit">{busy?"กำลังเข้าสู่ระบบ...":"เข้าสู่ระบบ"}<ArrowRight size={18} aria-hidden="true"/></button>
    </form>
    <small>รับชื่อผู้ใช้และรหัสผ่านได้จากผู้จัดการแข่งขัน</small>
    </div>
  </div></main>;
}
