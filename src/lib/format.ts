import type { DataResult } from "./contracts.ts";
import { PreciseDecimal as Decimal } from "./decimal.ts";

export type TimeZone = "Asia/Seoul" | "America/New_York";
export function readFailure(result: DataResult<unknown>) {
  if (!result.error) return null;
  return result.error === "not_configured" ? "미연결" : "조회 실패";
}
export function money(value: string | null | undefined, currency = "USD"): string {
  if (value == null) return "제공되지 않음";
  // Group the original decimal string without converting it to binary floating point.
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmed = fraction?.replace(/0+$/, "");
  return `${grouped}${trimmed ? `.${trimmed}` : ""} ${currency}`;
}
export function percent(value: string | null | undefined): string {
  return value == null ? "제공되지 않음" : `${new Decimal(value).mul(100).toString()}%`;
}
export function time(value: string | null | undefined, zone: TimeZone = "Asia/Seoul"): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "확인되지 않음";
  return new Intl.DateTimeFormat("ko-KR", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(value));
}
export function threshold(sma: string | null | undefined, buffer: string | null | undefined, side: "BUY" | "SELL") {
  return sma == null || buffer == null ? null : new Decimal(sma).mul(new Decimal(1)[side === "BUY" ? "plus" : "minus"](buffer)).toString();
}
export const stateLabels: Record<string, string> = {
  FILLED: "체결 완료", PARTIALLY_FILLED: "부분 체결", PARTIAL: "부분 체결", CANCEL_PENDING: "취소 요청 중",
  CANCELLED: "취소 완료", UNKNOWN: "미확정", REJECTED: "주문 거절", REVIEW_REQUIRED: "검토 필요",
  ORDER_PENDING: "체결 대기", PENDING: "주문 대기", READY: "준비",
  REGULAR: "정규장", PRE_MARKET: "프리마켓", AFTER_MARKET: "애프터마켓", CLOSED: "휴장 / 장 종료",
  STOP_LOSS: "손절", SMA_BUY: "SMA 매수", TQQQ_ADD: "TQQQ 추가 매수", SMA_SELL: "SMA 전량 매도", TAKE_PROFIT: "분할 익절", SPYM_BUY: "SPYM 적립",
  SPYM_ACCUMULATE: "SPYM 적립", EXTERNAL_BUY: "외부 매수", EXTERNAL_SELL: "외부 매도",
  SGOV_BUY: "SGOV 파킹 매수", SGOV_SELL: "SGOV 파킹 매도",
  ORDER_CREATED: "주문 기록 생성", ORDER_SUBMITTED: "주문 전송 시도", ORDER_ACCEPTED: "증권사 주문 접수",
  ORDER_REJECTED: "주문 거절", FILL: "개별 체결", CANCEL_REQUESTED: "취소 요청", CANCEL_REJECTED: "취소 거절",
  RECONCILED: "주문 상태 대조", MARKET: "시장가", LIMIT: "지정가",
};
export function isExternalTrade(reason: string | null | undefined) { return reason === "EXTERNAL_BUY" || reason === "EXTERNAL_SELL"; }
export function tradeSideLabel(side: string | null | undefined) { return side === "BUY" ? "매수" : side === "SELL" ? "매도" : "확인 불가"; }
export function tradeSideClass(side: string | null | undefined) { return side === "BUY" ? "side-buy" : side === "SELL" ? "side-sell" : "side-unknown"; }
export function label(value: string | null | undefined) { return value ? stateLabels[value] ?? value : "확인되지 않음"; }
