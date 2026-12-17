export type StatusTone = "healthy" | "active" | "paused" | "error" | "neutral" | "test";

export function modeTone(mode: string | undefined): StatusTone {
  return mode === "start" ? "active" : mode === "pause" ? "paused" : mode === "stop" ? "error" : mode === "test" ? "test" : "neutral";
}

export function StatusBadge({ tone, children }: { tone: StatusTone; children: React.ReactNode }) {
  return <span className="status-badge" data-tone={tone}><span className="status-dot" aria-hidden="true" />{children}</span>;
}

export function EnabledBadge({ value }: { value: boolean | null | undefined }) {
  if (value === true) return <StatusBadge tone="active">활성</StatusBadge>;
  if (value === false) return <StatusBadge tone="paused">비활성</StatusBadge>;
  return <StatusBadge tone="neutral">확인 불가</StatusBadge>;
}
