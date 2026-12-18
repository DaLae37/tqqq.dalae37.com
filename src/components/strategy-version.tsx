import type { Overview } from "@/lib/contracts";
import { strategyIdentity, strategyVersionLabel } from "@/lib/strategy-reference";

export function StrategyVersion({ data }: { data: Overview }) {
  const { applied, transition } = strategyIdentity(data);
  return <span className="strip-version">
    {applied && <span><span className="strip-label">적용 전략</span> <b>v{applied}</b></span>}
    {(!applied || transition) && <span><span className="strip-label">설정 전략</span> <b>{strategyVersionLabel(data.status, "v")}</b></span>}
    {transition && <span>전략 전환 대기</span>}
  </span>;
}
