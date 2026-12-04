import type { Overview } from "@/lib/contracts";
import { money, time, label } from "@/lib/format";
import { strategyReference } from "@/lib/strategy-reference";

export function StrategyGuide({ data }: { data: Overview }) {
  const status = data.status.data;
  const signal = status?.assessment?.trend;
  const reference = strategyReference(data);
  return <div className="page-sections strategy-guide">
    <section className="panel"><div className="panel-heading"><h2>QQQ SMA200으로 판단하고 TQQQ를 매매</h2><span className="badge">전략 명세 1.3</span></div>
      <dl className="strategy-symbols"><div><dt>전략 판단</dt><dd>QQQ</dd></div><div><dt>추세 매매</dt><dd>TQQQ</dd></div><div><dt>장기 적립</dt><dd>SPYM</dd></div></dl>
      <div className="strategy-copy">
        <p><strong>SMA200</strong>은 QQQ의 미국 정규장 종가를 최근 200거래일에 걸쳐 평균한 값입니다.</p>
        <p>해당 거래일의 종가가 확정되면 그 가격까지 포함해 매수선과 매도선을 계산합니다.</p>
      </div>
      <ul className="strategy-notes">
        <li>하루라도 종가가 빠지거나 중복되면 판단을 보류합니다. 200일 모두 같은 가격 조정 기준을 사용해야 합니다.</li>
        <li><span className="strategy-nowrap">프리마켓·애프터마켓</span> 가격은 이 계산에서 제외합니다.</li>
      </ul>
      <dl className="strategy-rules"><div className="reference-buy"><dt>매수 · 미보유 시</dt><dd><span className="strategy-nowrap">QQQ 종가 &gt; SMA200</span>{" "}<span className="strategy-nowrap">× (1 + 매수 완충 폭)</span></dd></div><div className="reference-sell"><dt>전량 매도 · 보유 시</dt><dd><span className="strategy-nowrap">QQQ 종가 &lt; SMA200</span>{" "}<span className="strategy-nowrap">× (1 − 매도 완충 폭)</span></dd></div></dl>
      <p>기본 완충 폭은 각각 <strong>1%</strong>입니다.</p>
      <ul className="strategy-points">
        <li>미보유 상태에서 매수 조건을 만족하면 <strong>TQQQ 매수 신호</strong>를 생성합니다.</li>
        <li>보유 상태에서 매도 조건을 만족하면 <strong>잔여 TQQQ 전량 매도 신호</strong>를 생성합니다.</li>
        <li>기준선과 같거나 완충 구간이면 기존 상태를 유지합니다.</li>
      </ul>
      <div className="strategy-copy">
        <p>TQQQ를 보유하는 동안에는 새 매수 주문을 시작하지 않습니다. 첫 주문이 일부만 체결됐다면 그 주문의 남은 수량은 계속 처리할 수 있습니다.</p>
        <p>기본 전략에는 별도의 고정 손절률이 없습니다.</p>
        <p>신호가 생기면 엔진이 주문 조건을 확인합니다. 보유 수량은 실제 체결된 만큼 바뀝니다.</p>
      </div>
    </section>
    <section className="panel"><div className="panel-heading"><h2>동적 완충 폭</h2></div>
      <p>다음 체결이 발생할 때마다 <span className="strategy-nowrap">매수·매도</span> 완충 폭을 각각 <strong>1%포인트 확대</strong>합니다.</p>
      <ul className="strategy-points">
        <li>TQQQ 최초 매수의 첫 실제 체결</li>
        <li>SMA 전량 매도로 잔량이 0이 된 체결</li>
      </ul>
      <ul className="strategy-notes"><li>같은 최초 주문의 후속 부분 체결, 분할 익절과 SPYM 거래는 확대 횟수에 포함하지 않습니다.</li></ul>
      <div className="strategy-copy">
        <p>확대분은 <strong>마지막 해당 체결부터 <span className="strategy-nowrap">30일(30 × 24시간)</span></strong> 동안 유지합니다.</p>
        <p>그사이 같은 조건의 체결이 생기면 양쪽 완충 폭을 1%포인트씩 더 넓히고, 그때부터 30일을 다시 셉니다.</p>
        <p>두 조건에 해당하는 체결 없이 30일이 지나면 <span className="strategy-nowrap">기본 ±1%</span>로 돌아갑니다.</p>
      </div>
      <div className="table-scroll"><table><thead><tr><th>설명용 예시</th><th>매수 기준</th><th>매도 기준</th></tr></thead><tbody><tr><td>기본</td><td>SMA의 101%</td><td>SMA의 99%</td></tr><tr><td>확대 1회</td><td>102%</td><td>98%</td></tr><tr><td>확대 2회</td><td>103%</td><td>97%</td></tr></tbody></table></div>
      <p className="footnote">지금 적용 중인 완충 폭과 만료 시각은 아래 전략 상태에서 확인할 수 있습니다.</p>
    </section>
    <section className="panel"><div className="panel-heading"><h2>정규장 분할 익절</h2></div>
      <div className="strategy-copy">
        <p>정규장 TQQQ 현재가를 <strong>현재 사이클 기준 단가</strong>와 비교해 익절 단계를 판단합니다.</p>
        <p>첫 매수 주문의 실제 체결 수량과 가격으로 가중평균 단가를 구합니다. 첫 매수 처리가 끝나야 익절을 시작합니다.</p>
        <p>같은 계좌에서 직접 TQQQ를 추가 매수하면 엔진은 체결을 확인한 뒤, 남은 보유분과 새로 산 주식의 단가를 수량에 따라 가중평균합니다. 기존 익절 단계의 기록은 유지합니다.</p>
      </div>
      <div className="table-scroll"><table><thead><tr><th>수익률 이상</th><th>실제 잔여 수량의 매도 비율</th></tr></thead><tbody>{[["+10%", "10%"], ["+25%", "10%"], ["+50%", "10%"], ["+100%", "50%"], ["+200%", "50%"], ["이후 +100%마다", "50%"]].map(([gain, fraction]) => <tr key={gain}><td>{gain}</td><td>{fraction}</td></tr>)}</tbody></table></div>
      <ul className="strategy-points">
        <li>정규장에서만 <span className="strategy-nowrap">판단·실행</span>하며 종가를 기다리지 않습니다.</li>
        <li>수익률이 여러 단계를 한꺼번에 넘으면 낮은 단계부터 처리합니다.</li>
        <li>매도 수량은 정수로 내립니다. 0주가 되면 주문을 건너뛰고 해당 단계를 ‘실행 불가’로 표시합니다.</li>
        <li>일부만 체결되면 남은 수량을 추적합니다. 처음 정한 목표 수량이 모두 체결돼야 그 단계가 끝납니다.</li>
      </ul>
    </section>
    <section className="panel"><div className="panel-heading"><h2>SPYM 장기 적립</h2></div>
      <div className="strategy-copy">
        <p>TQQQ를 익절하면 체결 수량에 사이클 기준 단가를 곱해 회수한 원금을 구합니다.</p>
        <p>비용을 뺀 매도 대금에서 이 원금만큼을 SPYM 예산으로 옮깁니다. 매도 대금이 원금보다 적으면 그 대금까지만 옮기고, 원금을 넘는 금액은 현금 수익으로 남깁니다.</p>
      </div>
      <ul className="strategy-points">
        <li>배정 원금은 다음 거래일부터 SPYM 매수에 사용하며 1주 미만 잔액은 이월합니다.</li>
        <li>익절 수익은 같은 TQQQ 사이클에 재투자하지 않습니다.</li>
        <li>SMA 전량 매도 대금은 SPYM으로 전환하지 않습니다.</li>
      </ul>
      <div className="strategy-copy">
        <p><strong>SPYM은 기본적으로 장기 보유합니다.</strong></p>
        <p>연말에는 <span className="strategy-nowrap">손익·비용·환율</span>과 증권사의 과세연도 기준을 확인합니다. 세금 절감 효과까지 확인된 경우에만 SPYM을 팔고 다시 매수합니다.</p>
      </div>
    </section>
    <section className="panel"><div className="panel-heading"><h2>마지막 평가에 사용한 값</h2></div>
      <dl className="health-list">{[["현재 전략 버전", status?.strategy_version ?? "미제공"], ["마지막 전략 평가", time(status?.last_evaluation_at)], ["현재 신호", signal ? label(signal.reason) : status?.assessment?.status === "evaluated" ? "신규 추세 신호 없음" : "미제공"], ["판단 근거 시각", time(reference.at)], ["QQQ 확정 종가 / 거래일", reference.day ? `${money(reference.close)} / ${reference.day} (미국)` : "미제공"], ["SMA200 판단값", money(reference.sma)], ["판단 당시 매수 기준선", money(reference.buy)], ["판단 당시 매도 기준선", money(reference.sell)]].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <div className="strategy-copy">
        <p className="footnote">{reference.source === "signal" ? "신호 당시의 판단 근거입니다." : <>엔진이 같은 평가에서 제공한 <span className="strategy-nowrap">확정 종가·SMA·완충 폭·기준선</span>을 사용합니다.</>}</p>
        <p className="footnote">매수선과 매도선은 QQQ 종가와 비교하는 값입니다. 새 주문이 없어도 마지막 평가에서 확인된 값은 표시됩니다.</p>
      </div>
    </section>
  </div>;
}
