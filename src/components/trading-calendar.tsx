import type { Status } from "@/lib/contracts";
import { time } from "@/lib/format";
import { StatusBadge, type StatusTone } from "@/components/status-badge";

type Calendar = NonNullable<Status["trading_calendar"]>;
const calendarStates: Record<NonNullable<Calendar["status"]>, [string, StatusTone]> = {
  ready: ["정상", "healthy"], expiring: ["만료 임박", "paused"], expired: ["만료", "error"],
  no_next_day: ["다음 거래일 없음", "error"], unavailable: ["확인 불가", "neutral"],
};
const sources = { s3: "S3", embedded: "내장 일정" };
const updates = { disabled: "비활성화", pending: "갱신 대기", published: "갱신 완료", unchanged: "변경 없음", failed: "갱신 실패" };
const reads = { disabled: "비활성화", pending: "확인 대기", applied: "적용 완료", unchanged: "변경 없음",
  read_failed: "조회 실패", invalid: "일정 검증 실패", incomplete: "거래일 누락 또는 휴장일 불일치" };

function calendarTime(value: string | null | undefined) {
  return value ? <time dateTime={value}>{time(value)} KST</time> : "확인 불가";
}

export function TradingCalendar({ calendar }: { calendar: Status["trading_calendar"] }) {
  const [state, tone] = calendarStates[calendar?.status ?? "unavailable"];
  const read = calendar?.read_status;
  const readFailed = read === "read_failed" || read === "invalid" || read === "incomplete";
  const update = calendar?.update_status;
  const enabled = calendar?.auto_update_enabled;
  const hasDetails = calendar && Object.values(calendar).some(value => value != null);
  return <section className="trading-calendar" aria-labelledby="calendar-title">
    <div className="calendar-heading">
      <h3 id="calendar-title">거래 캘린더</h3><StatusBadge tone={tone}>{state}</StatusBadge>
      {hasDetails && <div className="calendar-source">
        <span>적용 출처 {calendar.source ? sources[calendar.source] : "확인 불가"}</span>
        <span>미국 동부 기준 {calendar.as_of_day ?? "확인 불가"}</span>
      </div>}
    </div>
    {hasDetails && <dl className="calendar-facts">
      <div><dt>유효기간</dt>
        <dd>{calendar.valid_from ?? "확인 불가"} ~ {calendar.valid_until ?? "확인 불가"}</dd>
        <dd className={calendar.status === "expiring" ? "calendar-warning" : undefined}>남은 일수 {calendar.days_remaining == null ? "확인 불가" : `${calendar.days_remaining}일`}</dd>
        {calendar.status === "expired" && <dd className="health-error">거래 캘린더가 만료됐습니다.</dd>}
      </div>
      <div><dt>다음 거래일</dt>
        <dd>{calendar.next_trading_day ?? "확인 불가"}</dd>
        <dd>등록 거래일 {calendar.trading_days == null ? "확인 불가" : `${calendar.trading_days.toLocaleString("ko-KR")}일`}</dd>
        {calendar.status === "no_next_day" && <dd className="health-error">다음 거래일을 확인할 수 없습니다.</dd>}
      </div>
      <div><dt>자동 갱신 · 설정 {enabled == null ? "확인 불가" : enabled ? "활성" : "비활성"}</dt>
        <dd className={update === "failed" ? "health-error" : undefined}>{update ? updates[update] : "확인 불가"}{update === "published" && " (S3 게시)"}</dd>
        <dd>마지막 성공 {calendarTime(calendar.last_update_success_at)}</dd>
        <dd>마지막 시도 {calendarTime(calendar.last_update_at)}</dd>
      </div>
      <div><dt>S3 읽기</dt>
        <dd className={readFailed ? "health-error" : undefined}>{read ? reads[read] : "확인 불가"}</dd>
        <dd>마지막 적용 {calendarTime(calendar.last_applied_at)}</dd>
        <dd>마지막 확인 {calendarTime(calendar.last_read_at)}</dd>
      </div>
    </dl>}
  </section>;
}
