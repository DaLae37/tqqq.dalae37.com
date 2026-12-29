import Link from "next/link";

// Offline simulation only. Never use these figures for account valuation or live strategy state.
const investments = [
  { name: "200TQQQ", final: 5740.81, cumulative: "+665.44%", annual: "+36.47%", drawdown: -21.19 },
  { name: "TQQQ", final: 3835.40, cumulative: "+411.39%", annual: "+28.31%", drawdown: -81.37 },
  { name: "QQQ", final: 2100.99, cumulative: "+180.13%", annual: "+17.04%", drawdown: -33.39 },
  { name: "SPYM", final: 1832.28, cumulative: "+144.30%", annual: "+14.62%", drawdown: -23.17 },
];
const strategy = investments[0];
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const drawdownLabel = (value: number) => `−${Math.abs(value).toFixed(2)}%`;
const metrics = [
  ["최종 평가자산", usd.format(strategy.final), "초기 투자금 $750"],
  ["누적 수익률", strategy.cumulative, "추가 입금 없음", "gain"],
  ["연평균 복리 수익률", strategy.annual, "CAGR", "gain"],
  ["최대 낙폭", drawdownLabel(strategy.drawdown), "일별 MDD", "loss"],
];

function ResultsTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: string[][] }) {
  return <div className="table-scroll"><table className={columns.length >= 4 ? "backtest-table backtest-wide" : "backtest-table"} data-columns={columns.length}>
    <caption>{caption}</caption>
    <thead><tr>{columns.map((name, index) => <th key={name} scope="col" className={index ? "numeric" : ""}>{name}</th>)}</tr></thead>
    <tbody>{rows.map(([label, ...values]) => <tr key={label}>
      <th scope="row">{label}</th>
      {values.map((value, index) => <td className="numeric" key={columns[index + 1]}>
        <span className="backtest-label" aria-hidden="true">{columns[index + 1]}</span>
        <span className="pnl-value" data-direction={value.startsWith("−") ? "loss" : value.startsWith("+") ? "gain" : "neutral"}>{value}</span>
      </td>)}
    </tr>)}</tbody>
  </table></div>;
}

function ComparisonBars({ metric }: { metric: "final" | "drawdown" }) {
  const assets = metric === "final";
  const scale = assets ? Math.max(...investments.map(item => item.final)) : 100;
  return <figure>
    <figcaption>{assets ? "최종 평가자산" : "최대 낙폭 (MDD)"}</figcaption>
    {investments.map(item => <div key={item.name} className="backtest-bar">
      <span>{item.name}</span>
      <svg width="100%" height="12" aria-hidden="true">
        <rect width={`${Math.abs(item[metric]) / scale * 100}%`} height="12" rx="2" fill="currentColor" />
      </svg>
      <strong>{assets ? usd.format(item.final) : drawdownLabel(item.drawdown)}</strong>
    </div>)}
  </figure>;
}

export function StrategyBacktest() {
  return <article className="dashboard-page backtest">
    <header className="page-heading"><div><h1>200TQQQ 전략 1.5 백테스트</h1>
      <p>2020.06.01 ~ 2026.12.17 · 1,647거래일 · 모의 투자</p></div>
      <Link className="button" href="/strategy">전략 설명 보기 →</Link>
    </header>
    <div className="summary-grid">
      {metrics.map(([title, value, detail, direction]) => <div className="summary-card" key={title}>
        <span className="card-label">{title}</span><strong className="pnl-value" data-direction={direction}>{value}</strong>
        <small className="summary-detail">{detail}</small>
      </div>)}
    </div>
    <div className="page-sections strategy-guide">
      <section className="panel">
        <div className="panel-heading"><h2>장기 보유와 비교</h2><span className="badge">초기 투자금 $750</span></div>
        <nav className="report-index" aria-label="백테스트 바로가기">
          <a href="#annual">연도별 수익률</a><a href="#simulation">모의 거래</a><a href="#conditions">전략별 비교</a><a href="#period">시작 시점</a><a href="#limits">백테스트의 한계</a>
        </nav>
        <p>거래 엔진의 전략 1.5를 미국 시장의 과거 시세에 적용했습니다. 같은 날 750달러로 TQQQ, QQQ, SPYM 중 한 종목을 매수해 끝까지 보유한 경우와 비교했습니다.</p>
        <div className="backtest-charts"><ComparisonBars metric="final" /><ComparisonBars metric="drawdown" /></div>
        <p className="footnote">최대 낙폭은 일별 평가자산이 이전 고점에서 가장 크게 하락한 비율입니다. 막대가 짧을수록 낙폭이 작습니다.</p>
        <ResultsTable caption="투자 방식별 성과" columns={["투자 방식", "최종 자산", "누적 수익률", "연복리 수익률", "최대 낙폭"]}
          rows={investments.map((item, index) => [index ? item.name + " 장기 보유" : item.name, usd.format(item.final), item.cumulative, item.annual, drawdownLabel(item.drawdown)])} />
        <p>이 기간에 200TQQQ의 최대 낙폭은 <strong>21.19%</strong>로 SPYM 장기 보유의 23.17%와 비슷했습니다. TQQQ를 계속 보유했을 때는 고점에서 최대 81.37% 하락했습니다.</p>
        <details className="strategy-details"><summary>백테스트 조건과 초기 투자금별 결과</summary>
          <ResultsTable caption="추가 입금 없이 같은 기간 운용" columns={["초기 투자금", "최종 자산", "누적 수익률", "연복리 수익률", "최대 낙폭"]} rows={[
            ["$750", usd.format(strategy.final), strategy.cumulative, strategy.annual, drawdownLabel(strategy.drawdown)],
            ["$10,000", "$68,951.42", "+589.51%", "+34.31%", "−18.85%"],
          ]} />
          <ul className="strategy-points">
            <li>QQQ 확정 종가와 SMA200으로 TQQQ 매매를 판단했습니다. 기본 완충 폭은 매수·매도 각각 1%입니다. 신규 매수 첫 체결과 SMA 전량 매도 완료 때마다 양쪽을 1%포인트 넓히고 마지막 해당 체결 30일 뒤 초기화했습니다.</li>
            <li>수익률 +10%, +25%, +50%에서 잔여 TQQQ의 5%, 10%, 20%를 차례로 매도했습니다. +100%부터는 100%포인트 오를 때마다 잔량의 절반을 매도했습니다.</li>
            <li>익절로 회수한 원금은 SPYM에 적립하고, TQQQ 매수를 기다리는 자금은 SGOV에 파킹했습니다.</li>
            <li>매수·매도 수수료는 각각 0.07%입니다. 1주 단위로 거래해 초기 투자금에 따라 현금 잔액과 익절 수량이 달라집니다.</li>
            <li>주식 분할과 현금 분배금을 반영하고 세금과 환율은 제외했습니다. 장기 보유 시 분배금은 현금으로 남겼습니다.</li>
          </ul>
        </details>
      </section>
      <section className="panel" id="annual">
        <div className="panel-heading"><h2>연도별 수익률</h2></div>
        <ResultsTable caption="연도별 등락과 200TQQQ 평가자산" columns={["연도", "200TQQQ", "TQQQ 장기 보유", "QQQ 장기 보유", "전략 평가자산"]} rows={[
          ["2020년", "+95.42%", "+119.57%", "+32.95%", "$1,465.65"],
          ["2021년", "+36.71%", "+82.45%", "+25.82%", "$2,003.71"],
          ["2022년", "−9.09%", "−78.80%", "−30.95%", "$1,821.53"],
          ["2023년", "+78.95%", "+192.40%", "+50.49%", "$3,259.65"],
          ["2024년", "+27.25%", "+56.90%", "+24.06%", "$4,148.05"],
          ["2025년", "+32.65%", "+33.26%", "+19.64%", "$5,502.37"],
          ["2026년", "+4.33%", "−1.50%", "+8.59%", "$5,740.81"],
        ]} />
        <p className="footnote">2020년은 6월 1일부터, 2026년은 12월 17일까지 계산했습니다. 평가자산은 각 기간의 마지막 거래일 기준입니다.</p>
        <p>2022년 1월 21일에 SMA 매도 신호로 TQQQ를 전량 매도했습니다. 그해 200TQQQ는 9.09%, TQQQ 장기 보유는 78.80% 하락했습니다.</p>
        <p>2023년에는 TQQQ 장기 보유 수익률이 192.40%였습니다. 1월 30일에 다시 매수하고 상승 중에 일부를 익절한 200TQQQ의 수익률은 78.95%였습니다.</p>
      </section>
      <section className="panel" id="simulation">
        <div className="panel-heading"><h2>모의 거래 내역</h2><span className="badge">총 50회 체결</span></div>
        <ResultsTable caption="TQQQ 매매 사이클" columns={["매수일", "전량 매도일", "최초 매수 수량", "분할 익절"]} rows={[
          ["2020.06.01", "2022.01.21", "8주", "4회"],
          ["2023.01.30", "2025.03.11", "57주", "6회"],
          ["2025.05.13", "2026.03.23", "30주", "3회"],
          ["2026.04.10", "2026.11.06", "48주", "3회"],
        ]} />
        <p>첫 매수 수량은 8주였습니다. +10%와 +25% 단계에서는 매도 수량이 1주에 못 미쳐 주문을 건너뛰었고, +50%에서 처음으로 1주를 매도했습니다.</p>
        <div className="backtest-pair">
          <ResultsTable caption="종목별 거래 집계" columns={["종목", "매수", "매도"]} rows={[
            ["TQQQ", "신규 4회", "익절 16회 · 전량 4회"],
            ["SPYM", "적립 14회", "0회"],
            ["SGOV", "파킹 9회", "3회"],
          ]} />
          <ResultsTable caption="최종 보유 현황" columns={["자산", "수량", "평가금액", "비중"]} rows={[
            ["TQQQ", "0주", "$0.00", "0.00%"],
            ["SPYM", "41주", "$3,456.30", "60.21%"],
            ["SGOV", "22주", "$2,212.76", "38.54%"],
            ["USD", "—", "$71.75", "1.25%"],
            ["합계", "—", usd.format(strategy.final), "100%"],
          ]} />
        </div>
        <p>누적 매매 수수료는 <strong>$22.77</strong>, 분배금은 <strong>$226.30</strong>입니다. 익절로 회수한 원금으로 적립한 SPYM 41주의 평가금액은 초기 투자금의 약 4.61배입니다.</p>
      </section>
      <section className="panel" id="conditions">
        <div className="panel-heading"><h2>전략 기능별 영향</h2></div>
        <p>초기 투자금과 기간을 고정하고 한 번에 한 가지 조건만 바꿨습니다.</p>
        <ResultsTable caption="조건별 성과" columns={["적용 조건", "최종 자산", "연복리 수익률", "최대 낙폭"]} rows={[
          ["200TQQQ", usd.format(strategy.final), strategy.annual, drawdownLabel(strategy.drawdown)],
          ["SGOV 파킹 제외", "$5,659.62", "+36.17%", "−21.15%"],
          ["동적 완충 폭 제외", "$5,594.20", "+35.93%", "−23.95%"],
          ["분할 익절·SPYM 적립 제외", "$7,997.70", "+43.56%", "−41.18%"],
          ["SGOV 매도 후 TQQQ 매수 1거래일 지연", "$5,261.11", "+34.66%", "−22.56%"],
        ]} />
        <p>분할 익절과 SPYM 적립을 빼면 최종 자산이 가장 많았지만, 고점에서 최대 41.18% 하락했습니다. SGOV 매도 후 TQQQ 매수가 하루 늦어진 경우에는 최종 자산이 $5,261.11로 줄었습니다.</p>
      </section>
      <section className="panel" id="period">
        <div className="panel-heading"><h2>투자 시작 시점에 따른 차이</h2></div>
        <p>각 시작일에 750달러로 새로 투자해 2026년 12월 17일까지 운용했습니다. 시작일에 따라 투자 기간도 다릅니다.</p>
        <ResultsTable caption="시작일별 누적 수익률과 최대 낙폭" columns={["투자 시작일", "200TQQQ", "TQQQ 장기 보유", "전략 최대 낙폭"]} rows={[
          ["2020.06.01", strategy.cumulative, investments[1].cumulative, drawdownLabel(strategy.drawdown)],
          ["2022.01.03", "+145.39%", "+23.71%", "−36.46%"],
          ["2023.01.03", "+263.90%", "+494.96%", "−24.29%"],
          ["2024.12.18", "+3.24%", "+13.89%", "−34.40%"],
          ["2026.01.02", "−2.79%", "−4.03%", "−31.79%"],
        ]} />
        <p>2026년 1월 2일에 시작하면 2.79% 손실이 났습니다. 위 연도별 표의 2026년 수익률은 이전 해의 보유 종목과 잔액을 이어받아 계산한 값입니다.</p>
        <h3 className="small-title">투자 기간을 3년으로 맞춘 경우</h3>
        <p>2020년 6월부터 2023년 12월까지 매월 첫 거래일에 시작해 36개월째 마지막 거래일까지 운용했습니다.</p>
        <div className="backtest-pair">
          <ResultsTable caption="43개 구간의 성과" columns={["구분", "구간 수"]} rows={[
            ["수익 발생", "43개"], ["QQQ 장기 보유 초과", "43개"], ["TQQQ 장기 보유 초과", "27개"],
          ]} />
          <ResultsTable caption="3년 누적 수익률" columns={["구분", "수익률"]} rows={[
            ["중앙값", "+175.86%"], ["최저", "+71.47%"], ["최고", "+273.21%"],
          ]} />
        </div>
        <p className="footnote">이웃한 두 구간은 35개월이 겹칩니다. 43개 구간 모두 수익이 났어도 향후 3년간 수익이 날 확률로 해석할 수 없습니다.</p>
      </section>
      <section className="panel" id="limits">
        <div className="panel-heading"><h2>백테스트의 한계</h2></div>
        <p>과거 시세로 계산한 모의 결과입니다. 실제 계좌 성과와 다를 수 있으며 미래 수익을 보장하지 않습니다.</p>
        <ul className="strategy-points">
          <li>전 거래일 QQQ 확정 종가로 판단하고 다음 거래일 시가로 체결가를 추정했습니다. 개장 60초 후의 실제 가격과 과거 호가별 잔량은 확보하지 못했습니다.</li>
          <li>TQQQ와 SPYM의 시장가 매수는 시가보다 0.05% 높게, 매도는 0.05% 낮게 계산했습니다. SGOV는 매수·매도 호가 차이를 0.02달러로 가정했습니다.</li>
          <li>전량 체결과 즉시 잔고 반영을 가정했습니다. 부분 체결, 주문 거절과 API 장애는 제외했습니다.</li>
          <li>기본 결과는 정규장 시가에서만 익절을 판단했습니다. 2024년 12월 18일부터 마지막 날까지 시간봉 시가도 추가로 확인하면 최종 자산은 <strong>$5,724.06</strong>입니다.</li>
          <li><a className="text-link" href="https://www.ishares.com/us/products/314116/ishares-0-3-month-treasury-bond-etf">SGOV</a> 시세가 있는 기간만 사용해 2008년 금융위기와 2020년 초 코로나19 급락은 포함하지 못했습니다.</li>
        </ul>
        <p className="footnote">시세와 분배금은 Yahoo Finance의 {["QQQ", "TQQQ", "SPYM", "SGOV"].map((symbol, index) =>
          <span key={symbol}>{index > 0 && " · "}<a className="text-link" href={`https://finance.yahoo.com/quote/${symbol}/history/`}>{symbol}</a></span>
        )} 자료를 사용했습니다. SPYM은 <a className="text-link" href="https://www.ssga.com/us/en/intermediary/library-content/products/fund-docs/etfs/us/information-schedules/ap-notice/notice-to-aps-ticker-fund-name-and-benchmark-index-name-changes-10-31-25.pdf">종목 코드가 SPLG였던 기간</a>도 포함했습니다. 분배금 지급일은 <a className="text-link" href="https://dividendhistory.org/payout/SGOV/">Dividend History</a>에서 확인했습니다.</p>
      </section>
    </div>
  </article>;
}
