import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { healthLabel, type Metrics } from '../engine/audit';
import { money } from '../lib/format';
import { useAnimatedNumber } from '../lib/motion';
import { Pill } from './badges';

interface Props {
  current: Metrics;
  /** Metrics before any simulated fix. */
  original: Metrics;
  costFindings: number;
  waste30DaysAgo: number;
}

function Card({ label, badge, children, note }: { label: string; badge?: ReactNode; children: ReactNode; note: ReactNode }) {
  return (
    <div className="card flex flex-col px-4 py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="whitespace-nowrap text-[30px] font-bold leading-9 tracking-tight tabular-nums">{children}</span>
        {badge}
      </dd>
      <dd className="mt-auto pt-1 text-sm text-muted">{note}</dd>
    </div>
  );
}

const Unit = ({ children }: { children: ReactNode }) => (
  <span className="text-base font-normal tracking-normal text-muted">{children}</span>
);

export function KpiStrip({ current, original, costFindings, waste30DaysAgo }: Props) {
  const monthly = useAnimatedNumber(current.monthlyWaste);
  const score = useAnimatedNumber(current.healthScore);
  const simulating = current.fixedCount > 0;
  const trend = Math.round((current.monthlyWaste / waste30DaysAgo - 1) * 100);
  const saved = original.monthlyWaste - current.monthlyWaste;
  const label = healthLabel(current.healthScore);
  const scoreColor = current.healthScore >= 85 ? 'text-ok-ink' : current.healthScore >= 60 ? 'text-high-ink' : 'text-critical-ink';

  return (
    <dl aria-label="Key metrics" className="grid gap-3 sm:grid-cols-2 desk:grid-cols-4">
      <Card
        label="Monthly Wasted Spend"
        badge={
          <Pill tone={trend <= 0 ? 'ok' : 'critical'}>
            {trend > 0 ? '+' : ''}
            {trend}% {saved > 0 ? 'with simulated fixes' : 'in last 30d'}
          </Pill>
        }
        note={`${costFindings} open cost ${costFindings === 1 ? 'finding' : 'findings'}`}
      >
        {money(monthly)}
        <Unit> /mo</Unit>
      </Card>

      <Card
        label="Potential Annual Savings"
        note={<Pill tone="ok">Projected dynamic cost recovery</Pill>}
      >
        {money(monthly * 12)}
        <Unit> /yr</Unit>
      </Card>

      <Card
        label="Critical IAM Drifts"
        badge={
          current.criticalIam > 0 ? (
            <Pill tone="critical">
              <AlertTriangle className="size-3.5" aria-hidden />
              Action Required
            </Pill>
          ) : (
            <Pill tone="ok">
              <CheckCircle2 className="size-3.5" aria-hidden />
              Resolved
            </Pill>
          )
        }
        note="Wildcard access, open trust & public buckets"
      >
        {current.criticalIam} <Unit>Active / {original.criticalIam} Total</Unit>
      </Card>

      <Card
        label="Infrastructure Posture Score"
        badge={<span className={`text-[15px] font-bold transition-colors duration-300 ${scoreColor}`}>{label}</span>}
        note={
          <span
            className="relative mb-1.5 mt-1 block h-2 overflow-hidden rounded-full"
            style={{ background: 'linear-gradient(90deg, #DC2626, #D97706 55%, #059669)' }}
            role="img"
            aria-label={`${current.healthScore} out of 100${simulating ? `, up from ${original.healthScore}` : ''}`}
          >
            {/* Covers the part of the gradient that has not been earned. */}
            <span
              className="absolute inset-y-0 right-0 bg-slate-200 transition-[width] duration-500 ease-soft"
              style={{ width: `${100 - current.healthScore}%` }}
            />
          </span>
        }
      >
        {Math.round(score)}
        <Unit> / 100</Unit>
      </Card>
    </dl>
  );
}
