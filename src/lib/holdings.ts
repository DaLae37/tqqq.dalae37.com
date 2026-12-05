import type { Overview } from "./contracts.ts";
import { PreciseDecimal as Decimal } from "./decimal.ts";

export function matchedHoldings(data: Overview) {
  const broker = data.status.data?.holdings_valuation;
  const ledger = data.portfolio.data?.portfolio;
  if (!ledger || !broker || data.status.error || data.portfolio.error ||
      ledger.tqqq !== broker.TQQQ.quantity || ledger.spym !== broker.SPYM.quantity) return null;
  return broker;
}

export function unrealizedPnl(holdings: ReturnType<typeof matchedHoldings>) {
  if (holdings?.TQQQ.unrealized_pnl_usd == null || holdings.SPYM.unrealized_pnl_usd == null) return null;
  return new Decimal(holdings.TQQQ.unrealized_pnl_usd).plus(holdings.SPYM.unrealized_pnl_usd).toFixed();
}

export function verifiedRealizedPnl(data: Overview) {
  const annual = data.annual.data?.items;
  if (!annual || data.annual.error || (!annual.length && !data.portfolio.data?.portfolio)) return null;
  return annual.reduce((sum, item) => sum.plus(item.verified_broker_pnl_krw), new Decimal(0)).toFixed();
}
