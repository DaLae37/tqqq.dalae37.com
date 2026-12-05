import type { Overview, ResourceData } from "@/lib/contracts";
import { money, time } from "@/lib/format";
import { matchedHoldings } from "@/lib/holdings";
import { ProfitLoss } from "@/components/profit-loss";

export function PortfolioPanel({ data, ledger }: { data: Overview; ledger: ResourceData<"tax-ledger"> | null }) {
  const portfolio = data.portfolio.data?.portfolio;
  const latestSnapshot = Object.values(data.portfolio.data?.daily_snapshots ?? {}).filter((item) => item.at).sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!))[0];
  const snapshot = latestSnapshot?.currency === "USD" ? latestSnapshot : undefined;
  const valuation = matchedHoldings(data);
  const holding = data.status.data?.spym_holding;
  const spym = holding && holding.quantity === portfolio?.spym ? holding : null;
  const funding = data.status.data?.assessment?.funding;
  return <div className="page-sections">
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">POSITIONS</p><h2>보유 종목</h2></div></div>
      {portfolio && (portfolio.tqqq > 0 || portfolio.spym > 0) ? <>
        <div className="table-scroll"><table><thead><tr><th>종목</th><th>장부 수량</th><th>매입 기준</th><th>평가금액</th><th>평가손익</th></tr></thead><tbody>
          {(["TQQQ", "SPYM"] as const).map(symbol => {
            const isSpym = symbol === "SPYM";
            const quantity = isSpym ? portfolio.spym : portfolio.tqqq;
            if (quantity === 0) return null;
            const position = valuation?.[symbol];
            const confirmed = isSpym && portfolio.spym_transfer_confirmed_at;

            return <tr key={symbol}><td><strong>{symbol}</strong></td>
              <td>{quantity}주{confirmed && <small>마지막 입고 확인 <time dateTime={confirmed}>{time(confirmed)} KST</time></small>}</td>
              <td>{!isSpym && portfolio.cycle ? <>{money(portfolio.cycle.entry_price)}<small>현재 사이클 기준 단가</small></>
                : isSpym && spym ? <>{money(spym.average_price_usd)}<small>메리츠 평균 매입 단가 · <time dateTime={spym.observed_at}>{time(spym.observed_at)} KST</time></small></>
                : position?.average_price_usd ? <>{money(position.average_price_usd)}<small>메리츠 평균 매입 단가</small></>
                : "단가 확인 대기"}</td>
              <td>{position?.market_value_usd == null ? "평가 대기" : money(position.market_value_usd)}</td>
              <td>{position?.unrealized_pnl_usd == null ? "평가 대기" : <ProfitLoss value={position.unrealized_pnl_usd} />}</td>
            </tr>;
          })}
        </tbody></table></div>
        {valuation && <p className="footnote">메리츠 잔고 확인 {time(valuation.observed_at)} KST</p>}
      </> : <p className="muted">{portfolio ? "보유한 TQQQ·SPYM이 없습니다." : "잔고 확인 대기"}</p>}
    </section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">CASH & ALLOCATION</p><h2>자금별 잔액</h2></div><span className="badge">{funding?.mode ?? snapshot?.funding_mode ?? "모드 미제공"}</span></div>
      <dl className="health-list">{[
        ["TQQQ 매매용 현금", money(portfolio?.trading_cash), "TQQQ 매매에 배정한 금액"], ["익절 수익금 잔액", money(portfolio?.profit_cash), "익절 수익 중 현금으로 남은 금액"],
        ["절세 재매수 예약금", money(portfolio?.tax_cash), "절세 매도 후 다시 매수하기 위해 남겨 둔 금액"], ["실제 기준 예수금", money(snapshot?.settled_cash), `계좌 확인 ${time(snapshot?.at)} KST`],
        ["추정 예수금", money(snapshot?.cash), "실제 예수금과 합산하지 않음"], ["주문 가능 한도", money(funding?.orderable), `엔진 판단 ${time(data.status.data?.last_evaluation_at)} KST / 현금 자산과 합산하지 않음`],
        ["USD 결제 예정 차액", money(portfolio?.funding_debit), "통합 주문 체결 후 달러로 결제할 차액"],
      ].map(([name, value, note]) => <div key={name}><dt>{name}</dt><dd className="mono">{value}</dd><dd className="muted">{note}</dd></div>)}</dl>
    </section>
    {Boolean(portfolio?.spym_lots.length) && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">SPYM BUDGET</p><h2>SPYM 적립 배정 잔액</h2></div></div><div className="table-scroll"><table><thead><tr><th>체결 근거</th><th>사용 가능 미국 거래일</th><th>잔액</th></tr></thead><tbody>{portfolio?.spym_lots.map((lot) => <tr key={lot.fill_id}><td className="mono">{lot.fill_id}</td><td>{lot.available_day}</td><td>{money(lot.amount)}</td></tr>)}</tbody></table></div></section>}
    {Boolean(data.annual.data?.items.length || ledger?.items.length) && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">TAX LEDGER</p><h2>연도별 검증 손익과 세무 원장</h2></div></div><p className="notice">아래 손익은 메리츠에서 확인된 금액입니다. 실제 세금은 다른 증권사의 손익과 과세 기준에 따라 달라질 수 있습니다.</p>
      <div className="table-scroll"><table><thead><tr><th>연도</th><th>메리츠 확인 손익</th><th>미확정 건수</th><th>외부 손익 반영</th></tr></thead><tbody>{data.annual.data?.items.map((item) => <tr key={item.year}><td>{item.year}</td><td><ProfitLoss value={item.verified_broker_pnl_krw} currency="KRW" /></td><td>{item.pending_count}</td><td>{item.external_pnl_complete ? "엔진 확인 완료" : "미반영"}</td></tr>)}</tbody></table></div>
      <div className="table-scroll"><table><thead><tr><th>귀속일</th><th>종목 / 수량</th><th>원화 실현손익</th><th>검증 상태</th></tr></thead><tbody>{ledger?.items.map((item) => <tr key={item.id}><td>{item.recognized_day ?? "미확정"}</td><td>{item.symbol} / {item.quantity}주</td><td><ProfitLoss value={item.realized_krw} currency="KRW" /></td><td>{item.verification_status}</td></tr>)}</tbody></table></div>
    </section>}
  </div>;
}
