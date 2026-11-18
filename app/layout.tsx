import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "ST-COMPET | ระบบกรรมการ", description: "ระบบให้คะแนนการแข่งขันสำหรับกรรมการและผู้จัดงาน" };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="th"><body>{children}</body></html>;
}