import { z } from "zod";
import { isKnownWaitReason } from "./execution-wait.ts";

const text = z.string().max(500);
const decimal = z.string().max(80).regex(/^-?\d+(?:\.\d+)?$/);
const maybeDecimal = decimal.nullish();
const allocation = decimal.refine(value => !value.startsWith("-")).nullish().catch(undefined);
const maybeText = text.nullish();
const integer = z.number().int().nonnegative();
const timestamp = z.string().max(80).refine((value) => /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)), "timezone required");
const diagnostic = z.object({ stage: maybeText, code: maybeText, response_code: maybeText,
  http_status: z.number().int().min(100).max(599).nullish(), aws_error_code: maybeText }).nullish();
const moduleState = z.object({
  status: z.enum(["idle", "ready", "blocked", "error"]), reason: maybeText,
  blocked_by: z.array(text).max(20), last_check_at: timestamp.nullish(), last_success: timestamp.nullish(),
  last_error_details: diagnostic,
}).optional();
const modules = z.object({
  runtime: moduleState, migration: moduleState, db: moduleState, schema: moduleState,
  broker: moduleState, execution_lease: moduleState, decision: moduleState, order_management: moduleState,
  orders: moduleState, history: moduleState, parking: moduleState.catch(undefined), read_api: moduleState,
}).optional();
const dependencyDiagnostics = z.object({ db: diagnostic, api: diagnostic, schema: diagnostic }).nullish();
// A calendar day belongs to New York. Only the read and update timestamps are UTC instants.
const calendarDay = z.iso.date().nullish().catch(undefined);
const calendarTime = z.iso.datetime({ offset: true }).max(80).regex(/(?:Z|\+00:00)$/).nullish().catch(undefined);
const tradingCalendar = z.object({
  status: z.enum(["ready", "expiring", "expired", "no_next_day", "unavailable"]).nullish().catch(undefined),
  source: z.enum(["s3", "embedded"]).nullish().catch(undefined),
  as_of_day: calendarDay, valid_from: calendarDay, valid_until: calendarDay,
  trading_days: integer.nullish().catch(undefined), days_remaining: z.number().int().nullish().catch(undefined),
  next_trading_day: calendarDay,
  read_status: z.enum(["disabled", "pending", "applied", "unchanged", "read_failed", "invalid", "incomplete"]).nullish().catch(undefined),
  last_read_at: calendarTime, last_applied_at: calendarTime,
  auto_update_enabled: z.boolean().nullish().catch(undefined),
  update_status: z.enum(["disabled", "pending", "published", "unchanged", "failed"]).nullish().catch(undefined),
  last_update_at: calendarTime, last_update_success_at: calendarTime,
}).nullish().catch(undefined);

const signal = z.object({
  key: maybeText, symbol: text, side: text, reason: text, signal_price: decimal,
  sma_value: maybeDecimal, signal_symbol: maybeText, source_day: text,
  strategy_version: text, effective_buy_buffer: maybeDecimal, effective_sell_buffer: maybeDecimal,
});

// Older engines and evaluations before initialization may omit this snapshot.
const trendReferenceSchema = z.object({
  status: z.enum(["ready", "unavailable"]), reason: maybeText,
  signal_symbol: z.literal("QQQ"), trade_symbol: z.literal("TQQQ"),
  evaluated_at: timestamp, source_day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  sma_period: integer, close_count: integer, close_confirmed: z.boolean(),
  close: maybeDecimal, sma_value: maybeDecimal,
  buy_buffer: maybeDecimal, sell_buffer: maybeDecimal,
  buy_threshold: maybeDecimal, sell_threshold: maybeDecimal,
});

const holdingValuation = z.object({
  quantity: integer, market_value_usd: maybeDecimal, unrealized_pnl_usd: maybeDecimal, average_price_usd: maybeDecimal,
});
export const statusSchema = z.object({
  mode: z.enum(["pause", "start", "test", "stop"]), orders_enabled: z.boolean(),
  trading_calendar: tradingCalendar,
  sgov_parking_enabled: z.boolean().nullish().catch(undefined),
  dry_run: z.boolean().optional(), health: z.object({ db: z.boolean(), api: z.boolean(), schema: z.boolean().optional() }),
  reason: maybeText, last_check_at: timestamp.nullish(), last_evaluation_at: timestamp.nullish(),
  api_health_checked: z.boolean().optional(), api_health_checked_at: timestamp.nullish(),
  consecutive_api_failures: integer.max(3).optional(), modules,
  strategy_version: text, live_trading_enabled: z.boolean(), execution_adapter_available: z.boolean().optional(),
  live_profile_configured: z.boolean().optional(), migration_in_progress: z.boolean().optional(),
  extended_hours_verified: z.boolean().nullish().catch(undefined), last_error: maybeText, last_start_error: maybeText,
  last_error_details: diagnostic, last_start_error_details: diagnostic, last_worker_error_details: diagnostic,
  health_error_details: dependencyDiagnostics, last_health_error_details: dependencyDiagnostics,
  holdings_valuation: z.object({
    observed_at: timestamp, TQQQ: holdingValuation, SPYM: holdingValuation,
    SGOV: holdingValuation.extend({
      market_value_usd: maybeDecimal.catch(undefined), unrealized_pnl_usd: maybeDecimal.catch(undefined),
      average_price_usd: maybeDecimal.catch(undefined),
    }).optional().catch(undefined),
  }).nullish().catch(undefined),
  spym_holding: z.object({
    quantity: integer.positive(), average_price_usd: z.string().regex(/^\d{1,26}(?:\.\d{1,6})?$/).refine(value => /[1-9]/.test(value)),
    observed_at: timestamp,
  }).nullish().catch(undefined),
  assessment: z.object({
    status: maybeText, session: z.enum(["PRE_MARKET", "REGULAR", "AFTER_MARKET", "CLOSED"]).nullish().catch(undefined),
    requirements: z.array(text).optional(),
    trend: signal.nullish(), take_profit: signal.nullish(), close_count: integer.optional(),
    signals_persisted: z.boolean().optional(),
    execution_wait_reason: text.refine(isKnownWaitReason).nullish().catch(undefined),
    trend_reference: trendReferenceSchema.nullish(), modules,
    trend_buffer: z.object({ buy: decimal, sell: decimal, steps: integer, expires_at: timestamp.nullish() }).optional(),
    funding: z.object({ mode: maybeText, cash: maybeDecimal, settled_cash: maybeDecimal, orderable: maybeDecimal,
      trading_cash: allocation, deposit_cash: allocation, parking_cash: allocation, parking_wait_cash: allocation,
      sma_exit_cash: allocation, protected_cash: maybeDecimal, funding_debit: maybeDecimal,
      withdrawal_cash: maybeDecimal.catch(undefined), parked_sgov: integer.optional().catch(undefined) }).nullish().catch(undefined),
  }).nullish(),
});

const cycleSchema = z.object({
  id: text, strategy_version: text, config_hash: maybeText, opened_at: timestamp, entry_price: decimal,
  initial_quantity: integer, remaining: integer, completed: z.array(text), unavailable: z.array(text),
  stage_fills: z.record(z.string(), integer).optional(),
}).transform((cycle) => {
  // Match the pinned snapshot on the server without adding the hash to public portfolio JSON.
  if ("config_hash" in cycle) Object.defineProperty(cycle, "config_hash", { enumerable: false });
  return cycle;
});
const snapshotSchema = z.object({
  at: timestamp.optional(), cash: maybeDecimal, settled_cash: maybeDecimal, orderable: maybeDecimal,
  equity: maybeDecimal, currency: maybeText, tqqq: integer.optional(), spym: integer.optional(), sgov: integer.optional().catch(undefined),
  funding_mode: maybeText, funding_fx_rate: maybeDecimal, other_currency_collateral: maybeDecimal,
});
const realizedPnlSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ready"), currency: z.literal("USD"), amount_usd: decimal, as_of: z.iso.datetime({ offset: true }).max(80) }),
  z.object({ status: z.enum(["pending", "unavailable"]), currency: z.literal("USD"), amount_usd: z.null(), as_of: z.null() }),
]);
export const portfolioSchema = z.object({
  initialized: z.boolean().optional(), strategy_version: maybeText, halted: z.boolean().optional(),
  revision: integer.optional(), halt_reason: maybeText,
  realized_pnl: realizedPnlSchema.nullish().catch(null),
  portfolio: z.object({
    tqqq: integer, spym: integer, trading_cash: decimal, profit_cash: decimal,
    deposit_cash: allocation, parking_ready_cash: allocation, sma_exit_cash: allocation,
    sma_exit_pending: z.boolean().nullish().catch(undefined),
    sgov: integer.optional().catch(undefined), parked_sgov: integer.optional().catch(undefined),
    sgov_cash_pending: z.enum(["BUY", "SELL"]).nullish().catch(undefined), withdrawal_cash: maybeDecimal.catch(undefined),
    funding_debit: decimal.optional(), integrated_orderable: maybeDecimal,
    spym_lots: z.array(z.object({ fill_id: text, available_day: text, amount: decimal })),
    spym_transfer_confirmed_at: timestamp.nullish(),
    cycle: cycleSchema.nullish(), trend_buffer_steps: integer.optional(), trend_buffer_expires_at: timestamp.nullish(),
  }).optional(),
  daily_snapshots: z.record(z.string(), snapshotSchema).optional(),
});

const tradeReason = z.enum(["SMA_BUY", "TQQQ_ADD", "SMA_SELL", "TAKE_PROFIT", "SPYM_BUY", "SPYM_ACCUMULATE",
  "SGOV_BUY", "SGOV_SELL", "EXTERNAL_BUY", "EXTERNAL_SELL", "STOP_LOSS"]);
export const tradeSchema = z.object({
  id: text, parent_id: maybeText, symbol: text, reason: tradeReason.nullish().catch(undefined), side: maybeText,
  quantity: integer.nullish(), filled_quantity: integer, signal_price: maybeDecimal, actual_price: maybeDecimal,
  order_type: maybeText, limit_price: maybeDecimal, session: maybeText, source_day: maybeText,
  strategy_version: maybeText, status: text, broker_id: maybeText, cycle_id: maybeText,
  created_at: timestamp, updated_at: timestamp.nullish(), intent_id: maybeText, signal_key: maybeText,
  order_group_id: maybeText, signal_symbol: maybeText, signal_sma_value: maybeDecimal,
  effective_buy_buffer: maybeDecimal, effective_sell_buffer: maybeDecimal,
  trend_buffer_steps: integer.nullish(), trend_buffer_expires_at: timestamp.nullish(),
});
export const eventSchema = z.object({
  event_id: text, trade_id: text, sequence: integer, event_type: text,
  previous_status: maybeText, new_status: maybeText, broker_order_id: maybeText,
  broker_execution_id: maybeText, fill_quantity: integer.nullish(), fill_price: maybeDecimal,
  fee_amount: maybeDecimal, fee_currency: maybeText, cumulative_filled_quantity: integer.nullish(),
  fee_source: z.enum(["BROKER", "CONFIGURED_RATE"]).nullish(),
  broker_response_code: maybeText, event_key: text, occurred_at: timestamp, created_at: timestamp,
});
export const versionSchema = z.object({
  strategy_version_id: maybeText, version: text, config_hash: text, verification_status: text,
  created_at: timestamp, activated_at: timestamp.nullish(), deactivated_at: timestamp.nullish(),
  config_snapshot: z.object({
    version: text, sma_period: integer, buy_buffer: decimal, sell_buffer: decimal,
    take_profit_enabled: z.boolean(), steps: z.array(z.object({ threshold: decimal, fraction: decimal })),
    repeat_every: decimal, repeat_fraction: decimal, trend_buffer_increment: decimal.optional(),
    trend_buffer_reset_days: integer.optional(),
  }).nullish(),
}).transform(({ strategy_version_id, version, ...rest }) => ({ ...rest, version_id: strategy_version_id, strategy_version: version }));
export const annualSchema = z.object({ year: integer, verified_broker_pnl_krw: decimal,
  pending_count: integer });
function page<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item).max(200), limit: integer, offset: integer });
}
export const resourceSchemas = {
  status: statusSchema, portfolio: portfolioSchema, signals: page(tradeSchema), orders: page(tradeSchema),
  fills: page(eventSchema), "order-events": page(eventSchema), "open-orders": page(tradeSchema),
  errors: page(tradeSchema),
  "annual-pnl": z.object({ items: z.array(annualSchema) }), "strategy-versions": page(versionSchema),
  live: z.object({ ok: z.boolean() }), ready: z.object({ ok: z.boolean() }),
};
export type Resource = keyof typeof resourceSchemas;
export type ResourceData<R extends Resource> = z.infer<(typeof resourceSchemas)[R]>;
export type Status = z.infer<typeof statusSchema>;
export type HoldingValuation = z.infer<typeof holdingValuation>;
export type Portfolio = z.infer<typeof portfolioSchema>;
export type Trade = z.infer<typeof tradeSchema>;
export type OrderEvent = z.infer<typeof eventSchema>;
export type StrategyVersion = z.infer<typeof versionSchema>;
export type DataResult<T> = {
  data: T | null; source: "engine" | "disabled"; fetchedAt: string;
  error: "unavailable" | "unauthorized" | "invalid_response" | "not_configured" | null;
};
export type Overview = {
  status: DataResult<Status>; portfolio: DataResult<Portfolio>;
  versions: DataResult<ResourceData<"strategy-versions">>;
  annual: DataResult<ResourceData<"annual-pnl">>;
  live: DataResult<{ ok: boolean }>; ready: DataResult<{ ok: boolean }>;
};
