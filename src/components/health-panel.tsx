import type { Overview, Status } from "@/lib/contracts";
import { label, time } from "@/lib/format";
import { assessmentWait, diagnosticLabel } from "@/lib/execution-wait";
import { DataState } from "@/components/data-state";
import { EnabledBadge, StatusBadge, type StatusTone } from "@/components/status-badge";
import { EngineModeBadge, OrderAvailability } from "@/components/engine-freshness";
import { TradingCalendar } from "@/components/trading-calendar";

export function HealthPanel({ data }: { data: Overview }) {
  const status = data.status.data;
  const wait = assessmentWait(status?.assessment);
  const verified = status?.extended_hours_verified;
  function state(value: boolean | undefined) { return <StatusBadge tone={value == null ? "neutral" : value ? "healthy" : "error"}>{value == null ? "확인 불가" : value ? "정상" : "준비되지 않음"}</StatusBadge>; }
  function error(value: string | null | undefined) { return <span className={value ? "health-error" : "muted"}>{diagnosticLabel(value) ?? (status ? "없음" : "확인 불가")}</span>; }
  function diagnostic(value: Status["last_error_details"]) {
    return value ? [diagnosticLabel(value.stage), diagnosticLabel(value.code), value.response_code, value.http_status, value.aws_error_code].filter((item) => item != null).join(" / ") || "진단 코드 없음" : "진단 코드 없음";
  }
  const moduleNames = { runtime: "거래 실행 환경", migration: "마이그레이션", db: "거래 DB", schema: "거래 스키마",
    broker: "메리츠 연결", execution_lease: "실행 권한", decision: "전략 판단", order_management: "기존 주문 관리",
    orders: "신규 주문", history: "거래 기록", parking: "SGOV 파킹", read_api: "읽기 API" };
  const modules = { ...status?.modules };
  if (!modules.parking && status?.assessment?.modules?.parking) modules.parking = status.assessment.modules.parking;
  const moduleStates = { idle: "대기", ready: "정상", blocked: "차단", error: "오류" };
  const moduleTones: Record<keyof typeof moduleStates, StatusTone> = { idle: "neutral", ready: "healthy", blocked: "paused", error: "error" };
  const modeHelp: Record<string, string> = {
    pause: "pause에서는 신규 주문을 내지 않고 계좌와 시세를 확인합니다.",
    start: "전략을 평가하고 주문 조건을 확인합니다.",
    stop: "거래가 중지된 상태입니다.",
    test: "주문을 내지 않고 연결만 점검합니다.",
  };
  const rows: Array<[string, React.ReactNode, string]> = [
    ["엔진 HTTP 서버", state(data.live.data?.ok), "서버 응답 여부만 확인 · 거래 실행 상태는 별도 점검"],
    ["읽기 API 준비", state(data.ready.data?.ok), "조회 토큰·조회 DB·스키마의 최근 점검 결과"],
    ["거래 DB 연결", state(status?.health.db), diagnostic(status?.health_error_details?.db)],
    ["메리츠 API 연결", status?.api_health_checked === false && !status.api_health_checked_at ? <StatusBadge tone="neutral">첫 점검 대기</StatusBadge> : state(status?.health.api), diagnostic(status?.health_error_details?.api)],
    ["거래 DB 스키마", state(status?.health.schema), diagnostic(status?.health_error_details?.schema)],
    ["메리츠 API 마지막 점검 (KST)", time(status?.api_health_checked_at), status?.api_health_checked == null ? "점검 여부 미제공" : status.api_health_checked ? "최근 점검에서 API 응답 확인 시도" : status?.api_health_checked_at ? "최근 점검 생략 · 이전 결과 표시" : "첫 점검 대기"],
    ["메리츠 연결 연속 실패", <span className={status?.consecutive_api_failures ? "health-error" : ""}>{status?.consecutive_api_failures == null ? "미제공" : `${status.consecutive_api_failures}회`}</span>, "점검 생략은 실패 횟수에 포함하지 않음"],
    ["실행 모드", status ? <EngineModeBadge mode={status.mode} detailed /> : <StatusBadge tone="neutral">확인 불가</StatusBadge>, modeHelp[status?.mode ?? ""] ?? "실행 모드 확인 불가"],
    ["실거래 설정", <EnabledBadge value={status?.live_trading_enabled} />, "신규 주문 가능 여부는 아래 항목에서 확인"],
    ["신규 주문 가능 여부", <OrderAvailability enabled={status?.orders_enabled} />, diagnosticLabel(status?.reason) ?? "확인 불가"],
    ["시간외 주문 지원", <StatusBadge tone={verified == null ? "neutral" : verified ? "healthy" : "paused"}>{verified == null ? "확인 불가" : verified ? "검증 완료" : "미검증"}</StatusBadge>, "세션별 주문 허용 여부와 실제 접수 여부는 별도 확인"],
    ["마지막 평가 당시 세션", label(status?.assessment?.session), "엔진이 마지막으로 평가한 미국 시장 상태"],
    ["SGOV 파킹 설정", <EnabledBadge value={status?.sgov_parking_enabled} />, "실행 상태는 아래 ‘모듈별 현재 상태’에서 확인"],
    ["마지막 엔진 점검", time(status?.last_check_at), "한국 시간 (KST)"],
    ["마지막 전략 평가", time(status?.last_evaluation_at), "한국 시간 (KST)"],
    ["마지막 오류", error(status?.last_error), diagnostic(status?.last_error_details)],
    ["거래 시작 시 마지막 오류", error(status?.last_start_error), diagnostic(status?.last_start_error_details)],
    ["마지막 거래 루프 오류", <span className="muted">{diagnostic(status?.last_worker_error_details)}</span>, "복구 후에도 기록이 남을 수 있음 · 현재 상태는 아래 모듈별로 확인"],
  ];
  if (wait) rows.unshift([wait.title, wait.detail, `마지막 전략 평가 (KST) ${time(status?.last_evaluation_at)}`]);
  else rows.push(["마지막 평가의 주문 보류 사유", status?.assessment?.execution_wait_reason === null ? "없음" : "미제공", time(status?.last_evaluation_at)]);
  return <section className="panel health-panel"><div className="panel-heading"><h2>연결 상태와 실행 상태</h2><span className="badge">조회 전용</span>
      <a className="text-link" href="#modules">모듈별 상태 보기</a></div>
    <TradingCalendar calendar={status?.trading_calendar} />
    <p className="footnote">‘읽기 API 준비’는 조회에 필요한 토큰과 데이터베이스 점검 결과입니다. 주문이 보류된 경우 ‘신규 주문 가능 여부’와 모듈별 상태를 함께 확인하세요.</p>
    <dl className="health-list">{rows.map(([name, value, source]) => <div key={name} className={wait && name === wait.title ? "assessment-wait" : undefined}><dt>{name}</dt><dd>{value}</dd><dd className="muted">{source}</dd></div>)}</dl>
    <h3 className="small-title" id="modules" tabIndex={-1}>모듈별 현재 상태</h3>
    {Object.values(modules).some(Boolean) ? <div className="table-scroll" tabIndex={0} role="region" aria-label="모듈별 상태 표"><table className="module-table"><thead><tr><th>모듈</th><th>상태</th><th>대기 조건 / 진단</th><th>마지막 점검 KST</th><th>마지막 성공 KST</th></tr></thead><tbody>{Object.entries(modules).map(([name, module]) => module && <tr key={name}>
      <td>{moduleNames[name as keyof typeof moduleNames]}{name === "parking" && !status?.modules?.parking && <small>마지막 평가 기준</small>}</td>
      <td><StatusBadge tone={moduleTones[module.status]}>{name === "parking" && module.status === "blocked" ? "보류" : moduleStates[module.status]}</StatusBadge></td>
      <td className="module-diagnostic" data-label="대기 조건 / 진단">{[diagnosticLabel(module.reason), ...module.blocked_by.map((item) => moduleNames[item as keyof typeof moduleNames] ?? diagnosticLabel(item)), module.last_error_details ? diagnostic(module.last_error_details) : null].filter(Boolean).join(" / ") || "없음"}</td>
      <td data-label="마지막 점검 KST">{time(module.last_check_at)}</td><td data-label="마지막 성공 KST">{time(module.last_success)}</td>
    </tr>)}</tbody></table></div> : <p className="footnote">모듈별 상태가 제공되지 않았습니다.</p>}
    <p className="footnote">‘마지막 성공’에는 가장 최근에 점검이나 작업에 성공한 시각이 표시됩니다. 지금 정상인지는 ‘상태’ 열에서 확인하세요.</p>
    <DataState result={data.live} name="엔진 HTTP 서버" /><DataState result={data.ready} name="읽기 API 준비" />
  </section>;
}
