import type { HoldingValuation, Overview } from "./contracts.ts";
import { PreciseDecimal as Decimal } from "./decimal.ts";

export function supportsSgov({ status, portfolio }: Pick<Overview, "status" | "portfolio">) {
  const ledger = portfolio.data?.portfolio;
  const state = status.data;
  return Boolean((ledger && ("sgov" in ledger || "parked_sgov" in ledger || "sgov_cash_pending" in ledger)) ||
    (state?.holdings_valuation && "SGOV" in state.holdings_valuation) || state?.modules?.parking ||
    state?.assessment?.modules?.parking || state?.assessment?.funding?.parked_sgov != null ||
    state?.assessment?.execution_wait_reason?.startsWith("sgov_"));
}

export function latestUsdSnapshot(data: Overview) {
  const latest = Object.values(data.portfolio.data?.daily_snapshots ?? {}).filter((item) => item.at)
    .sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!))[0];
  return latest?.currency === "USD" ? latest : undefined;
}

function position(holding: HoldingValuation) {
  return holding.quantity === 0 ? { ...holding, market_value_usd: "0", unrealized_pnl_usd: "0" } : holding;
}

export function matchedHoldings(data: Overview) {
  const broker = data.status.data?.holdings_valuation;
  const ledger = data.portfolio.data?.portfolio;
  if (!ledger || !broker || data.status.error || data.portfolio.error ||
      ledger.tqqq !== broker.TQQQ.quantity || ledger.spym !== broker.SPYM.quantity) return null;
  if (broker.SGOV && ledger.sgov != null && ledger.sgov !== broker.SGOV.quantity) return null;
  // Undefined is a legacy two-symbol snapshot. Null means the third position is unverified.
  const sgov = broker.SGOV && ledger.sgov != null ? position(broker.SGOV) : supportsSgov(data) ? null : undefined;
  return { observed_at: broker.observed_at, TQQQ: position(broker.TQQQ), SPYM: position(broker.SPYM), SGOV: sgov };
}

export function unrealizedPnl(holdings: ReturnType<typeof matchedHoldings>) {
  if (!holdings) return null;
  let total = new Decimal(0);
  for (const holding of [holdings.TQQQ, holdings.SPYM, holdings.SGOV]) {
    if (holding === undefined) continue;
    if (holding?.unrealized_pnl_usd == null) return null;
    total = total.plus(holding.unrealized_pnl_usd);
  }
  return total.toFixed();
}

export function tradingPnl(data: Overview) {
  const holdings = matchedHoldings(data);
  const unrealized = unrealizedPnl(holdings);
  const account = data.portfolio.data;
  const report = account?.portfolio && !data.portfolio.error && account.initialized !== false ? account.realized_pnl : null;
  const realized = report?.status === "ready" ? report.amount_usd : null;
  // Preserve the engine's sub-millisecond precision when matching snapshots.
  const sameSnapshot = report?.status === "ready" && holdings &&
    report.as_of.replace(/\+00:00$/, "Z") === holdings.observed_at.replace(/\+00:00$/, "Z");
  const total = sameSnapshot && unrealized != null && realized != null ? new Decimal(unrealized).plus(realized).toFixed() : null;
  return { unrealized, realized, total, observedAt: holdings?.observed_at, report };
}

export function sgovPosition(data: Overview, holdings = matchedHoldings(data)) {
  const ledger = data.portfolio.data?.portfolio;
  const quantity = ledger?.sgov;
  const parked = ledger?.parked_sgov;
  const value = holdings?.SGOV?.market_value_usd;
  if (quantity == null || parked == null || parked > quantity) return { quantity };
  const direct = quantity - parked;
  const mixed = parked > 0 && direct > 0;
  const parkedValue = parked === 0 ? "0" : value == null ? null : mixed
    ? new Decimal(value).mul(parked).div(quantity).toFixed(2) : value;
  return { quantity, parked, direct, mixed, parkedValue };
}

export function verifiedRealizedPnl(data: Overview) {
  const annual = data.annual.data?.items;
  if (!annual || data.annual.error || (!annual.length && !data.portfolio.data?.portfolio)) return null;
  return annual.reduce((sum, item) => sum.plus(item.verified_broker_pnl_krw), new Decimal(0)).toFixed();
}
