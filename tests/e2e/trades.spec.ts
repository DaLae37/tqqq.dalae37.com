import { rm, writeFile } from "node:fs/promises";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { mockResource, sgovResource, strategyScenarioFile } from "../fixtures";

test("native trade filters retain their control height on mobile and desktop", async ({ page }) => {
  await page.goto("/trades");
  const selects = page.locator(".table-filters").getByRole("combobox");
  await expect(selects).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [390, 320, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const heights = await selects.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
    expect(heights, `trade filters at ${width}px`).toEqual([40, 40, 40, 40, 40]);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const filters = page.locator(".table-filters");
  await filters.locator("select[name=zone]").selectOption("America/New_York");
  for (const size of [24, 32]) {
    const style = await page.addStyleTag({ content: `.table-filters, .table-filters select { font-size: ${size}px; }` });
    await expect(selects).toHaveCount(5);
    const width = await filters.evaluate(element => element.clientWidth);
    // Native WebKit controls can clip text without reporting any extra scroll height.
    const compressed = await selects.evaluateAll((nodes, { width, size }) => nodes.filter(node => {
      const box = node.getBoundingClientRect();
      return getComputedStyle(node).fontSize !== `${size}px` || box.height < Math.max(40, 1.5 * size) ||
        node.scrollHeight > node.clientHeight + 1 || box.width < width - 1;
    }).map(node => node.getAttribute("name")), { width, size });
    expect(compressed, `trade filters with ${size}px text`).toEqual([]);
    await style.evaluate(element => { element.parentNode?.removeChild(element); });
  }
});

test("trade notes and data sources keep their side margins without narrowing the filters", async ({ page }) => {
  await page.route("https://**", route => route.abort());
  for (const path of ["/trades", "/portfolio", "/"]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const notes = page.locator(".dashboard-page > :is(.data-source, .footnote), .source-row .data-source, .recent-section > .data-source");
    await expect(notes).toHaveCount(2);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [320, 480, 481, 620, 621]) {
        await page.setViewportSize({ width, height: 900 });
        const margins = await notes.evaluateAll(nodes => nodes.map(node => {
          const box = node.getBoundingClientRect();
          return Math.min(box.left, document.documentElement.clientWidth - box.right);
        }));
        for (const margin of margins) expect(margin, `${path} ${colorScheme} at ${width}px`).toBeGreaterThanOrEqual(width <= 480 ? 12 : 16);
        if (path === "/trades") {
          const panel = await page.locator(".trade-panel").boundingBox();
          expect(panel?.width).toBe(width - (width <= 620 ? 24 : 32));
        }
      }
    }
  }
});

// Native controls can clip the value without increasing scrollWidth.
async function controlLayout(control: Locator) {
  return control.evaluate(node => {
    const probe = node.cloneNode(true) as HTMLElement;
    probe.style.cssText = "position: fixed; visibility: hidden; width: max-content; max-width: none;";
    node.after(probe);
    const required = probe.getBoundingClientRect().width;
    probe.remove();
    const box = node.getBoundingClientRect();
    const root = document.documentElement;
    return { fits: box.width >= required - .5, inside: box.left >= 0 && box.right <= root.clientWidth,
      overflow: root.scrollWidth - root.clientWidth };
  });
}

test("the trade time zone shows its full label and native arrow at 200% text size", async ({ page }) => {
  await page.goto("/trades");
  const zone = page.locator(".table-filters select[name=zone]");
  await expect(zone).toHaveValue("Asia/Seoul");
  await page.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(zone).toHaveCSS("font-size", "26px");
    for (const [value, label] of [["America/New_York", "미국 동부 (DST 적용)"], ["Asia/Seoul", "한국 (KST)"]]) {
      await zone.selectOption(value);
      await expect(zone.locator("option:checked")).toHaveText(label);
      // The width probe also loses its arrow if the native appearance is disabled.
      await expect(zone).toHaveCSS("appearance", "auto");
      await page.evaluate(() => document.fonts.ready);
      expect(await controlLayout(zone), `${label} at ${width}px`).toEqual({ fits: true, inside: true, overflow: 0 });
    }
  }
});

test("the trade time zone keeps the DST note when enlarged text and spacing combine", async ({ page }) => {
  await page.goto("/trades");
  const zone = page.getByRole("combobox", { name: "시간 기준", exact: true });
  await zone.selectOption("America/New_York");
  await page.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
  await page.evaluate(() => document.fonts.ready);
  const selected = zone.locator("option:checked");
  const note = page.getByText("DST 적용", { exact: true });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(selected).toHaveText("미국 동부 (DST 적용)");
  const style = await page.addStyleTag({ content: `
    * { letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important; }
  ` });
  for (const width of [320, 360, 380, 381, 390, 412, 480, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(zone).toHaveCSS("font-size", "26px");
    await expect(zone).toHaveCSS("appearance", "auto");
    await expect(zone).toHaveValue("America/New_York");
    await expect.poll(() => controlLayout(zone), { message: `time zone at ${width}px` })
      .toEqual({ fits: true, inside: true, overflow: 0 });
    if (width === 320 || width === 390) {
      await expect(selected).toHaveText("미국 동부");
      await expect(note).toBeVisible();
      await expect(zone).toHaveAccessibleDescription("DST 적용");
    } else if (width === 480) {
      await expect(selected).toHaveText("미국 동부 (DST 적용)");
      await expect(note).toHaveCount(0);
    }
  }
  await zone.selectOption("Asia/Seoul");
  await expect(selected).toHaveText("한국 (KST)");
  await expect(note).toHaveCount(0);
  await zone.selectOption("America/New_York");
  await expect(note).toBeVisible();
  await style.evaluate(element => { element.parentNode?.removeChild(element); });
  await expect(selected).toHaveText("미국 동부 (DST 적용)");
  await expect(note).toHaveCount(0);
  await expect(zone).toHaveValue("America/New_York");
  // Spacing can change on the native control alone without resizing the label.
  const spacing = await page.addStyleTag({ content: `
    .table-filters :is(select, input) { letter-spacing: .12em !important; word-spacing: .16em !important; }
  ` });
  await expect(selected).toHaveText("미국 동부");
  await expect(note).toBeVisible();
  await spacing.evaluate(element => { element.parentNode?.removeChild(element); });
  await expect(selected).toHaveText("미국 동부 (DST 적용)");
  await expect(note).toHaveCount(0);
});

test("trade dates share a row at normal size and keep the day visible with enlarged text", async ({ page }) => {
  await page.goto("/trades");
  const dates = page.locator(".table-filters input[type=date]");
  await expect(dates).toHaveCount(2);
  await dates.first().fill("2026-11-12");
  await dates.last().fill("2026-11-13");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of [16, 24, 32, 16]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      await page.evaluate(() => document.fonts.ready);
      const rows = await dates.evaluateAll(nodes => new Set(nodes.map(node => node.getBoundingClientRect().top)).size);
      expect(rows, `dates at ${width}px with ${size}px text`).toBe(size === 16 ? 1 : 2);
      for (const date of await dates.all()) {
        expect(await controlLayout(date), `date at ${width}px with ${size}px text`).toEqual({ fits: true, inside: true, overflow: 0 });
      }
    }
  }
});

async function filledTradeFilters(page: Page) {
  await page.goto("/trades");
  const filters = page.locator(".table-filters");
  await filters.locator("[name=from]").fill("2026-11-13");
  await filters.locator("[name=to]").fill("2026-11-14");
  await filters.locator("select[name=zone]").selectOption("America/New_York");
  return filters;
}

test("high-density mobile date fields fit side by side at normal text size", async ({ browser, baseURL }) => {
  for (const deviceScaleFactor of [2, 2.625, 3, 4]) {
    const page = await browser.newPage({ baseURL, deviceScaleFactor, isMobile: true, hasTouch: true });
    try {
      const filters = await filledTradeFilters(page);
      await page.evaluate(() => document.fonts.ready);
      const dates = filters.locator("input[type=date]");
      await expect(dates).toHaveCount(2);
      for (const width of [320, 332, 333, 348, 349, 390]) {
        await page.setViewportSize({ width, height: 900 });
        const context = `${width}px at ${deviceScaleFactor}x`;
        const [from, to] = await dates.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
        expect(from.top, context).toBe(to.top);
        expect(from.right, context).toBeLessThan(to.left);
        for (const date of await dates.all()) {
          expect(await controlLayout(date), context).toEqual({ fits: true, inside: true, overflow: 0 });
        }
      }
    } finally {
      await page.close();
    }
  }
});

async function expectTradeFiltersToFit(filters: Locator, fontSize: number, context: string) {
  const controls = filters.locator("select, input");
  await expect(controls).toHaveCount(7);
  const zone = filters.locator("select[name=zone]");
  await expect(zone).toHaveValue("America/New_York");
  await expect(zone).toHaveCSS("font-size", `${fontSize}px`);
  await expect(zone).toHaveCSS("appearance", "auto");
  for (const control of await controls.all()) {
    expect(await controlLayout(control), `${await control.getAttribute("name")} at ${context}`)
      .toEqual({ fits: true, inside: true, overflow: 0 });
  }
}

test("trade filters keep the full time zone and dates when letter and word spacing increase", async ({ page }) => {
  const filters = await filledTradeFilters(page);
  const zone = filters.locator("select[name=zone]");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [747, 768, 806, 320, 390, 746, 1200, 1201, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const fontSize = width <= 620 ? 13 : 14;
    const layout = () => filters.locator("label").evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect();
      return [box.x, box.y, box.width, box.height];
    }));
    const initial = await layout();
    if (width === 390 || width === 746) {
      // The status and sort fields share the last column in the three-row layout.
      expect(Math.abs(initial[2][0] - initial[6][0])).toBeLessThanOrEqual(.5);
    }
    const style = await page.addStyleTag({ content: `
      .table-filters :is(select, input) { letter-spacing: .12em !important; word-spacing: .16em !important; }
    ` });
    await expect(zone).toHaveCSS("letter-spacing", `${fontSize * .12}px`);
    await expect(zone).toHaveCSS("word-spacing", `${fontSize * .16}px`);
    await expectTradeFiltersToFit(filters, fontSize, `${width}px with increased spacing`);
    await style.evaluate(element => { element.parentNode?.removeChild(element); });
    expect(await layout(), `restored filters at ${width}px`).toEqual(initial);
  }
});

for (const status of ["PENDING_REVIEW", "PENDING_MANUAL_ORDER_RECONCILIATION"]) {
  test(`trade dates stay together when ${status} moves the status filter to a new row`, async ({ page }) => {
    const { items } = mockResource("orders", 4) as { items: { status: string }[] };
    items[3] = { ...items[3], status };
    try {
      await writeFile(strategyScenarioFile, JSON.stringify({ orders: { items } }));
      const filters = await filledTradeFilters(page);
      const select = filters.locator("select[name=status]");
      await expect(select.locator(`option[value="${status}"]`)).toHaveText(status);
      await page.evaluate(() => document.fonts.ready);
      for (const value of ["", status]) {
        if (value) await select.selectOption(value);
        await expect(select).toHaveValue(value);
        for (const width of [320, 389, 390, 412, 620, 621, 720, 745, 746]) {
          await page.setViewportSize({ width, height: 900 });
          const [from, to] = await filters.locator("input[type=date]").evaluateAll(inputs =>
            inputs.map(input => input.getBoundingClientRect().toJSON()));
          const context = `${width}px, status "${value}"`;
          expect(from.top, context).toBe(to.top);
          expect(Math.abs(from.width - to.width), context).toBeLessThanOrEqual(.5);
          expect(from.right, context).toBeLessThan(to.left);
        }
      }
    } finally {
      await rm(strategyScenarioFile, { force: true });
    }
  });
}

test("long unmapped order statuses stay within the filters before and after selection", async ({ page }) => {
  const { items } = mockResource("orders", 4) as { items: { status: string }[] };
  const longStatus = "AWAITING_BROKER_ORDER_STATUS_RECONCILIATION";
  items[3] = { ...items[3], status: longStatus };
  try {
    await writeFile(strategyScenarioFile, JSON.stringify({ orders: { items } }));
    await page.goto("/trades");
    const filters = page.locator(".table-filters");
    const status = filters.locator("select[name=status]");
    await expect(status).toHaveValue("");
    await expect(status.locator(`option[value="${longStatus}"]`)).toHaveText(longStatus);
    await page.evaluate(() => document.fonts.ready);
    for (const value of ["", longStatus]) {
      if (value) await status.selectOption(value);
      await expect(status).toHaveValue(value);
      await expect(status).toHaveCSS("appearance", "auto");
      for (const width of [320, 390, 746, 747, 1201, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await filters.evaluate(form => {
          const bounds = form.getBoundingClientRect();
          const outside = [...form.querySelectorAll("input, select")].filter(control => {
            const box = control.getBoundingClientRect();
            return box.left < bounds.left - .5 || box.right > bounds.right + .5;
          });
          const root = document.documentElement;
          return { outside: outside.map(control => control.getAttribute("name")), page: root.scrollWidth - root.clientWidth };
        });
        expect(overflow, `${width}px, status "${value}"`).toEqual({ outside: [], page: 0 });
      }
    }
    const rows = page.locator(".trade-panel tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(longStatus);
    await page.getByRole("button", { name: "필터 초기화" }).click();
    await expect(status).toHaveValue("");
    await expect(rows).toHaveCount(items.length);
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("trade filters fit on tablets and desktops when text grows and returns to normal", async ({ page }) => {
  const filters = await filledTradeFilters(page);
  const layouts = [[621, 3], [680, 3], [704, 3], [720, 3], [721, 3], [746, 3], [747, 2],
    [768, 2], [1024, 2], [1200, 2], [1201, 1], [1440, 1]];
  for (const [width, normalRows] of layouts) {
    await page.setViewportSize({ width, height: 900 });
    for (const size of [16, 24, 32, 16]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      await page.evaluate(() => document.fonts.ready);
      const context = `${width}px with ${size}px text`;
      await expectTradeFiltersToFit(filters, size * .875, context);
      if (size === 16) {
        const rows = await filters.locator("label").evaluateAll(nodes => new Set(nodes.map(node => node.getBoundingClientRect().top)).size);
        expect(rows, context).toBe(normalRows);
      }
    }
  }
});

for (const minimum of [18, 24]) {
  test(`trade filters fit at a browser minimum font size of ${minimum}px`, async ({ playwright, baseURL }) => {
    const browser = await playwright.chromium.launch({ args: [`--blink-settings=minimumFontSize=${minimum}`] });
    try {
      const page = await browser.newPage({ baseURL });
      const filters = await filledTradeFilters(page);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [768, 320, 375, 390, 414, 480, 620, 621, 720, 721, 746, 747, 900, 1024, 1200, 1201, 1366, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectTradeFiltersToFit(filters, minimum, `${width}px with minimum font size ${minimum}px`);
      }
    } finally {
      await browser.close();
    }
  });
}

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
