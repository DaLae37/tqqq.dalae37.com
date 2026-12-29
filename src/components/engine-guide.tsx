import Link from "next/link";

const stages = [
  { title: "시세와 계좌 확인", detail: "미국 거래 일정과 정규장 종가를 확인하고, 메리츠 계좌의 주문·보유 수량·달러 잔고를 장부와 대조합니다." },
  { title: "전략 판단", detail: "QQQ 종가를 SMA200 매매 기준선과 비교합니다. 정규장에는 TQQQ 가격으로 분할 익절 조건도 확인합니다.",
    branch: "TQQQ 미보유 · 매수 신호 없음 → SGOV 파킹 조건 확인" },
  { title: "주문 전송", detail: "거래 세션과 주문 가능 금액·수량을 확인하고 장부에 기록한 뒤 주문합니다. 프리마켓과 애프터마켓에는 지정가만 사용합니다." },
  { title: "체결과 장부 반영", detail: "확인된 개별 체결마다 보유 수량과 현금 장부를 갱신합니다. TQQQ 분할 익절로 회수한 원금은 SPYM 예산에 반영합니다." },
];

const stack = [
  ["실행 환경", "Python 3.12 · AWS ECS Fargate", "거래 엔진은 웹과 별도 서비스로 실행합니다."],
  ["증권사 연동", "메리츠증권 Open API · HTTPX", "Super365 계좌의 잔고와 주문 가능 금액, 주문 및 체결 내역을 조회합니다."],
  ["전략 데이터", "Pydantic · Decimal", "전략 설정과 수량을 검증하고 가격·예산을 십진수로 계산합니다."],
  ["거래 장부", "PostgreSQL · SQLAlchemy · Alembic", "주문과 체결을 저장합니다. SQLAlchemy가 트랜잭션을, Alembic이 스키마 변경을 관리합니다."],
];

export function EngineGuide() {
  return <article className="dashboard-page engine-guide">
    <header className="page-heading"><div><h1>거래 엔진</h1>
      <p>메리츠증권 Super365 계좌에서 TQQQ 매매와 SPYM 적립, SGOV 파킹을 처리하는 엔진의 동작 원리입니다.</p></div>
      <Link className="button" href="/status">현재 엔진 상태 보기 →</Link>
    </header>
    <div className="page-sections">
      <section className="panel" aria-labelledby="engine-flow-title">
        <div className="panel-heading"><h2 id="engine-flow-title">시세 확인부터 거래까지 플로우</h2><Link className="text-link" href="/strategy">전략 조건 보기 ↗</Link></div>
        <ol className="engine-flow" role="list">{stages.map((stage, index) => <li key={stage.title}>
          {index > 0 && <span className="flow-arrow" aria-hidden="true">→</span>}
          <h3><span className="flow-step" aria-hidden="true">{index + 1}</span>{stage.title}</h3><p>{stage.detail}</p>
          {stage.branch && <p className="flow-branch">{stage.branch}</p>}
        </li>)}</ol>
      </section>
      <section className="panel" aria-labelledby="engine-stack-title">
        <div className="panel-heading"><h2 id="engine-stack-title">기술 스택</h2><a className="text-link" href="https://github.com/DaLae37/tqqq.dalae37.com-engine" target="_blank" rel="noreferrer">엔진 소스 코드 (private) ↗</a></div>
        <dl className="engine-stack">{stack.map(([role, technology, detail]) => <div key={role}>
          <dt>{role}</dt><dd><strong>{technology}</strong><p>{detail}</p></dd>
        </div>)}</dl>
      </section>
      <section className="panel" aria-labelledby="engine-order-title">
        <div className="panel-heading"><h2 id="engine-order-title">주문이 보이지 않을 때</h2></div>
        <dl className="engine-checks">
          <div><dt>달러가 늘어나면 언제 매수하나요?</dt><dd>기존 주문과 잔고를 대조한 뒤 달러 순증가분을 반영합니다. TQQQ를 보유 중이고 QQQ 종가가 매도선 이상이면 추가 매수합니다. 미보유 시에는 매수선을 넘었는지 확인합니다. 수수료까지 포함해 1주를 살 수 있어야 합니다.</dd></div>
          <div><dt>파킹을 켜도 SGOV를 사지 않는 이유는?</dt><dd>TQQQ 보유분과 매수 신호가 모두 없을 때 호가와 잔량을 확인합니다. 추가 입금액은 첫 주문 가능한 정규장부터, 시간외에는 SMA 전량 매도 대금만 파킹할 수 있습니다. <Link className="text-link" href="/strategy">파킹 조건 보기 ↗</Link></dd></div>
          <div><dt>종가가 서로 다르면 어떻게 되나요?</dt><dd>장 마감 직후 메리츠 일봉의 기간 조회와 최근 40개 조회를 대조합니다. QQQ나 TQQQ 종가를 확인하지 못하면 신규 주문을 보류하고 기존 주문 관리와 체결 확인은 계속합니다. 다음 평가에서 다시 확인해 <code>start</code> 상태로 조건을 충족하면 자동으로 주문을 재개합니다.</dd></div>
          <div><dt>시간외 주문이 일부만 체결되면요?</dt><dd>취소 요청을 접수한 뒤에도 체결될 수 있습니다. 주문 종료나 취소 완료를 확인한 뒤 신호가 유효하면 다음 세션에 남은 수량만 주문합니다. 정규장 시장가 매수는 개장 60초 뒤부터, 매도는 개장 직후부터 가능합니다.</dd></div>
          <div><dt>SGOV 보유 중 TQQQ 매수 신호가 나오면 어떻게 되나요?</dt><dd>엔진이 낸 SGOV 매수 주문에 미체결 수량이 있으면 취소 결과와 추가 체결분을 먼저 확인합니다. 이후 파킹한 수량만 지정가로 매도하고, 매도 대금이 USD 잔고와 주문 가능 금액에 반영되면 TQQQ 매수 신호를 다시 확인합니다. 호가나 체결 확인이 늦어지면 <Link className="text-link" href="/status">Status</Link>에서 SGOV 파킹 모듈을 확인하세요.</dd></div>
          <div><dt>기준선이 보이는데 주문은 왜 없나요?</dt><dd>엔진은 <code>pause</code>에서 시세를 관찰합니다. <code>start</code>에서도 시세 확인이나 기존 주문 처리에 문제가 생기면 해당 모듈에 의존하는 작업이 보류됩니다. <Link className="text-link" href="/status">Status</Link>에서 현재 모듈 상태와 마지막 평가의 보류 사유를 확인하세요.</dd></div>
          <div><dt>주문 전송 중 연결이 끊기면 어떻게 되나요?</dt><dd>접수 여부가 불분명하면 엔진은 주문을 미확정(<code>UNKNOWN</code>)으로 남깁니다. 같은 주문의 재전송을 보류하고 증권사 기록과 대조합니다. 확인된 주문과 개별 체결은 <Link className="text-link" href="/trades">Trades</Link>에서 볼 수 있습니다.</dd></div>
        </dl>
      </section>
    </div>
  </article>;
}
