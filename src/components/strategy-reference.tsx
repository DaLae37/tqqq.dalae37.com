import Link from "next/link";
import type { Overview } from "@/lib/contracts";
import { strategyReference, trendSignalLabel } from "@/lib/strategy-reference";
import { assessmentWait } from "@/lib/execution-wait";
import { label, money, percent, time } from "@/lib/format";

export function StrategyReference({ data }: { data: Overview }) {
  const reference = strategyReference(data);
  const assessment = data.status.error ? null : data.status.data?.assessment;
  const wait = assessmentWait(assessment, true);
  return <section className="panel strategy-reference" aria-labelledby="strategy-reference-title">
    <div className="panel-heading"><div><p className="eyebrow">QQQ SMA200 / TQQQ</p><h2 id="strategy-reference-title">200일선 매매 판단</h2></div><Link className="text-link" href="/strategy">전략 상세 ↗</Link></div>
    <p className="reference-intro">QQQ의 미국 정규장 종가가 확정되면 200일 이동평균선을 기준으로 TQQQ 매수와 전량 매도 조건을 판단합니다.</p>
    <dl className="reference-grid">
      <div><dt>QQQ 확정 종가</dt><dd>{money(reference.close)}</dd><small>{reference.day ? `미국 거래일 ${reference.day}` : "미국 정규장 기준"}</small></div>
      <div><dt>QQQ SMA200</dt><dd>{money(reference.sma)}</dd><small>최근 200거래일 정규장 종가 평균</small></div>
      <div className="reference-buy"><dt>{reference.source === "signal" ? "신호 당시 TQQQ 매수 기준" : "TQQQ 매수 조건"}</dt><dd>{reference.buy == null ? "제공되지 않음" : <><span className="reference-condition">QQQ 종가 &gt;</span>{" "}<strong>{money(reference.buy)}</strong></>}</dd><small>SMA200 × (1 + 매수 완충 폭{reference.buyBuffer != null && ` ${percent(reference.buyBuffer)}`})</small></div>
      <div className="reference-sell"><dt>{reference.source === "signal" ? "신호 당시 TQQQ 전량 매도 기준" : "TQQQ 전량 매도 조건"}</dt><dd>{reference.sell == null ? "제공되지 않음" : <><span className="reference-condition">QQQ 종가 &lt;</span>{" "}<strong>{money(reference.sell)}</strong></>}</dd><small>SMA200 × (1 − 매도 완충 폭{reference.sellBuffer != null && ` ${percent(reference.sellBuffer)}`})</small></div>
    </dl>
    {wait && <p className="notice"><strong>{wait.title}</strong> · {wait.href ? <Link className="text-link" href={wait.href}>{wait.detail} ↗</Link> : wait.detail}
      {assessment?.signals_persisted === false && reference.source === "reference" && " · 이 평가의 기준선은 참고용입니다."}</p>}
    <div className="strategy-copy">
      <p className="footnote">{reference.source === "missing" ? "QQQ 확정 종가와 SMA200을 확인할 수 없습니다." : `${reference.source === "signal" ? "신호 발생 당시 기준선" : "마지막 전략 평가 기준선"} · ${time(reference.at)} KST.`}</p>
      <p className="footnote">{reference.source === "missing" ? "현재 시세나 과거 신호로 다음 기준값을 추정하지 않습니다." : "기준선은 QQQ 종가와 비교하는 값입니다. 다음 평가에서 달라질 수 있습니다."}</p>
    </div>
    <div className="reference-context"><span>평가 당시 추세 신호 <strong>{data.status.error ? "확인 불가" : trendSignalLabel(assessment)}</strong></span><span>평가 당시 시장 상태 <strong>{assessment?.session ? label(assessment.session) : "미제공"}</strong></span></div>
    <div className="strategy-copy"><p className="footnote">TQQQ를 보유하지 않을 때는 매수선을, 보유 중에는 전량 매도선을 봅니다. 실제 주문과 체결은 거래 이력에서 확인할 수 있습니다.</p></div>
  </section>;
}
