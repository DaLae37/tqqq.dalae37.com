import { rm, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { strategyScenarioFile } from "../fixtures";

async function startStatus(last_check_at?: string | null) {
  await writeFile(strategyScenarioFile, JSON.stringify({ status: { mode: "start", orders_enabled: true, reason: "operator_start", last_check_at } }));
}

test.afterEach(async () => { await rm(strategyScenarioFile, { force: true }); });

test("Status expires both order badges without a request and restores them on refresh", async ({ page }) => {
  await page.clock.install();
  const mode = page.locator(".engine-strip > .status-badge");
  const orders = page.locator(".strip-orders .status-badge");
  const detail = page.getByText("신규 주문 가능 여부", { exact: true }).locator("..").locator(".status-badge");
  const refresh = page.getByRole("button", { name: /새로고침/ });
  await page.goto("/status");
  await expect(orders).toHaveText("비활성");
  await startStatus();
  await refresh.click();
  await expect(mode).toHaveText("START");
  await expect(orders).toHaveText("활성");
  await expect(detail).toHaveText("활성");
  await expect(page.getByRole("checkbox", { name: "60초 자동 갱신" })).not.toBeChecked();
  const queries: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname === "/status" || url.pathname.startsWith("/api/")) queries.push(url.pathname);
  });
  await page.clock.fastForward(110000);
  await expect(orders).toHaveText("활성");
  await page.clock.fastForward(15000);
  await expect(mode).toHaveText("START / 마지막 점검 후 2분 경과");
  for (const badge of [orders, detail]) {
    await expect(badge).toHaveText("확인 필요");
    await expect(badge).toHaveAttribute("data-tone", "neutral");
  }
  expect(queries).toEqual([]);
  // Bring the browser clock back in sync with the local test server for the new check.
  await page.clock.setSystemTime(Date.now());
  await refresh.click();
  await expect(mode).toHaveText("START");
  await expect(orders).toHaveText("활성");
  await expect(detail).toHaveText("활성");
  await page.clock.setSystemTime(Date.now() + 260000);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(orders).toHaveText("확인 필요");
  await expect(detail).toHaveText("확인 필요");
});

test("a Status document restored after its check expired is stale on first display", async ({ page }) => {
  await startStatus();
  const document = await page.request.get("/status");
  expect(document.status()).toBe(200);
  await page.route("**/status", route => route.fulfill({ response: document }));
  await page.clock.install({ time: new Date(Date.now() + 125000) });
  await page.goto("/status");
  await expect(page.locator(".strip-orders .status-badge")).toHaveText("확인 필요");
  await expect(page.locator(".engine-strip > .status-badge")).toHaveText("START / 마지막 점검 후 2분 경과");
});

test("Dashboard uses the last engine check and distinguishes missing, old and fresh timestamps", async ({ page }) => {
  await page.clock.install();
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  const mode = page.locator(".engine-strip > .status-badge");
  const orders = page.locator(".strip-orders .status-badge");
  await startStatus(null);
  await page.goto("/");
  await expect(mode).toHaveText("START / 점검 시각 미제공");
  await expect(orders).toHaveText("확인 필요");
  await startStatus(new Date(Date.now() - 130000).toISOString());
  await page.reload();
  await expect(mode).toHaveText("START / 마지막 점검 후 2분 경과");
  await expect(orders).toHaveText("확인 필요");
  await startStatus(new Date(Date.now() - 90000).toISOString());
  await page.reload();
  await expect(page.locator(".chart-stack > section")).toHaveAttribute("data-state", "error");
  await expect(mode).toHaveText("START");
  await expect(orders).toHaveText("활성");
  await page.clock.fastForward(35000);
  await expect(orders).toHaveText("확인 필요");
  await expect(mode).toHaveText("START / 마지막 점검 후 2분 경과");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
