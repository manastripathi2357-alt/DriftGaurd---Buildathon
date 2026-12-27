import { healthLabel, type Metrics } from '../engine/audit';
import type { Finding, Snapshot } from '../engine/types';
import { money } from '../lib/format';
import { reportDate } from '../lib/report';
import { SeverityBadge } from './badges';

interface Props {
  snapshot: Snapshot;
  findings: Finding[];
  fixed: ReadonlySet<string>;
  metrics: Metrics;
}

/** Hidden on screen. Replaces the console when printing or saving as PDF. */
export function PrintReport({ snapshot, findings, fixed, metrics }: Props) {
  const ordered = [...findings.filter((f) => !fixed.has(f.id)), ...findings.filter((f) => fixed.has(f.id))];
  const kpis = [
    ['Monthly wasted spend', money(metrics.monthlyWaste)],
    ['Potential annual savings', money(metrics.annualSavings)],
    ['Critical IAM drifts', String(metrics.criticalIam)],
    ['Posture health score', `${metrics.healthScore}/100, ${healthLabel(metrics.healthScore)}`],
  ];
  return (
    <article className="hidden text-[11px] leading-[1.45] print:block">
      <h1 className="text-xl font-semibold">DriftGuard audit report: {snapshot.name}</h1>
      <p className="mt-1 text-muted">
        {snapshot.region}, account {snapshot.accountId} (synthetic), snapshot of {reportDate(snapshot)}
      </p>

      <dl className="mt-4 grid grid-cols-4 gap-4 border-y border-line py-3">
        {kpis.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="text-base font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-5 text-sm font-semibold">Prioritized findings</h2>
      <table className="mt-2 w-full text-left">
        <thead className="text-muted">
          <tr className="border-b border-slate-400">
            <th className="py-1 pr-2 font-medium">#</th>
            <th className="py-1 pr-2 font-medium">Severity</th>
            <th className="py-1 pr-2 font-medium">Finding</th>
            <th className="py-1 pr-2 text-right font-medium">Monthly</th>
            <th className="py-1 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((f, i) => (
            <tr key={f.id} className="break-inside-avoid border-b border-line align-top">
              <td className="py-1.5 pr-2">{i + 1}</td>
              <td className="py-1.5 pr-2">
                <SeverityBadge severity={f.severity} />
              </td>
              <td className="py-1.5 pr-2">
                {f.title}
                <div className="font-mono text-[9px] text-muted">
                  {f.service} {f.resourceId}
                </div>
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{f.monthlySavings > 0 ? money(f.monthlySavings) : 'Access risk'}</td>
              <td className="py-1.5">{fixed.has(f.id) ? 'Simulated Fix Applied' : 'Open'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-6 break-after-avoid text-sm font-semibold">Remediation</h2>
      {ordered.map((f, i) => (
        <section key={f.id} className="mt-3 break-inside-avoid border-t border-line pt-3">
          <h3 className="text-xs font-semibold">
            {i + 1}. {f.title}
          </h3>
          <p className="break-all font-mono text-[9px] text-muted">{f.arn}</p>
          <p className="mt-1">{f.rootCause}</p>
          {f.math && (
            <p className="mt-1">
              {f.math.current.label} {money(f.math.current.monthly, 2)} → {f.math.proposed.label} {money(f.math.proposed.monthly, 2)} ={' '}
              <strong>{money(f.monthlySavings, 2)} saved per month</strong>
            </p>
          )}
          <ol className="mt-1 list-decimal pl-4">
            {f.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <pre className="mt-2 whitespace-pre-wrap break-all rounded border border-line bg-canvas p-2 font-mono text-[9px] leading-[1.4]">
            {f.terraform.after}
          </pre>
        </section>
      ))}

      <p className="mt-5 border-t border-line pt-2 text-muted">
        Based on synthetic data and approximate on-demand rates. Simulated fixes change this report only.
      </p>
    </article>
  );
}
