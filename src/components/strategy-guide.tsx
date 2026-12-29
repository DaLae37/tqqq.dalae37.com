import Link from "next/link";
import type { Overview } from "@/lib/contracts";
import { money, readFailure, time } from "@/lib/format";
import { strategyReference, trendSignalLabel } from "@/lib/strategy-reference";
import { guideSteps, profitExample } from "@/lib/profit-steps";

function ProfitExample({ initial }: { initial: number }) {
  return <div className="table-scroll"><table>
    <caption>{initial}주로 시작</caption>
    <thead><tr><th>수익률</th><th className="numeric">매도</th><th className="numeric">잔여</th></tr></thead>
    <tbody><tr><td>최초 매수</td><td className="numeric">—</td><td className="numeric">{initial}주</td></tr>
      {profitExample(initial).map(({ gain, sold, remaining }) => <tr key={gain}>
        <td>+{gain}%</td><td className="numeric">{sold}주</td><td className="numeric">{remaining}주</td>
      </tr>)}
    </tbody>
  </table></div>;
}

export function StrategyGuide({ data }: { data: Overview }) {
  const status = data.status.data;
  const reference = strategyReference(data);
  return <div className="page-sections strategy-guide">
    <section className="panel"><div className="panel-heading"><h2>QQQ SMA200으로 판단하고 TQQQ를 매매</h2><span className="badge">전략 명세 1.5</span></div>
      <nav className="report-index" aria-label="전략 바로가기">
        <a href="#strategy-state">전략 상태 보기</a><a href="#evaluation">마지막 평가</a><a href="#take-profit">분할 익절</a><a href="#spym">SPYM 적립</a><a href="#sgov">SGOV 파킹</a>
      </nav>
      <dl className="strategy-symbols"><div><dt>추세 판단</dt><dd>QQQ</dd></div><div><dt>추세 매매</dt><dd>TQQQ</dd></div><div><dt>장기 적립</dt><dd>SPYM</dd></div><div><dt>달러 파킹</dt><dd>SGOV</dd></div></dl>
      <div className="strategy-copy">
        <p><strong>SMA200</strong>은 엔진이 확인한 최근 200거래일의 QQQ 정규장 종가 평균입니다. 당일 종가를 확인하면 그 가격까지 포함합니다.</p>
      </div>
      <ul className="strategy-notes">
        <li>종가가 200개 미만이거나 누락·중복된 날이 있으면 판단을 보류합니다. 200거래일 모두 같은 가격 조정 기준을 사용합니다.</li>
        <li><span className="strategy-nowrap">프리마켓·애프터마켓</span> 시세와 TradingView 차트 가격은 사용하지 않습니다.</li>
      </ul>
      <dl className="strategy-rules"><div className="reference-buy"><dt>매수 · TQQQ 미보유 시</dt><dd><span className="strategy-nowrap">QQQ 종가 &gt; SMA200</span>{" "}<span className="strategy-nowrap">× (1 + 매수 완충 폭)</span></dd></div><div className="reference-sell"><dt>전량 매도 · TQQQ 보유 시</dt><dd><span className="strategy-nowrap">QQQ 종가 &lt; SMA200</span>{" "}<span className="strategy-nowrap">× (1 − 매도 완충 폭)</span></dd></div></dl>
      <p>기본 완충 폭은 각각 <strong>1%</strong>입니다.</p>
      <ul className="strategy-points">
        <li>QQQ 종가가 두 기준선 사이에 있거나 어느 한쪽과 같으면 추세 매매 신호를 내지 않습니다.</li>
        <li>기본 전략에는 별도의 고정 손절률이 없습니다. 보유 수량은 실제 체결된 만큼 바뀝니다.</li>
      </ul>
      <details className="strategy-details"><summary>정규장 종료 직후 종가 확인 방법</summary>
        <p>메리츠증권의 같은 일봉 API로 QQQ와 TQQQ를 각각 기간별로 조회하고 최근 40개 일봉을 다시 조회합니다. 분할 보정 기준이 같고 양쪽에 당일 종가가 있으며 겹치는 거래일의 종가가 모두 일치해야 합니다.</p>
        <p>애프터마켓에서는 두 종목의 기준 거래일도 같아야 합니다. 확인을 마치면 별도 대기 없이 판단합니다. 메리츠가 나중에 종가를 정정할 수 있으며 SPYM은 기존 대기 시간을 유지합니다.</p>
      </details>
    </section>
    <section className="panel"><div className="panel-heading"><h2>추가 입금액의 사용 기준</h2></div>
      <p>엔진이 계좌 잔고와 장부를 대조해 확인한 달러 순증가분을 사용합니다. 환전이나 배당으로 늘어난 달러도 포함될 수 있습니다.</p>
      <dl className="strategy-rules">
        <div><dt>TQQQ 미보유</dt><dd>매수선 초과 시 신규 매수</dd></div>
        <div><dt>TQQQ 보유 중</dt><dd>매도선 이상이면 추가 매수</dd></div>
      </dl>
      <p>예를 들어 매수선이 102달러, 매도선이 98달러이고 QQQ 종가가 <strong>100달러</strong>라면 보유 중에는 새 매수 신호 없이도 TQQQ를 더 삽니다. 미보유 상태에서 파킹을 켰다면 첫 주문 가능한 정규장에 SGOV를 삽니다.</p>
      <ul className="strategy-points">
        <li>QQQ 종가가 매도선보다 낮아지면 추가 매수를 멈춥니다. 미체결분의 취소와 추가 체결을 확인한 뒤 TQQQ를 전량 매도하고 파킹 조건을 확인합니다.</li>
        <li>기존 주문이나 익절을 처리 중이면 잔고 대조까지 기다립니다. 기존 주문 수량을 늘리지 않습니다.</li>
        <li>수수료를 포함해 1주를 사기에 부족하면 현금으로 남겨 다음 입금액과 합칩니다.</li>
      </ul>
    </section>
    <section className="panel"><div className="panel-heading"><h2>거래 시간별 TQQQ 주문 방식</h2></div>
      <div className="table-scroll"><table><thead><tr><th>미국 시장</th><th>매수와 전량 매도</th></tr></thead><tbody>
        <tr><td>프리마켓</td><td>직전 정규장 종가 지정가</td></tr>
        <tr><td>정규장</td><td>시장가</td></tr>
        <tr><td>애프터마켓</td><td>당일 정규장 종가 지정가</td></tr>
      </tbody></table></div>
      <p>시간외 주문은 검증된 세션에서 TQQQ 종가로만 지정가를 냅니다. 정규장에는 매수만 개장 후 60초를 기다립니다. 매수 수량을 정할 때는 시세에 2%의 여유를 두고 수수료도 반영합니다.</p>
      <p>부분 체결 시 기존 주문이 끝나거나 취소된 것을 확인한 뒤 잔량만 처리합니다. 접수 여부가 미확정이면 재주문하지 않습니다.</p>
      <details className="strategy-details"><summary>금요일 장 마감 후 매수 신호가 나온 경우</summary>
        <ol className="strategy-points">
          <li>QQQ와 TQQQ 종가를 확인합니다. 파킹한 SGOV가 있으면 매도 후 잔고 반영을 기다립니다.</li>
          <li>금요일 애프터마켓에 TQQQ 정규장 종가로 지정가를 냅니다.</li>
          <li>주문 종료와 취소 결과를 확인한 뒤 다음 미국 거래일 프리마켓에 남은 수량을 직전 종가로 주문합니다.</li>
          <li>그래도 남으면 취소 완료를 확인하고 정규장 개장 60초 뒤부터 잔량을 시장가로 주문합니다.</li>
        </ol>
        <p className="footnote">각 주문 시점에 신호가 유효하고 주문 조건을 충족해야 합니다. 휴장일·조기 폐장·서머타임은 엔진의 거래 일정을 따릅니다.</p>
      </details>
    </section>
    <section className="panel"><div className="panel-heading"><h2>동적 완충 폭</h2></div>
      <p>다음 체결이 발생할 때마다 <span className="strategy-nowrap">매수·매도</span> 완충 폭을 각각 <strong>1%포인트 확대</strong>합니다.</p>
      <ul className="strategy-points">
        <li>TQQQ 신규 매수 주문이 처음 체결될 때</li>
        <li>SMA 매도 신호에 따라 남은 TQQQ가 모두 매도됐을 때</li>
      </ul>
      <ul className="strategy-notes"><li>첫 주문의 후속 체결, 추가 매수와 분할 익절은 완충 폭과 만료 시각을 바꾸지 않습니다. SPYM·SGOV 거래도 영향을 주지 않습니다.</li></ul>
      <p>확대분은 누적됩니다. 마지막으로 완충 폭을 넓힌 체결부터 <strong className="strategy-nowrap">30일(30 × 24시간)이</strong> 지나면 양쪽 모두 <span className="strategy-nowrap">기본 1%로</span> 돌아갑니다.</p>
      <div className="table-scroll"><table aria-label="완충 폭에 따른 매수·매도 기준"><thead><tr><th>예시</th><th className="numeric">매수 기준</th><th className="numeric">매도 기준</th></tr></thead><tbody><tr><td>기본</td><td className="numeric">SMA의 101%</td><td className="numeric">SMA의 99%</td></tr><tr><td>확대 1회</td><td className="numeric">102%</td><td className="numeric">98%</td></tr><tr><td>확대 2회</td><td className="numeric">103%</td><td className="numeric">97%</td></tr></tbody></table></div>
      <p className="footnote">아래 전략 상태에서 마지막 평가에 적용한 완충 폭을 확인할 수 있습니다. 확대 기간 중에는 만료 시각도 표시합니다.</p>
    </section>
    <section className="panel" id="take-profit"><div className="panel-heading"><h2>정규장 분할 익절</h2><Link className="text-link" href="/backtest">백테스트 결과 보기 ↗</Link></div>
      <div className="strategy-copy">
        <p>전략 1.5는 상승 초기에 TQQQ를 적게 팔고, 수익률이 높아지면 원금 회수 비중을 늘립니다. 회수한 원금은 SPYM 적립에 사용합니다.</p>
        <p>정규장 TQQQ 현재가를 <strong>현재 사이클 기준 단가</strong>와 비교해 익절 단계를 판단합니다.</p>
        <p>첫 매수 주문의 실제 체결 수량과 가격으로 가중평균 단가를 구합니다. 첫 매수 처리가 끝나야 익절을 시작합니다.</p>
        <p>추가 입금액으로 자동 매수하거나 직접 TQQQ를 더 사면 엔진이 남은 보유분과 추가 체결분의 단가를 수량에 따라 가중평균합니다. 같은 사이클에서 완료·실행 불가 단계와 부분 체결 기록을 유지합니다.</p>
      </div>
      <div className="table-scroll"><table aria-label="전략 1.5 분할 익절 비율"><thead><tr><th>수익률 기준</th><th className="numeric">잔여 수량 중 매도 비율</th></tr></thead><tbody>
        {guideSteps.map(({ gain, fraction }) => <tr key={gain}><td>+{gain}%</td><td className="numeric">{fraction}%</td></tr>)}
        <tr><td>이후 100%p마다</td><td className="numeric">50%</td></tr>
      </tbody></table></div>
      <ul className="strategy-points">
        <li>정규장에서만 <span className="strategy-nowrap">판단·실행</span>하며 종가를 기다리지 않습니다.</li>
        <li>수익률이 여러 단계에 한꺼번에 도달하면 낮은 단계부터 처리합니다. +200% 다음 단계는 +300%, +400% 순입니다.</li>
        <li>계산한 매도 수량에서 소수점 이하는 버립니다. 0주가 되면 주문을 건너뛰고 해당 단계를 ‘실행 불가’로 표시합니다.</li>
        <li>일부만 체결되면 남은 수량을 추적합니다. 처음 정한 목표 수량이 모두 체결돼야 그 단계가 끝납니다.</li>
        <li>주식 분할 시 보유 수량과 기준 단가를 조정합니다. 엔진을 재시작해도 완료한 단계는 다시 실행하지 않습니다.</li>
      </ul>
      <details className="strategy-details"><summary>100주와 8주로 시작한 경우의 매도 수량</summary>
        <p className="footnote">각 단계에서 주문이 모두 체결된 예시입니다. 0주인 단계에서는 주문하지 않습니다.</p>
        <div className="profit-examples"><ProfitExample initial={100} /><ProfitExample initial={8} /></div>
      </details>
    </section>
    <section className="panel" id="spym"><div className="panel-heading"><h2>SPYM 적립과 출금</h2></div>
      <div className="strategy-copy">
        <p>TQQQ를 익절하면 체결 수량에 사이클 기준 단가를 곱해 회수한 원금을 구합니다.</p>
        <p>비용을 뺀 매도 대금에서 이 원금만큼을 SPYM 예산으로 옮깁니다. 매도 대금이 원금보다 적으면 그 대금까지만 옮기고, 원금을 넘는 금액은 현금 수익으로 남깁니다.</p>
      </div>
      <ul className="strategy-points">
        <li>익절 다음 미국 거래일부터 프리마켓과 정규장에 SPYM을 매수합니다. 1주를 사기에 부족한 금액은 다음 적립금과 합칩니다.</li>
        <li>적립금을 합쳐도 1주 가격과 수수료에 못 미치면, 매수 가능일부터 5거래일이 지난 금액만 TQQQ 매수나 SGOV 파킹에 쓸 수 있습니다.</li>
        <li>익절 수익은 같은 TQQQ 사이클에 재투자하지 않습니다.</li>
        <li>SMA 전량 매도 대금은 SPYM으로 전환하지 않습니다.</li>
      </ul>
      <p>SPYM은 장기 보유를 위해 적립하며 엔진이 자동으로 매도하지 않습니다.</p>
      <h3 className="small-title">SPYM을 직접 매도한 경우</h3>
      <ul className="strategy-points">
        <li>매도 대금에서 비용을 뺀 금액을 <strong>출금 대기 자금</strong>으로 따로 둡니다.</li>
        <li>SPYM을 직접 다시 매수하거나 달러를 출금·환전하면 이 자금부터 사용합니다.</li>
        <li>매도일 다음 미국 거래일부터 <strong>5거래일</strong>이 모두 지나면 잔고를 확인한 뒤 남은 금액을 TQQQ 매수나 SGOV 파킹에 사용할 수 있습니다.</li>
      </ul>
    </section>
    <section className="panel" id="sgov"><div className="panel-heading"><h2>SGOV 달러 파킹</h2></div>
      <div className="strategy-copy">
        <p>파킹을 켜면 TQQQ 매수 대기 자금만 미국 단기 국채 ETF인 <strong>SGOV</strong>에 보관합니다.</p>
        <p>TQQQ 미보유 상태에서 QQQ 종가가 매수선 이하면 파킹 조건을 확인합니다. 신규 주문을 허용하고 매수 자금을 달러로 한정한 경우에만 주문합니다.</p>
      </div>
      <ul className="strategy-points">
        <li>추가 입금액은 5거래일을 기다리지 않고 첫 주문 가능한 정규장부터 사용합니다. 기존 파킹 대기 금액은 원래 일정을 따릅니다.</li>
        <li>SGOV 매도 대금은 잔고에 반영되면 TQQQ 매수에 쓸 수 있습니다. 직접 TQQQ를 전량 매도한 대금과 SGOV 매도 대금은 이후 미국 5거래일 동안 쓰지 않은 잔액만 파킹합니다.</li>
        <li>SMA 매도 신호로 TQQQ를 전량 매도한 대금은 잔고와 주문 가능 금액을 확인한 뒤 바로 파킹할 수 있습니다. 시간외 거래가 가능한 계좌에서는 이 금액만 프리마켓과 애프터마켓에서도 사용합니다.</li>
        <li>SPYM 적립 예산과 출금 대기 자금은 제외합니다. 별도 익절 수익금은 사이클 종료 후 TQQQ 매수에, 이후 5거래일이 지나면 파킹에 쓸 수 있습니다.</li>
        <li>수수료를 고려해 1주 단위로 매수합니다. 1주를 더 살 수 없는 잔액은 달러 예수금으로 남깁니다.</li>
        <li>양쪽 호가와 잔량을 확인하고 호가 차이가 중간값 대비 <strong>0.05% 이내</strong>일 때만 지정가로 주문합니다.</li>
      </ul>
      <h3 className="small-title">TQQQ 매수 신호가 나왔을 때</h3>
      <ol className="strategy-points">
        <li>엔진이 낸 SGOV 매수 주문에 미체결 수량이 있으면 취소를 요청합니다.</li>
        <li>취소가 확정되면 그사이 추가로 체결된 수량을 확인합니다.</li>
        <li>신호가 유효하면 <strong>엔진이 파킹한 SGOV만 전량 매도</strong>합니다. 직접 매수한 수량은 남겨 둡니다.</li>
        <li>매도 대금이 USD 잔고와 주문 가능 금액에 반영됐는지 확인합니다.</li>
        <li>TQQQ 매수 신호가 여전히 유효한지 다시 확인합니다.</li>
        <li>신호가 유효하면 TQQQ를 매수합니다.</li>
      </ol>
      <ul className="strategy-notes">
        <li>SGOV 매도 체결이나 잔고 반영이 늦어지면 TQQQ 매수도 늦어질 수 있습니다.</li>
        <li>파킹을 끄면 이미 파킹한 SGOV는 자동으로 매도되지 않습니다. 이 수량이 남아 있으면 TQQQ 매수를 보류합니다.</li>
        <li>SGOV는 가격 변동과 매매 비용으로 손실이 발생할 수 있습니다.</li>
      </ul>
    </section>
    <section className="panel" id="evaluation"><div className="panel-heading"><h2>마지막 평가에 사용한 값</h2></div>
      <dl className="health-list">{[["마지막 전략 평가 (KST)", time(status?.last_evaluation_at)], ["평가 당시 추세 신호", readFailure(data.status) ?? trendSignalLabel(status?.assessment)], ["기준선 계산 시각 (KST)", time(reference.at)], ["QQQ 확정 종가 / 거래일", reference.day ? `${money(reference.close)} / ${reference.day} (미국)` : "미제공"], ["QQQ SMA200", money(reference.sma)], ["판단 당시 매수 기준선", money(reference.buy)], ["판단 당시 매도 기준선", money(reference.sell)]].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <div className="strategy-copy">
        <p className="footnote">{reference.source === "missing" ? "이번 평가에서는 QQQ 확정 종가와 기준선을 확인할 수 없습니다." : reference.source === "signal" ? "신호가 발생했을 때의 SMA200과 완충 폭으로 계산한 기준선입니다." : "엔진이 같은 평가에서 확인한 QQQ 확정 종가와 SMA200, 매수선과 매도선입니다."}</p>
        <p className="footnote">기준선은 QQQ 종가와 비교하는 값입니다. 실제 TQQQ 체결 가격은 거래 이력에서 확인할 수 있습니다.</p>
      </div>
    </section>
  </div>;
}
