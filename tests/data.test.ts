import test from "node:test";
import assert from "node:assert/strict";
import { resourceSchemas, type OrderEvent } from "../src/lib/contracts.ts";
import { mockResource } from "./fixtures.ts";
import { money, threshold, time, tradeSideClass, tradeSideLabel } from "../src/lib/format.ts";
import { findTrade, uniqueFills, filterTrades } from "../src/lib/trades.ts";

test("unknown or missing trade direction never implies a sale", () => {
  assert.equal(tradeSideLabel("BUY"), "매수");
  assert.equal(tradeSideLabel("SELL"), "매도");
  assert.equal(tradeSideClass("BUY"), "side-buy");
  assert.equal(tradeSideClass("SELL"), "side-sell");
  for (const side of [null, undefined, "", "UNKNOWN", "buy", "SeLl", "BUY ", "sell side-buy"]) {
    assert.equal(tradeSideLabel(side), "확인 불가");
    assert.equal(tradeSideClass(side), "side-unknown");
  }
});
test("all mock resources satisfy the engine response contracts", () => {
  for (const resource of Object.keys(resourceSchemas) as Array<keyof typeof resourceSchemas>) {
    const result = resourceSchemas[resource].safeParse(mockResource(resource));
    assert.equal(result.success, true, `${resource}: ${result.success ? "" : result.error.message}`);
  }
});
test("calendar preserves the engine's New York dates, signed days and independent S3 results", () => {
  const fixture = mockResource("status") as Record<string, unknown>;
  const calendar = {
    status: "ready", source: "s3", as_of_day: "2026-12-31", valid_from: "2026-01-01", valid_until: "2028-12-31",
    trading_days: 753, days_remaining: 731, next_trading_day: "2027-01-04",
    read_status: "unchanged", last_read_at: "2026-12-31T15:00:00+00:00", last_applied_at: "2026-12-29T15:00:00Z",
    auto_update_enabled: true, update_status: "failed", last_update_at: "2026-12-31T14:55:00.123456+00:00",
    last_update_success_at: "2026-12-30T14:55:00+00:00",
  };
  const read = (fields: object) => resourceSchemas.status.parse({ ...fixture, trading_calendar: { ...calendar, ...fields } }).trading_calendar;
  assert.deepEqual(read({ bucket: "private", calendar_days: ["sensitive"], token: "secret" }), calendar);
  for (const [status, days_remaining] of [["expiring", 1], ["no_next_day", 0], ["expired", -2], ["unavailable", null]]) {
    const fields = { status, days_remaining, next_trading_day: null };
    assert.deepEqual(read(fields), { ...calendar, ...fields });
  }
  for (const read_status of ["disabled", "pending", "applied", "unchanged", "read_failed", "invalid", "incomplete"]) {
    assert.equal(read({ read_status })?.read_status, read_status);
  }
  for (const update_status of ["disabled", "pending", "published", "unchanged", "failed"]) {
    assert.equal(read({ update_status })?.update_status, update_status);
  }
});

test("missing or malformed calendar fields never discard engine status or fabricate values", () => {
  const fixture = mockResource("status") as Record<string, unknown>;
  const legacy = resourceSchemas.status.parse(fixture);
  assert.equal(legacy.trading_calendar, undefined);
  for (const value of [null, 0, false, "ready", [], undefined]) {
    const { trading_calendar, ...status } = resourceSchemas.status.parse({ ...fixture, trading_calendar: value });
    assert.equal(trading_calendar, value === null ? null : undefined);
    assert.deepEqual(status, legacy);
  }
  const invalid = { status: "other", source: "s3://private", valid_from: "2026-02-29", valid_until: "2026-13-01",
    next_trading_day: "2026-03-02T00:00:00Z", days_remaining: "0", trading_days: -1, auto_update_enabled: "false",
    read_status: "ok", update_status: "applied", last_applied_at: "2026-01-01", last_read_at: "2026-03-01T20:01:00+09:00",
    last_update_at: "2026-02-30T12:00:00Z" };
  const { trading_calendar, ...status } = resourceSchemas.status.parse({ ...fixture,
    trading_calendar: { ...invalid, as_of_day: "2028-02-29", last_update_success_at: null } });
  assert.deepEqual(status, legacy);
  assert.deepEqual(JSON.parse(JSON.stringify(trading_calendar)), { as_of_day: "2028-02-29", last_update_success_at: null });
});

test("whitelist strips credentials, original payloads and unknown nested fields", () => {
  const fixture = mockResource("status") as Record<string, unknown>;
  const parsed = resourceSchemas.status.parse({ ...fixture, token: "secret", account_number: "private",
    assessment: { status: "evaluated", account_number: "private", raw_response: { key: "secret" } } });
  assert.equal(JSON.stringify(parsed).includes("secret"), false);
  assert.equal(JSON.stringify(parsed).includes("private"), false);
});
test("SPYM broker average is optional and malformed values do not hide engine status", () => {
  const fixture = mockResource("status") as Record<string, unknown>;
  const holding = resourceSchemas.status.parse(fixture).spym_holding!;
  assert.equal(money(holding.average_price_usd), "78.123456 USD");
  for (const value of [undefined, { ...holding, average_price_usd: "0" }, { ...holding, observed_at: "unknown" }]) {
    assert.equal(resourceSchemas.status.parse({ ...fixture, spym_holding: value }).spym_holding, undefined);
  }
});
test("module status retains dependency diagnostics and strips unknown module payloads", () => {
  const fixture = mockResource("status") as Record<string, unknown>;
  const module = { status: "error", reason: "dependency_unavailable", blocked_by: ["broker"],
    last_check_at: "2026-11-15T08:00:00Z", last_success: "2026-11-15T07:00:00Z",
    last_error_details: { stage: "api_authentication", code: "dependency_http_error", http_status: 503,
      raw_response: "private", token: "secret" }, account_number: "private" };
  const parsed = resourceSchemas.status.parse({ ...fixture, modules: { broker: module, unknown: { token: "secret" } },
    assessment: { status: "evaluated", modules: { decision: module } } });
  assert.equal(parsed.modules?.broker?.status, "error");
  assert.deepEqual(parsed.modules?.broker?.blocked_by, ["broker"]);
  assert.equal(parsed.modules?.broker?.last_error_details?.http_status, 503);
  assert.equal(parsed.assessment?.modules?.decision?.last_success, "2026-11-15T07:00:00Z");
  assert.doesNotMatch(JSON.stringify(parsed), /private|secret|unknown/);
  assert.equal(resourceSchemas.status.safeParse({ ...fixture, modules: { broker: { ...module, status: "healthy" } } }).success, false);
  const { modules, api_health_checked, api_health_checked_at, consecutive_api_failures, ...legacy } = fixture;
  assert.equal(resourceSchemas.status.safeParse(legacy).success, true);
});
test("money keeps original precision, unknown values stay unknown", () => {
  assert.equal(money("9007199254740993.1234567890"), "9,007,199,254,740,993.123456789 USD");
  assert.equal(money(null, "KRW"), "제공되지 않음");
  assert.equal(threshold("510.0000000001", "0.02", "BUY"), "520.200000000102");
  assert.equal(threshold("9007199254740993.1234567890", "0.02", "BUY"), "9187343239835812.98592592478");
});
test("portfolio publishes the optional SPYM confirmation time and omits transfer receipts", () => {
  const fixture = resourceSchemas.portfolio.parse(mockResource("portfolio"));
  const { spym_transfer_confirmed_at, ...legacy } = fixture.portfolio!;
  assert.ok(spym_transfer_confirmed_at);
  for (const stamp of [undefined, null, spym_transfer_confirmed_at]) {
    const input = { ...legacy, applied_spym_transfers: { "test-receipt": "private" },
      ...(stamp === undefined ? {} : { spym_transfer_confirmed_at: stamp }) };
    const { portfolio } = resourceSchemas.portfolio.parse({ portfolio: input });
    assert.equal(portfolio?.spym_transfer_confirmed_at, stamp);
    assert.doesNotMatch(JSON.stringify(portfolio), /applied_spym_transfers|test-receipt|private/);
  }
});
test("orders preserve SPYM trades without publishing unsupported reasons", () => {
  const orders = resourceSchemas.orders.parse(mockResource("orders"));
  const order = orders.items.find((item) => item.symbol === "SPYM" && item.reason === "SPYM_BUY")!;
  assert.ok(order);
  const parsed = resourceSchemas.orders.parse({ ...orders, items: [{ ...order, reason: "LEGACY_REASON" }] });
  assert.deepEqual(parsed.items, [{ ...order, reason: undefined }]);
});
test("historical fills and events stay with the order and signal from their own strategy", () => {
  const versions = ["1.1", "1.2", "1.3", "1.4", "1.5"];
  const base = resourceSchemas.orders.parse(mockResource("orders")).items[1];
  const orders = resourceSchemas.orders.parse({ limit: 100, offset: 0, items: versions.map(version => ({
    ...base, id: `order-${version}`, parent_id: `signal-${version}`, strategy_version: version,
  })) }).items;
  const signals = resourceSchemas.signals.parse({ limit: 100, offset: 0, items: orders.map(order => ({
    ...order, id: order.parent_id, parent_id: null, status: "READY", filled_quantity: 0,
  })) }).items;
  const fill = resourceSchemas.fills.parse(mockResource("fills")).items[1];
  const page = { limit: 100, offset: 0, items: orders.map(order => ({ ...fill, trade_id: order.id, event_id: `fill-${order.id}` })) };
  for (const schema of [resourceSchemas.fills, resourceSchemas["order-events"]]) {
    const fills = uniqueFills(schema.parse(page).items);
    assert.deepEqual(fills.map(event => findTrade(orders, event.trade_id)?.strategy_version), versions);
    assert.deepEqual(orders.map(order => findTrade(signals, order.parent_id!)?.strategy_version), versions);
  }
});
test("fills deduplicate by order and execution, never cumulative quantity", () => {
  const events = resourceSchemas["order-events"].parse(mockResource("order-events")).items;
  const fill = events.find((item) => item.event_type === "FILL")!;
  const duplicate = { ...fill, event_id: "duplicate", cumulative_filled_quantity: 999 };
  const otherOrder: OrderEvent = { ...fill, trade_id: "different-order", event_id: "other" };
  const unique = uniqueFills([fill, duplicate, otherOrder, ...events.filter((item) => item.event_type !== "FILL")]);
  assert.equal(unique.length, 2);
  assert.equal(unique[0].fill_quantity, fill.fill_quantity);
});
test("calculated fill fees retain their source without exposing raw payloads", () => {
  const fixture = mockResource("fills") as { items: object[]; limit: number; offset: number };
  const parsed = resourceSchemas.fills.parse({ ...fixture, items: [{ ...fixture.items[0],
    fee_source: "CONFIGURED_RATE", event_payload: { token: "secret" } }] });
  assert.equal(parsed.items[0].fee_source, "CONFIGURED_RATE");
  assert.doesNotMatch(JSON.stringify(parsed), /secret|event_payload/);
  assert.equal(resourceSchemas.fills.safeParse({ ...fixture, items: [{ ...fixture.items[0], fee_source: "unknown" }] }).success, false);
});
test("filters combine and order by actual timestamp with an explicit date zone", () => {
  const items = resourceSchemas.orders.parse(mockResource("orders")).items;
  const filter = { symbol: "TQQQ", side: "SELL", status: "PARTIALLY_FILLED", from: "", to: "", direction: "asc" as const, zone: "America/New_York" };
  const result = filterTrades(items, filter);
  assert.ok(result.length > 0);
  assert.ok(result.every((item) => item.symbol === "TQQQ" && item.side === "SELL" && item.status === "PARTIALLY_FILLED"));
  assert.ok(result.every((item, index) => index === 0 || item.created_at >= result[index - 1].created_at));
  assert.equal(filterTrades(items, { ...filter, from: "2099-01-01" }).length, 0);
});
test("time zones handle the US daylight saving transition", () => {
  assert.match(time("2026-11-01T05:30:00Z", "America/New_York"), /01:30:00/);
  assert.match(time("2026-11-01T06:30:00Z", "America/New_York"), /01:30:00/);
  assert.match(time("2026-11-01T06:30:00Z", "Asia/Seoul"), /15:30:00/);
});
test("non decimal money and naive timestamps are rejected", () => {
  const orders = mockResource("orders") as { items: object[]; limit: number; offset: number };
  assert.equal(resourceSchemas.orders.safeParse({ ...orders, items: [{ ...orders.items[0], actual_price: 62.4 }] }).success, false);
  assert.equal(resourceSchemas.orders.safeParse({ ...orders, items: [{ ...orders.items[0], created_at: "2026-11-12 20:00:00" }] }).success, false);
});

test("order lookup accepts encoded external IDs once and preserves exact ID matches", () => {
  const items = resourceSchemas.orders.parse(mockResource("orders")).items;
  const order = items[0];
  const encoded = encodeURIComponent(order.id);
  assert.equal(findTrade(items, order.id), order);
  assert.equal(findTrade(items, encoded), order);
  assert.equal(findTrade(items, encoded.replaceAll("%3A", "%3a")), order);
  assert.equal(findTrade(items, "demo-order-2"), items[1]);
  assert.equal(findTrade(items, encodeURIComponent(encoded)), undefined);
  assert.equal(findTrade(items, "external:%invalid:order"), undefined);
  assert.equal(findTrade(items, "unknown-order"), undefined);
  const literal = { ...order, id: encoded };
  assert.equal(findTrade([order, literal], encoded), literal);
});
