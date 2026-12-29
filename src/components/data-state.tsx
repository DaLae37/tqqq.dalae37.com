import type { DataResult } from "@/lib/contracts";
import { time } from "@/lib/format";

export function DataState({ result, name }: { result: DataResult<unknown>; name: string }) {
  const errors = { unavailable: "조회 실패", unauthorized: "엔진 인증 실패", invalid_response: "엔진 응답 형식 오류", not_configured: "엔진 미연결" };
  return <p role={result.error ? "status" : undefined} className={`data-source${result.error === "not_configured" ? " data-offline" : result.error ? " data-error" : ""}`}>
    {name} · {result.error ? errors[result.error] : `엔진 API · 조회 ${time(result.fetchedAt)} KST`}
  </p>;
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="empty-state" role="status"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}
