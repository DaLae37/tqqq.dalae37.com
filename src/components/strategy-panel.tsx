import { appliedSnapshot, strategyIdentity, trendSignalLabel } from "@/lib/strategy-reference";
import { profitSteps } from "@/lib/profit-steps";
import { StrategyVersion } from "@/components/strategy-version";
import { PreciseDecimal as Decimal } from "@/lib/decimal";
import type { Overview } from "@/lib/contracts";
import { money, percent, time } from "@/lib/format";
import { assessmentWait } from "@/lib/execution-wait";

export function StrategyPanel({ data }: { data: Overview }) {
  const status = data.status.data;
  const assessment = status?.assessment;
  const wait = assessmentWait(assessment);
  const { cycle, applied, transition } = strategyIdentity(data);
  const config = appliedSnapshot(data);
  const steps = config ? profitSteps(config, cycle) : [];
  const lots = data.portfolio.data?.portfolio?.spym_lots;
  const budget = lots ? lots.reduce((sum, lot) => sum.plus(lot.amount), new Decimal(0)).toString() : null;
  return <aside className="panel strategy-panel">
    <div className="panel-heading"><div><p className="eyebrow">STRATEGY</p><h2>전략 상태</h2></div><StrategyVersion data={data} /></div>
    {transition && <p className="footnote">{cycle ? "현재 보유분에는 매수 당시의 익절 비율을 적용합니다." : "새 설정이 장부에 등록될 때까지 기존 전략을 표시합니다."}</p>}
    <div className="signal-summary"><span className="status-dot" /><div><strong>{trendSignalLabel(assessment)}</strong><small>마지막 평가의 QQQ 추세 신호</small></div></div>
    <dl className="compact-list"><div><dt>평가 당시 매수 / 매도 완충 폭</dt><dd>{percent(assessment?.trend_buffer?.buy)} / {percent(assessment?.trend_buffer?.sell)}</dd></div>
      {assessment?.trend_buffer?.expires_at && <div><dt>확대 기간 만료 (KST)</dt><dd>{time(assessment?.trend_buffer?.expires_at)}</dd></div>}
      {cycle && <><div><dt>TQQQ 사이클</dt><dd>{cycle.id}</dd></div>
      <div><dt>현재 사이클 기준 단가</dt><dd>{money(cycle.entry_price)}</dd></div>
      <div><dt>TQQQ 잔여 수량</dt><dd>{cycle.remaining}주</dd></div></>}
      <div><dt>SPYM 적립 예산</dt><dd>{money(budget)}</dd></div>
      {assessment?.funding?.parked_sgov != null && <div><dt>마지막 평가 시 SGOV 파킹</dt><dd>{assessment.funding.parked_sgov}주</dd></div>}</dl>
    {config && steps.length > 0 ? <>
      <p className="small-title">{cycle ? "분할 익절 진행 상황" : "장부의 분할 익절 설정"}</p>
      <div className="profit-steps">{steps.map((step) => <div key={step.threshold} className={step.state === "완료" ? "step-complete" : ""}>
        <span>+{percent(step.threshold)}</span>{step.state && <small>{step.state}</small>}<small>잔량의 {percent(step.fraction)}</small>
      </div>)}</div>
      <p className="footnote">+{percent(config.steps[config.steps.length - 1].threshold)} 이후에는 수익률이 {percent(config.repeat_every)}포인트 오를 때마다 잔여 수량의 {percent(config.repeat_fraction)}를 매도합니다.</p>
    </> : <p className="footnote">{!applied ? "적용 전략을 확인할 수 없습니다." : config?.take_profit_enabled === false
      ? "분할 익절이 꺼져 있습니다." : "적용 전략의 분할 익절 설정을 확인할 수 없습니다."}</p>}
    {lots?.length ? <p className="footnote">SPYM 적립 예산은 각 익절 체결일의 다음 미국 거래일부터 사용할 수 있습니다.</p> : null}
    {wait ? <p className="notice"><strong>{wait.title}</strong> · {wait.detail}</p>
      : assessment?.requirements?.length ? <p className="notice">엔진이 전략 평가에 필요한 조건을 확인하고 있습니다.</p> : null}
  </aside>;
}
