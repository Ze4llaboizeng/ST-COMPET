import { useCallback, useEffect, useState } from "react";
import type { ScoringWindow } from "@/lib/scoring-window";

export function useScoringWindow(initial: ScoringWindow) {
  const [schedule, setSchedule] = useState(initial);
  const [now, setNow] = useState(initial.serverNow);

  useEffect(() => {
    setSchedule(initial);
    setNow(initial.serverNow);
    const controller = new AbortController();
    let pending = false;
    async function sync() {
      const pip = (window as Window & { documentPictureInPicture?: { window: Window | null } }).documentPictureInPicture;
      if (pending || (document.hidden && !pip?.window)) return;
      pending = true;
      try {
        const response = await fetch("/api/score", { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const latest: ScoringWindow = await response.json();
          if (!controller.signal.aborted) {
            setNow(latest.serverNow);
            setSchedule(latest);
          }
        }
      } catch { /* Keep counting from the last server time while offline. */ }
      finally { pending = false; }
    }
    // A scheduled deadline needs a fresh server clock after hydration.
    if (!initial.locked && initial.closesAt !== null) void sync();
    const poll = window.setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      controller.abort();
      window.clearInterval(poll);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [initial]);

  useEffect(() => {
    if (schedule.locked || schedule.closesAt === null) return;
    const offset = schedule.serverNow - Date.now();
    const tick = window.setInterval(() => {
      const currentTime = Date.now() + offset;
      setNow(currentTime);
      if (currentTime >= schedule.closesAt!) window.clearInterval(tick);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [schedule]);

  const seconds = Math.max(0, Math.ceil(((schedule.closesAt ?? now) - now) / 1000));
  const isLocked = schedule.locked || (schedule.closesAt !== null && seconds === 0);
  const countdown = !isLocked && schedule.closesAt !== null
    ? [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n=>String(n).padStart(2,"0")).join(":")
    : null;
  const markClosed = useCallback(() => setSchedule(previous => ({ ...previous, locked: true })), []);
  return { isLocked, countdown, closesAt: schedule.closesAt, markClosed };
}
