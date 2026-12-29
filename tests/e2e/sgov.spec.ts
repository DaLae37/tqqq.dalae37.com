import { readFile, rm, writeFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { sgovPortfolioFile, sgovRequestsFile, sgovResource, sgovStatusFile } from "../fixtures";

// Reuse each loaded response so viewport checks do not consume extra engine reads.
async function checkTableLayout(page: Page, selector: string) {
  const original = page.viewportSize()!;
  await page.emulateMedia({ reducedMotion: "reduce" });
  const path = new URL(page.url()).pathname;
  const table = page.locator(selector);
  const columns = selector === ".positions-table" ? ["종목", "장부 수량", "매입 기준", "평가금액", "평가손익"]
    : selector === ".fills-table" ? ["체결 시각 KST", "체결 수량", "체결 단가", "비용", "체결 ID"] : null;
  await expect(table.locator("tbody tr").first()).toBeVisible();
  if (columns) await expect(table.locator("thead th")).toHaveText(columns);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 380, 381, 390, 620, 621, 720, 721, 844, 992, 993, 1200, 1201, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
    const layout = await page.evaluate(() => {
      const root = document.documentElement;
      const outside = [...document.querySelectorAll(".table-scroll, tbody td, .table-filters label, .main-nav a, .site-footer a")].filter(element => {
        const box = element.getBoundingClientRect();
        return box.left < -.5 || box.right > root.clientWidth + .5 || element.scrollWidth > element.clientWidth + 1;
      });
      return { overflow: root.scrollWidth - root.clientWidth, outside: outside.map(element => element.outerHTML.slice(0, 100)) };
    });
    expect(layout, `${path} at ${width}px`).toEqual({ overflow: 0, outside: [] });
    if (width <= 720 && columns) {
      // The position symbol is the row heading. Every other value needs its column label.
      const expected = columns.map((label, index) => selector === ".positions-table" && index === 0
        ? null : { label, content: JSON.stringify(label), visible: true, labelAlign: "left", valueAlign: "right" });
      const rows = await table.locator("tbody tr").evaluateAll(rows => rows.map(row =>
        Array.from(row.querySelectorAll("td"), cell => {
          if (!cell.hasAttribute("data-label")) return null;
          const before = getComputedStyle(cell, "::before");
          return {
            // Chromium includes the empty alternative text after the generated string.
            label: cell.getAttribute("data-label"), content: before.content.replace(/ \/ ""$/, ""),
            visible: cell.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
              before.display !== "none" && before.visibility === "visible" && Number(before.opacity) > 0,
            labelAlign: before.textAlign, valueAlign: getComputedStyle(cell).textAlign,
          };
        })));
      expect(rows.length, `${path} at ${width}px`).toBeGreaterThan(0);
      for (const [index, row] of rows.entries()) expect(row, `${path} at ${width}px, row ${index + 1}`).toEqual(expected);
    }
  }
  await page.setViewportSize(original);
  await page.emulateMedia({ reducedMotion: null });
}

test("each page requests only the engine resources used by its content", async ({ request }) => {
  async function check(path: string, expected: string[]) {
    await writeFile(sgovRequestsFile, "");
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const html = await response.text();
    const calls = (await readFile(sgovRequestsFile, "utf8")).split("\n").filter(Boolean);
    expect(calls.sort(), path).toEqual(expected.sort());
    return html;
  }
  const orders = "/v1/orders?limit=200&offset=0";
  const versions = "/v1/strategy-versions?limit=200&offset=0";
  const dashboard = ["/v1/status", "/v1/portfolio", "/v1/orders?limit=5&offset=0"];
  try {
    await check("/market", []);
    await check("/dashboard/market", []);
    await check("/engine", []);
    await check("/backtest", []);
    await check("/dashboard/backtest", []);
    await check("/trades", [orders]);
    await check("/dashboard/orders", [orders]);
    await check("/trades/missing", [orders]);
    await check("/trades/demo-order-2", [orders, "/v1/order-events?limit=200&offset=0", "/v1/signals?limit=200&offset=0"]);
    await check("/portfolio", ["/v1/status", "/v1/portfolio"]);
    await check("/strategy", ["/v1/status", "/v1/portfolio", versions]);
    await check("/status", ["/v1/status", "/health/live", "/health/ready"]);
    await check("/", dashboard);
    await writeFile(sgovStatusFile, JSON.stringify({ assessment: { trend: { symbol: "TQQQ", side: "BUY",
      reason: "SMA_BUY", signal_symbol: "QQQ", signal_price: "530.12", sma_value: "510", source_day: "2026-11-12",
      strategy_version: "1.4", effective_buy_buffer: "0.01", effective_sell_buffer: "0.01" } } }));
    expect(await check("/dashboard", [...dashboard, versions])).toContain("신호 발생 당시 기준선");
  } finally {
    await rm(sgovRequestsFile, { force: true });
    await rm(sgovStatusFile, { force: true });
  }
});

test("the parking badge in the health panel follows the loaded setting on manual and automatic refresh", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  await page.clock.install();
  const strip = page.locator(".engine-strip");
  const setting = page.locator(".health-panel .health-list > div").filter({ has: page.getByText("SGOV 파킹 설정", { exact: true }) });
  const badge = setting.locator(".status-badge");
  const refresh = page.getByRole("button", { name: /새로고침/ });
  const changeStatus = (fields: object) => writeFile(sgovStatusFile, JSON.stringify(fields));
  try {
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 980 });
      await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
      await changeStatus({ sgov_parking_enabled: true, mode: "pause", orders_enabled: false });
      await page.goto("/status");
      await expect(strip.locator(".strip-orders .status-badge")).toHaveText("비활성");
      await expect(badge).toHaveText("활성");
      await expect(badge).toHaveAttribute("data-tone", "active");
      await setting.screenshot({ path: `test-results/sgov-parking-${width}-active.png` });

      await changeStatus({ sgov_parking_enabled: false, modules: { parking: { status: "ready", blocked_by: [] } } });
      await refresh.click();
      await expect(badge).toHaveText("비활성");
      await expect(badge).toHaveAttribute("data-tone", "paused");
      await expect(page.getByRole("cell", { name: "SGOV 파킹", exact: true })).toBeVisible();
      await setting.screenshot({ path: `test-results/sgov-parking-${width}-inactive.png` });

      await changeStatus({ sgov_parking_enabled: null });
      await refresh.click();
      await expect(badge).toHaveText("확인 불가");
      await expect(badge).toHaveAttribute("data-tone", "neutral");
      await expect(page.locator(".data-error")).toHaveCount(0);
      expect(await strip.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await setting.screenshot({ path: `test-results/sgov-parking-${width}-unknown.png` });
    }
    await page.getByRole("checkbox", { name: "60초 자동 갱신" }).check();
    await changeStatus({ sgov_parking_enabled: true, mode: "stop", orders_enabled: false });
    await page.clock.fastForward(60000);
    await expect(page.locator(".engine-strip > .status-badge")).toHaveText("STOP");
    await expect(badge).toHaveText("활성");
    await changeStatus({ sgov_parking_enabled: "false" });
    await refresh.click();
    await expect(badge).toHaveText("확인 불가");
    await expect(page.locator(".data-error")).toHaveCount(0);
    await changeStatus({ sgov_parking_enabled: false });
    await page.goto("/portfolio");
    await expect(page.locator(".engine-strip")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "보유 종목 표" })).toContainText("파킹 3주");
  } finally {
    await rm(sgovStatusFile, { force: true });
  }
});

test("SGOV-only holdings separate parked shares and settled cash without counting either twice", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 980 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
    await page.goto("/");
    const cards = page.locator(".summary-card");
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0).locator("strong")).toHaveText("922.65 USD");
    await expect(cards.nth(0)).toContainText("실제 예수금 120.5 USD");
    await expect(cards.nth(1).locator("strong")).toHaveText("+1.65 USD");
    await expect(cards.locator(".card-label")).toHaveText(["총 평가자산", "평가손익", "실현손익", "총 매매손익"]);
    await expect(cards.nth(2).locator("strong")).toHaveText("-2.5 USD");
    await expect(cards.nth(3).locator("strong")).toHaveText("-0.85 USD");
    await expect(cards.nth(3).locator(".pnl-value")).toHaveAttribute("data-direction", "loss");
    await expect(page.locator(".engine-strip")).not.toContainText("SGOV");
    await expect(page.locator(".dashboard-page")).not.toContainText(/파킹|SGOV 평가금액|SGOV 매도 체결 후/);
    await expect(page.getByRole("link", { name: "보류 사유 확인 ↗" })).toHaveAttribute("href", "/status");
    await expect(page.locator(".strategy-reference")).toContainText("QQQ 종가 > 520.2 USD");
    await expect(page.locator(".data-error")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/sgov-dashboard-${width}.png` });
    await page.goto("/portfolio");
    await expect(cards.locator(".card-label")).toHaveText(["총 평가자산", "평가손익", "실현손익", "총 매매손익"]);
    await expect(cards.nth(1).locator("strong")).toHaveText("+1.65 USD");
    await expect(cards.nth(2).locator("strong")).toHaveText("-2.5 USD");
    await expect(cards.nth(3).locator("strong")).toHaveText("-0.85 USD");
    await expect(cards.nth(3).locator(".pnl-value")).toHaveAttribute("data-direction", "loss");
    const row = page.getByRole("row").filter({ has: page.getByText("SGOV", { exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("파킹 3주 · 직접 보유 2주");
    await expect(row).toContainText("100.1 USD");
    await expect(row).toContainText("502.15 USD");
    await expect(row).toContainText("파킹분 약 301.29 USD");
    await expect(row).toContainText("+1.65 USD");
    await expect(page.getByText("보유한 종목이 없습니다.")).toHaveCount(0);
    await expect(page.getByText("SPYM 출금 대기 자금").locator("..")).toContainText("50 USD");
    const budget = page.getByRole("heading", { name: "SPYM 적립 예산" });
    await expect(budget).toBeVisible();
    expect(await page.locator("section").filter({ has: budget }).locator(".table-scroll").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const positions = page.getByRole("region", { name: "보유 종목 표" });
    await positions.scrollIntoViewIfNeeded();
    await positions.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await expect(row.getByRole("cell").first()).toBeInViewport();
    await expect(row.getByRole("cell").last()).toBeInViewport();
    await positions.evaluate(el => { el.scrollLeft = 0; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/sgov-portfolio-${width}.png`, fullPage: true });
  }
  await checkTableLayout(page, ".positions-table");
});

test("both pages follow the engine's realized P&L state across settlement and refresh", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  const { portfolio } = sgovResource("portfolio") as { portfolio: object };
  const { holdings_valuation } = sgovResource("status") as { holdings_valuation: object };
  const as_of = "2026-11-12T20:45:00.123456+00:00";
  const values = page.locator(".summary-card strong");
  const refresh = page.getByRole("button", { name: /새로고침/ });
  try {
    await writeFile(sgovStatusFile, JSON.stringify({ holdings_valuation: { ...holdings_valuation, observed_at: as_of } }));
    for (const path of ["/", "/portfolio"]) {
      await writeFile(sgovPortfolioFile, JSON.stringify({ portfolio: { ...portfolio, sgov_cash_pending: "SELL" },
        realized_pnl: { status: "pending", currency: "USD", amount_usd: null, as_of: null } }));
      await page.goto(path);
      await expect(values).toHaveText(["922.65 USD", "+1.65 USD", "집계 대기", "집계 대기"]);
      const notice = page.getByText(/SGOV 매도 체결 후 USD 잔고와 주문 가능 금액/);
      await expect(notice).toHaveCount(path === "/portfolio" ? 1 : 0);
      for (const [amount_usd, realized, total] of [["0", "0 USD", "+1.65 USD"], ["100.00", "+100 USD", "+101.65 USD"]]) {
        await writeFile(sgovPortfolioFile, JSON.stringify({ realized_pnl: { status: "ready", currency: "USD", amount_usd, as_of } }));
        await refresh.click();
        await expect(values).toHaveText(["922.65 USD", "+1.65 USD", realized, total]);
        await expect(notice).toHaveCount(0);
      }
      await writeFile(sgovPortfolioFile, JSON.stringify({ realized_pnl: { status: "unavailable", currency: "USD", amount_usd: null, as_of: null } }));
      await refresh.click();
      await expect(values).toHaveText(["922.65 USD", "+1.65 USD", "확인 불가", "확인 불가"]);
    }
  } finally {
    await rm(sgovPortfolioFile, { force: true });
    await rm(sgovStatusFile, { force: true });
  }
});

test("missing valuation stays pending on both pages without hiding the recorded holdings", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  try {
    const { holdings_valuation } = sgovResource("status") as { holdings_valuation: object };
    await writeFile(sgovStatusFile, JSON.stringify({ holdings_valuation: { ...holdings_valuation,
      SGOV: { quantity: 5, market_value_usd: null, unrealized_pnl_usd: null, average_price_usd: "100.10" } } }));
    for (const path of ["/", "/portfolio"]) {
      await page.goto(path);
      const cards = page.locator(".summary-card");
      await expect(cards.nth(1).locator("strong")).toHaveText("평가 대기");
      await expect(cards.nth(2).locator("strong")).toHaveText("-2.5 USD");
      await expect(cards.nth(0).locator("strong")).toHaveText("922.65 USD");
      await expect(cards.nth(3).locator("strong")).toHaveText("평가 대기");
    }
    await expect(page.getByRole("region", { name: "보유 종목 표" })).not.toContainText("파킹분 약");
  } finally {
    await rm(sgovStatusFile, { force: true });
  }
});

test("the trading total waits for matching snapshots and updates on refresh", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  const { holdings_valuation } = sgovResource("status") as { holdings_valuation: object };
  const values = page.locator(".summary-card strong");
  try {
    await writeFile(sgovStatusFile, JSON.stringify({
      holdings_valuation: { ...holdings_valuation, observed_at: "2026-11-12T20:45:01Z" },
    }));
    await page.goto("/");
    await expect(values).toHaveText(["922.65 USD", "+1.65 USD", "-2.5 USD", "기준 시각 불일치"]);
    await writeFile(sgovStatusFile, "{}");
    await page.getByRole("button", { name: /새로고침/ }).click();
    await expect(values.last()).toHaveText("-0.85 USD");
  } finally {
    await rm(sgovStatusFile, { force: true });
  }
});

test("a parking quote failure does not override the reported mode or order readiness", async ({ page }) => {
  await page.goto("/status");
  await expect(page.locator(".engine-strip > .status-badge")).toHaveText("START");
  await expect(page.locator(".strip-orders .status-badge")).toHaveText("활성");
  await expect(page.getByText("SGOV 파킹 설정", { exact: true }).locator("..").locator(".status-badge")).toHaveText("활성");
  const parking = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "SGOV 파킹", exact: true }) });
  await expect(parking).toContainText("오류");
  await expect(parking).toContainText("SGOV 매수·매도 호가 조회");
  await expect(parking).toContainText("dependency_timeout");
  await expect(parking.getByRole("cell").last()).toContainText("05:45:00");
  await checkTableLayout(page, ".module-table");
  await page.goto("/strategy");
  await expect(page.locator(".engine-strip")).toHaveCount(0);
  await expect(page.locator(".strategy-panel .strip-version b")).toHaveText("v1.4");
  await expect(page.locator(".strategy-panel")).toContainText("장부의 분할 익절 설정");
  await expect(page.locator(".profit-steps > div").first()).toContainText("잔량의 10%");
  await expect(page.locator(".profit-steps")).not.toContainText("대기");
  await expect(page.getByRole("heading", { name: "SGOV 달러 파킹" })).toBeVisible();
  await expect(page.getByText("마지막 평가 시 SGOV 파킹").locator("..")).toContainText("4주");
  await expect(page.locator(".strategy-panel")).toContainText("TQQQ 매수 전 SGOV");
});

test("a 1.4 engine keeps the original strategy version on earlier orders", async ({ page }) => {
  await page.goto("/trades/demo-order-11");
  await expect(page.locator(".engine-strip")).toHaveCount(0);
  await expect(page.getByText("전략 버전", { exact: true }).locator("..").locator("dd")).toHaveText("1.3");
});

test("SGOV order filters distinguish external trades, parking orders and individual partial fills", async ({ page }) => {
  for (const [side, label] of [["BUY", "매수"], ["SELL", "매도"]]) {
    await page.goto("/trades");
    if (side === "BUY") await checkTableLayout(page, ".order-table");
    await page.getByRole("combobox", { name: "종목", exact: true }).selectOption("SGOV");
    await page.getByRole("combobox", { name: "매매", exact: true }).selectOption(side);
    await expect(page.locator("tbody")).toContainText(`외부 ${label}`);
    const external = page.locator(".order-table tbody tr").filter({ hasText: `외부 ${label}` }).first().getByRole("link");
    await expect(external).toHaveAccessibleName(/원장 기록/);
    await page.getByRole("combobox", { name: "상태", exact: true }).selectOption("PARTIALLY_FILLED");
    const row = page.locator("tbody tr").first();
    await expect(row).toContainText(`SGOV 파킹 ${label}`);
    await row.getByRole("link", { name: "상세 ↗" }).click();
    await expect(page.getByRole("heading", { name: `SGOV / ${label}` })).toBeVisible();
    await expect(page.locator(".signal-section h2")).toHaveText("전략 신호");
    await expect(page.locator(".health-list")).toContainText(`SGOV 파킹 ${label}`);
    await expect(page.getByText("전략 버전", { exact: true }).locator("..").locator("dd")).toHaveText("1.4");
    await expect(page.locator(".health-list")).toContainText("10 / 4주");
    await expect(page.locator("tbody tr")).toContainText("4주");
    await expect(page.locator("tbody tr")).toContainText("100.1 USD");
    await expect(page.locator(".event-timeline")).toContainText("부분 체결");
    if (side === "BUY") await checkTableLayout(page, ".fills-table");
  }
});
