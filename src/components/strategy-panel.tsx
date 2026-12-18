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
    <div className="signal-summary"><span className="status-dot" /><div><strong>{trendSignalLabel(assessment)}</strong><small>QQQ {config?.sma_period ? `SMA${config.sma_period}` : "SMA"} 기준 추세 신호</small></div></div>
    <dl className="compact-list"><div><dt>평가 당시 매수 / 매도 완충 폭</dt><dd>{percent(assessment?.trend_buffer?.buy)} / {percent(assessment?.trend_buffer?.sell)}</dd></div>
      {assessment?.trend_buffer?.expires_at && <div><dt>확대 기간 만료 (KST)</dt><dd>{time(assessment?.trend_buffer?.expires_at)}</dd></div>}
      {cycle && <><div><dt>TQQQ 사이클</dt><dd>{cycle.id}</dd></div>
      <div><dt>현재 사이클 기준 단가</dt><dd>{money(cycle.entry_price)}</dd></div>
      <div><dt>TQQQ 잔여 수량</dt><dd>{cycle.remaining}주</dd></div></>}
      <div><dt>SPYM 적립 예산</dt><dd>{money(budget)}</dd></div>
      {assessment?.funding?.parked_sgov != null && <div><dt>마지막 평가 시 SGOV 파킹</dt><dd>{assessment.funding.parked_sgov}주</dd></div>}</dl>
    {cycle && config && <><p className="small-title">분할 익절 진행 상황</p>
    <div className="profit-steps">{config.steps.map((step) => {
      function matches(key: string) { try { return new Decimal(key).eq(step.threshold); } catch { return false; } }
      const completed = cycle.completed.some(matches);
      const partial = Object.entries(cycle.stage_fills ?? {}).some(([key, count]) => count > 0 && matches(key));
      const state = completed ? "완료" : cycle.unavailable.some(matches) ? "실행 불가" : partial ? "부분 체결" : "대기";
      return <div key={step.threshold} className={completed ? "step-complete" : ""}><span>+{percent(step.threshold)}</span><small>{state}</small><small>잔량의 {percent(step.fraction)}</small></div>;
    })}</div>
    <p className="footnote">설정에 명시된 익절 단계만 표시합니다. 목표 수량이 모두 체결되면 해당 단계가 완료됩니다.</p></>}
    {lots?.length ? <p className="footnote">SPYM 적립 예산은 각 익절 체결일의 다음 미국 거래일부터 사용할 수 있습니다.</p> : null}
    {wait ? <p className="notice"><strong>{wait.title}</strong> · {wait.detail}</p>
      : assessment?.requirements?.length ? <p className="notice">엔진이 전략 평가에 필요한 조건을 확인하고 있습니다.</p> : null}
  </aside>;
}
