import test from "node:test";
import assert from "node:assert/strict";
import { resourceSchemas, type Overview } from "../src/lib/contracts.ts";
import { matchedHoldings, unrealizedPnl, verifiedRealizedPnl } from "../src/lib/holdings.ts";
import { appliedSnapshot, strategyIdentity, strategyReference, trendSignalLabel } from "../src/lib/strategy-reference.ts";
import { profitExample, profitSteps } from "../src/lib/profit-steps.ts";
import { assessmentWait } from "../src/lib/execution-wait.ts";
import { mockResource, strategyScenario } from "./fixtures.ts";

function overview(): Overview {
  const result = <T>(data: T) => ({ data, source: "engine" as const, error: null, fetchedAt: "2026-11-12T20:45:00Z" });
  return { status: result(resourceSchemas.status.parse(mockResource("status"))),
    portfolio: result(resourceSchemas.portfolio.parse(mockResource("portfolio"))),
    versions: result(resourceSchemas["strategy-versions"].parse(mockResource("strategy-versions"))),
    annual: result(resourceSchemas["annual-pnl"].parse(mockResource("annual-pnl"))),
    live: result({ ok: true }), ready: result({ ok: true }) };
}

function scenario(...args: Parameters<typeof strategyScenario>) {
  const raw = strategyScenario(...args);
  const data = overview();
  data.status.data = resourceSchemas.status.parse(raw.status);
  data.portfolio.data = resourceSchemas.portfolio.parse(raw.portfolio);
  data.versions.data = resourceSchemas["strategy-versions"].parse(raw["strategy-versions"]);
  return data;
}

test("a USD deposit never overrides an engine exit or turns a missing session into a trade", () => {
  const data = scenario("1.5", "1.5", true);
  const status = data.status.data!;
  const assessment = status.assessment!;
  const reference = assessment.trend_reference!;
  const updated = resourceSchemas.status.parse({ ...status, assessment: { ...assessment,
    session: "unknown-session", funding: { deposit_cash: "150", trading_cash: "400" },
    trend_reference: { ...reference, close: "490" },
    trend: { reason: "SMA_SELL", symbol: "TQQQ", signal_symbol: "QQQ", side: "SELL",
      strategy_version: "1.5", source_day: reference.source_day, signal_price: "490" },
    execution_wait_reason: "cancellation_pending" } });
  assert.equal(updated.assessment?.session, undefined);
  assert.equal(updated.assessment?.funding?.deposit_cash, "150");
  assert.equal(trendSignalLabel(updated.assessment), "SMA 전량 매도");
  assert.equal(assessmentWait(updated.assessment)?.detail, "기존 주문의 취소 결과 확인 중");
});

test("the loaded settings can change before the cycle and ledger switch versions", () => {
  for (const [loaded, ledger] of [["1.4", "1.4"], ["1.5", "1.4"], ["1.5", "1.5"]] as const) {
    for (const holding of [true, false]) {
      const data = scenario(loaded, ledger, holding);
      const identity = strategyIdentity(data);
      assert.equal(identity.applied, ledger);
      assert.equal(identity.loaded, loaded);
      assert.equal(identity.transition, loaded !== ledger);
      const steps = profitSteps(appliedSnapshot(data)!, identity.cycle);
      assert.deepEqual(steps.map(step => step.fraction), ledger === "1.5"
        ? ["0.05", "0.10", "0.20", "0.50", "0.50"] : ["0.10", "0.10", "0.10", "0.50", "0.50"]);
      assert.equal(steps[0].state, holding ? "완료" : null);
      assert.equal(JSON.stringify(data.portfolio).includes("config_hash"), false);
    }
  }
});

test("an older cycle only uses its pinned snapshot when the ledger has advanced", () => {
  const data = scenario("1.5", "1.4", true);
  data.portfolio.data!.strategy_version = "1.5";
  data.versions.data!.items[0].deactivated_at = "2026-12-17T15:00:00Z";
  data.versions.data!.items.unshift(scenario("1.5", "1.5", false).versions.data!.items[0]);
  assert.equal(strategyIdentity(data).applied, "1.4");
  assert.equal(appliedSnapshot(data)?.version, "1.4");
  data.portfolio.data!.portfolio!.cycle = null;
  assert.equal(appliedSnapshot(data)?.version, "1.5");
});

test("missing, inconsistent or ambiguous settings never default to the guide or status version", () => {
  const data = scenario("1.5", "1.4", true);
  const item = data.versions.data!.items[0];
  for (const change of [{ deactivated_at: undefined }, { deactivated_at: "2026-12-17T15:00:00Z" },
    { config_hash: "different" }, { config_snapshot: null }, { config_snapshot: { ...item.config_snapshot!, version: "1.5" } }]) {
    data.versions.data!.items = [{ ...item, ...change }];
    assert.equal(appliedSnapshot(data), null);
  }
  data.versions.data!.items = [item, item];
  assert.equal(appliedSnapshot(data), null);
  data.versions.data!.items = [item];
  data.versions.error = "unavailable";
  assert.equal(appliedSnapshot(data), null);
  data.versions.error = null;
  data.portfolio.error = "unavailable";
  assert.equal(strategyIdentity(data).loaded, "1.5");
  assert.equal(strategyIdentity(data).applied, null);
  assert.equal(appliedSnapshot(data), null);
  data.portfolio.error = null;
  data.portfolio.data!.initialized = false;
  assert.equal(strategyIdentity(data).applied, null);
});

test("profit stages compare decimal keys and use reported fills without resizing a partial order", () => {
  const data = scenario("1.5", "1.5", true);
  const cycle = strategyIdentity(data).cycle!;
  const snapshot = appliedSnapshot(data)!;
  Object.assign(cycle, { remaining: 1, unavailable: ["0.50"], stage_fills: { "0.100": 5, "0.250": 1, "3.00": 2, "3.25": 1 } });
  const steps = profitSteps(snapshot, cycle);
  assert.deepEqual(steps.map(step => step.state), ["완료", "부분 체결", "실행 불가", "대기", "대기", "부분 체결"]);
  assert.deepEqual(steps.at(-1), { threshold: "3", fraction: "0.50", state: "부분 체결" });
  assert.deepEqual(profitSteps({ ...snapshot, take_profit_enabled: false }, cycle), []);
  cycle.completed.push("1E+1");
  const custom = profitSteps({ ...snapshot, repeat_every: "2", repeat_fraction: "0.25" }, cycle);
  assert.equal(custom.length, 6);
  assert.deepEqual(custom.at(-1), { threshold: "10", fraction: "0.25", state: "완료" });
});

test("the 1.5 guide floors each sale on the remaining shares, including zero-share stages", () => {
  const quantities = (initial: number) => profitExample(initial).map(({ sold, remaining }) => [sold, remaining]);
  assert.deepEqual(quantities(100), [[5, 95], [9, 86], [17, 69], [34, 35], [17, 18], [9, 9], [4, 5]]);
  assert.deepEqual(quantities(8), [[0, 8], [0, 8], [1, 7], [3, 4], [2, 2], [1, 1], [0, 1]]);
});

test("a reported hold is distinct from a setup requirement or an ordinary observation", () => {
  const status = overview().status.data!;
  function read(assessment: object) {
    return resourceSchemas.status.parse({ ...status, assessment }).assessment;
  }
  const held = read({ status: "ORDER_UNRESOLVED", execution_wait_reason: "order_unresolved", signals_persisted: false });
  assert.equal(held?.execution_wait_reason, "order_unresolved");
  assert.deepEqual(assessmentWait(held), { title: "마지막 평가의 주문 보류 사유", detail: "기존 주문의 접수·체결 여부 확인 중" });
  assert.equal(assessmentWait(read({ status: "setup_required", requirements: ["spym_increase_unverified"] }))?.detail, "SPYM 보유 수량 증가분 확인 필요");
  assert.equal(assessmentWait(read({ status: "evaluated", signals_persisted: false })), null);
  const unknown = read({ execution_wait_reason: "future or private diagnostic" });
  assert.equal(unknown?.execution_wait_reason, undefined);
  assert.equal(assessmentWait(unknown), null);
  assert.equal(assessmentWait(null), null);
});

test("next thresholds use one confirmed engine snapshot and retain decimal strings", () => {
  const data = overview();
  const reference = strategyReference(data);
  assert.equal(reference.source, "reference");
  assert.equal(reference.sma, "510.0000000000");
  assert.equal(reference.buy, "520.2000000000");
  assert.equal(reference.sell, "499.8000000000");
  data.status.data!.assessment!.trend_buffer!.buy = "0.99";
  assert.equal(strategyReference(data).buy, "520.2000000000");
});

test("unconfirmed, incomplete and different-period snapshots are never shown as SMA200", () => {
  for (const change of [{ close_confirmed: false }, { close_count: 199 }, { sma_period: 50 },
    { source_day: null }, { sma_value: null }, { sma_value: "0" }, { close: "-1" }, { status: "unavailable" as const }]) {
    const data = overview(); Object.assign(data.status.data!.assessment!.trend_reference!, change);
    assert.equal(strategyReference(data).source, "missing");
    assert.equal(strategyReference(data).buy, null);
  }
  const data = overview(); data.status.error = "unavailable";
  assert.equal(strategyReference(data).source, "missing");
});

test("old engine responses show missing prices without synthesizing SMA from buffers", () => {
  const data = overview(); delete data.status.data!.assessment!.trend_reference;
  assert.equal(strategyReference(data).source, "missing");
  assert.equal(strategyReference(data).sma, null);
  assert.equal(strategyReference(data).buyBuffer, "0.02");
});

test("legacy signal evidence uses its own buffers and requires the matching SMA200 version", () => {
  const data = overview(); const assessment = data.status.data!.assessment!;
  delete assessment.trend_reference;
  assessment.trend = { symbol: "TQQQ", side: "BUY", reason: "SMA_BUY", signal_symbol: "QQQ", signal_price: "530.12",
    sma_value: "510", source_day: "2026-11-12", strategy_version: "1.3", effective_buy_buffer: "0.01", effective_sell_buffer: "0.01" };
  assert.equal(strategyReference(data).source, "signal");
  assert.equal(strategyReference(data).buy, "515.1");
  assert.equal(strategyReference(data).sell, "504.9");
  assessment.trend.strategy_version = "1.2";
  assert.equal(strategyReference(data).source, "missing");
  assessment.trend.strategy_version = "1.3";
  data.versions.data!.items[0].config_snapshot!.sma_period = 50;
  assert.equal(strategyReference(data).source, "missing");
});

test("an unavailable new snapshot supersedes legacy signal evidence", () => {
  const data = overview(); const assessment = data.status.data!.assessment!;
  assessment.trend_reference!.status = "unavailable";
  assessment.trend = { symbol: "TQQQ", side: "BUY", reason: "SMA_BUY", signal_symbol: "QQQ", signal_price: "530.12",
    sma_value: "510", source_day: "2026-11-12", strategy_version: "1.3", effective_buy_buffer: "0.01", effective_sell_buffer: "0.01" };
  assert.equal(strategyReference(data).source, "missing");
});

test("valuation sums verified USD positions, including zero, without substituting missing balances", () => {
  const data = overview();
  const observation = data.status.data!.holdings_valuation!;
  const portfolio = data.portfolio.data!.portfolio!;
  assert.equal(unrealizedPnl(matchedHoldings(data)), "-126.1");
  observation.SPYM.unrealized_pnl_usd = null;
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
  for (const position of [observation.TQQQ, observation.SPYM]) {
    position.quantity = 0;
    position.unrealized_pnl_usd = "0";
  }
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
  portfolio.tqqq = portfolio.spym = 0;
  assert.equal(unrealizedPnl(matchedHoldings(data)), "0");
  data.status.error = "unavailable";
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
});

test("a completed live decision distinguishes no new signal from a missing or blocked evaluation", () => {
  const assessment = { ...overview().status.data!.assessment!, trend: null, status: "RUNNING", signals_persisted: true };
  assert.equal(trendSignalLabel(assessment), "신규 추세 신호 없음");
  assert.equal(trendSignalLabel({ ...assessment, trend: undefined }), "판단 결과 대기");
  assert.equal(trendSignalLabel({ ...assessment, signals_persisted: false }), "판단 결과 대기");
  assert.equal(trendSignalLabel({ ...assessment, trend_reference: { ...assessment.trend_reference!, status: "unavailable" } }), "판단 보류");
});

test("an empty verified realized-PnL ledger has a zero total only after a successful read", () => {
  const data = overview();
  data.annual.data = { items: [] };
  assert.equal(verifiedRealizedPnl(data), "0");
  data.annual.error = "unavailable";
  assert.equal(verifiedRealizedPnl(data), null);
});
