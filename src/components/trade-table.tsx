"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Trade } from "@/lib/contracts";
import { filterTrades, type TradeFilter } from "@/lib/trades";
import { label, money, time, tradeSideClass, tradeSideLabel, type TimeZone } from "@/lib/format";
import { EmptyState } from "@/components/data-state";

const initialFilter: TradeFilter = { symbol: "", side: "", status: "", from: "", to: "", direction: "desc", zone: "Asia/Seoul" };

export function TradeTable({ items, base, compact = false, truncated = false }: { items: Trade[]; base: string; compact?: boolean; truncated?: boolean }) {
  const [filter, setFilter] = useState(initialFilter);
  const [page, setPage] = useState(0);
  function update(key: keyof TradeFilter, value: string) { setFilter((current) => ({ ...current, [key]: value })); setPage(0); }
  const filtered = useMemo(() => filterTrades(items, filter), [items, filter]);
  const statusOptions = useMemo(() => {
    if (compact) return [];
    const statuses = new Set(items.map((item) => item.status));
    // Refresh can remove the last matching order without clearing the active filter.
    if (filter.status) statuses.add(filter.status);
    return Array.from(statuses).sort();
  }, [items, filter.status, compact]);
  const pageSize = compact ? 5 : 10;
  const maxPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const actualPage = Math.min(page, maxPage);
  const visible = filtered.slice(actualPage * pageSize, (actualPage + 1) * pageSize);
  return <section className="panel trade-panel" aria-labelledby="trade-title">
    <div className="panel-heading"><h2 id="trade-title">{compact ? "최근 주문" : "주문 및 체결 이력"}</h2><span className="badge" aria-live={compact ? "polite" : undefined}>{compact ? visible.length : filtered.length}건</span>{compact && <Link className="text-link" href={`${base}/trades`}>거래 이력 ↗</Link>}
      {!compact && <button type="button" className="text-link" disabled={!page && Object.entries(initialFilter).every(([key, value]) => filter[key as keyof TradeFilter] === value)} onClick={() => { setFilter(initialFilter); setPage(0); }}>필터 초기화</button>}
    </div>
    {truncated && <p className="notice">최근 주문 2,000건을 불러왔습니다. 검색 결과와 건수는 이 목록을 기준으로 합니다.</p>}
    {!compact && <div className="table-filters">
      <label>종목<select name="symbol" autoComplete="off" value={filter.symbol} onChange={(event) => update("symbol", event.target.value)}><option value="">전체 종목</option><option>TQQQ</option><option>SPYM</option><option>SGOV</option></select></label>
      <label>매매<select name="side" autoComplete="off" value={filter.side} onChange={(event) => update("side", event.target.value)}><option value="">전체</option><option value="BUY">매수</option><option value="SELL">매도</option></select></label>
      <label>상태<select name="status" autoComplete="off" value={filter.status} onChange={(event) => update("status", event.target.value)}><option value="">전체 상태</option>{statusOptions.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
      <label>시작일<input type="date" name="from" autoComplete="off" value={filter.from} onChange={(event) => update("from", event.target.value)} /></label><label>종료일<input type="date" name="to" autoComplete="off" value={filter.to} min={filter.from} onChange={(event) => update("to", event.target.value)} /></label>
      <label>시간 기준<select name="zone" autoComplete="off" value={filter.zone} onChange={(event) => update("zone", event.target.value)}><option value="Asia/Seoul">한국 (KST)</option><option value="America/New_York">미국 동부 (DST 적용)</option></select></label>
      <label>정렬<select name="direction" autoComplete="off" value={filter.direction} onChange={(event) => update("direction", event.target.value)}><option value="desc">최신순</option><option value="asc">과거순</option></select></label>
    </div>}
    <div className="table-scroll" tabIndex={0} role="region" aria-label="거래 이력 표">
      {compact ? (
      <table className="recent-orders"><thead><tr><th>주문 생성 시각 <small>KST</small></th><th>종목</th><th>매매</th><th>주문 상태</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><time dateTime={item.created_at}>{time(item.created_at)}</time></td><td><Link className="text-link" href={`${base}/trades/${encodeURIComponent(item.id)}`}>{item.symbol}</Link>{item.reason === "TQQQ_ADD" && <small>{label(item.reason)}</small>}</td><td className={`side ${tradeSideClass(item.side)}`}>{tradeSideLabel(item.side)}</td><td><span className={`badge state-${item.status.toLowerCase()}`}>{label(item.status)}</span></td></tr>)}</tbody></table>
      ) : (
      <table className="order-table"><thead><tr><th>주문 생성 시각 <small>{filter.zone === "Asia/Seoul" ? "KST" : "ET"}</small></th><th>종목 / 사유</th><th>매매</th><th>유형 / 세션</th><th className="numeric">주문 / 체결 수량</th><th className="numeric">평균 체결가</th><th>주문 상태</th><th>전략 버전</th><th><span className="visually-hidden">상세</span></th></tr></thead>
        <tbody>{visible.map((item) => <tr key={item.id}>
          <td className="order-time mono">{time(item.created_at, filter.zone as TimeZone)}<span className="mobile-zone"> {filter.zone === "Asia/Seoul" ? "KST" : "ET"}</span></td>
          <td className="order-symbol"><strong>{item.symbol}</strong><small>{label(item.reason)}</small></td>
          <td className="order-side"><span className={`side ${tradeSideClass(item.side)}`}>{tradeSideLabel(item.side)}</span></td>
          <td className="order-type">{item.order_type ? label(item.order_type) : "—"}<small>{label(item.session)}</small></td>
          <td className="order-quantity numeric mono" data-label="주문 / 체결 수량">{item.quantity ?? "—"} / {item.filled_quantity}주</td>
          <td className="order-price numeric mono" data-label="평균 체결가">{item.filled_quantity ? money(item.actual_price) : "—"}</td>
          <td className="order-state"><span className={`badge state-${item.status.toLowerCase()}`}>{label(item.status)}</span></td>
          <td className="order-version mono" data-label="전략 버전">{item.strategy_version ?? "—"}</td>
          <td className="order-link"><Link className="text-link" href={`${base}/trades/${encodeURIComponent(item.id)}`}>상세 ↗</Link></td>
        </tr>)}</tbody>
      </table>
      )}
    </div>
    {!visible.length && <EmptyState title="조건에 맞는 거래가 없습니다">기간과 필터를 확인하세요.</EmptyState>}
    {!compact && <div className="pagination"><span aria-live="polite">{filtered.length}건 · {actualPage + 1}페이지 / 총 {maxPage + 1}페이지</span><div><button className="button" disabled={actualPage === 0} onClick={() => setPage(actualPage - 1)}>이전</button><button className="button" disabled={actualPage >= maxPage} onClick={() => setPage(actualPage + 1)}>다음</button></div></div>}
  </section>;
}
