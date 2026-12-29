"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

export function RefreshControl() {
  const router = useRouter();
  const [automatic, setAutomatic] = useState(false);
  const [pending, startTransition] = useTransition();
  function refresh() { startTransition(() => router.refresh()); }
  useEffect(() => {
    if (!automatic) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") startTransition(() => router.refresh()); }, 60000);
    return () => window.clearInterval(timer);
  }, [automatic, router]);
  return <div className="refresh-controls"><label className="toggle"><input type="checkbox" name="automatic" checked={automatic} onChange={(event) => setAutomatic(event.target.checked)} />60초 자동 갱신</label>
    <button className="button" disabled={pending} aria-busy={pending} onClick={refresh}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 10a8 8 0 1 0-1 6M20 4v6h-6" />
      </svg>
      <span aria-live="polite">{pending ? "조회 중…" : "새로고침"}</span>
    </button>
  </div>;
}
