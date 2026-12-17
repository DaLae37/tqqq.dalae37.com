import { strategyVersionLabel, trendSignalLabel } from "@/lib/strategy-reference";
import { PreciseDecimal as Decimal } from "@/lib/decimal";
import type { Overview } from "@/lib/contracts";
import { money, percent, time } from "@/lib/format";
import { assessmentWait } from "@/lib/execution-wait";

export function StrategyPanel({ data }: { data: Overview }) {
  const status = data.status.data;
  const assessment = status?.assessment;
  const wait = assessmentWait(assessment);
  const cycle = data.portfolio.data?.portfolio?.cycle;
  const currentVersion = data.versions.data?.items.find((item) => item.strategy_version === status?.strategy_version && !item.deactivated_at);
  const config = currentVersion?.config_snapshot;
  const lots = data.portfolio.data?.portfolio?.spym_lots;
  const budget = lots ? lots.reduce((sum, lot) => sum.plus(lot.amount), new Decimal(0)).toString() : null;
  return <aside className="panel strategy-panel">
    <div className="panel-heading"><div><p className="eyebrow">STRATEGY</p><h2>전략 상태</h2></div><span className="badge">{strategyVersionLabel(data.status, "v")}</span></div>
    <div className="signal-summary"><span className="status-dot" /><div><strong>{trendSignalLabel(assessment)}</strong><small>QQQ {config?.sma_period ? `SMA${config.sma_period}` : "SMA"} / 신호 판단용</small></div></div>
    <dl className="compact-list"><div><dt>현재 매수 / 매도 완충</dt><dd>{percent(assessment?.trend_buffer?.buy)} / {percent(assessment?.trend_buffer?.sell)}</dd></div>
      {assessment?.trend_buffer?.expires_at && <div><dt>완충 확대 만료</dt><dd>{time(assessment?.trend_buffer?.expires_at)}</dd></div>}
      {cycle && <><div><dt>TQQQ 사이클</dt><dd>{cycle.id}</dd></div>
      <div><dt>현재 사이클 기준 단가</dt><dd>{money(cycle.entry_price)}</dd></div>
      <div><dt>현재 잔여 수량</dt><dd>{cycle.remaining}주</dd></div></>}
      <div><dt>SPYM 배정 예산</dt><dd>{money(budget)}</dd></div>
      {assessment?.funding?.parked_sgov != null && <div><dt>마지막 평가 시 SGOV 파킹</dt><dd>{assessment.funding.parked_sgov}주</dd></div>}</dl>
    {cycle && config && <><p className="small-title">분할 익절 진행</p>
    <div className="profit-steps">{config.steps.map((step) => {
      const completed = cycle.completed.some((key) => { try { return new Decimal(key).eq(step.threshold); } catch { return false; } });
      const unavailable = cycle.unavailable.some((key) => { try { return new Decimal(key).eq(step.threshold); } catch { return false; } });
      return <div key={step.threshold} className={completed ? "step-complete" : ""}><span>+{percent(step.threshold)}</span><small>{completed ? "완료" : unavailable ? "실행 불가" : "대기"}</small><small>잔량의 {percent(step.fraction)}</small></div>;
    })}</div>
    <p className="footnote">목표 수량이 모두 체결되면 해당 단계가 완료됩니다. SPYM 배정 예산에는 다음 거래일부터 쓸 수 있는 금액도 포함됩니다.</p></>}
    {wait ? <p className="notice"><strong>{wait.title}</strong> · {wait.detail}</p>
      : assessment?.requirements?.length ? <p className="notice">엔진이 전략 평가에 필요한 조건을 확인하고 있습니다.</p> : null}
  </aside>;
}
