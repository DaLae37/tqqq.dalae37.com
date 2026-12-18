import type { Overview, Status, StrategyVersion } from "./contracts.ts";
import { label, readFailure, threshold } from "./format.ts";
import { PreciseDecimal as Decimal } from "./decimal.ts";

function knownVersion(version: string | null | undefined) {
  return version && version !== "unavailable" ? version : null;
}

export function strategyVersionLabel(status: Overview["status"], prefix = "") {
  const version = knownVersion(status.data?.strategy_version);
  return readFailure(status) ?? (version ? prefix + version : "미제공");
}

export function strategyIdentity(data: Pick<Overview, "status" | "portfolio">) {
  const loaded = data.status.error ? null : knownVersion(data.status.data?.strategy_version);
  const book = data.portfolio.error || data.portfolio.data?.initialized === false ? null : data.portfolio.data;
  const ledger = knownVersion(book?.strategy_version);
  const cycle = book?.portfolio?.cycle;
  const applied = cycle ? knownVersion(cycle.strategy_version) : ledger;
  const transition = Boolean(applied && loaded && applied !== loaded);
  return { loaded, ledger, cycle, applied, transition };
}

export function appliedSnapshot(data: Overview): StrategyVersion["config_snapshot"] {
  const { cycle, applied, ledger } = strategyIdentity(data);
  if (!applied || data.versions.error) return null;
  const matches = data.versions.data?.items.filter((item) => {
    if (item.strategy_version !== applied || item.config_snapshot?.version !== applied) return false;
    if (cycle?.config_hash != null && item.config_hash !== cycle.config_hash) return false;
    // Only a separately pinned cycle can refer to an archived snapshot.
    return item.deactivated_at === null || Boolean(item.deactivated_at && cycle?.config_hash && ledger && ledger !== applied);
  });
  return matches?.length === 1 ? matches[0].config_snapshot : null;
}

export function trendSignalLabel(assessment: Status["assessment"]) {
  if (assessment?.trend_reference?.status === "unavailable") return "판단 보류";
  if (assessment?.trend) return label(assessment.trend.reason);
  if (assessment?.trend === null && (assessment.status === "evaluated" || assessment.signals_persisted)) {
    return "신규 추세 신호 없음";
  }
  return "판단 결과 대기";
}

function positive(value: string | null | undefined): value is string {
  return value != null && new Decimal(value).gt(0);
}

export function strategyReference(data: Overview) {
  const status = data.status.error ? null : data.status.data;
  const assessment = status?.assessment;
  const reference = assessment?.trend_reference;
  const signal = assessment?.trend?.signal_symbol === "QQQ" ? assessment.trend : null;
  if (reference?.status === "ready" && reference.close_confirmed && reference.sma_period === 200 && reference.close_count === 200 &&
    reference.source_day && positive(reference.close) && positive(reference.sma_value) && reference.buy_buffer != null &&
    reference.sell_buffer != null && reference.buy_threshold != null && reference.sell_threshold != null) {
    return { source: "reference" as const, close: reference.close, sma: reference.sma_value,
      buy: reference.buy_threshold, sell: reference.sell_threshold, buyBuffer: reference.buy_buffer,
      sellBuffer: reference.sell_buffer, day: reference.source_day, at: reference.evaluated_at };
  }
  // An explicit unavailable snapshot supersedes old signal evidence.
  const snapshot = !reference && signal ? appliedSnapshot(data) : null;
  if (signal && snapshot?.sma_period === 200 && signal.strategy_version === snapshot.version &&
    positive(signal.sma_value) && positive(signal.signal_price) && status?.last_evaluation_at) {
    return { source: "signal" as const, close: signal.signal_price, sma: signal.sma_value,
      buy: threshold(signal.sma_value, signal.effective_buy_buffer, "BUY"),
      sell: threshold(signal.sma_value, signal.effective_sell_buffer, "SELL"),
      buyBuffer: signal.effective_buy_buffer, sellBuffer: signal.effective_sell_buffer,
      day: signal.source_day, at: status.last_evaluation_at };
  }
  return { source: "missing" as const, close: null, sma: null, buy: null, sell: null,
    buyBuffer: assessment?.trend_buffer?.buy, sellBuffer: assessment?.trend_buffer?.sell, day: null, at: null };
}
