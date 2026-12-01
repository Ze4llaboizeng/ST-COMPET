"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Trophy } from "lucide-react";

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
    <div className="brand-badge"><Trophy size={27}/></div>
    <h1>ST-COMPET</h1>
    <p>เข้าสู่ระบบสำหรับกรรมการและผู้จัดการแข่งขัน</p>
    <form onSubmit={login} className="login-form">
      <label htmlFor="username">ชื่อผู้ใช้</label>
      <input id="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={e=>setUsername(e.target.value)}/>
      <label htmlFor="password">รหัสผ่าน</label>
      <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>
      {error&&<div className="login-error" role="alert">{error}</div>}
      <button className="btn primary login-btn" disabled={busy} type="submit">{busy?"กำลังเข้าสู่ระบบ...":"เข้าสู่ระบบ"}</button>
    </form>
    <small>รับชื่อผู้ใช้และรหัสผ่านได้จากผู้จัดการแข่งขัน</small>
  </div></main>;
}
