import type { Status } from "./contracts.ts";

const reasonLabels = {
  order_recovery_required: "기존 주문의 전송 여부 확인 필요",
  order_unresolved: "기존 주문의 접수·체결 여부 확인 중",
  cancellation_pending: "기존 주문의 취소 결과 확인 중",
  external_reconciliation_pending: "외부 체결 내역과 계좌 잔고 대조 중",
  spym_increase_unverified: "SPYM 보유 수량 증가분 확인 필요",
  sgov_attempt_limit: "오늘 같은 방향의 SGOV 주문 한도 3회 도달",
  sgov_balance_pending: "SGOV 수량과 USD 잔고·주문 가능 금액 확인 대기",
  sgov_capacity_unverified: "SGOV 주문 직전 매매 가능 수량 또는 매수 예산 확인 필요",
  sgov_daily_job_closed: "오늘 같은 방향의 SGOV 주문 처리 종료",
  sgov_disabled: "SGOV 파킹 기능 비활성",
  sgov_entry_pending: "TQQQ 매수 신호에 따라 SGOV를 매도할 시간 대기",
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

export function diagnosticLabel(value: string | null | undefined) {
  if (!value) return value;
  const description = value === "sgov_orderbook" ? "SGOV 매수·매도 호가 조회"
    : value === "sgov_parking" ? "SGOV 파킹 주문 처리"
    : isKnownWaitReason(value) ? reasonLabels[value] : null;
  return description ? `${description} (${value})` : value;
}

export function sgovCashWait(side: "BUY" | "SELL" | null | undefined) {
  if (side === "BUY") return "SGOV 매수 체결 후 보유 수량과 USD 잔고 반영을 기다리고 있습니다.";
  if (side === "SELL") return "SGOV 매도 체결 후 USD 잔고와 주문 가능 금액 반영을 기다리고 있습니다. 파킹한 수량을 모두 매도하면 TQQQ 매수 신호를 다시 확인합니다.";
  return null;
}

export function assessmentWait(assessment: Status["assessment"]) {
  const reason = assessment?.execution_wait_reason;
  if (reason && isKnownWaitReason(reason)) {
    return { title: "마지막 평가의 주문 보류 사유", detail: reasonLabels[reason] };
  }
  if (assessment?.status === "setup_required") {
    const reasons = assessment.requirements?.filter(isKnownWaitReason);
    if (reasons?.length) return { title: "마지막 관찰에서 확인할 항목", detail: reasons.map((item) => reasonLabels[item]).join(" · ") };
  }
  const parking = assessment?.modules?.parking;
  if (parking?.status === "blocked" && parking.reason && isKnownWaitReason(parking.reason)) {
    return { title: "SGOV 파킹 보류", detail: reasonLabels[parking.reason] };
  }
  return null;
}
