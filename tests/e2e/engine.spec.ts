import { rm, writeFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { mockResource, strategyScenario, strategyScenarioFile } from "../fixtures";

// Only this test server uses synthetic upstream responses; the app has no mock adapter.
test("public BFF reads the authenticated engine on the server and strips credentials", async ({ request }) => {
  const response = await request.get("/api/dashboard/status");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["www-authenticate"]).toBeUndefined();
  expect(await response.json()).toMatchObject({ source: "engine", data: { mode: "pause" } });
  expect(await response.text()).not.toContain("synthetic-e2e-engine-secret");
  for (const resource of ["live", "ready"]) {
    const health = await request.get(`/api/dashboard/${resource}`);
    expect(health.status()).toBe(200);
    expect(await health.json()).toMatchObject({ source: "engine", data: { ok: true } });
  }
  const orders = await request.get("/api/dashboard/orders");
  expect(orders.status()).toBe(200);
  expect((await orders.json()).data.items).toHaveLength(24);
});

test("public summary and portfolio retain actual upstream values without demo labels", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".strategy-reference")).toContainText("QQQ 종가 > 520.2 USD");
  await expect(page.locator(".strategy-reference")).toContainText("QQQ 종가 < 499.8 USD");
  await expect(page.locator(".strategy-reference")).toContainText("510 USD");
  const cards = page.locator(".summary-card");
  await expect(cards.locator(".card-label")).toHaveText(["총 평가자산", "평가손익", "실현손익", "총 매매손익"]);
  await expect(cards.nth(1).locator(".pnl-value")).toHaveText("-126.1 USD");
  await expect(cards.nth(1).locator(".pnl-value")).toHaveAttribute("data-direction", "loss");
  await expect(cards.nth(2).locator("strong")).toHaveText("미제공");
  await expect(cards.nth(3).locator("strong")).toHaveText("미제공");
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await expect(page.locator(".trade-panel .panel-heading .badge")).toHaveText("5건");
  const recentLinks = page.locator(".recent-orders").getByRole("link");
  await expect(recentLinks.first()).toHaveAccessibleName("TQQQ 매수 상세, 주문 생성 2026. 11. 13. 05:45:00 KST, 목록 1번째");
  await expect(recentLinks.last()).toHaveAccessibleName("TQQQ 매수 상세, 주문 생성 2026. 11. 09. 05:45:00 KST, 목록 5번째");
  await expect(page.locator(".summary-grid")).toContainText("8,023.76");
  await expect(page.locator(".demo-banner")).toHaveCount(0);
  await page.screenshot({ path: "test-results/strategy-reference-engine.png", fullPage: true });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator(".reference-buy strong")).toHaveText("520.2 USD");
      await expect(page.locator(".reference-sell strong")).toHaveText("499.8 USD");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.locator(".strategy-reference").screenshot({ path: `test-results/reference-${width}-${colorScheme}.png` });
    }
  }
  await page.goto("/portfolio");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("보유 현황");
  await expect(cards.nth(1).locator(".pnl-value")).toHaveText("-126.1 USD");
  await expect(cards.nth(2).locator("strong")).toHaveText("미제공");
  await expect(cards.nth(3).locator("strong")).toHaveText("미제공");
  await expect(page.locator(".summary-grid")).not.toContainText("KRW");
  await expect(page.locator(".data-error")).toHaveCount(0);
  const holding = page.getByRole("row").filter({ has: page.getByText("SPYM", { exact: true }) });
  await expect(holding).toContainText("마지막 입고 확인");
  await expect(holding).toContainText("+37.53 USD");
  await expect(holding.getByRole("cell").nth(2)).toContainText("78.123456 USD");
  await expect(holding.getByRole("cell").nth(1).locator("time")).toHaveAttribute("datetime", "2026-11-10T17:30:00Z");
  await expect(holding.getByRole("cell").nth(1).locator("time")).toContainText("02:30:00 KST");
  await expect(page.getByRole("cell", { name: /현재 사이클 기준 단가/ })).toContainText("54.23 USD");
  await expect(page.getByRole("heading", { name: "SPYM 적립 예산" })).toBeVisible();
  await expect(page.getByText("SPYM 출금 대기 자금").locator("..")).toContainText("제공되지 않음");
  await expect(page.getByRole("heading", { name: "연도별 실현손익" })).toBeVisible();
  await expect(page.getByRole("row").filter({ has: page.getByRole("cell", { name: "2026", exact: true }) })).toContainText("+324,500.125 KRW");
  await page.goto("/strategy");
  await expect(page.getByText("전략 명세 1.5", { exact: true })).toBeVisible();
  await expect(page.locator(".engine-strip")).toHaveCount(0);
  await expect(page.locator(".strategy-panel .strip-version b")).toHaveText("v1.3");
  await expect(page.locator(".profit-steps > div").filter({ hasText: "+25%" })).toContainText("부분 체결");
  await expect(page.locator(".strategy-panel .strip-version")).toContainText("적용 전략");
  await expect(page.locator(".strategy-panel")).toContainText("기존 주문의 접수·체결 여부 확인 중");
  await expect(page.locator(".strategy-panel dt").filter({ hasText: "현재 사이클 기준 단가" }).locator("..")).toContainText("54.23 USD");
  const evidence = page.locator(".strategy-guide .panel").last();
  await expect(evidence).toContainText("530.12 USD");
  await expect(evidence).toContainText("520.2 USD");
  await expect(evidence).toContainText("499.8 USD");
  await page.screenshot({ path: "test-results/strategy-engine-mobile-dark.png", fullPage: true });
});

test("the cycle retains 1.4 until the ledger switches to 1.5, independently of the guide", async ({ page, request }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  const versions = page.locator(".strip-version");
  const steps = page.locator(".profit-steps > div");
  try {
    await writeFile(strategyScenarioFile, JSON.stringify(strategyScenario("1.5", "1.4", true)));
    const portfolio = await request.get("/api/dashboard/portfolio");
    expect(portfolio.ok()).toBe(true);
    expect(await portfolio.text()).not.toContain("synthetic-cycle-");
    for (const path of ["/", "/portfolio", "/strategy"]) {
      await page.goto(path);
      await expect(versions.locator("b")).toHaveText(["v1.4", "v1.5"]);
      await expect(versions).toContainText("전략 전환 대기");
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 980 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect(await versions.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
        if (path === "/strategy") await page.locator(".strategy-panel").screenshot({ path: `test-results/strategy-transition-${width}.png` });
      }
    }
    await expect(steps.first()).toContainText("완료");
    await expect(steps.first()).toContainText("잔량의 10%");
    await expect(steps.nth(2)).toContainText("잔량의 10%");
    await writeFile(strategyScenarioFile, JSON.stringify(strategyScenario("1.5", "1.5", true)));
    await page.getByRole("button", { name: /새로고침/ }).click();
    await expect(versions.locator("b")).toHaveText(["v1.5"]);
    await expect(versions).not.toContainText("전략 전환 대기");
    await expect(steps.first()).toContainText("잔량의 5%");
    await expect(steps.nth(2)).toContainText("잔량의 20%");
    await writeFile(strategyScenarioFile, JSON.stringify({ ...strategyScenario("1.5", "1.5", true), "strategy-versions": { items: [{}] } }));
    await page.reload();
    await expect(steps).toHaveCount(0);
    await expect(page.locator(".strategy-panel")).toContainText("적용 전략의 분할 익절 설정을 확인할 수 없습니다");
    await page.goto("/trades/demo-order-2");
    await expect(page.getByText("전략 버전", { exact: true }).locator("..").locator("dd")).toHaveText("1.3");
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("USD deposits are shown once and never create a trend signal or change cycle progress", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  try {
    for (const holding of [false, true]) {
      const scenario = strategyScenario("1.5", "1.5", holding);
      const { assessment } = scenario.status;
      const { cycle } = scenario.portfolio.portfolio;
      const deposit = {
        ...scenario,
        status: { ...scenario.status, sgov_parking_enabled: !holding, assessment: { ...assessment,
          status: "evaluated", requirements: [], trend_reference: { ...assessment.trend_reference, close: "510" },
          funding: { mode: "CASH", deposit_cash: "70", parking_cash: "70", trading_cash: "80", parking_wait_cash: "10" } } },
        portfolio: { ...scenario.portfolio, portfolio: { ...scenario.portfolio.portfolio,
          tqqq: holding ? 97 : 0, trading_cash: "150.25", deposit_cash: holding ? "50.25" : "0", parking_ready_cash: "75",
          sma_exit_cash: "0", withdrawal_cash: "40", cycle: cycle && { ...cycle, entry_price: "101.125",
            initial_quantity: 104, remaining: 97, unavailable: ["0.250"], stage_fills: { "0.10": 5, "0.50": 2 } } } },
        orders: { items: [] },
      };
      await writeFile(strategyScenarioFile, JSON.stringify(deposit));
      await page.goto("/");
      await expect(page.locator(".reference-context")).toContainText(holding ? "50.25 USD" : "0 USD");
      await expect(page.locator(".reference-context")).toContainText("신규 추세 신호 없음");
      await expect(page.locator(".trade-panel")).toHaveCount(0);
      await expect(page.locator(".summary-card").first().locator("strong")).toHaveText("8,023.76 USD");
      await page.goto("/strategy");
      await expect(page.locator(".strategy-guide")).toContainText("새 매수 신호 없이도");
      await expect(page.locator(".strategy-guide")).toContainText("매도선보다 낮아지면 추가 매수를 멈춥니다");
      if (holding) {
        await expect(page.locator(".strategy-panel")).toContainText("101.125 USD");
        await expect(page.locator(".profit-steps > div").first()).toContainText("완료");
        await expect(page.locator(".profit-steps > div").nth(1)).toContainText("실행 불가");
        await expect(page.locator(".profit-steps > div").nth(2)).toContainText("부분 체결");
      }
      await page.goto("/portfolio");
      const trading = page.getByText("TQQQ 매매용 현금", { exact: true }).locator("..");
      await expect(trading.locator("dd").first()).toHaveText("150.25 USD");
      await expect(trading).toContainText(holding ? "이 중 추가 입금 잔액 50.25 USD" : "이 중 추가 입금 잔액 0 USD");
      await expect(page.locator(".portfolio-panel")).not.toContainText(/SGOV 파킹 대상 금액|SGOV 파킹 대기 금액|SMA 매도 후 전환 대상 금액/);
      await expect(page.getByText("SPYM 출금 대기 자금").locator("..")).toContainText("40 USD");
      const width = holding ? 320 : 1440;
      await page.setViewportSize({ width, height: 980 });
      const cash = page.locator(".portfolio-panel .health-list");
      expect(await cash.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await cash.screenshot({ path: `test-results/deposit-cash-${width}.png` });
      if (!holding) {
        await writeFile(strategyScenarioFile, JSON.stringify({ ...deposit, portfolio: scenario.portfolio }));
        await page.goto("/");
        await expect(page.locator(".reference-context")).toContainText("추가 입금 잔액 (마지막 평가) 70 USD");
      }
    }
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("calendar validity, automatic publication and S3 application stay independent on Status", async ({ page }) => {
  const region = page.getByRole("region", { name: "거래 캘린더" });
  const badge = region.locator(".status-badge");
  const current = {
    status: "ready", source: "s3", as_of_day: "2026-12-31", valid_from: "2026-01-01", valid_until: "2028-12-31",
    trading_days: 753, days_remaining: 731, next_trading_day: "2027-01-04",
    read_status: "unchanged", last_read_at: "2026-12-31T15:00:00+00:00", last_applied_at: "2026-12-29T15:00:00Z",
    auto_update_enabled: true, update_status: "failed", last_update_at: "2026-12-31T14:55:00Z",
    last_update_success_at: "2026-12-30T14:55:00+00:00",
  };
  async function show(fields: object, state: string, tone: string) {
    await writeFile(strategyScenarioFile, JSON.stringify({ status: { mode: "start", orders_enabled: true,
      reason: "operator_start", live_trading_enabled: true, trading_calendar: { ...current, ...fields } } }));
    await page.goto("/status");
    await expect(badge).toHaveText(state);
    await expect(badge).toHaveAttribute("data-tone", tone);
    await expect(page.locator(".engine-strip > .status-badge")).toHaveText("START");
    await expect(page.locator(".strip-orders .status-badge")).toHaveText("활성");
    await expect(page.locator(".data-error")).toHaveCount(0);
  }
  try {
    await show({}, "정상", "healthy");
    for (const value of ["미국 동부 기준 2026-12-31", "2026-01-01 ~ 2028-12-31", "731일", "2027-01-04",
      "753일", "변경 없음", "마지막 적용 2026. 12. 30. 00:00:00 KST", "마지막 성공 2026. 12. 30. 23:55:00 KST"]) {
      await expect(region).toContainText(value);
    }
    await expect(region.locator(".health-error")).toHaveText("갱신 실패");
    await page.setViewportSize({ width: 1440, height: 920 });
    await region.screenshot({ path: "test-results/calendar-1440.png" });
    await show({ status: "expiring", days_remaining: 7, valid_until: "2027-01-07", source: "embedded",
      update_status: "published", last_applied_at: null, read_status: "incomplete" }, "만료 임박", "paused");
    await expect(region.locator(".calendar-warning")).toContainText("7일");
    await expect(region).toContainText("내장 일정");
    await expect(region).toContainText("갱신 완료 (S3 게시)");
    await expect(region.locator(".health-error")).toHaveText("거래일 누락 또는 휴장일 불일치");
    await expect(region).toContainText("마지막 적용 확인 불가");
    await expect(region).not.toContainText("적용 완료");
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 920 });
      await page.emulateMedia({ colorScheme: width === 390 || width === 1440 ? "dark" : "light" });
      expect(await region.evaluate(element => [element, ...element.querySelectorAll("dd, dt, span")].every(
        node => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().right <= window.innerWidth))).toBe(true);
      expect(await region.locator(".calendar-source span").last().evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set(Array.from(range.getClientRects(), rect => rect.top)).size;
      })).toBe(1);
      await region.screenshot({ path: `test-results/calendar-warning-${width}.png` });
    }
    await show({ status: "expired", valid_until: "2026-12-29", days_remaining: -2, next_trading_day: null,
      update_status: "disabled", auto_update_enabled: false, read_status: "read_failed" }, "만료", "error");
    await expect(region).toContainText("남은 일수 -2일");
    await expect(region).toContainText("거래 캘린더가 만료됐습니다.");
    await expect(region).toContainText("비활성화");
    await expect(region).toContainText("조회 실패");
    await show({ status: "no_next_day", valid_until: current.as_of_day, days_remaining: 0, next_trading_day: null,
      update_status: "unchanged", read_status: "invalid" }, "다음 거래일 없음", "error");
    await expect(region).toContainText("남은 일수 0일");
    await expect(region).toContainText("다음 거래일을 확인할 수 없습니다.");
    await expect(region).toContainText("일정 검증 실패");
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("extended hours support, close checks, previous errors and order readiness stay independent", async ({ page }) => {
  const failure = { stage: "tqqq_regular_close", code: "daily_close_mismatch" };
  const decision = { status: "error", blocked_by: [], last_error_details: failure };
  try {
    for (const [verified, text] of [[true, "검증 완료"], [false, "미검증"], [null, "확인 불가"], [undefined, "확인 불가"]] as const) {
      const modules = { decision: verified ? decision : { ...decision, status: "ready" } };
      await writeFile(strategyScenarioFile, JSON.stringify({ status: { mode: "start", extended_hours_verified: verified,
        live_trading_enabled: true, orders_enabled: false, modules, reason: "module_degraded", last_worker_error_details: failure,
        assessment: { session: "AFTER_MARKET", modules, execution_wait_reason: verified ? "dependency_unavailable"
          : verified === false ? "extended_hours_support_unverified" : null } } }));
      await page.goto("/status");
      const health = page.locator(".health-list");
      await expect(page.locator(".engine-strip > .status-badge")).toHaveText("START");
      await expect(page.locator(".strip-orders .status-badge")).toHaveText("비활성");
      await expect(page.getByText("시간외 주문 지원", { exact: true }).locator("..").locator(".status-badge")).toHaveText(text);
      await expect(health).toContainText("애프터마켓");
      await expect(health).toContainText("일봉 조회 간 종가 불일치");
      if (verified) {
        await expect(health).toContainText("종가 확인 중 · 신규 주문 보류");
        await page.setViewportSize({ width: 320, height: 900 });
        expect(await health.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        await health.screenshot({ path: "test-results/deposit-status-320.png" });
      } else {
        await expect(health).not.toContainText("종가 확인 중 · 신규 주문 보류");
        if (verified === false) await expect(health).toContainText("시간외 주문 지원 확인 필요");
      }
    }
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("additional orders retain their reason, session and Friday ET date across the KST boundary", async ({ page }) => {
  await page.route("https://s3.tradingview.com/**", route => route.abort());
  const order = { symbol: "TQQQ", side: "BUY", quantity: 7, filled_quantity: 2, reason: "TQQQ_ADD", status: "PARTIALLY_FILLED",
    order_type: "LIMIT", limit_price: "71.25", session: "AFTER_MARKET", created_at: "2026-12-18T23:30:00Z", strategy_version: "1.5" };
  const { items: [cancelledSell] } = mockResource("orders", 1, 3) as { items: object[] };
  async function checkOrderSides() {
    const sides = page.locator(".trade-panel tbody .side");
    await expect(sides).toHaveText(["확인 불가", "매수", "확인 불가", "매수", "매도"]);
    await expect(page.locator(".trade-panel .side-buy")).toHaveText(["매수", "매수"]);
    await expect(page.locator(".trade-panel .side-sell")).toHaveText(["매도"]);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const neutral = await page.locator(".trade-panel table").evaluate(table => getComputedStyle(table).color);
      const colors = await sides.evaluateAll(cells => cells.map(cell => getComputedStyle(cell).color));
      const [, buy, , , sell] = colors;
      expect(new Set([buy, sell, neutral]).size).toBe(3);
      expect(colors).toEqual([neutral, buy, neutral, buy, sell]);
    }
    await page.emulateMedia({ colorScheme: null });
  }
  try {
    await writeFile(strategyScenarioFile, JSON.stringify({ orders: { items: [
      { ...order, id: "add" },
      { ...order, id: "first", reason: "SMA_BUY", session: "PRE_MARKET", status: "CANCEL_PENDING", created_at: "2026-12-18T13:00:00Z" },
      { ...order, id: "manual", side: "buy", reason: "EXTERNAL_BUY", session: "REGULAR", status: "FILLED", filled_quantity: 7, created_at: "2026-12-18T15:00:00Z" },
      { ...order, id: "unknown", side: "SeLl", reason: "SMA_SELL", status: "UNKNOWN", filled_quantity: 0 },
      cancelledSell,
    ] } }));
    await page.goto("/");
    await expect(page.locator(".trade-panel")).toContainText("TQQQ 추가 매수");
    await test.step("Recent orders keep nonstandard sides neutral", checkOrderSides);
    await page.goto("/trades");
    await test.step("Trade history keeps nonstandard sides neutral", checkOrderSides);
    const rows = page.locator(".trade-panel tbody tr");
    await expect(rows.filter({ hasText: "외부 매수" })).toContainText("정규장");
    await expect(rows.filter({ hasText: "프리마켓" })).toContainText("취소 요청 중");
    await expect(page.getByRole("combobox", { name: "주문 사유" })).toHaveCount(0);
    await page.getByRole("combobox", { name: "상태", exact: true }).selectOption("PARTIALLY_FILLED");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("TQQQ 추가 매수");
    for (const text of ["2026. 12. 19.", "애프터마켓", "부분 체결", "7 / 2주"]) await expect(rows).toContainText(text);
    await expect(rows.getByRole("link")).toHaveAccessibleName("상세 ↗ TQQQ 매수, 주문 생성 2026. 12. 19. 08:30:00 KST, 목록 1번째");
    await page.getByRole("combobox", { name: "시간 기준" }).selectOption("America/New_York");
    await expect(rows).toContainText("2026. 12. 18.");
    await expect(rows.getByRole("link")).toHaveAccessibleName("상세 ↗ TQQQ 매수, 주문 생성 2026. 12. 18. 18:30:00 ET, 목록 1번째");
    await page.setViewportSize({ width: 320, height: 880 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await rows.getByRole("link").click();
    await expect(page.locator(".health-list")).toContainText("TQQQ 추가 매수 / 애프터마켓");
    await expect(page.locator(".health-list")).toContainText("2026. 12. 18. 18:30:00");
    await page.goto("/trades/first");
    await expect(page.locator(".notice").first()).toContainText("취소가 확정되기 전");
    await page.goto("/trades/unknown");
    const heading = page.locator(".order-section h2");
    await expect(heading).toHaveText("TQQQ / 확인 불가");
    await expect(heading.locator("span")).toHaveCSS("color", await heading.evaluate(node => getComputedStyle(node).color));
    await expect(page.locator(".notice").first()).toContainText("같은 주문을 다시 보내지 않습니다");
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("Status distinguishes read API readiness from trading module readiness", async ({ page }) => {
  // Check both strips on the same navigation to stay within the engine read limit.
  async function checkStatusStrip(path: "/" | "/status") {
    const original = page.viewportSize()!;
    await expect(page).toHaveURL(path);
    const strip = page.locator(".engine-strip");
    await expect(strip).not.toContainText("SGOV");
    await expect(strip.locator(".status-badge")).toHaveText(["PAUSE", "비활성"]);
    await expect(strip.locator(".strip-version b")).toHaveText("v1.3");
    await expect(strip.locator(".strip-time")).toContainText("엔진 상태 조회");
    await expect(strip.getByRole("link")).toHaveAttribute("href", path === "/" ? "/status" : "/engine");
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 980 });
      const gap = await strip.evaluate(element => {
        const content = document.querySelector(".summary-grid, .health-panel")!;
        return content.getBoundingClientRect().top - element.getBoundingClientRect().bottom;
      });
      expect(gap).toBe(20);
    }
    await page.setViewportSize(original);
  }

  await page.route("https://s3.tradingview.com/**", (route) => route.abort());
  await page.goto("/");
  await test.step("Dashboard status fields and space below the strip", () => checkStatusStrip("/"));
  const reference = page.locator(".strategy-reference");
  await expect(reference).toContainText("기존 주문의 접수·체결 여부 확인 중");
  await expect(reference).toContainText("이 평가의 기준선은 참고용입니다.");
  await page.getByRole("link", { name: "엔진 상태 상세 ↗" }).click();
  await test.step("Status shares the Dashboard fields and space below the strip", () => checkStatusStrip("/status"));
  await expect(page.locator(".engine-strip > .status-badge")).toHaveText("PAUSE");
  const calendar = page.getByRole("region", { name: "거래 캘린더" });
  await expect(calendar.locator(".status-badge")).toHaveText("확인 불가");
  await expect(calendar.locator(".status-badge")).toHaveAttribute("data-tone", "neutral");
  await expect(calendar.locator("dd")).toHaveCount(0);
  await expect(page.locator(".engine-strip")).not.toContainText("SGOV");
  const parking = page.getByText("SGOV 파킹 설정", { exact: true }).locator("..").locator(".status-badge");
  await expect(parking).toHaveText("확인 불가");
  await expect(parking).toHaveAttribute("data-tone", "neutral");
  await expect(page.locator(".engine-strip > .status-badge")).toHaveAttribute("data-tone", "paused");
  await expect(page.getByRole("heading", { name: "모듈별 현재 상태" })).toBeVisible();
  const observation = page.locator(".health-list > div").filter({ has: page.getByText("마지막 관찰에서 확인할 항목", { exact: true }) });
  await expect(observation).toContainText("기존 주문의 접수·체결 여부 확인 중");
  const health = page.locator(".health-list > div").filter({ has: page.locator("dt", { hasText: "읽기 API 준비" }) });
  await expect(health).toContainText("정상");
  const readApi = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "읽기 API", exact: true }) });
  await expect(readApi).toContainText("정상");
  const orders = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "신규 주문", exact: true }) });
  await expect(orders).toContainText("차단");
  await expect(page.getByText("pause에서는 신규 주문을 내지 않고 계좌와 시세를 확인합니다.", { exact: true })).toBeVisible();
  await expect(page.locator(".data-error")).toHaveCount(0);
  const normal = health.locator(".status-badge"), inactive = page.locator(".strip-orders .status-badge");
  await expect(normal).toHaveAttribute("data-tone", "healthy");
  await expect(inactive).toHaveAttribute("data-tone", "paused");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      expect(await normal.evaluate((node) => getComputedStyle(node).color)).not.toBe(await inactive.evaluate((node) => getComputedStyle(node).color));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `test-results/engine-status-${width}-${colorScheme}.png`, fullPage: true });
    }
  }
});

test("the selected order status stays visible when refresh removes the last matching order", async ({ page }) => {
  await page.clock.install();
  const { items } = mockResource("orders", 4) as { items: { status: string }[] };
  const remaining = items.filter(order => order.status !== "PARTIALLY_FILLED");
  const setOrders = (orders: typeof items) => writeFile(strategyScenarioFile, JSON.stringify({ orders: { items: orders } }));
  const status = page.getByRole("combobox", { name: "상태", exact: true });
  const rows = page.locator(".trade-panel tbody tr");
  const refresh = page.getByRole("button", { name: /새로고침/ });
  try {
    await setOrders(items);
    await page.goto("/trades");
    await status.selectOption("PARTIALLY_FILLED");
    await expect(rows).toHaveCount(1);
    await setOrders(remaining);
    await refresh.click();
    await expect(rows).toHaveCount(0);
    await expect(page.getByText("조건에 맞는 거래가 없습니다")).toBeVisible();
    await expect(status).toHaveValue("PARTIALLY_FILLED");
    await expect(status.locator("option:checked")).toHaveText("부분 체결");

    await page.getByRole("checkbox", { name: "60초 자동 갱신" }).check();
    await setOrders(items);
    await page.clock.fastForward(60000);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("부분 체결");
    await expect(status.locator('option[value="PARTIALLY_FILLED"]')).toHaveCount(1);
    await setOrders(remaining);
    await page.clock.fastForward(60000);
    await expect(rows).toHaveCount(0);
    await expect(status).toHaveValue("PARTIALLY_FILLED");
    await page.getByRole("button", { name: "필터 초기화" }).click();
    await expect(status.locator("option:checked")).toHaveText("전체 상태");
    await expect(status.locator('option[value="PARTIALLY_FILLED"]')).toHaveCount(0);
    await expect(rows).toHaveCount(remaining.length);
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
});

test("public trade filters, pagination and individual fills still work", async ({ page }) => {
  await page.goto("/trades");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.locator(".pagination")).toContainText("2페이지");
  await page.getByRole("combobox", { name: "종목", exact: true }).selectOption("TQQQ");
  await page.getByRole("combobox", { name: "매매", exact: true }).selectOption("SELL");
  await page.getByRole("combobox", { name: "상태", exact: true }).selectOption("PARTIALLY_FILLED");
  await page.getByRole("combobox", { name: "정렬", exact: true }).selectOption("asc");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  const first = page.locator("tbody tr").first().getByRole("link", { name: "상세 ↗ TQQQ 매도, 주문 생성 2026. 10. 29. 05:45:00 KST, 목록 1번째", exact: true });
  await expect(first).toHaveText("상세 ↗");
  await first.click();
  await expect(page.getByRole("heading", { name: "확인된 개별 체결" })).toBeVisible();
  await expect(page.getByText("주문 전송 시도", { exact: true })).toBeVisible();
  await expect(page.getByText("개별 체결", { exact: true })).toBeVisible();
});

test("external order detail resolves encoded IDs from links and direct navigation", async ({ page }) => {
  const id = "external:00000000-0000-5000-8000-000000000001:order";
  const path = `/trades/${encodeURIComponent(id)}`;
  await page.goto("/trades");
  const link = page.locator("tbody tr").first().getByRole("link", { name: "상세 ↗ TQQQ 매수, 주문 생성 2026. 11. 13. 05:45:00 KST, 목록 1번째", exact: true });
  await expect(link).toHaveText("상세 ↗");
  await expect(link).toHaveAttribute("href", path);
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("거래 상세");
  await expect(page.getByText(id, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "확인된 개별 체결" })).toBeVisible();
  await expect(page.getByText("개별 체결", { exact: true })).toBeVisible();
  for (const url of [path, `/trades/${id}`, `/dashboard${path}`]) {
    await page.goto(url);
    await expect(page).toHaveTitle("거래 상세 — 200TQQQ");
    // The ID alone does not determine the origin of a trade.
    await expect(page.locator(".signal-section h2")).toHaveText("전략 신호");
    await expect(page.getByText(id, { exact: true })).toBeVisible();
  }
});

test("rejected orders show review only when the linked signal confirms it", async ({ page }) => {
  const { items } = mockResource("orders") as { items: { id: string }[] };
  const { items: signals } = mockResource("signals") as { items: { id: string }[] };
  const strategy = { symbol: "TQQQ", reason: "TAKE_PROFIT" };
  try {
    await writeFile(strategyScenarioFile, JSON.stringify({
      orders: { items: items.map(order => ["demo-order-6", "demo-order-18"].includes(order.id) ? { ...order, ...strategy } : order) },
      signals: { items: signals.map(signal => signal.id === "demo-signal-18" ? { ...signal, ...strategy } : signal) },
    }));
    await page.goto("/trades/demo-order-6");
    await expect(page.locator(".signal-section h2")).toHaveText("전략 신호");
  } finally {
    await rm(strategyScenarioFile, { force: true });
  }
  await expect(page.locator(".panel-heading .state-rejected")).toHaveText("주문 거절");
  await expect(page.getByText("상위 주문", { exact: true }).locator("..")).toContainText("demo-order-18");
  await expect(page.getByText("연결 신호", { exact: true }).locator("..")).toContainText("demo-signal-18");
  const signalState = page.getByText("신호 상태", { exact: true }).locator("..");
  await expect(signalState).toContainText("검토 필요");
  const original = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(page.locator(".order-section")).toContainText("주문 거절");
  await expect(page.locator(".signal-section")).toContainText("검토 필요");
  await expect(page.locator(".signal-section")).not.toContainText("주문 거절");
  await page.setViewportSize(original);
  await expect(page.getByText(/엔진이 주문 재전송을 보류/)).toBeVisible();

  await page.goto("/trades/demo-order-13");
  await expect(page.locator(".panel-heading .state-rejected")).toHaveText("주문 거절");
  await expect(signalState).toContainText("확인되지 않음");
  await expect(page.getByText(/엔진이 주문 재전송을 보류/)).toHaveCount(0);
});

test("empty trade filters remain explicit", async ({ page }) => {
  await page.goto("/trades"); await page.getByLabel("시작일", { exact: true }).fill("2099-01-01");
  await expect(page.getByText("조건에 맞는 거래가 없습니다")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 844 });
  const reset = page.getByRole("button", { name: "필터 초기화" });
  await reset.click();
  await expect(reset).toBeDisabled();
  await page.getByLabel("시간 기준").selectOption("America/New_York");
  await page.getByLabel("시작일").fill("2099-01-01");
  await expect(page.getByText("조건에 맞는 거래가 없습니다")).toBeVisible();
  await reset.click();
  await expect(page.getByLabel("시작일")).toHaveValue("");
  await expect(page.getByLabel("시간 기준")).toHaveValue("Asia/Seoul");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await expect(reset).toBeDisabled();
});
