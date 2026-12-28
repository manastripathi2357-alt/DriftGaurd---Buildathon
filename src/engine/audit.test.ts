import { describe, expect, it } from 'vitest';
import { SNAPSHOTS } from '../data';
import { diffLines } from '../lib/diff';
import { buildScript } from '../lib/script';
import { searchFindings } from '../lib/search';
import { auditSnapshot, computeMetrics } from './audit';
import { rightSize } from './pricing';

const NONE = new Set<string>();

describe.each(SNAPSHOTS)('$name', (snapshot) => {
  const findings = auditSnapshot(snapshot);

  it('is deterministic with unique finding IDs', () => {
    expect(auditSnapshot(snapshot)).toEqual(findings);
    expect(new Set(findings.map((f) => f.id)).size).toBe(findings.length);
  });

  it('has savings that match the cost math', () => {
    for (const f of findings) {
      const expected = f.math ? f.math.current.monthly - f.math.proposed.monthly : 0;
      expect(f.monthlySavings).toBeCloseTo(expected, 2);
      expect(f.monthlySavings > 0).toBe(f.category === 'cost');
    }
  });

  it('counts at most one cost finding per resource', () => {
    const ids = findings.filter((f) => f.category === 'cost').map((f) => f.resourceId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every finding two real patches and a script', () => {
    for (const f of findings) {
      for (const patch of [f.terraform, f.config]) {
        expect(patch.after).not.toBe(patch.before);
        expect(patch.before + patch.after).not.toMatch(/REPLACE|TODO|PLACEHOLDER|undefined|…/);
      }
      expect(() => [JSON.parse(f.config.before), JSON.parse(f.config.after)]).not.toThrow();
      const script = buildScript(f, snapshot);
      expect(script.startsWith('#!/usr/bin/env bash\n')).toBe(true);
      expect(script).toContain(snapshot.accountId);
      expect(script).not.toMatch(/undefined|\r/);
    }
  });

  it('proposes policies with no wildcard action or principal', () => {
    for (const f of findings.filter((x) => x.category === 'iam')) {
      const statements = JSON.parse(f.config.after).Statement ?? [];
      for (const s of statements.filter((x: { Effect: string }) => x.Effect === 'Allow')) {
        expect([s.Action].flat().some((x: string) => x.endsWith('*'))).toBe(false);
        expect(s.Principal).not.toBe('*');
        expect(s.Principal?.AWS).not.toBe('*');
      }
    }
  });

  it('starts below 60 without clamping and reaches 100 when all is fixed', () => {
    const start = computeMetrics(findings, NONE);
    expect(start.healthScore).toBeGreaterThan(0);
    expect(start.healthScore).toBeLessThan(60);
    const done = computeMetrics(findings, new Set(findings.map((f) => f.id)));
    expect(done).toMatchObject({ healthScore: 100, monthlyWaste: 0, criticalIam: 0, openCount: 0 });
  });
});

it('prices the m5.2xlarge to m5.large resize at $210 per month in us-east-1', () => {
  const f = auditSnapshot(SNAPSHOTS[1]).find((x) => x.resourceName === 'background-worker');
  expect(f?.math?.current.monthly).toBe(280.32);
  expect(f?.math?.proposed.monthly).toBe(70.08);
  expect(f?.monthlySavings).toBe(210.24);
});

it('right-sizes only when projected peak CPU stays at or under 70%', () => {
  expect(rightSize('m5.2xlarge', 36).type).toBe('m5.2xlarge');
  expect(rightSize('m5.2xlarge', 35).type).toBe('m5.xlarge');
});

it('aligns changed lines side by side', () => {
  const rows = diffLines('a\nb\nc', 'a\nx\nc');
  expect(rows).toHaveLength(3);
  expect(rows[1]).toEqual({
    left: { number: 2, text: 'b', changed: true },
    right: { number: 2, text: 'x', changed: true },
  });
});

describe('search', () => {
  const findings = auditSnapshot(SNAPSHOTS[0]);
  const rules = (q: string) => searchFindings(findings, q).map((f) => f.ruleId);

  it('finds the words the interface uses', () => {
    expect(rules('wildcard')).toEqual(['IAM-001', 'IAM-002', 'IAM-003']);
    expect(rules('unrotated')).toEqual(['IAM-006']);
    expect(rules('high')).toHaveLength(7);
    expect(rules('medium')).toHaveLength(5);
    expect(rules('database')).toHaveLength(3);
  });

  it('keeps service names and IDs exact', () => {
    expect(rules('nat')).toEqual(['NAT-002']);
    expect(rules('ec2')).toEqual(['EC2-002']);
    expect(searchFindings(findings, 'i-0b72').map((f) => f.resourceName)).toEqual(['ledger-batch-worker']);
    expect(rules('zzz')).toEqual([]);
    expect(rules('***')).toEqual([]);
    expect(rules(' ')).toHaveLength(16);
  });
});
