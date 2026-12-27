import { healthLabel, type Metrics } from '../engine/audit';
import type { Finding, Snapshot } from '../engine/types';
import { money } from './format';

const SEVERITY_LABEL = { critical: 'Critical', high: 'High', medium: 'Medium' } as const;
const cell = (text: string) => text.replace(/\|/g, '\\|');

export const reportDate = (snapshot: Snapshot) => snapshot.capturedAt.slice(0, 10);

export function buildMarkdownReport(
  snapshot: Snapshot,
  findings: Finding[],
  fixed: ReadonlySet<string>,
  metrics: Metrics,
): string {
  const status = (f: Finding) => (fixed.has(f.id) ? 'Simulated Fix Applied' : 'Open');
  const impact = (f: Finding) => (f.monthlySavings > 0 ? `${money(f.monthlySavings, 2)}/mo` : 'Access risk');
  const ordered = [...findings.filter((f) => !fixed.has(f.id)), ...findings.filter((f) => fixed.has(f.id))];

  const summary = `# DriftGuard audit report: ${snapshot.name}

- **Region:** ${snapshot.region}
- **Account:** ${snapshot.accountId} (synthetic)
- **Snapshot date:** ${reportDate(snapshot)}

> Based on synthetic data and approximate on-demand rates. Simulated fixes change this report only. No AWS resource was touched.

## Summary

| Metric | Value |
| --- | --- |
| Monthly wasted spend | ${money(metrics.monthlyWaste, 2)} |
| Potential annual savings | ${money(metrics.annualSavings, 2)} |
| Critical IAM drifts | ${metrics.criticalIam} |
| Posture health score | ${metrics.healthScore}/100 (${healthLabel(metrics.healthScore)}) |
| Findings | ${metrics.openCount} open, ${metrics.fixedCount} with simulated fix |

## Prioritized findings

| # | Severity | Finding | Service | Resource | Monthly impact | Status |
| --- | --- | --- | --- | --- | --- | --- |
${ordered
  .map(
    (f, i) =>
      `| ${i + 1} | ${SEVERITY_LABEL[f.severity]} | ${cell(f.title)} | ${f.service} | \`${f.resourceId}\` | ${impact(f)} | ${status(f)} |`,
  )
  .join('\n')}

## Remediation
`;

  const details = ordered.map((f, i) => {
    const math = f.math
      ? `
**Cost math**

| | Calculation | Monthly |
| --- | --- | --- |
| Now: ${cell(f.math.current.label)} | ${cell(f.math.current.formula)} | ${money(f.math.current.monthly, 2)} |
| After: ${cell(f.math.proposed.label)} | ${cell(f.math.proposed.formula)} | ${money(f.math.proposed.monthly, 2)} |
| **Saved** | | **${money(f.monthlySavings, 2)}** |
`
      : '';
    return `
### ${i + 1}. ${f.title}

- **Severity:** ${SEVERITY_LABEL[f.severity]}
- **Status:** ${status(f)}
- **Rule:** ${f.ruleId}
- **ARN:** \`${f.arn}\`
- **Baseline:** ${f.baseline}
- **Observed:** ${f.observed}

${f.rootCause}
${math}
**Steps**

${f.steps.map((s, n) => `${n + 1}. ${s}`).join('\n')}

**Terraform patch** (\`${f.terraform.filename}\`)

\`\`\`${f.terraform.language}
${f.terraform.after}
\`\`\`
`;
  });

  return summary + details.join('');
}

export function downloadText(filename: string, text: string, type = 'text/markdown'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API is unavailable on insecure origins and in some iframes.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}
