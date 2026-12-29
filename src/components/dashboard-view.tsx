import { StrategyVersion } from "@/components/strategy-version";
import { StrategyGuide } from "@/components/strategy-guide";
import { StrategyBacktest } from "@/components/strategy-backtest";
import { EngineFreshness, EngineModeBadge, OrderAvailability } from "@/components/engine-freshness";
import { StatusBadge } from "@/components/status-badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Overview } from "@/lib/contracts";
import { overview, readResource, records, strategyVersions } from "@/lib/server/engine";
import { SummaryCards } from "@/components/summary-cards";
import { StrategyReference } from "@/components/strategy-reference";
import { StrategyPanel } from "@/components/strategy-panel";
import { PriceChart } from "@/components/price-chart";
import { TradeTable } from "@/components/trade-table";
import { PortfolioPanel } from "@/components/portfolio-panel";
import { HealthPanel } from "@/components/health-panel";
import { EngineGuide } from "@/components/engine-guide";
import { RefreshControl } from "@/components/refresh-control";
import { DataState, EmptyState } from "@/components/data-state";
import { isExternalTrade, label, money, time, tradeSideClass, tradeSideLabel } from "@/lib/format";
import { findTrade, uniqueFills } from "@/lib/trades";

function dashboardPage(segments: string[]) {
  const section = ({ orders: "trades", health: "status" } as Record<string, string>)[segments[0]] ?? segments[0] ?? "";
  if (segments.length > 2 || !["", "strategy", "backtest", "market", "trades", "portfolio", "engine", "status"].includes(section) || segments.length > 1 && section !== "trades") notFound();
  const title = { "": "TQQQ 200d MA Strategy Dashboard", strategy: "Strategy", backtest: "백테스트", engine: "거래 엔진",
    market: "Market", trades: segments[1] ? "거래 상세" : "거래 이력", portfolio: "보유 현황", status: "엔진 상태" }[section];
  return { section, title };
}

export async function dashboardMetadata({ params }: { params: Promise<{ view?: string[] }> }) {
  const { view = [] } = await params;
  const { section, title } = dashboardPage(view);
  return section ? { title } : {};
}

export async function DashboardView({ segments }: { segments: string[] }) {
  const { section, title } = dashboardPage(segments);
  if (section === "backtest") return <StrategyBacktest />;
  if (section === "engine") return <EngineGuide />;
  const base = "";
  const description = {
    "": "메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ 자동매매 대시보드입니다.",
    strategy: "QQQ의 200일 이동평균선을 기준으로 TQQQ를 매매하는 전략입니다.",
    market: "TradingView 공식 위젯으로 QQQ·TQQQ·SPYM·SGOV의 시세와 거래량을 확인합니다.",
    trades: segments[1] ? "선택한 주문의 상태 변화와 개별 체결 내역을 확인합니다." : "TQQQ·SPYM·SGOV 주문을 종목·기간·상태별로 찾고 개별 체결 내역을 확인합니다.",
    portfolio: "보유 자산과 매매손익, 자금 배분을 확인합니다.",
    status: "엔진이 실행 중인지, 메리츠증권과 연결되어 있는지 확인합니다. 마지막 전략 평가에서 주문을 보류한 이유도 확인할 수 있습니다.",
  }[section];
  let content: React.ReactNode;
  let engineData: Overview | undefined;
  if (section === "status") {
    const data = await overview(["status", "live", "ready"]);
    engineData = data;
    content = <HealthPanel data={data} />;
  } else if (section === "portfolio") {
    const data = await overview(["status", "portfolio", "annual"]);
    content = <><SummaryCards data={data} /><PortfolioPanel data={data} /></>;
  } else if (section === "strategy") {
    const data = await overview(["status", "portfolio", "versions"]);
    content = <div className="page-sections"><StrategyGuide data={data} /><StrategyPanel data={data} /></div>;
  } else if (section === "market") content = <PriceChart />;
  else if (section === "trades") {
    const ordersResult = await records("orders");
    const orders = ordersResult.data?.items ?? [];
    if (segments[1]) {
      const order = findTrade(orders, segments[1]);
      if (!order) content = <EmptyState title={ordersResult.error === "not_configured" ? "엔진 미연결" : ordersResult.error ? "주문 조회에 실패했습니다" : "조회 범위에서 주문을 찾을 수 없습니다"}>{ordersResult.truncated && "최근 주문 2,000건에 포함되지 않은 주문은 표시되지 않습니다. "}<Link className="text-link" href={`${base}/trades`}>이력으로 돌아가기</Link></EmptyState>;
      else {
        const parentOrder = orders.find((item) => item.id === order.parent_id);
        const signalKey = order.signal_key ?? parentOrder?.signal_key;
        const signalId = signalKey ?? parentOrder?.parent_id ?? order.parent_id;
        const [eventsResult, signalsResult] = await Promise.all([records("order-events"), signalId ? records("signals") : null]);
        const related = eventsResult.data?.items.filter((event) => event.trade_id === order.id) ?? [];
        const fills = uniqueFills(related);
        const signal = signalsResult?.data?.items.find((item) => item.id === signalId);
        const external = isExternalTrade(order.reason);
        const createdLabel = external ? "원장 기록" : "주문 생성";
        const recordLabel = external ? "기록" : "신호";
        content = <div className="page-sections trade-detail"><Link className="text-link" href={`${base}/trades`}>← 거래 이력</Link>
          <section className="panel order-section"><div className="panel-heading"><h2>{order.symbol} / <span className={tradeSideClass(order.side)}>{tradeSideLabel(order.side)}</span></h2><span className={`badge state-${order.status.toLowerCase()}`}>{label(order.status)}</span></div>
            <dl className="health-list">{[
              ["주문 ID", order.id], ["사유 / 세션", `${label(order.reason)} / ${label(order.session)}`],
              ["주문 유형", label(order.order_type)], ...(order.limit_price == null ? [] : [["지정가", money(order.limit_price)]]),
              ["주문 / 체결 수량", `${order.quantity ?? "미제공"} / ${order.filled_quantity}주`], ...(order.filled_quantity > 0 ? [["평균 체결 단가", money(order.actual_price)]] : []),
              ["전략 버전", order.strategy_version ?? "미제공"],
              [`${createdLabel} (KST)`, time(order.created_at)], [`${createdLabel} (미국 동부)`, time(order.created_at, "America/New_York")],
              ["최종 변경 (KST)", time(order.updated_at)],
              ...(order.parent_id && order.parent_id !== (signalKey ?? signal?.id) ? [[parentOrder ? "상위 주문" : "상위 기록",
                parentOrder ? `${parentOrder.id} / ${label(parentOrder.reason)} / ${label(parentOrder.status)}` : order.parent_id]] : []),
            ].map(([name, value]) => <div key={name}><dt>{name}</dt><dd className="mono">{value}</dd></div>)}</dl>
            {order.status === "UNKNOWN" && <p className="notice">증권사에서 이 주문을 접수하거나 체결했는지 아직 확인되지 않았습니다. 확인 전에는 같은 주문을 다시 보내지 않습니다.</p>}
            {order.status === "CANCEL_PENDING" && <p className="notice">취소 결과를 기다리고 있습니다. 취소가 확정되기 전까지는 주문이 체결될 수 있습니다.</p>}
          </section>
          <section className="panel signal-section"><div className="panel-heading"><h2>{external ? "외부 거래" : "전략 신호"}</h2></div>
            {external && <p className="footnote">원장 기록 시각은 엔진이 외부 거래를 등록한 때입니다. 실제 체결 시각은 아래 개별 체결에서 확인하세요.</p>}
            <dl className="signal-list">
              <div><dt>연결 {recordLabel}</dt><dd className="mono">{signal ? <>{label(signal.reason)}<span className="signal-id">{signal.id}</span></> : signalKey ?? "확인되지 않음"}</dd></div>
              <div><dt>{recordLabel} 상태</dt><dd>{signalsResult?.error ? `${recordLabel} 조회 실패` : !signal && signalsResult?.truncated ? `최근 ${recordLabel} 2,000건에서 찾을 수 없음` : label(signal?.status)}</dd></div>
              {order.source_day && order.signal_price && <div><dt>{external ? "주문일 / 기록 가격" : "신호 거래일 / 신호 가격"}</dt><dd className="mono">{order.source_day} (미국) / {money(order.signal_price)}{order.signal_symbol && ` (${order.signal_symbol})`}</dd></div>}
            </dl>
            {signal?.status === "REVIEW_REQUIRED" && <p className="notice">{external ? "이 외부 거래 기록은 검토가 필요합니다." : "이 신호는 검토가 필요해 엔진이 주문 재전송을 보류했습니다."}</p>}
          </section>
          <section className="panel"><div className="panel-heading"><h2>확인된 개별 체결</h2></div><div className="table-scroll" tabIndex={0} role="region" aria-label="개별 체결 표"><table className="fills-table"><thead><tr><th>체결 시각 KST</th><th>체결 수량</th><th>체결 단가</th><th>비용</th><th>체결 ID</th></tr></thead><tbody>{fills.map((event) => <tr key={event.event_id}><td data-label="체결 시각 KST">{time(event.occurred_at)}</td><td data-label="체결 수량">{event.fill_quantity}주</td><td data-label="체결 단가">{money(event.fill_price)}</td><td data-label="비용">{event.fee_currency ? <>{money(event.fee_amount, event.fee_currency)}{event.fee_source === "CONFIGURED_RATE" && <small> (설정 기준 계산)</small>}</> : "미제공"}</td><td data-label="체결 ID" className="mono">{event.broker_execution_id}</td></tr>)}</tbody></table></div>{!fills.length && <EmptyState title={eventsResult.error ? "개별 체결 조회 실패" : order.filled_quantity > 0 ? "조회 범위에서 개별 체결을 확인할 수 없습니다" : "확인된 체결 없음"} />}</section>
          <section className="panel"><div className="panel-heading"><h2>주문 이벤트</h2></div>{eventsResult.truncated && <p className="notice">전체 주문의 최근 이벤트 2,000건만 조회해 이 주문의 이전 기록이 빠질 수 있습니다.</p>}
            <ol className="event-timeline">{related.sort((a, b) => a.sequence - b.sequence).map((event) => <li key={event.event_id}><span className="event-sequence">{event.sequence}</span><div><strong title={event.event_type}>{external && event.event_type === "ORDER_CREATED" ? "외부 주문 기록 (첫 체결 시각)" : label(event.event_type)}</strong><p>{label(event.previous_status)} → {label(event.new_status)}</p><small>{time(event.occurred_at)} KST</small></div></li>)}</ol><DataState result={eventsResult} name="주문 이벤트" />
          </section>
        </div>;
      }
    } else content = <>
      {ordersResult.error ? <EmptyState title={ordersResult.error === "not_configured" ? "엔진 미연결" : "주문 조회에 실패했습니다"}>{ordersResult.error === "not_configured" ? "엔진이 연결되면 주문과 체결 이력을 확인할 수 있습니다." : "잠시 후 새로고침해 주세요."}</EmptyState>
        : <TradeTable items={orders} base={base} truncated={ordersResult.truncated} />}
      <DataState result={ordersResult} name="주문" />
      {!ordersResult.error && <p className="footnote">기간 필터는 선택한 시간대의 주문 생성일 기준입니다. 외부 거래는 원장에 기록한 날짜를 사용합니다. ‘상세’에서 체결 시각과 수량을 확인할 수 있습니다.</p>}
    </>;
  } else {
    const [data, ordersResult] = await Promise.all([overview(["status", "portfolio"]), readResource("orders", 5)]);
    engineData = data;
    const status = data.status.data;
    const assessment = status?.assessment;
    // Only legacy QQQ signals need a strategy snapshot to verify the SMA period.
    if (!assessment?.trend_reference && assessment?.trend?.signal_symbol === "QQQ") data.versions = await strategyVersions();
    const orders = ordersResult.data?.items ?? [];
    content = <><SummaryCards data={data} compact />
      <div className="dashboard-center"><StrategyReference data={data} /><PriceChart preview />
        <div className="recent-section">
          {orders.length > 0 ? <TradeTable items={orders} base={base} compact /> : !ordersResult.error && <EmptyState title="최근 주문이 없습니다." />}
          <DataState result={ordersResult} name="최근 주문" />
        </div>
      </div></>;
  }
  return <div className="dashboard-page">
    <header className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{section !== "market" && <RefreshControl />}</header>
    {engineData ? <EngineFreshness checkedAt={engineData.status.data?.last_check_at} renderedAt={Date.now()}>
      <EngineStrip data={engineData} detailed={section === "status"} />
      {content}
    </EngineFreshness> : content}
  </div>;
}

function EngineStrip({ data, detailed }: { data: Overview; detailed: boolean }) {
  const result = data.status;
  const status = result.data;
  return <>
    <div className="engine-strip">{status && !result.error ? <EngineModeBadge mode={status.mode} /> : <StatusBadge tone="neutral">상태 확인 불가</StatusBadge>}
      <span className="strip-orders" aria-live="polite">{status && !result.error ? <>신규 주문 <OrderAvailability enabled={status.orders_enabled} observing={status.mode === "pause"} /></> : "신규 주문 가능 여부 미확인"}</span>
      <span className="strip-strategy">
        <span className="strip-divider" /><StrategyVersion data={data} />
      </span>
      {!result.error && <span className="strip-time"><span className="strip-label">엔진 상태 조회</span> <time dateTime={result.fetchedAt}>{time(result.fetchedAt)} KST</time></span>}
      {detailed ? <Link className="text-link" href="/engine">엔진 동작 원리 ↗</Link> : <Link className="text-link" href="/status">엔진 상태 상세 ↗</Link>}</div>
    {result.error && <DataState result={result} name="엔진 상태" />}
  </>;
}
