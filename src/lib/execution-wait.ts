import type { Status } from "./contracts.ts";

const reasonLabels = {
  order_recovery_required: "기존 주문의 전송 여부 확인 필요",
  order_unresolved: "기존 주문의 접수·체결 여부 확인 중",
  cancellation_pending: "기존 주문의 취소 결과 확인 중",
  external_reconciliation_pending: "외부 체결 내역과 계좌 잔고 대조 중",
  spym_increase_unverified: "SPYM 보유 수량 증가분 확인 필요",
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

export function assessmentWait(assessment: Status["assessment"]) {
  const reason = assessment?.execution_wait_reason;
  if (reason && isKnownWaitReason(reason)) {
    return { title: "마지막 평가의 주문 보류 사유", detail: reasonLabels[reason] };
  }
  if (assessment?.status === "setup_required") {
    const reasons = assessment.requirements?.filter(isKnownWaitReason);
    if (reasons?.length) return { title: "마지막 관찰에서 확인할 항목", detail: reasons.map((item) => reasonLabels[item]).join(" · ") };
  }
  return null;
}
