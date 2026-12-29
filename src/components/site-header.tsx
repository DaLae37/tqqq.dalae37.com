"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteTitle } from "@/lib/site";

export function SiteHeader() {
  const pathname = usePathname();
  const navigation = [{ path: "", label: "Dashboard" }, { path: "/strategy", label: "Strategy" }, { path: "/backtest", label: "Backtest" },
    { path: "/engine", label: "Engine" }, { path: "/portfolio", label: "Portfolio" },
    { path: "/trades", label: "Trades" }, { path: "/market", label: "Market" }, { path: "/status", label: "Status" }];
  const current = pathname.replace(/^\/dashboard(?=\/|$)/, "").replace(/^\/orders(?=\/|$)/, "/trades").replace(/^\/health(?=\/|$)/, "/status") || "/";
  return <header className="site-header">
    <div className="header-inner">
      <Link className="brand" href="/" aria-label={`${siteTitle} — Dashboard`}>
        <svg className="brand-mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" fill="currentColor">
          <path d="M1 18 8 11v16H1zM12 12l7-7v22h-7zM23 5h7v22h-7z" />
        </svg>
        <span className="brand-name" translate="no">{siteTitle}</span><span className="brand-description">메리츠증권 Open API · Super365</span>
      </Link>
      <nav className="main-nav" aria-label={`${siteTitle} 주 메뉴`}>
        {navigation.map((item) => {
          const active = item.path ? current === item.path || current.startsWith(`${item.path}/`) : current === "/";
          return <Link key={item.path} href={item.path || "/"} data-active={active || undefined} aria-current={active ? "page" : undefined}>{item.label}</Link>;
        })}
      </nav>
      <div className="header-links"><a href="https://github.com/DaLae37/tqqq.dalae37.com" target="_blank" rel="noreferrer">GitHub ↗</a><a href="https://openapi.imeritz.com/" target="_blank" rel="noreferrer">메리츠 Open API ↗</a></div>
    </div>
  </header>;
}
