import type { Finding, Snapshot } from '../engine/types';

export const scriptName = (f: Finding) => `remediate-${f.ruleId.toLowerCase()}-${f.resourceId}.sh`;

/** Shell script for one finding. It refuses to run in any account but the audited one. */
export function buildScript(f: Finding, snapshot: Snapshot): string {
  return `#!/usr/bin/env bash
#
# DriftGuard remediation: ${f.title}
# Rule:     ${f.ruleId}
# Resource: ${f.arn}
#
# Before you run this:
${f.steps.map((s, i) => `#   ${i + 1}. ${s}`).join('\n')}

set -euo pipefail

export AWS_REGION="${snapshot.region}"
export AWS_PAGER=""
EXPECTED_ACCOUNT="${snapshot.accountId}"

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
if [ "$ACCOUNT" != "$EXPECTED_ACCOUNT" ]; then
  echo "Signed in to account $ACCOUNT, but this script is for $EXPECTED_ACCOUNT. Nothing was changed." >&2
  exit 1
fi

read -r -p "Change ${f.resourceId} in account $ACCOUNT? Type yes: " CONFIRM
[ "$CONFIRM" = "yes" ] || exit 1

${f.commands.join('\n\n')}

echo "Done: ${f.resourceId}"
`;
}
