import { PreciseDecimal as Decimal } from "@/lib/decimal";
import { money } from "@/lib/format";

export function Amount({ value, currency = "USD" }: { value: string | null | undefined; currency?: string }) {
  const formatted = money(value, currency);
  if (value == null) return formatted;
  const [amount, unit] = formatted.split(" ");
  return <>{amount} <span className="unit">{unit}</span></>;
}

export function ProfitLoss({ value, currency = "USD" }: { value: string | null | undefined; currency?: string }) {
  const amount = value == null ? null : new Decimal(value);
  const direction = amount == null ? "missing" : amount.gt(0) ? "gain" : amount.lt(0) ? "loss" : "neutral";
  return <span className="pnl-value" data-direction={direction}>{direction === "gain" ? "+" : ""}<Amount value={value} currency={currency} /></span>;
}
