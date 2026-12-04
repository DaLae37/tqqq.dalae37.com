import Link from "next/link";
import type { Overview } from "@/lib/contracts";
import { strategyReference } from "@/lib/strategy-reference";
import { assessmentWait } from "@/lib/execution-wait";
import { label, money, percent, time } from "@/lib/format";

export function StrategyReference({ data }: { data: Overview }) {
  const reference = strategyReference(data);
  const assessment = data.status.error ? null : data.status.data?.assessment;
  const wait = assessmentWait(assessment);
  return <section className="panel strategy-reference" aria-labelledby="strategy-reference-title">
    <div className="panel-heading"><div><p className="eyebrow">QQQ SMA200 / TQQQ</p><h2 id="strategy-reference-title">200일선 매매 판단</h2></div><Link className="text-link" href="/strategy">전략 상세 ↗</Link></div>
    <p className="reference-intro">QQQ의 확정 정규장 종가와 200일 이동평균선으로 TQQQ 매수·전량 매도 조건을 확인합니다.</p>
    <dl className="reference-grid">
      <div><dt>QQQ 확정 종가</dt><dd>{money(reference.close)}</dd><small>{reference.day ? `${reference.day} 미국 거래일` : "확정 종가 미제공"}</small></div>
      <div><dt>QQQ SMA200</dt><dd>{money(reference.sma)}</dd><small>확정 정규장 종가 200개 기준</small></div>
      <div className="reference-buy"><dt>{reference.source === "signal" ? "신호 당시 TQQQ 매수 기준" : "다음 TQQQ 매수 조건"}</dt><dd>{reference.buy == null ? "제공되지 않음" : <><span className="reference-condition">QQQ 종가 &gt;</span>{" "}<strong>{money(reference.buy)}</strong></>}</dd><small>SMA200 × (1 + 매수 완충 {percent(reference.buyBuffer)})</small></div>
      <div className="reference-sell"><dt>{reference.source === "signal" ? "신호 당시 TQQQ 전량 매도 기준" : "다음 TQQQ 전량 매도 조건"}</dt><dd>{reference.sell == null ? "제공되지 않음" : <><span className="reference-condition">QQQ 종가 &lt;</span>{" "}<strong>{money(reference.sell)}</strong></>}</dd><small>SMA200 × (1 − 매도 완충 {percent(reference.sellBuffer)})</small></div>
    </dl>
    {wait && <p className="notice"><strong>{wait.title}</strong> · {wait.detail}
      {assessment?.signals_persisted === false && reference.source === "reference" && " · 이 평가의 기준선은 참고용입니다."}</p>}
    <div className="strategy-copy">
      <p className="footnote">{reference.source === "missing" ? "QQQ 확정 종가와 SMA200을 확인할 수 없습니다." : `${reference.source === "signal" ? "현재 평가의 신호 판단 당시 기준" : "엔진이 제공한 매매 기준"} · 판단 ${time(reference.at)} KST.`}</p>
      <p className="footnote">{reference.source === "missing" ? "현재 시세나 과거 신호로 다음 기준값을 추정하지 않습니다." : "매수선과 매도선은 QQQ 종가와 비교하는 값입니다."}</p>
    </div>
    <div className="reference-context"><span>엔진 추세 신호 <strong>{assessment?.trend ? label(assessment.trend.reason) : assessment?.status === "evaluated" ? "신규 추세 신호 없음" : "미제공"}</strong></span><span>시장 상태 <strong>{assessment?.session ? label(assessment.session) : "미제공"}</strong></span></div>
    <div className="strategy-copy"><p className="footnote">TQQQ를 보유하지 않을 때는 매수선을, 보유 중에는 전량 매도선을 봅니다. 실제 주문과 체결은 거래 이력에서 확인할 수 있습니다.</p></div>
  </section>;
}
