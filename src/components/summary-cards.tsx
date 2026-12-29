import { latestUsdSnapshot, tradingPnl } from "@/lib/holdings";
import type { Overview } from "@/lib/contracts";
import { sgovCashWait } from "@/lib/execution-wait";
import { money, readFailure, time } from "@/lib/format";
import { DataState } from "@/components/data-state";
import Link from "next/link";
import { Amount, ProfitLoss } from "@/components/profit-loss";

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
      <article className="summary-card"><span className="card-label">총 평가자산</span><strong className={portfolioError || snapshot?.equity == null ? "muted-value" : undefined}>{portfolioError ?? <Amount value={snapshot?.equity} />}</strong>
        <small className="summary-detail">실제 예수금 {portfolioError ?? money(snapshot?.settled_cash)}</small>{snapshot?.at && <small>계좌 확인 <time dateTime={snapshot.at}>{time(snapshot.at)} KST</time></small>}</article>
      <article className="summary-card"><span className="card-label">평가손익</span><strong className={unrealized == null ? "muted-value" : undefined}>{unrealized == null ? valuationWait : <ProfitLoss value={unrealized} />}</strong>
        <small className="summary-detail">보유 종목의 미실현손익 합계</small>{observedAt && <small>잔고 확인 <time dateTime={observedAt}>{time(observedAt)} KST</time></small>}</article>
      <article className="summary-card"><span className="card-label">실현손익</span><strong className={realized == null ? "muted-value" : undefined}>{realized == null ? realizedWait : <ProfitLoss value={realized} />}</strong>
        <small className="summary-detail">매도 체결 기준 누적 손익</small>{report?.as_of && <small>집계 기준 <time dateTime={report.as_of}>{time(report.as_of)} KST</time></small>}</article>
      <article className="summary-card"><span className="card-label">총 매매손익</span><strong className={total == null ? "muted-value" : undefined}>{total == null ? totalWait : <ProfitLoss value={total} />}</strong>
        <small className="summary-detail">평가손익 + 실현손익</small></article>
    </div>
    <div className="source-row">
      <DataState result={data.portfolio} name="자산" />
      {!compact && data.status.error && data.status.error !== data.portfolio.error && <DataState result={data.status} name="엔진 상태" />}
      {!compact && (data.annual.data || (portfolio && data.annual.error)) && <DataState result={data.annual} name="연도별 실현손익" />}
      {compact && <Link className="text-link" href="/portfolio">자산 및 손익 상세 ↗</Link>}
    </div>
    {!compact && pending && <p className="notice">{pending}</p>}
  </>;
}
