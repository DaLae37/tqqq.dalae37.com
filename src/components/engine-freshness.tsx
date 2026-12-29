"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { EnabledBadge, StatusBadge, modeTone } from "@/components/status-badge";

const Freshness = createContext<"fresh" | "stale" | "unknown">("unknown");
const checkLifetime = 120000;

export function EngineFreshness({ checkedAt, renderedAt, children }: { checkedAt?: string | null; renderedAt: number; children: React.ReactNode }) {
  const expiresAt = checkedAt ? Date.parse(checkedAt) + checkLifetime : null;
  const [expiredCheck, setExpiredCheck] = useState<string | null>(null);
  const state = expiresAt == null ? "unknown" : expiresAt <= renderedAt || expiredCheck === checkedAt ? "stale" : "fresh";
  useEffect(() => {
    if (state !== "fresh" || !checkedAt || expiresAt == null) return;
    // Account for late hydration or a restored page. A slow client clock must not extend the server's remaining time.
    const now = Date.now();
    const remaining = Math.min(checkLifetime, expiresAt - Math.max(now, renderedAt));
    const deadline = now + remaining;
    const expire = () => setExpiredCheck(checkedAt);
    if (remaining <= 0) { expire(); return; }
    const resume = () => { if (Date.now() >= deadline) expire(); };
    const timer = window.setTimeout(expire, remaining);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, [state, checkedAt, expiresAt, renderedAt]);
  return <Freshness.Provider value={state}>{children}</Freshness.Provider>;
}

export function EngineModeBadge({ mode, detailed }: { mode: string; detailed?: boolean }) {
  const state = useContext(Freshness);
  return <StatusBadge tone={state === "fresh" ? modeTone(mode) : "neutral"}>{detailed ? mode : mode.toUpperCase()}
    {state === "stale" ? " / 마지막 점검 후 2분 경과" : state === "unknown" ? " / 점검 시각 미제공" : ""}</StatusBadge>;
}

export function OrderAvailability({ enabled, observing }: { enabled?: boolean; observing?: boolean }) {
  const state = useContext(Freshness);
  if (enabled == null) return <StatusBadge tone="neutral">확인 불가</StatusBadge>;
  if (state !== "fresh") return <StatusBadge tone="neutral">확인 필요</StatusBadge>;
  return <><EnabledBadge value={enabled} />{observing && <span className="strip-label">관찰 중</span>}</>;
}
