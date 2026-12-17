import { rm, writeFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { sgovStatusFile } from "../fixtures";

test("the parking badge follows the loaded setting on manual and automatic refresh", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  await page.clock.install();
  const strip = page.locator(".engine-strip");
  const badge = strip.locator(".strip-parking .status-badge");
  const refresh = page.getByRole("button", { name: /새로고침/ });
  const changeStatus = (fields: object) => writeFile(sgovStatusFile, JSON.stringify(fields));
  try {
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 980 });
      await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
      await changeStatus({ sgov_parking_enabled: true, mode: "pause", orders_enabled: false });
      await page.goto("/");
      await expect(strip.locator(".strip-orders .status-badge")).toHaveText("비활성");
      await expect(badge).toHaveText("활성");
      await expect(badge).toHaveAttribute("data-tone", "active");
      await strip.screenshot({ path: `test-results/sgov-parking-${width}-active.png` });

      await changeStatus({ sgov_parking_enabled: false, modules: { parking: { status: "ready", blocked_by: [] } } });
      await refresh.click();
      await expect(badge).toHaveText("비활성");
      await expect(badge).toHaveAttribute("data-tone", "paused");
      await expect(page.locator(".summary-card").last()).toContainText("파킹 3주");
      await strip.screenshot({ path: `test-results/sgov-parking-${width}-inactive.png` });

      await changeStatus({ sgov_parking_enabled: null });
      await refresh.click();
      await expect(badge).toHaveText("확인 불가");
      await expect(badge).toHaveAttribute("data-tone", "neutral");
      await expect(page.locator(".data-error")).toHaveCount(0);
      expect(await strip.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await strip.screenshot({ path: `test-results/sgov-parking-${width}-unknown.png` });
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
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0).locator("strong")).toHaveText("922.65 USD");
    await expect(cards.nth(0)).toContainText("실제 예수금 120.5 USD");
    await expect(cards.nth(1).locator("strong")).toHaveText("+1.65 USD");
    await expect(cards.nth(2)).toContainText("SGOV 평가금액 · 5주");
    await expect(cards.nth(2).locator("strong")).toHaveText("502.15 USD");
    await expect(cards.nth(2)).toContainText("파킹 3주 · 약 301.29 USD");
    await expect(page.getByText(/SGOV 매도 체결 후 USD 잔고와 주문 가능 금액/)).toBeVisible();
    await expect(page.locator(".strategy-reference")).toContainText("TQQQ 매수 전 SGOV");
    await expect(page.locator(".strategy-reference")).toContainText("QQQ 종가 > 520.2 USD");
    await expect(page.locator(".data-error")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/sgov-dashboard-${width}.png` });
    await page.goto("/portfolio");
    const row = page.getByRole("row").filter({ has: page.getByText("SGOV", { exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("파킹 3주 · 직접 보유 2주");
    await expect(row).toContainText("100.1 USD");
    await expect(row).toContainText("502.15 USD");
    await expect(row).toContainText("+1.65 USD");
    await expect(page.getByText("보유한 종목이 없습니다.")).toHaveCount(0);
    await expect(page.getByText("SPYM 출금 대기 자금").locator("..")).toContainText("50 USD");
    const budget = page.getByRole("heading", { name: "SPYM 적립 배정 잔액" });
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
});

test("a parking quote failure does not override the reported mode or order readiness", async ({ page }) => {
  await page.goto("/status");
  await expect(page.locator(".engine-strip > .status-badge")).toHaveText("START");
  await expect(page.locator(".strip-orders .status-badge")).toHaveText("활성");
  await expect(page.locator(".strip-parking .status-badge")).toHaveText("활성");
  const parking = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "SGOV 파킹", exact: true }) });
  await expect(parking).toContainText("오류");
  await expect(parking).toContainText("SGOV 매수·매도 호가 조회");
  await expect(parking).toContainText("dependency_timeout");
  await expect(parking.getByRole("cell").last()).toContainText("05:45:00");
  await page.goto("/strategy");
  await expect(page.locator(".strip-parking .status-badge")).toHaveText("활성");
  await expect(page.locator(".strategy-panel .badge")).toHaveText("v1.4");
  await expect(page.getByText("현재 전략 버전").locator("..").locator("dd")).toHaveText("1.4");
  await expect(page.getByRole("heading", { name: "SGOV 달러 파킹" })).toBeVisible();
  await expect(page.getByText("마지막 평가 시 SGOV 파킹").locator("..")).toContainText("4주");
});

test("a 1.4 engine keeps the original strategy version on earlier orders", async ({ page }) => {
  await page.goto("/trades/demo-order-11");
  await expect(page.locator(".strip-version b")).toHaveText("v1.4");
  await expect(page.getByText("전략 버전", { exact: true }).locator("..").locator("dd")).toHaveText("1.3");
});

test("SGOV order filters distinguish external trades, parking orders and individual partial fills", async ({ page }) => {
  for (const [side, label] of [["BUY", "매수"], ["SELL", "매도"]]) {
    await page.goto("/trades");
    await page.getByRole("combobox", { name: "종목", exact: true }).selectOption("SGOV");
    await page.getByRole("combobox", { name: "매매", exact: true }).selectOption(side);
    await expect(page.locator("tbody")).toContainText(`외부 ${label}`);
    await page.getByRole("combobox", { name: "상태", exact: true }).selectOption("PARTIALLY_FILLED");
    const row = page.locator("tbody tr").first();
    await expect(row).toContainText(`SGOV 파킹 ${label}`);
    await row.getByRole("link", { name: "상세 ↗" }).click();
    await expect(page.getByRole("heading", { name: `SGOV / ${label}` })).toBeVisible();
    await expect(page.locator(".health-list")).toContainText(`SGOV 파킹 ${label}`);
    await expect(page.getByText("전략 버전", { exact: true }).locator("..").locator("dd")).toHaveText("1.4");
    await expect(page.locator(".health-list")).toContainText("10 / 4주");
    await expect(page.locator("tbody tr")).toContainText("4주");
    await expect(page.locator("tbody tr")).toContainText("100.1 USD");
    await expect(page.locator(".event-timeline")).toContainText("부분 체결");
  }
});
