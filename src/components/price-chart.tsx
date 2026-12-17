"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

const symbols = {
  TQQQ: { ticker: "NASDAQ:TQQQ", description: "추세 매매 종목" },
  QQQ: { ticker: "NASDAQ:QQQ", description: "매수·매도 기준을 판단하는 종목" },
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
  return <section aria-labelledby={`chart-${symbol}`}>
    <div className="chart-heading"><h3 id={`chart-${symbol}`}>{symbol}</h3><small>{symbols[symbol].description}</small></div>
    <div ref={host} className="chart-canvas tradingview-host" aria-label={`${symbol} 시세 차트`} />
    <p className="tradingview-widget-copyright"><a href={`https://www.tradingview.com/symbols/${symbols[symbol].ticker.replace(":", "-")}/`} target="_blank" rel="noreferrer"><span className="blue-text">{symbol} chart</span></a><span> by TradingView</span></p>
    {state === "loading" && <p className="data-source" role="status">TradingView 위젯을 불러오고 있습니다.</p>}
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
  const tickers = preview ? ["TQQQ"] as const : Object.keys(symbols) as (keyof typeof symbols)[];
  return <section className="panel chart-panel" aria-labelledby="chart-title">
    <div className="panel-heading"><div><p className="eyebrow">MARKET</p><h2 id="chart-title">{preview ? "TQQQ 시세 미리보기" : "종목별 시세 차트"}</h2></div><span className="badge">TradingView</span></div>
    <div className="chart-stack">{tickers.map((symbol) => <SymbolChart key={symbol} symbol={symbol} preview={preview} theme={theme} />)}</div>
    <p className="footnote">시세와 거래량은 TradingView 공식 위젯에서 제공합니다. 각 차트에서 데이터 출처와 시세 지연 여부를 확인할 수 있습니다.</p>
    <p className="footnote">차트 시세와 엔진의 평가 시각은 다를 수 있습니다. <Link className="text-link" href="/strategy">전략 판단</Link>, <Link className="text-link" href="/trades">실제 체결</Link>, <Link className="text-link" href="/portfolio">보유 자산</Link>은 각 화면에서 확인하세요.</p>
  </section>;
}
