"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PictureInPicture2, X } from "lucide-react";

type PipHost = Window & {
  documentPictureInPicture?: {
    requestWindow(options: { width: number; height: number }): Promise<Window>;
  };
};

export default function FloatingScoreSheet({ children, projectName, projectLink, timeLabel, heading }: {
  children: ReactNode;
  projectName: string;
  projectLink: ReactNode;
  timeLabel: string | null;
  heading: ReactNode;
}) {
  const [pip, setPip] = useState<Window | null>(null);
  const [message, setMessage] = useState("");
  const [opening, setOpening] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const activeWindow = useRef<Window | null>(null);

  useEffect(() => () => { activeWindow.current?.close(); }, []);

  async function openSheet() {
    const api = (window as PipHost).documentPictureInPicture;
    if (!api) {
      setMessage("เบราว์เซอร์นี้เปิดฟอร์มลอยข้ามแท็บไม่ได้ คุณเปิดผลงานในแท็บใหม่แล้วกลับมากรอกคะแนนที่นี่ได้");
      return;
    }
    setOpening(true);
    setMessage("");
    try {
      const child = await api.requestWindow({ width: 410, height: 550 });
      if (!openButton.current) { child.close(); return; }
      activeWindow.current = child;
      child.addEventListener("pagehide", () => {
        activeWindow.current = null;
        setPip(null);
        openButton.current?.focus({ preventScroll: true });
      }, { once: true });
      child.document.documentElement.lang = "th";
      child.document.title = "ลงคะแนน • ST-COMPET";
      for (const style of document.querySelectorAll('style, link[rel="stylesheet"]')) {
        child.document.head.appendChild(style.cloneNode(true));
      }
      setPip(child);
    } catch {
      activeWindow.current?.close();
      setMessage("เปิดหน้าต่างลอยไม่ได้ ลองอีกครั้งหรือกรอกคะแนนบนหน้านี้");
    } finally {
      setOpening(false);
    }
  }

  return <div className="sheet-container">
    <div className="sheet-cover">{heading}
    <div className="sheet-controls">
      {projectLink}
      <button type="button" className="btn outline" ref={openButton} disabled={opening}
        onClick={pip ? () => pip.close() : openSheet}>
        <PictureInPicture2 size={17}/>{pip ? "ปิดหน้าต่างลอย" : "ลอยหน้าต่างคะแนน"}
      </button>
    </div>
    {message && <p role="status" className="sheet-message">{message}</p>}
    </div>
    {pip ? createPortal(<main className="floating-sheet">
      <header><strong tabIndex={-1}>{projectName}</strong>{timeLabel&&<span className="pip-time">{timeLabel}</span>}<button type="button" className="btn outline" onClick={()=>pip.close()}><X size={16}/> ปิด</button></header>
      <div className="floating-project-link">{projectLink}</div>
      {children}
    </main>, pip.document.body) : children}
  </div>;
}
