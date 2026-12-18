import test from "node:test";
import assert from "node:assert/strict";
import { resourceSchemas, type Overview } from "../src/lib/contracts.ts";
import { assessmentWait, diagnosticLabel, isKnownWaitReason, sgovCashWait } from "../src/lib/execution-wait.ts";
import { money, readFailure } from "../src/lib/format.ts";
import { latestUsdSnapshot, matchedHoldings, sgovPosition, supportsSgov, tradingPnl, unrealizedPnl } from "../src/lib/holdings.ts";
import { strategyVersionLabel } from "../src/lib/strategy-reference.ts";
import { filterTrades } from "../src/lib/trades.ts";
import { mockAt, mockResource, sgovResource } from "./fixtures.ts";

function overview(read = sgovResource): Overview {
  const result = <T>(data: T) => ({ data, source: "engine" as const, error: null, fetchedAt: mockAt });
  return { status: result(resourceSchemas.status.parse(read("status"))),
    portfolio: result(resourceSchemas.portfolio.parse(read("portfolio"))),
    versions: result(null), annual: result(null), live: result(null), ready: result(null) };
}

test("parking setting accepts only booleans and null without losing the rest of status", () => {
  const status = overview().status.data!;
  assert.equal(status.sgov_parking_enabled, true);
  assert.equal(overview(mockResource).status.data?.sgov_parking_enabled, undefined);
  for (const value of [true, false, null, undefined, "true", "false", 0, 1, {}, []]) {
    const parsed = resourceSchemas.status.parse({ ...status, sgov_parking_enabled: value });
    assert.equal(parsed.sgov_parking_enabled, value === null || typeof value === "boolean" ? value : undefined);
    assert.equal(parsed.mode, "start");
    assert.equal(parsed.modules?.parking?.status, "error");
    assert.equal(parsed.assessment?.execution_wait_reason, "sgov_liquidation_pending");
    assert.equal(parsed.holdings_valuation?.SGOV?.quantity, 5);
  }
});

test("parking configuration is independent of positions, order permissions and execution conditions", () => {
  const data = overview();
  const status = data.status.data!;
  for (const mode of ["pause", "stop"]) {
    const parsed = resourceSchemas.status.parse({ ...status, mode, orders_enabled: false,
      holdings_valuation: { ...status.holdings_valuation, SGOV: { quantity: 0 } },
      assessment: { funding: { mode: "INTEGRATED_MARGIN", parked_sgov: 0 } },
      modules: { parking: { status: "blocked", reason: "sgov_disabled", blocked_by: [] } } });
    assert.equal(parsed.sgov_parking_enabled, true);
    assert.equal(parsed.orders_enabled, false);
    assert.equal(parsed.holdings_valuation?.SGOV?.quantity, 0);
  }
  data.status.data = resourceSchemas.status.parse({ ...status, sgov_parking_enabled: false,
    modules: { parking: { status: "ready", blocked_by: [] } } });
  assert.equal(data.status.data.sgov_parking_enabled, false);
  assert.equal(data.status.data.modules?.parking?.status, "ready");
  assert.equal(sgovPosition(data).parked, 3);
  assert.equal(unrealizedPnl(matchedHoldings(data)), "1.65");
});

test("the loaded version follows status independently of SGOV fields and historical snapshots", () => {
  const current = overview();
  const legacy = overview(mockResource);
  assert.equal(strategyVersionLabel(current.status, "v"), "v1.4");
  assert.equal(current.portfolio.data?.strategy_version, "1.4");
  assert.equal(strategyVersionLabel(legacy.status), "1.3");
  const versions = resourceSchemas["strategy-versions"].parse(sgovResource("strategy-versions")).items;
  assert.deepEqual(versions.map(item => [item.strategy_version, item.config_snapshot?.version, !item.deactivated_at]),
    [["1.3", "1.3", false], ["1.4", "1.4", true]]);
  current.status.data!.strategy_version = "1.3";
  legacy.status.data!.strategy_version = "1.4";
  assert.equal(supportsSgov(current), true);
  assert.equal(supportsSgov(legacy), false);
  current.status.data!.strategy_version = "unavailable";
  assert.equal(strategyVersionLabel(current.status, "v"), "미제공");
  assert.equal(strategyVersionLabel({ ...current.status, error: "unavailable", data: null }, "v"), "조회 실패");
});

test("SPYM withdrawal reserve uses the ledger, keeping zero, missing and failed reads distinct", () => {
  const data = overview();
  const ledger = data.portfolio.data!.portfolio!;
  assert.equal(money(ledger.withdrawal_cash), "50 USD");
  for (const [amount, expected] of [["0", "0 USD"], [undefined, "제공되지 않음"], [null, "제공되지 않음"]]) {
    const { portfolio } = resourceSchemas.portfolio.parse({ portfolio: { ...ledger, withdrawal_cash: amount } });
    assert.equal(money(portfolio?.withdrawal_cash), expected);
  }
  assert.equal(readFailure({ ...data.portfolio, data: null, error: "unavailable" }), "조회 실패");
});

test("SGOV belongs to the broker total once, with direct and parked shares split by quantity", () => {
  const data = overview();
  const ledger = data.portfolio.data!.portfolio!;
  assert.deepEqual(sgovPosition(data), { quantity: 5, parked: 3, direct: 2, mixed: true, parkedValue: "301.29" });
  assert.equal(unrealizedPnl(matchedHoldings(data)), "1.65");
  assert.equal(latestUsdSnapshot(data)?.equity, "922.65");
  assert.equal(latestUsdSnapshot(data)?.settled_cash, "120.50");
  ledger.parked_sgov = 5;
  assert.equal(sgovPosition(data).parkedValue, "502.15");
  ledger.parked_sgov = 0;
  assert.equal(sgovPosition(data).direct, 5);
  assert.equal(sgovPosition(data).parkedValue, "0");
  ledger.parked_sgov = 6;
  assert.equal(sgovPosition(data).direct, undefined);
  assert.equal(sgovPosition(data).parkedValue, undefined);
  for (const currency of ["KRW", "EUR"]) {
    data.portfolio.data!.daily_snapshots!.newer = { at: "2026-11-13T20:45:00Z", currency, equity: "1000000" };
    assert.equal(latestUsdSnapshot(data), undefined);
  }
});

test("legacy valuation and three-symbol P&L preserve decimals and reject quantity mismatches", () => {
  const data = overview(mockResource);
  assert.equal(supportsSgov(data), false);
  assert.equal(unrealizedPnl(matchedHoldings(data)), "-126.1");
  const ledger = data.portfolio.data!.portfolio!;
  const broker = data.status.data!.holdings_valuation!;
  ledger.sgov = 5;
  ledger.parked_sgov = 3;
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
  broker.SGOV = { quantity: 5, market_value_usd: "503.55", unrealized_pnl_usd: "126.1000000001" };
  assert.equal(unrealizedPnl(matchedHoldings(data)), "0.0000000001");
  broker.SGOV.quantity = 4;
  assert.equal(matchedHoldings(data), null);
  assert.equal(sgovPosition(data).parkedValue, null);
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
});

test("zero SGOV is distinct from an incomplete valuation and a missing ledger quantity", () => {
  const data = overview();
  const ledger = data.portfolio.data!.portfolio!;
  const broker = data.status.data!.holdings_valuation!;
  broker.SGOV = { quantity: 5, market_value_usd: null };
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
  assert.equal(sgovPosition(data).parkedValue, null);
  delete ledger.sgov;
  assert.equal(unrealizedPnl(matchedHoldings(data)), null);
  assert.equal(sgovPosition(data).direct, undefined);
  ledger.sgov = ledger.parked_sgov = broker.SGOV.quantity = 0;
  assert.equal(matchedHoldings(data)?.SGOV?.market_value_usd, "0");
  assert.equal(unrealizedPnl(matchedHoldings(data)), "0");
  assert.equal(supportsSgov(data), true);
});

test("missing or malformed parking fields do not invalidate the rest of status or portfolio", () => {
  const data = overview();
  const status = data.status.data!;
  const broker = status.holdings_valuation!;
  for (const faulty of [{ quantity: -1 }, { market_value_usd: "invalid" }, { average_price_usd: {} }, { unrealized_pnl_usd: 5 }]) {
    const parsed = resourceSchemas.status.parse({ ...status, modules: { ...status.modules, parking: { status: "unknown" } },
      holdings_valuation: { ...broker, SGOV: { ...broker.SGOV, ...faulty } } });
    assert.equal(parsed.holdings_valuation?.TQQQ.quantity, 0);
    assert.equal(parsed.modules?.orders?.status, "ready");
    assert.equal(parsed.mode, "start");
  }
  const ledger = data.portfolio.data!.portfolio!;
  for (const key of ["sgov", "parked_sgov", "sgov_cash_pending"]) {
    const parsed = resourceSchemas.portfolio.parse({ portfolio: { ...ledger, [key]: "invalid" } });
    assert.equal(parsed.portfolio?.withdrawal_cash, "50");
    assert.equal(parsed.portfolio?.spym_lots.length, 1);
  }
  assert.equal(status.assessment?.funding?.parked_sgov, 4);
  assert.equal(status.assessment?.funding?.withdrawal_cash, "75");
  assert.equal(ledger.sgov_cash_pending, null);
  for (const side of ["BUY", "SELL", null, undefined]) {
    const parsed = resourceSchemas.portfolio.parse({ portfolio: { ...ledger, sgov_cash_pending: side } });
    const message = sgovCashWait(parsed.portfolio?.sgov_cash_pending);
    if (side === "BUY") assert.match(message!, /매수 체결 후 보유 수량과 USD 잔고/);
    else if (side === "SELL") assert.match(message!, /매도 체결 후 USD 잔고와 주문 가능 금액/);
    else assert.equal(message, null);
  }
});

test("SGOV wait reasons and diagnostic stages are localized separately from engine readiness", () => {
  const status = overview().status.data!;
  assert.equal(status.modules?.parking?.status, "error");
  assert.equal(status.orders_enabled, true);
  assert.equal(status.mode, "start");
  assert.match(diagnosticLabel(status.modules?.parking?.last_error_details?.stage)!, /호가 조회/);
  assert.match(diagnosticLabel("sgov_parking")!, /파킹 주문 처리/);
  assert.match(assessmentWait({ modules: status.assessment?.modules })!.detail, /전량을 매도/);
  for (const code of ["sgov_attempt_limit", "sgov_balance_pending", "sgov_capacity_unverified", "sgov_daily_job_closed",
    "sgov_disabled", "sgov_entry_pending", "sgov_entry_unverified", "sgov_liquidation_pending", "sgov_quote_unavailable",
    "sgov_sellable_pending", "sgov_session_unavailable"]) {
    assert.ok(isKnownWaitReason(code));
    const parsed = resourceSchemas.status.parse({ ...status, assessment: { execution_wait_reason: code } });
    assert.match(assessmentWait(parsed.assessment)!.detail, /[가-힣]/);
  }
  assert.equal(isKnownWaitReason("sgov_unknown"), false);
});

test("SGOV trade history supports external orders, partial fills, cancellations, rejection and pending orders", () => {
  const orders = resourceSchemas.orders.parse(sgovResource("orders")).items;
  const filtered = filterTrades(orders, { symbol: "SGOV", side: "", status: "", from: "", to: "", direction: "desc", zone: "Asia/Seoul" });
  assert.deepEqual(filtered, orders.filter(item => item.symbol === "SGOV"));
  assert.ok(filtered.every(item => item.strategy_version === "1.4"));
  assert.ok(orders.some(item => item.symbol === "TQQQ" && item.strategy_version === "1.3"));
  for (const reason of ["SGOV_BUY", "SGOV_SELL", "EXTERNAL_BUY", "EXTERNAL_SELL"]) assert.ok(filtered.some(item => item.reason === reason));
  for (const status of ["PARTIALLY_FILLED", "CANCEL_PENDING", "CANCELLED", "REJECTED", "ORDER_PENDING"]) {
    assert.ok(filtered.some(item => item.status === status));
  }
});

test("trading P&L combines only reconciled USD values and never changes broker equity", () => {
  const data = overview();
  const account = data.portfolio.data!;
  const valuation = data.status.data!.holdings_valuation!;
  const report = account.realized_pnl!;
  assert.equal(tradingPnl(data).total, "-0.85");
  assert.equal(latestUsdSnapshot(data)?.equity, "922.65");
  account.realized_pnl = { status: "ready", currency: "USD", amount_usd: "0", as_of: mockAt };
  assert.equal(tradingPnl(data).realized, "0");
  assert.equal(tradingPnl(data).total, "1.65");
  account.realized_pnl.amount_usd = "-1.65";
  assert.equal(tradingPnl(data).total, "0");
  account.realized_pnl.amount_usd = "100.000000000000000001";
  valuation.SGOV!.unrealized_pnl_usd = "150";
  assert.equal(tradingPnl(data).total, "250.000000000000000001");
  account.realized_pnl = report;
  valuation.observed_at = mockAt.replace("Z", "+00:00");
  assert.equal(tradingPnl(data).total, "147.5");
  valuation.observed_at = mockAt.replace("Z", ".000001Z");
  assert.equal(tradingPnl(data).total, null);
  assert.equal(tradingPnl(data).realized, "-2.50");
  valuation.observed_at = mockAt;
  account.portfolio!.sgov = 4;
  assert.equal(tradingPnl(data).total, null);
  assert.equal(tradingPnl(data).unrealized, null);
  account.initialized = false;
  assert.equal(tradingPnl(data).realized, null);
});

test("missing or unverified realized P&L never falls back to profit cash or annual KRW totals", () => {
  const data = overview(mockResource);
  const account = data.portfolio.data!;
  data.annual.data = resourceSchemas["annual-pnl"].parse(mockResource("annual-pnl"));
  assert.equal(tradingPnl(data).report, undefined);
  assert.equal(tradingPnl(data).total, null);
  const ready = { status: "ready", currency: "USD", amount_usd: "100", as_of: mockAt };
  for (const realized_pnl of [null, { ...ready, currency: "KRW" }, { ...ready, amount_usd: null },
    { ...ready, amount_usd: 100 }, { ...ready, amount_usd: "NaN" }, { ...ready, as_of: "invalid" },
    { ...ready, status: "pending" }, { ...ready, status: "unknown" }]) {
    data.portfolio.data = resourceSchemas.portfolio.parse({ ...account, realized_pnl });
    assert.equal(tradingPnl(data).report, null);
    assert.equal(tradingPnl(data).total, null);
    assert.equal(tradingPnl(data).unrealized, "-126.1");
  }
  for (const status of ["pending", "unavailable"]) {
    data.portfolio.data = resourceSchemas.portfolio.parse({ ...account,
      realized_pnl: { status, currency: "USD", amount_usd: null, as_of: null } });
    assert.equal(tradingPnl(data).report?.status, status);
    assert.equal(tradingPnl(data).realized, null);
    assert.equal(tradingPnl(data).total, null);
  }
});
