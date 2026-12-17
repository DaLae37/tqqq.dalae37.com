import { latestUsdSnapshot, matchedHoldings, sgovPosition, supportsSgov, unrealizedPnl, verifiedRealizedPnl } from "@/lib/holdings";
import type { Overview } from "@/lib/contracts";
import { sgovCashWait } from "@/lib/execution-wait";
import { money, readFailure, time } from "@/lib/format";
import { DataState } from "@/components/data-state";
import { ProfitLoss } from "@/components/profit-loss";

export function SummaryCards({ data, compact = false }: { data: Overview; compact?: boolean }) {
  const portfolio = data.portfolio.data?.portfolio;
  const snapshot = latestUsdSnapshot(data);
  const holdings = matchedHoldings(data);
  const showSgov = supportsSgov(data);
  const sgov = sgovPosition(data, holdings);
  const pending = sgovCashWait(portfolio?.sgov_cash_pending);
  const portfolioError = readFailure(data.portfolio);
  const valuationWait = portfolioError ?? readFailure(data.status) ?? "평가 대기";
  const pnl = unrealizedPnl(holdings);
  const annual = data.annual.data?.items;
  const verified = verifiedRealizedPnl(data);
  return <>
    <div className={`summary-grid${compact ? " summary-preview" : ""}`}>
      <article className="summary-card"><span className="card-label">USD 평가자산</span><strong>{portfolioError ?? money(snapshot?.equity)}</strong>
        <small className="summary-detail">실제 예수금 {portfolioError ?? money(snapshot?.settled_cash)}</small>{snapshot?.at && <small>계좌 확인 {time(snapshot.at)} KST</small>}</article>
      <article className="summary-card"><span className="card-label">평가손익</span><strong>{pnl == null ? valuationWait : <ProfitLoss value={pnl} />}</strong>
        <small className="summary-detail">{showSgov ? "TQQQ·SPYM·SGOV" : "TQQQ·SPYM"} 보유분</small>{holdings && <small>잔고 확인 {time(holdings.observed_at)} KST</small>}</article>
      {showSgov ? <article className="summary-card"><span className="card-label">SGOV 평가금액 · {sgov.quantity ?? "—"}주</span>
        <strong>{holdings?.SGOV?.market_value_usd == null ? valuationWait : money(holdings.SGOV.market_value_usd)}</strong>
        <small className="summary-detail">파킹 {sgov.parked ?? "—"}주{sgov.parkedValue != null && <> · {sgov.mixed && "약 "}{money(sgov.parkedValue)}</>}</small>
        <small className="summary-detail">SGOV 평가손익 {holdings?.SGOV?.unrealized_pnl_usd == null ? valuationWait : <ProfitLoss value={holdings.SGOV.unrealized_pnl_usd} />}</small>
      </article> : <article className="summary-card"><span className="card-label">확인된 실현손익</span><strong><ProfitLoss value={verified} currency="KRW" /></strong><small>조회한 연도에 메리츠가 확인한 손익의 합계입니다. 다른 증권사 손익은 제외합니다.{annual?.some((item) => item.pending_count > 0) ? " / 미확정 내역 있음" : ""}</small></article>}
      {!compact && <article className="summary-card"><span className="card-label">보유 자산</span><strong className="holdings-value">
        <span>TQQQ <b>{portfolio?.tqqq ?? "—"}</b>주</span><span>SPYM <b>{portfolio?.spym ?? "—"}</b>주</span>
        {showSgov && <span>SGOV <b>{sgov.quantity ?? "—"}</b>주</span>}</strong><small>엔진이 마지막으로 확인해 장부에 기록한 수량입니다.</small></article>}
    </div>
    <div className="source-row"><DataState result={data.portfolio} name="자산" />{!showSgov && <DataState result={data.annual} name="실현손익" />}</div>
    {pending && <p className="notice">{pending}</p>}
  </>;
}
