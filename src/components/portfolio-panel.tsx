import type { Overview } from "@/lib/contracts";
import { money, readFailure, time } from "@/lib/format";
import { latestUsdSnapshot, matchedHoldings, sgovPosition, supportsSgov } from "@/lib/holdings";
import { ProfitLoss } from "@/components/profit-loss";
import { StrategyVersion } from "@/components/strategy-version";

export function PortfolioPanel({ data }: { data: Overview }) {
  const portfolio = data.portfolio.data?.portfolio;
  const snapshot = latestUsdSnapshot(data);
  const valuation = matchedHoldings(data);
  const portfolioError = readFailure(data.portfolio);
  const valuationWait = readFailure(data.status) ?? "평가 대기";
  const sgov = sgovPosition(data, valuation);
  const quantities = { TQQQ: portfolio?.tqqq, SPYM: portfolio?.spym, SGOV: sgov.quantity };
  const hasPositions = Object.values(quantities).some(Boolean);
  const confirmedEmpty = portfolio && !hasPositions && (!supportsSgov(data) || valuation?.SGOV?.quantity === 0);
  const holding = data.status.data?.spym_holding;
  const spym = holding && holding.quantity === portfolio?.spym ? holding : null;
  const funding = data.status.data?.assessment?.funding;
  return <div className="page-sections portfolio-panel">
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">POSITIONS</p><h2>보유 종목</h2></div><StrategyVersion data={data} /></div>
      {portfolio && hasPositions ? <>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="보유 종목 표"><table><thead><tr><th>종목</th><th>장부 수량</th><th>매입 기준</th><th>평가금액</th><th>평가손익</th></tr></thead><tbody>
          {(["TQQQ", "SPYM", "SGOV"] as const).map(symbol => {
            const isSpym = symbol === "SPYM";
            const quantity = quantities[symbol];
            if (!quantity) return null;
            const position = valuation?.[symbol];
            const confirmed = isSpym && portfolio.spym_transfer_confirmed_at;

            return <tr key={symbol}><td><strong>{symbol}</strong></td>
              <td>{quantity}주{confirmed && <small>마지막 입고 확인 <time dateTime={confirmed}>{time(confirmed)} KST</time></small>}
                {symbol === "SGOV" && sgov.parked != null && <small>{sgov.parked > 0 && <>파킹 {sgov.parked}주</>}{sgov.mixed && " · "}{sgov.direct > 0 && <>직접 보유 {sgov.direct}주</>}</small>}</td>
              <td>{symbol === "TQQQ" && portfolio.cycle ? <>{money(portfolio.cycle.entry_price)}<small>현재 사이클 기준 단가</small></>
                : isSpym && spym ? <>{money(spym.average_price_usd)}<small>메리츠 평균 매입 단가 · <time dateTime={spym.observed_at}>{time(spym.observed_at)} KST</time></small></>
                : position?.average_price_usd ? <>{money(position.average_price_usd)}<small>메리츠 평균 매입 단가</small></>
                : "단가 확인 대기"}</td>
              <td>{position?.market_value_usd == null ? valuationWait : money(position.market_value_usd)}
                {symbol === "SGOV" && sgov.mixed && sgov.parkedValue != null && <small>파킹분 약 {money(sgov.parkedValue)}</small>}</td>
              <td>{position?.unrealized_pnl_usd == null ? valuationWait : <ProfitLoss value={position.unrealized_pnl_usd} />}</td>
            </tr>;
          })}
        </tbody></table></div>
        {valuation && <p className="footnote">메리츠 잔고 확인 {time(valuation.observed_at)} KST</p>}
      </> : <p className="muted">{portfolioError ?? (confirmedEmpty ? "보유한 종목이 없습니다." : "잔고 확인 대기")}</p>}
    </section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">CASH & ALLOCATION</p><h2>자금별 잔액</h2></div><span className="badge">{funding?.mode ?? snapshot?.funding_mode ?? "모드 미제공"}</span></div>
      <dl className="health-list">{[
        ["TQQQ 매매용 현금", portfolioError ?? money(portfolio?.trading_cash), portfolio?.deposit_cash == null
          ? "TQQQ 매매에 배정한 금액" : `이 중 추가 입금 잔액 ${money(portfolio.deposit_cash)}`],
        ["익절 수익금 잔액", money(portfolio?.profit_cash), "익절 수익 중 현금으로 남은 금액"],
        ["SPYM 출금 대기 자금", portfolioError ?? money(portfolio?.withdrawal_cash), "SPYM 직접 매도 후 남겨 둔 순매도 대금"],
        ["실제 예수금", money(snapshot?.settled_cash), snapshot?.at ? `계좌 확인 ${time(snapshot.at)} KST` : "계좌 확인 시각 미제공"],
        ["추정 예수금", money(snapshot?.cash), "실제 예수금과 합산하지 않음"], ["주문 가능 한도", money(funding?.orderable), "마지막 전략 평가 기준 · 현금 자산과 합산하지 않음"],
        ["USD 결제 예정 차액", money(portfolio?.funding_debit), "통합 주문 체결 후 달러로 결제할 차액"],
      ].map(([name, value, note]) => <div key={name}><dt>{name}</dt><dd className="mono">{value}</dd><dd className="muted">{note}</dd></div>)}</dl>
    </section>
    {Boolean(portfolio?.spym_lots.length) && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">SPYM BUDGET</p><h2>SPYM 적립 예산</h2></div></div><div className="table-scroll"><table><thead><tr><th>익절 체결 ID</th><th>사용 시작일 (미국)</th><th>잔액</th></tr></thead><tbody>{portfolio?.spym_lots.map((lot) => <tr key={lot.fill_id}><td className="mono">{lot.fill_id}</td><td>{lot.available_day}</td><td>{money(lot.amount)}</td></tr>)}</tbody></table></div></section>}
    {Boolean(data.annual.data?.items.length) && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">ANNUAL P&amp;L</p><h2>연도별 실현손익</h2></div></div>
      <div className="table-scroll"><table><thead><tr><th>연도</th><th>메리츠 확인 손익</th><th>미확정 건수</th></tr></thead><tbody>{data.annual.data?.items.map((item) => <tr key={item.year}><td>{item.year}</td><td><ProfitLoss value={item.verified_broker_pnl_krw} currency="KRW" /></td><td>{item.pending_count}</td></tr>)}</tbody></table></div>
    </section>}
  </div>;
}
