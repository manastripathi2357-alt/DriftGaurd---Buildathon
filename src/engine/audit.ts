import { auditResource } from './rules';
import type { Finding, Service, Severity, Snapshot } from './types';

export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium'];

/** Points deducted from 100 for each open finding. */
export const SEVERITY_PENALTY: Record<Severity, number> = { critical: 8, high: 4, medium: 1.5 };

/** Runs every rule. Most severe first, then largest saving, then ID, so order is stable. */
export function auditSnapshot(snapshot: Snapshot): Finding[] {
  return snapshot.resources
    .flatMap((r) => auditResource(r, snapshot.region))
    .sort(
      (a, b) =>
        SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
        b.monthlySavings - a.monthlySavings ||
        a.id.localeCompare(b.id),
    );
}

export interface Metrics {
  monthlyWaste: number;
  annualSavings: number;
  criticalIam: number;
  healthScore: number;
  openCount: number;
  fixedCount: number;
  wasteByService: { service: Service; waste: number }[];
  openBySeverity: Record<Severity, number>;
}

export function computeMetrics(findings: Finding[], fixed: ReadonlySet<string>): Metrics {
  const open = findings.filter((f) => !fixed.has(f.id));
  const monthlyWaste = open.reduce((sum, f) => sum + f.monthlySavings, 0);
  const openBySeverity: Record<Severity, number> = { critical: 0, high: 0, medium: 0 };
  const waste = new Map<Service, number>();
  let penalty = 0;

  for (const f of open) {
    openBySeverity[f.severity] += 1;
    penalty += SEVERITY_PENALTY[f.severity];
    if (f.monthlySavings > 0) waste.set(f.service, (waste.get(f.service) ?? 0) + f.monthlySavings);
  }

  return {
    monthlyWaste,
    annualSavings: monthlyWaste * 12,
    criticalIam: open.filter((f) => f.category === 'iam' && f.severity === 'critical').length,
    healthScore: Math.max(0, Math.round(100 - penalty)),
    openCount: open.length,
    fixedCount: findings.length - open.length,
    wasteByService: [...waste].map(([service, w]) => ({ service, waste: w })).sort((a, b) => b.waste - a.waste),
    openBySeverity,
  };
}

export function healthLabel(score: number): string {
  if (score >= 85) return 'Healthy';
  if (score >= 60) return 'Moderate Risk';
  return 'Critical Risk - At Risk';
}
