"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Trade } from "@/lib/contracts";
import { filterTrades, type TradeFilter } from "@/lib/trades";
import { isExternalTrade, label, money, time, tradeSideClass, tradeSideLabel, type TimeZone } from "@/lib/format";
import { EmptyState } from "@/components/data-state";

const initialFilter: TradeFilter = { symbol: "", side: "", status: "", from: "", to: "", direction: "desc", zone: "Asia/Seoul" };

const easternTime = "미국 동부 (DST 적용)";

function TimeZoneFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const select = useRef<HTMLSelectElement>(null);
  const caption = useRef<HTMLSpanElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const field = select.current!;
    // Native selects do not report clipped option text through scrollWidth.
    const probe = field.cloneNode(false) as HTMLSelectElement;
    probe.append(new Option(easternTime));
    probe.style.cssText = "position: fixed; visibility: hidden; width: max-content; max-width: none;";
    function measure() {
      field.after(probe);
      const fits = probe.getBoundingClientRect().width <= field.getBoundingClientRect().width + .5;
      probe.remove();
      setNarrow(!fits);
    }
    const sizes = new ResizeObserver(measure);
    sizes.observe(field);
    sizes.observe(caption.current!);
    // A user stylesheet can change spacing on the select without resizing either box.
    const styles = new MutationObserver(measure);
    styles.observe(document.head, { childList: true, subtree: true });
    styles.observe(field, { attributeFilter: ["class", "style"] });
    return () => { sizes.disconnect(); styles.disconnect(); };
  }, []);
  const showNote = narrow && value === "America/New_York";
  return <label>
    <span ref={caption} id="trade-zone-label">시간 기준</span>
    <select ref={select} name="zone" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)}
      aria-labelledby="trade-zone-label" aria-describedby={showNote ? "trade-zone-dst" : undefined}>
      <option value="Asia/Seoul">한국 (KST)</option>
      <option value="America/New_York">{narrow ? "미국 동부" : easternTime}</option>
    </select>
    {showNote && <span id="trade-zone-dst">DST 적용</span>}
  </label>;
}

export function TradeTable({ items, base, compact = false, truncated = false }: { items: Trade[]; base: string; compact?: boolean; truncated?: boolean }) {
  const [filter, setFilter] = useState(initialFilter);
  const [page, setPage] = useState(0);
  function update(key: keyof TradeFilter, value: string) { setFilter((current) => ({ ...current, [key]: value })); setPage(0); }
  const invalidRange = Boolean(filter.from && filter.to && filter.from > filter.to);
  const dateError = invalidRange ? { "aria-invalid": true, "aria-describedby": "trade-date-error" } : undefined;
  const filtered = useMemo(() => invalidRange ? [] : filterTrades(items, filter), [items, filter, invalidRange]);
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
  const zone = filter.zone === "Asia/Seoul" ? "KST" : "ET";
  const visible = filtered.slice(actualPage * pageSize, (actualPage + 1) * pageSize).map((item, index) => {
    const created = time(item.created_at, filter.zone as TimeZone);
    const order = `${item.symbol} ${tradeSideLabel(item.side)}`;
    const title = compact ? `${order} 상세` : `상세 ↗ ${order}`;
    const name = `${title}, ${isExternalTrade(item.reason) ? "원장 기록" : "주문 생성"} ${created} ${zone}, 목록 ${actualPage * pageSize + index + 1}번째`;
    const link = <Link className="text-link" href={`${base}/trades/${encodeURIComponent(item.id)}`} aria-label={name}>{compact ? item.symbol : "상세 ↗"}</Link>;
    return { item, created, link };
  });
  return <section className="panel trade-panel" aria-labelledby="trade-title">
    <div className="panel-heading"><h2 id="trade-title">{compact ? "최근 주문" : "주문 및 체결 이력"}</h2>{!invalidRange && <span className="badge" aria-live={compact ? "polite" : undefined}>{compact ? visible.length : filtered.length}건</span>}{compact && <Link className="text-link" href={`${base}/trades`}>거래 이력 ↗</Link>}
      {!compact && <button type="button" className="text-link" disabled={!page && Object.entries(initialFilter).every(([key, value]) => filter[key as keyof TradeFilter] === value)} onClick={() => { setFilter(initialFilter); setPage(0); }}>필터 초기화</button>}
    </div>
    {truncated && <p className="notice">최근 주문 2,000건을 불러왔습니다. 검색 결과와 건수는 이 목록을 기준으로 합니다.</p>}
    {!compact && <div className="table-filters">
      <label>종목<select name="symbol" autoComplete="off" value={filter.symbol} onChange={(event) => update("symbol", event.target.value)}><option value="">전체 종목</option><option>TQQQ</option><option>SPYM</option><option>SGOV</option></select></label>
      <label>매매<select name="side" autoComplete="off" value={filter.side} onChange={(event) => update("side", event.target.value)}><option value="">전체</option><option value="BUY">매수</option><option value="SELL">매도</option></select></label>
      <label>상태<select name="status" autoComplete="off" value={filter.status} onChange={(event) => update("status", event.target.value)}><option value="">전체 상태</option>{statusOptions.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
      <div className="trade-dates">
        <label>시작일<input type="date" name="from" autoComplete="off" value={filter.from} {...dateError} onChange={(event) => update("from", event.target.value)} /></label>
        <label>종료일<input type="date" name="to" autoComplete="off" value={filter.to} min={filter.from} {...dateError} onChange={(event) => update("to", event.target.value)} /></label>
      </div>
      <TimeZoneFilter value={filter.zone} onChange={(value) => update("zone", value)} />
      <label>정렬<select name="direction" autoComplete="off" value={filter.direction} onChange={(event) => update("direction", event.target.value)}><option value="desc">최신순</option><option value="asc">과거순</option></select></label>
    </div>}
    {invalidRange ? <p id="trade-date-error" className="notice" role="alert">시작일이 종료일보다 늦습니다. 조회 기간을 다시 선택하세요.</p> : <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="거래 이력 표">
        {compact ? (
          <table className="recent-orders"><thead><tr><th>주문 생성 시각 <small>{zone}</small></th><th>종목</th><th>매매</th><th>주문 상태</th></tr></thead><tbody>{visible.map(({ item, created, link }) => <tr key={item.id}><td><time dateTime={item.created_at}>{created}</time>{isExternalTrade(item.reason) && <small>외부 거래 원장 기록</small>}</td><td>{link}{item.reason === "TQQQ_ADD" && <small>{label(item.reason)}</small>}</td><td className={`side ${tradeSideClass(item.side)}`}>{tradeSideLabel(item.side)}</td><td><span className={`badge state-${item.status.toLowerCase()}`}>{label(item.status)}</span></td></tr>)}</tbody></table>
        ) : (
          <table className="order-table"><thead><tr><th>주문 생성 시각 <small>{zone}</small></th><th>종목 / 사유</th><th>매매</th><th>유형 / 세션</th><th className="numeric">주문 / 체결 수량</th><th className="numeric">평균 체결가</th><th>주문 상태</th><th>전략 버전</th><th><span className="visually-hidden">상세</span></th></tr></thead>
            <tbody>{visible.map(({ item, created, link }) => <tr key={item.id}>
              <td className="order-time mono">{created}<span className="mobile-zone"> {zone}</span>{isExternalTrade(item.reason) && <small>원장 기록</small>}</td>
              <td className="order-symbol"><strong>{item.symbol}</strong><small>{label(item.reason)}</small></td>
              <td className="order-side"><span className={`side ${tradeSideClass(item.side)}`}>{tradeSideLabel(item.side)}</span></td>
              <td className="order-type">{item.order_type ? label(item.order_type) : "—"}<small>{label(item.session)}</small></td>
              <td className="order-quantity numeric mono" data-label="주문 / 체결 수량">{item.quantity ?? "—"} / {item.filled_quantity}주</td>
              <td className="order-price numeric mono" data-label="평균 체결가">{item.filled_quantity ? money(item.actual_price) : "—"}</td>
              <td className="order-state"><span className={`badge state-${item.status.toLowerCase()}`}>{label(item.status)}</span></td>
              <td className="order-version mono" data-label="전략 버전">{item.strategy_version ?? "—"}</td>
              <td className="order-link">{link}</td>
            </tr>)}</tbody>
          </table>
        )}
      </div>
      {!visible.length && <EmptyState title="조건에 맞는 거래가 없습니다">기간과 필터를 확인하세요.</EmptyState>}
      {!compact && <div className="pagination"><span aria-live="polite">{filtered.length}건 · {actualPage + 1}페이지 / 총 {maxPage + 1}페이지</span><div><button className="button" disabled={actualPage === 0} onClick={() => setPage(actualPage - 1)}>이전</button><button className="button" disabled={actualPage >= maxPage} onClick={() => setPage(actualPage + 1)}>다음</button></div></div>}
    </>}
  </section>;
}
