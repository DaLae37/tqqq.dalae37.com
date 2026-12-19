import type { Status } from "./contracts.ts";

const reasonLabels = {
  order_recovery_required: "기존 주문의 전송 여부 확인 필요",
  order_unresolved: "기존 주문의 접수·체결 여부 확인 중",
  cancellation_pending: "기존 주문의 취소 결과 확인 중",
  external_reconciliation_pending: "외부 거래 및 계좌 잔고 대조 중",
  extended_hours_support_unverified: "시간외 주문 지원 확인 필요",
  spym_increase_unverified: "SPYM 보유 수량 증가분 확인 필요",
  sgov_attempt_limit: "오늘 같은 방향의 SGOV 주문 한도 3회 도달",
  sgov_balance_pending: "SGOV 수량과 USD 잔고·주문 가능 금액 확인 대기",
  sgov_capacity_unverified: "SGOV 주문 직전 매매 가능 수량 또는 매수 예산 확인 필요",
  sgov_daily_job_closed: "오늘 같은 방향의 SGOV 주문 처리 종료",
  sgov_disabled: "SGOV 파킹 실행 조건 미충족",
  sgov_entry_pending: "TQQQ 매수 신호에 따른 SGOV 매도 가능 시간 대기",
  sgov_entry_unverified: "SGOV 매도 전 기존 TQQQ 매수 신호의 유효성 확인 필요",
  sgov_liquidation_pending: "TQQQ 매수 전 SGOV 미체결 매수 취소·파킹 물량 매도 및 잔고 반영 대기",
  sgov_quote_unavailable: "SGOV 양쪽 호가와 잔량·시각·스프레드 조건 확인 대기",
  sgov_sellable_pending: "파킹한 SGOV 전량을 매도할 수 있을 때까지 대기",
  sgov_session_unavailable: "SGOV 지정가 주문이 가능한 거래 시간과 장 상태 확인 대기",
  account_reconciliation_required: "계좌 잔고와 엔진 장부 대조 필요",
  account_snapshot_stale: "최신 계좌 잔고 확인 필요",
  order_capacity_unverified: "주문 가능 수량 확인 필요",
  order_management_unavailable: "기존 주문 상태 확인 불가",
  order_execution_unavailable: "신규 주문 처리 불가",
  dependency_unavailable: "주문에 필요한 모듈 준비 대기",
  safety_halt: "거래 안전 점검으로 주문 중단",
  broker_account_unavailable: "증권사 계좌 잔고 확인 불가",
  account_state_mismatch: "계좌 잔고와 엔진 장부 불일치",
  protected_funding_mismatch: "별도 배정 자금과 계좌 잔고 불일치",
  calendar_or_regular_close_unverified: "거래 일정 또는 확정 종가 확인 필요",
  existing_tqqq_cycle_review_required: "기존 TQQQ 보유 사이클 확인 필요",
  cycle_strategy_version_mismatch: "보유 사이클과 전략 버전 불일치",
  insufficient_confirmed_closes: "확정 종가 자료 부족",
};

export function isKnownWaitReason(value: string): value is keyof typeof reasonLabels {
  return Object.hasOwn(reasonLabels, value);
}

const diagnostics: Record<string, string> = {
  qqq_regular_closes: "QQQ 정규장 종가 확인",
  tqqq_regular_close: "TQQQ 정규장 종가 확인",
  market_history_incomplete: "필요한 정규장 종가 자료 부족",
  daily_close_mismatch: "일봉 조회 간 종가 불일치",
  sgov_orderbook: "SGOV 매수·매도 호가 조회",
  sgov_parking: "SGOV 파킹 주문 처리",
  startup_pause: "엔진 기동 후 관찰 중",
  operator_start: "거래 시작 요청",
  operator_pause: "거래 일시 정지 요청",
  operator_stop: "거래 중지 요청",
  dry_run_connections_only: "연결만 점검하는 테스트 모드",
  trading_prerequisites_unverified: "실거래 조건 확인 필요",
  api_health_check_pending: "메리츠 API 첫 점검 대기",
  api_health_retry_pending: "메리츠 API 재점검 대기",
  api_health_recovered: "메리츠 API 연결 복구",
  broker_unavailable: "메리츠 API 연결 불가",
  dependency_health_failed: "거래에 필요한 서비스 점검 실패",
  health_recovered_requires_start: "연결 복구 후 거래 시작 요청 대기",
  module_degraded: "일부 모듈의 실행 상태 확인 필요",
  module_dependencies_unavailable: "선행 모듈 준비 대기",
  module_failed: "모듈 실행 실패",
  evaluation_or_execution_failed: "전략 평가 또는 주문 처리 실패",
  dependency_timeout: "연결된 서비스의 응답 시간 초과",
};

export function diagnosticLabel(value: string | null | undefined) {
  if (!value) return value;
  const description = isKnownWaitReason(value) ? reasonLabels[value] : Object.hasOwn(diagnostics, value) ? diagnostics[value] : null;
  return description ? `${description} (${value})` : value;
}

export function sgovCashWait(side: "BUY" | "SELL" | null | undefined) {
  if (side === "BUY") return "SGOV 매수 체결 후 보유 수량과 USD 잔고 반영을 기다리고 있습니다.";
  if (side === "SELL") return "SGOV 매도 체결 후 USD 잔고와 주문 가능 금액 반영을 기다리고 있습니다. 파킹한 수량을 모두 매도하면 TQQQ 매수 신호를 다시 확인합니다.";
  return null;
}

export function assessmentWait(assessment: Status["assessment"], compact = false) {
  const reason = assessment?.execution_wait_reason;
  const decision = assessment?.modules?.decision;
  const details = decision?.last_error_details;
  if (decision?.status === "error" && (details?.code === "market_history_incomplete" || details?.code === "daily_close_mismatch")) {
    const stage = details.stage === "qqq_regular_closes" || details.stage === "tqqq_regular_close" ? diagnostics[details.stage] : null;
    const other = reason && reason !== "dependency_unavailable" && isKnownWaitReason(reason) ? reasonLabels[reason] : null;
    return { title: "마지막 평가에서 종가 확인 중 · 신규 주문 보류", detail: [stage, diagnostics[details.code], other].filter(Boolean).join(" · ") };
  }
  if (reason && isKnownWaitReason(reason)) {
    if (compact && reason.startsWith("sgov_")) return { title: "주문 보류", detail: "보류 사유 확인", href: "/status" };
    return { title: "마지막 평가의 주문 보류 사유", detail: reasonLabels[reason] };
  }
  if (assessment?.status === "setup_required") {
    const reasons = assessment.requirements?.filter(isKnownWaitReason).filter(item => !compact || !item.startsWith("sgov_"));
    if (reasons?.length) return { title: "마지막 관찰에서 확인할 항목", detail: reasons.map((item) => reasonLabels[item]).join(" · ") };
  }
  if (compact) return null;
  const parking = assessment?.modules?.parking;
  if (parking?.status === "blocked" && parking.reason && isKnownWaitReason(parking.reason)) {
    return { title: "SGOV 파킹 보류", detail: reasonLabels[parking.reason] };
  }
  return null;
}
