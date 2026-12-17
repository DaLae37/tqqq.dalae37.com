import { test, expect } from "@playwright/test";

// The embed is isolated from third-party availability in automated UI checks.
const widgetScript = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
test.beforeEach(async ({ page }) => {
  await page.route(widgetScript, (route) => route.fulfill({ contentType: "application/javascript", body: `(() => { const script = document.currentScript; const frame = document.createElement("iframe"); frame.src = "https://www.tradingview-widget.com/embed-widget/advanced-chart/?fixture=1"; frame.style.cssText = "width:100%;height:100%;border:0"; script.parentElement.querySelector(".tradingview-widget-container__widget").append(frame); })();` }));
  await page.route("https://www.tradingview-widget.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>TradingView test fixture</title><p>Isolated widget fixture</p>" }));
});

test("all pages and RSC are public, missing data stays empty and demo routes are removed", async ({ request }) => {
  for (const path of ["/", "/strategy", "/market", "/trades", "/portfolio", "/engine", "/status", "/dashboard", "/healthz"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["www-authenticate"]).toBeUndefined();
    if (path !== "/healthz") expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.text()).not.toContain("8023.76");
  }
  for (const path of ["/", "/strategy", "/market", "/trades", "/portfolio", "/engine", "/status", "/dashboard"]) expect((await request.get(path, { headers: { RSC: "1" } })).status()).toBe(200);
  for (const path of ["/demo", "/demo/market", "/demo/trades", "/api/demo/status", "/api/demo/market", "/api/dashboard/market"]) expect((await request.get(path)).status()).toBe(404);
  const response = await request.get("/api/dashboard/status");
  expect(response.status()).toBe(503);
  expect(await response.json()).toMatchObject({ source: "disabled", data: null, error: "not_configured" });
});

test("engine guide works without a connection and leads to the status page", async ({ page }) => {
  await page.goto("/dashboard/engine");
  await expect(page.getByRole("heading", { name: "거래 엔진", exact: true })).toBeVisible();
  await expect(page.locator(".engine-flow li")).toHaveCount(4);
  await expect(page.locator(".engine-stack")).toContainText("Python 3.12");
  await expect(page.locator(".engine-strip, .data-error, .refresh-controls")).toHaveCount(0);
  await page.getByRole("link", { name: "현재 엔진 상태 보기" }).click();
  await expect(page).toHaveURL("/status");
  for (const path of ["/status", "/health", "/dashboard/health", "/dashboard/status"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "엔진 상태", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: "Status" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".health-panel")).toContainText("읽기 API 준비");
  }
});

test("Market stacks all four official charts in order and follows the site theme without engine data", async ({ page }) => {
  await page.goto("/market");
  const symbols = ["NASDAQ:TQQQ", "NASDAQ:QQQ", "AMEX:SPYM", "NYSE:SGOV"];
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const symbol of symbols) {
      const ticker = symbol.split(":")[1];
      const chart = page.getByRole("region", { name: ticker, exact: true });
      await expect(chart.getByRole("link")).toHaveAttribute("href", `https://www.tradingview.com/symbols/${symbol.replace(":", "-")}/`);
      await expect(chart.getByTitle(`${ticker} 시세 — TradingView 공식 위젯`)).toBeVisible();
      const script = chart.locator(`script[src="${widgetScript}"]`);
      await expect.poll(async () => JSON.parse((await script.textContent())!)).toMatchObject({
        symbol, interval: "D", allow_symbol_change: false, theme,
      });
      await expect(script).not.toHaveText(/token|orders|signals|fills|8023/);
    }
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const frames = page.locator(".chart-panel iframe");
    await expect(frames).toHaveCount(symbols.length);
    const rects = await frames.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
    for (let i = 1; i < rects.length; i++) {
      expect(rects[i].top).toBeGreaterThan(rects[i - 1].bottom);
      expect(rects[i].left).toBe(rects[0].left);
    }
  }
  await expect(page.locator("footer").getByRole("link", { name: "TradingView", exact: true })).toBeVisible();
});

test("blocked widget offers retry and a source link without synthetic prices", async ({ page }) => {
  await page.route(widgetScript, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("TradingView 위젯을 불러오지 못했습니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 불러오기", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "TQQQ chart", exact: true })).toHaveAttribute("href", "https://www.tradingview.com/symbols/NASDAQ-TQQQ/");
  await expect(page.locator(".chart-heading")).not.toContainText("$");
  await expect(page.locator(".summary-card")).toHaveCount(3);
});

test("public BFF rejects arbitrary resources, URLs, invalid pagination and writes", async ({ request }) => {
  for (const path of ["/api/dashboard/status?url=https://example.com", "/api/dashboard/orders?limit=201", "/api/dashboard/orders?offset=-1", "/api/dashboard/overview?url=https://example.com"]) expect((await request.get(path)).status()).toBe(400);
  expect((await request.get("/api/dashboard/anything")).status()).toBe(404);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) expect((await request.fetch("/api/dashboard/orders", { method })).status()).toBe(405);
});

for (const width of [1440, 768, 390, 320]) {
  test(`public navigation and Light/Dark layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await expect(page.getByTitle("TQQQ 시세 — TradingView 공식 위젯")).toBeVisible();
    await expect(page.locator(".chart-panel iframe")).toHaveCount(1);
    await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Dashboard", "Strategy", "Engine", "Portfolio", "Trades", "Market", "Status"]);
    await expect(page).toHaveTitle("200TQQQ");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("TQQQ 200d MA Strategy Dashboard");
    await expect(page.locator(".site-header")).not.toContainText("TQQQ 200d MA Strategy Dashboard");
    await expect(page.locator("body")).not.toContainText("READ ONLY");
    await expect(page.locator("meta[property='og:title']")).toHaveAttribute("content", "200TQQQ");
    await expect(page.locator(".site-header .brand")).toHaveText("200TQQQ메리츠증권 Open API · Super365");
    const license = page.locator("footer .cc-license");
    await expect(license).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
    await expect(license).toHaveAttribute("rel", "license noreferrer noopener");
    await expect(license).toContainText("CC BY 4.0.");
    await expect(license.locator("img")).toHaveCount(2);
    for (const icon of await license.locator("img").all()) expect(await icon.evaluate((node) => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await expect(page.locator(".header-links").getByRole("link", { name: "메리츠 Open API ↗", exact: true })).toHaveAttribute("href", "https://openapi.imeritz.com/");
    await expect(page.locator(".page-heading > div > p:last-child")).toHaveText("메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ자동매매 대시보드입니다.");
    await expect(page.getByRole("heading", { name: "200일선 매매 판단" })).toBeVisible();
    await expect(page.locator(".strategy-reference")).toContainText("QQQ 확정 종가와 SMA200을 확인할 수 없습니다.");
    await expect(page.locator(".summary-card")).toHaveCount(3);
    await expect(page.locator(".chart-toolbar, .table-filters, .strategy-panel, .demo-banner")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/dashboard-${width}.png`, fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => page.locator(`script[src="${widgetScript}"]`).textContent().then((value) => JSON.parse(value!).theme)).toBe("dark");
    await page.screenshot({ path: `test-results/dashboard-${width}-dark.png`, fullPage: true });
    for (const [name, path] of [["Strategy", "/strategy"], ["Engine", "/engine"], ["Portfolio", "/portfolio"], ["Trades", "/trades"], ["Market", "/market"], ["Status", "/status"], ["Dashboard", "/"]]) {
      const link = page.getByRole("navigation").getByRole("link", { name, exact: true });
      await link.click(); await expect(page).toHaveURL(path); await expect(link).toHaveAttribute("aria-current", "page");
      const descriptions: Record<string, string> = {
        Strategy: "TQQQ 200d MA 기반 매매 전략 소개입니다.",
        Engine: "메리츠증권 Super365 계좌에서 TQQQ 매매와 SPYM 적립, SGOV 파킹을 처리하는 엔진의 동작 원리입니다.",
        Market: "TradingView 공식 위젯으로 TQQQ·QQQ·SPYM·SGOV의 시세와 거래량을 확인합니다.",
        Trades: "TQQQ·SPYM·SGOV 주문을 종목·기간·상태별로 찾고 개별 체결 내역을 확인합니다.",
        Portfolio: "종목별 보유 수량과 평가손익, SPYM 적립 예산과 SGOV에 파킹한 금액을 확인합니다.",
        Status: "엔진이 실행 중인지, 메리츠증권과 연결되어 있는지 확인합니다. 주문이 보류된 경우에는 마지막 평가 사유를 볼 수 있습니다.",
        Dashboard: "메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ자동매매 대시보드입니다.",
      };
      await expect(page.locator(".page-heading > div > p:last-child")).toHaveText(descriptions[name]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      if (name === "Engine") {
        const stages = page.locator(".engine-flow li");
        const first = await stages.nth(0).boundingBox(), second = await stages.nth(1).boundingBox();
        if (width === 1440) expect(second!.x).toBeGreaterThan(first!.x + first!.width);
        else expect(second!.y).toBeGreaterThan(first!.y + first!.height);
        await page.locator(".engine-guide").screenshot({ path: `test-results/engine-guide-${width}.png` });
      }
      if (name === "Strategy") {
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Strategy");
        await expect(page.getByRole("heading", { name: "QQQ SMA200으로 판단하고 TQQQ를 매매" })).toBeVisible();
        await expect(page.getByText("전략 명세 1.4", { exact: true })).toBeVisible();
        await expect(page.locator(".strip-version b")).toHaveText("미연결");
        const parking = page.locator(".strategy-guide .panel").filter({ has: page.getByRole("heading", { name: "SGOV 달러 파킹" }) });
        await expect(parking.locator("ol li")).toHaveCount(6);
        await expect(parking.locator("ol li").nth(1)).toContainText("추가로 체결된 수량");
        await expect(parking.locator("ol li").nth(4)).toContainText("여전히 유효한지");
        await expect(page.getByText(/매도일 다음 미국 거래일부터 5거래일/)).toBeVisible();
        for (const table of await page.locator(".strategy-guide .table-scroll").all()) {
          expect(await table.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        }
        await expect(page.getByText("확대 2회", { exact: true })).toBeVisible();
        await expect(page.getByText("이후 +100%마다", { exact: true })).toBeVisible();
        await page.emulateMedia({ colorScheme: "light" });
        for (const phrase of await page.locator(".strategy-nowrap").all()) {
          expect(await phrase.evaluate((element) => {
            const range = document.createRange(); range.selectNodeContents(element);
            return [...range.getClientRects()].length;
          })).toBe(1);
        }
        await page.locator(".strategy-guide > .panel").first().screenshot({ path: `test-results/strategy-opening-${width}.png` });
        await parking.screenshot({ path: `test-results/strategy-parking-${width}.png` });
        await page.screenshot({ path: `test-results/strategy-${width}-light.png`, fullPage: true });
        await page.emulateMedia({ colorScheme: "dark" });
        await page.screenshot({ path: `test-results/strategy-${width}-dark.png`, fullPage: true });
      }
    }
    expect(errors).toEqual([]);
  });
}
