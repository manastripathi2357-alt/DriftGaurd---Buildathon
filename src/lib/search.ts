import type { Finding, Service } from '../engine/types';

/** Everyday words people use for each service. */
const SERVICE_WORDS: Record<Service, string> = {
  EC2: 'instance compute server',
  RDS: 'database postgres',
  S3: 'bucket storage object',
  IAM: 'identity access permission policy',
  EBS: 'volume disk storage snapshot',
  NAT: 'gateway network',
};

/** Words the interface uses for a rule that its title does not contain. */
const RULE_WORDS: Record<string, string> = {
  'IAM-001': 'wildcard over-privileged',
  'IAM-002': 'wildcard over-privileged',
  'IAM-003': 'wildcard over-privileged',
  'IAM-006': 'unrotated stale',
  'EC2-002': 'over-provisioned rightsize',
  'RDS-002': 'over-provisioned rightsize',
};

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function matches(f: Finding, query: string): boolean {
  const identifiers = [f.resourceId, f.resourceName, f.arn, f.ruleId, f.title];
  if (query.length > 3 && identifiers.some((v) => v.toLowerCase().includes(query))) return true;
  // Compare from the start of words, so "nat" does not hit "unattached".
  const category = f.category === 'cost' ? 'cost waste' : 'iam drift';
  const haystack = words(
    [f.title, f.observed, f.resourceId, f.resourceName, f.ruleId, f.service, f.severity, category, SERVICE_WORDS[f.service], RULE_WORDS[f.ruleId] ?? ''].join(' '),
  );
  return words(query).every((w) => haystack.some((h) => h.startsWith(w)));
}

export function searchFindings(findings: Finding[], input: string): Finding[] {
  const query = input.trim().toLowerCase();
  if (!query) return findings;
  const byService = findings.filter((f) => f.service.toLowerCase() === query);
  return byService.length > 0 ? byService : findings.filter((f) => words(query).length > 0 && matches(f, query));
}
