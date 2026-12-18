import type { Portfolio, StrategyVersion } from "./contracts.ts";
import { PreciseDecimal as Decimal } from "./decimal.ts";

type Cycle = NonNullable<NonNullable<Portfolio["portfolio"]>["cycle"]>;
type Snapshot = NonNullable<StrategyVersion["config_snapshot"]>;

// Guide examples only. Never size a live order from a cycle's remaining shares.
export const guideSteps = [
  { gain: 10, fraction: 5 }, { gain: 25, fraction: 10 }, { gain: 50, fraction: 20 },
  { gain: 100, fraction: 50 }, { gain: 200, fraction: 50 },
];

export function profitExample(initial: number) {
  let remaining = initial;
  const rows = [...guideSteps, { gain: 300, fraction: 50 }, { gain: 400, fraction: 50 }];
  return rows.map(({ gain, fraction }) => {
    const sold = new Decimal(remaining).mul(fraction).div(100).floor().toNumber();
    remaining -= sold;
    return { gain, fraction, sold, remaining };
  });
}

function stageKey(value: string) {
  return value.length <= 80 && /^\d+(?:\.\d+)?(?:[Ee][+-]?\d{1,2})?$/.test(value) ? new Decimal(value).toString() : null;
}

export function profitSteps(config: Snapshot, cycle?: Cycle | null) {
  if (!config.take_profit_enabled || !config.steps.length) return [];
  const completed = new Set(cycle?.completed.map(stageKey));
  const unavailable = new Set(cycle?.unavailable.map(stageKey));
  const partial = new Set(Object.entries(cycle?.stage_fills ?? {}).filter(([, count]) => count > 0).map(([key]) => stageKey(key)));
  const steps = [...config.steps];
  const last = new Decimal(steps[steps.length - 1].threshold);
  const every = new Decimal(config.repeat_every);
  if (every.gt(0)) {
    const recorded = new Set([...completed, ...unavailable, ...partial]);
    const repeats = [...recorded].filter((key): key is string => {
      if (!key) return false;
      const delta = new Decimal(key).minus(last);
      return delta.gt(0) && delta.mod(every).isZero();
    });
    repeats.sort((a, b) => new Decimal(a).cmp(b));
    for (const threshold of repeats) steps.push({ threshold, fraction: config.repeat_fraction });
  }
  return steps.map(({ threshold, fraction }) => {
    const key = new Decimal(threshold).toString();
    const state = !cycle ? null : completed.has(key) ? "완료" : unavailable.has(key) ? "실행 불가" : partial.has(key) ? "부분 체결" : "대기";
    return { threshold, fraction, state };
  });
}
