import { latestUsdSnapshot, tradingPnl } from "@/lib/holdings";
import type { Overview } from "@/lib/contracts";
import { sgovCashWait } from "@/lib/execution-wait";
import { money, readFailure, time } from "@/lib/format";
import { DataState } from "@/components/data-state";
import { ProfitLoss } from "@/components/profit-loss";

export function SummaryCards({ data, compact = false }: { data: Overview; compact?: boolean }) {
  const portfolio = data.portfolio.data?.portfolio;
  const snapshot = latestUsdSnapshot(data);
  const pending = sgovCashWait(portfolio?.sgov_cash_pending);
  const portfolioError = readFailure(data.portfolio);
  const valuationWait = portfolioError ?? readFailure(data.status) ?? "평가 대기";
  const { unrealized, realized, total, observedAt, report } = tradingPnl(data);
  const realizedWait = portfolioError ?? (report === undefined ? "미제공" : report?.status === "pending" ? "집계 대기" : "확인 불가");
  const totalWait = realized == null ? realizedWait : unrealized == null ? valuationWait : "기준 시각 불일치";
  return <>
    <div className="summary-grid">
      <article className="summary-card"><span className="card-label">총 평가자산</span><strong>{portfolioError ?? money(snapshot?.equity)}</strong>
        <small className="summary-detail">실제 예수금 {portfolioError ?? money(snapshot?.settled_cash)}</small>{snapshot?.at && <small>계좌 확인 {time(snapshot.at)} KST</small>}</article>
      <article className="summary-card"><span className="card-label">평가손익</span><strong>{unrealized == null ? valuationWait : <ProfitLoss value={unrealized} />}</strong>
        <small className="summary-detail">보유 종목의 미실현손익 합계</small>{observedAt && <small>잔고 확인 {time(observedAt)} KST</small>}</article>
      <article className="summary-card"><span className="card-label">실현손익</span><strong>{realized == null ? realizedWait : <ProfitLoss value={realized} />}</strong>
        <small className="summary-detail">매도 체결 기준 누적 손익</small>{report?.as_of && <small>집계 기준 {time(report.as_of)} KST</small>}</article>
      <article className="summary-card"><span className="card-label">총 매매손익</span><strong>{total == null ? totalWait : <ProfitLoss value={total} />}</strong>
        <small className="summary-detail">평가손익 + 실현손익</small></article>
    </div>
    <div className="source-row"><DataState result={data.portfolio} name="자산" />{!compact && (data.annual.data || (portfolio && data.annual.error)) && <DataState result={data.annual} name="연도별 실현손익" />}</div>
    {!compact && pending && <p className="notice">{pending}</p>}
  </>;
}
