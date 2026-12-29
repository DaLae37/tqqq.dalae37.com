"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

const symbols = {
  QQQ: { ticker: "NASDAQ:QQQ", description: "매수·매도 기준을 판단하는 종목" },
  TQQQ: { ticker: "NASDAQ:TQQQ", description: "추세 매매 종목" },
  SPYM: { ticker: "AMEX:SPYM", description: "장기 적립 종목" },
  SGOV: { ticker: "NYSE:SGOV", description: "달러 파킹 종목" },
};

function SymbolChart({ symbol, preview, theme }: { symbol: keyof typeof symbols; preview: boolean; theme: "light" | "dark" | null }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [refresh, setRefresh] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = host.current;
    if (!target || !theme) return;
    let disposed = false;
    setState("loading");
    const container = document.createElement("div");
    container.className = "tradingview-widget-container";
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.textContent = JSON.stringify({
      autosize: true, symbol: symbols[symbol].ticker, interval: "D", timezone: "America/New_York", theme, style: "1", locale: "kr",
      allow_symbol_change: false, hide_top_toolbar: preview, hide_side_toolbar: preview, withdateranges: !preview,
      ...(preview && { hide_volume: true }),
      ...((symbol === "QQQ" || symbol === "TQQQ") && { studies: [{ id: "MASimple@tv-basicstudies", inputs: { length: 200 } }] }),
      save_image: false, calendar: false, support_host: "https://www.tradingview.com",
    });
    // Only public chart settings enter the widget. Engine data stays in separate panels.
    const timeout = window.setTimeout(() => { if (!disposed) setState("error"); }, 15000);
    script.onerror = () => { if (!disposed) { window.clearTimeout(timeout); setState("error"); } };
    const observer = new MutationObserver(() => {
      const frame = container.querySelector("iframe");
      if (!frame) return;
      frame.title = `${symbol} 시세 — TradingView 공식 위젯`;
      frame.addEventListener("load", () => { if (!disposed) { window.clearTimeout(timeout); setState("ready"); } }, { once: true });
      observer.disconnect();
    });
    observer.observe(container, { childList: true, subtree: true });
    container.append(widget, script); target.replaceChildren(container);
    return () => { disposed = true; observer.disconnect(); window.clearTimeout(timeout); script.onerror = null; target.replaceChildren(); };
  }, [symbol, theme, preview, refresh]);
  return <section aria-labelledby={`chart-${symbol}`} data-state={state}>
    <div className="chart-heading"><h3 id={`chart-${symbol}`} tabIndex={-1}>{symbol}</h3><small>{symbols[symbol].description}</small></div>
    <div className="chart-frame">
      {state === "loading" && <p className="data-source" role="status">TradingView 위젯을 불러오고 있습니다.</p>}
      <div ref={host} className="chart-canvas tradingview-host" aria-busy={state === "loading"} aria-label={`${symbol} 시세 차트`} />
    </div>
    <p className="tradingview-widget-copyright"><a href={`https://www.tradingview.com/symbols/${symbols[symbol].ticker.replace(":", "-")}/`} target="_blank" rel="noreferrer"><span className="blue-text">{symbol} chart</span></a><span> by TradingView</span></p>
    {state === "error" && <p className="notice" role="status">TradingView 위젯을 불러오지 못했습니다. 위 링크에서 차트를 확인하거나 <button className="text-link" onClick={() => setRefresh((value) => value + 1)}>다시 불러오기</button>를 선택하세요.</p>}
  </section>;
}

export function PriceChart({ preview = false }: { preview?: boolean }) {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setTheme(media.matches ? "dark" : "light");
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const tickers = preview ? ["QQQ"] as const : Object.keys(symbols) as (keyof typeof symbols)[];
  return <section className="panel chart-panel" aria-labelledby="chart-title">
    <div className="panel-heading"><h2 id="chart-title">{preview ? "QQQ 일봉과 SMA200" : "종목별 시세 차트"}</h2>{preview ? <Link className="text-link" href="/market">시세 차트 상세 ↗</Link>
      : <div className="chart-links">{tickers.map(symbol => <a key={symbol} href={`#chart-${symbol}`}>{symbol}</a>)}</div>}</div>
    <div className="chart-stack">{tickers.map((symbol) => <SymbolChart key={symbol} symbol={symbol} preview={preview} theme={theme} />)}</div>
    <p className="footnote">{preview ? "TradingView 공식 위젯의 SMA200은 장중에도 바뀔 수 있습니다. 엔진은 확정된 정규장 종가로 판단합니다." : "QQQ와 TQQQ 일봉에는 각 종목의 200일 이동평균선을 표시합니다. 엔진은 QQQ의 확정 종가와 SMA200으로 추세를 판단합니다."}</p>
    <p className="footnote">시세 출처와 지연 여부는 각 차트에서 확인하세요. <Link className="text-link" href="/strategy">전략 판단</Link>, <Link className="text-link" href="/trades">실제 체결</Link>, <Link className="text-link" href="/portfolio">보유 자산</Link>은 각 화면에서 확인하세요.</p>
  </section>;
}
