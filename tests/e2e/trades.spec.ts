import { rm, writeFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { mockResource, sgovResource, strategyScenarioFile } from "../fixtures";

test("an inverted date range shows a linked input error and recovers separately from an empty result", async ({ page }) => {
  await page.goto("/trades");
  const panel = page.locator(".trade-panel");
  const from = panel.getByLabel("시작일", { exact: true });
  const to = panel.getByLabel("종료일", { exact: true });
  const error = panel.getByRole("alert");
  const message = "시작일이 종료일보다 늦습니다. 조회 기간을 다시 선택하세요.";
  const empty = panel.getByText("조건에 맞는 거래가 없습니다");
  const count = panel.locator(".panel-heading .badge");
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await to.fill("2026-11-13");
    await from.fill("2026-11-14");
    await expect(error).toHaveText(message);
    await expect(error).toBeVisible();
    for (const input of [from, to]) {
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(input).toHaveAccessibleDescription(message);
    }
    await expect(count).toHaveCount(0);
    await expect(panel.locator(".table-scroll, .pagination")).toHaveCount(0);
    await expect(empty).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await from.fill("2026-11-13");
    await expect(error).toHaveCount(0);
    for (const input of [from, to]) {
      await expect(input).not.toHaveAttribute("aria-invalid");
      await expect(input).not.toHaveAttribute("aria-describedby");
    }
    await expect(count).toHaveText("1건");
    await expect(panel.locator("tbody tr")).toHaveCount(1);
    await to.fill("2026-11-14");
    await from.fill("2026-11-14");
    await expect(count).toHaveText("0건");
    await expect(empty).toBeVisible();
    await expect(error).toHaveCount(0);
    await from.fill("2026-11-15");
    await expect(error).toBeVisible();
    await panel.getByRole("button", { name: "필터 초기화" }).click();
    await expect(error).toHaveCount(0);
    await expect(from).toHaveValue("");
    await expect(to).toHaveValue("");
    await expect(count).toHaveText("24건");
    await expect(panel.locator("tbody tr")).toHaveCount(10);
  }
});

test("external executions keep the ledger timestamp separate from fill events and long linked IDs", async ({ page }) => {
  const { items: [order] } = mockResource("orders", 1) as { items: { id: string; created_at: string }[] };
  const { items: [created, fill] } = mockResource("order-events", 2) as { items: object[] };
  const key = order.id.replace(/:order$/, "");
  const reason = "EXTERNAL_BUY";
  const occurred_at = new Date(Date.parse(order.created_at) - 3_600_000).toISOString();
  try {
    await writeFile(strategyScenarioFile, JSON.stringify({
      orders: { items: [{ ...order, reason, signal_key: key, parent_id: key }] },
      signals: { items: [{ ...order, reason, id: key, parent_id: null }] },
      "order-events": { items: [
        { ...created, event_type: "ORDER_CREATED", previous_status: null, new_status: "FILLED", occurred_at },
        { ...fill, previous_status: "FILLED", occurred_at },
      ] },
    }));
    await page.goto("/orders");
    const link = page.locator(".order-table tbody a");
    await expect(page).toHaveTitle("거래 이력 — 200TQQQ");
    await expect(link).toHaveAccessibleName("상세 ↗ TQQQ 매수, 원장 기록 2026. 11. 13. 05:45:00 KST, 목록 1번째");
    await link.click();
    await expect(page.getByText("원장 기록 (KST)", { exact: true }).locator("..")).toContainText("2026. 11. 13. 05:45:00");
    await expect(page.getByText("원장 기록 (미국 동부)", { exact: true }).locator("..")).toContainText("2026. 11. 12. 15:45:00");
    await expect(page.locator(".fills-table tbody td").first()).toHaveText("2026. 11. 13. 04:45:00");
    await expect(page.locator(".event-timeline strong")).toHaveText(["외부 주문 기록 (첫 체결 시각)", "개별 체결"]);
    await expect(page.locator(".event-timeline small")).toHaveText(["2026. 11. 13. 04:45:00 KST", "2026. 11. 13. 04:45:00 KST"]);
    const panel = page.locator(".signal-section");
    await expect(panel.locator("h2")).toHaveText("외부 거래");
    await expect(panel).not.toContainText("신호");
    await expect(panel.getByText("기록 상태").locator("..")).toContainText("체결 완료");
    await expect(panel.locator(".signal-id")).toHaveText(key);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 430, 440, 680, 1440, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await panel.locator("dd").first().evaluate(cell => {
        const reason = document.createRange();
        reason.selectNodeContents(cell.firstChild!);
        return { label: reason.toString(), lines: reason.getClientRects().length,
          separate: cell.querySelector(".signal-id")!.getBoundingClientRect().top >= reason.getBoundingClientRect().bottom,
          overflow: document.documentElement.scrollWidth - innerWidth };
      });
      expect(layout, `${width}px`).toEqual({ label: "외부 매수", lines: 1, separate: true, overflow: 0 });
    }
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("an external order without fills never implies a successful fill or an automated retry", async ({ page }) => {
  await page.goto("/trades/demo-order-6");
  // The legacy fixture marks this rejected order as an external sale. It must never imply an automated retry.
  await expect(page.locator(".panel-heading .state-rejected")).toHaveText("주문 거절");
  await expect(page.locator(".signal-section h2")).toHaveText("외부 거래");
  await expect(page.getByText("연결 기록", { exact: true }).locator("..")).toContainText("demo-signal-18");
  await expect(page.getByText("기록 상태", { exact: true }).locator("..")).toContainText("검토 필요");
  await expect(page.getByText(/엔진이 주문 재전송을 보류/)).toHaveCount(0);
  await expect(page.locator(".signal-section")).not.toContainText("체결된 거래");
  await expect(page.getByText("확인된 체결 없음", { exact: true })).toBeVisible();
});

test("external SGOV executions remain distinct from parking without a linked signal", async ({ page }) => {
  const orders = sgovResource("orders", 100, 0) as { items: { id: string; reason: string }[] };
  try {
    await writeFile(strategyScenarioFile, JSON.stringify({
      orders, signals: sgovResource("signals", 100, 0), "order-events": sgovResource("order-events", 100, 0),
    }));
    for (const [side, label] of [["BUY", "매수"], ["SELL", "매도"]]) {
      const order = orders.items.find(item => item.reason === "EXTERNAL_" + side)!;
      await page.goto("/trades/" + encodeURIComponent(order.id));
      await expect(page.locator(".signal-section h2")).toHaveText("외부 거래");
      await expect(page.locator(".signal-section")).not.toContainText("전략 신호");
      await expect(page.getByText("기록 상태", { exact: true }).locator("..")).toContainText("확인되지 않음");
      await expect(page.locator(".order-section")).toContainText("외부 " + label);
      await expect(page.locator(".fills-table tbody tr")).toContainText("100.1 USD");
    }
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});
