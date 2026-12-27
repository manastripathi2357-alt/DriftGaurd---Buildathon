import type { Snapshot } from '../engine/types';
import { allow, arns, openTrust, policy, publicRead } from './builders';

const account = '111122223333';
const region = 'ap-south-1';
const a = arns(region, account);

export const fintech: Snapshot = {
  id: 'fintech-prod',
  name: 'FinTech Prod',
  region,
  accountId: account,
  summary: 'Regulated payments workload',
  capturedAt: '2026-12-20T06:00:00Z',
  resources: [
    { kind: 'ec2', id: 'i-0a41c7e29b3d58f10', arn: a.ec2('instance', 'i-0a41c7e29b3d58f10'), name: 'payments-api', tf: 'payments_api', instanceType: 'm5.2xlarge', production: true, avgCpu: 34, maxCpu: 61, scheduled: false },
    { kind: 'ec2', id: 'i-0b72d9f14c6e80a35', arn: a.ec2('instance', 'i-0b72d9f14c6e80a35'), name: 'ledger-batch-worker', tf: 'ledger_batch_worker', instanceType: 'm5.4xlarge', production: true, avgCpu: 6, maxCpu: 15, scheduled: false },
    { kind: 'ec2', id: 'i-0c93e1a05d7f92b46', arn: a.ec2('instance', 'i-0c93e1a05d7f92b46'), name: 'fraud-scoring', tf: 'fraud_scoring', instanceType: 'c5.2xlarge', production: true, avgCpu: 41, maxCpu: 66, scheduled: false },

    { kind: 'rds', id: 'core-ledger-prod', arn: a.rds('core-ledger-prod'), name: 'core-ledger-prod', tf: 'core_ledger', instanceClass: 'db.r5.2xlarge', engine: 'postgres', multiAz: true, baselineMultiAz: true, maxCpu: 58 },
    { kind: 'rds', id: 'settlement-prod', arn: a.rds('settlement-prod'), name: 'settlement-prod', tf: 'settlement', instanceClass: 'db.r5.2xlarge', engine: 'postgres', multiAz: true, baselineMultiAz: true, maxCpu: 14 },
    { kind: 'rds', id: 'reporting-replica', arn: a.rds('reporting-replica'), name: 'reporting-replica', tf: 'reporting_replica', instanceClass: 'db.r5.2xlarge', engine: 'postgres', multiAz: true, baselineMultiAz: false, maxCpu: 47 },
    { kind: 'rds', id: 'kyc-archive', arn: a.rds('kyc-archive'), name: 'kyc-archive', tf: 'kyc_archive', instanceClass: 'db.m5.xlarge', engine: 'postgres', multiAz: true, baselineMultiAz: false, maxCpu: 39 },

    { kind: 'ebs-volume', id: 'vol-0d15f3b28e6a94c57', arn: a.ec2('volume', 'vol-0d15f3b28e6a94c57'), name: 'old-ledger-data', tf: 'old_ledger_data', sizeGb: 500, volumeType: 'gp3', attachedTo: null, detachedDays: 47 },
    { kind: 'ebs-volume', id: 'vol-0e26a4c39f7b05d68', arn: a.ec2('volume', 'vol-0e26a4c39f7b05d68'), name: 'payments-api-data', tf: 'payments_api_data', sizeGb: 2000, volumeType: 'gp2', attachedTo: 'payments-api', detachedDays: 0 },

    { kind: 'nat', id: 'nat-0f37b5d40a8c16e79', arn: a.ec2('natgateway', 'nat-0f37b5d40a8c16e79'), name: 'prod-egress-a', tf: 'prod_egress_a', vpcId: 'vpc-0a1b2c3d4e5f60718', subnetId: 'subnet-0a1b2c3d4e5f60719', processedGb: 11400, s3Gb: 9200 },

    { kind: 's3', id: 'finpay-kyc-documents', arn: a.s3('finpay-kyc-documents'), name: 'finpay-kyc-documents', tf: 'kyc_documents', policy: publicRead('finpay-kyc-documents'), blockPublicAccess: false, intendedReader: { principal: { AWS: a.iam('role', 'kyc-review-service') } }, dataClass: 'customer identity documents', coldGb: 420, hasLifecycle: true },
    { kind: 's3', id: 'finpay-statements', arn: a.s3('finpay-statements'), name: 'finpay-statements', tf: 'statements', policy: policy(), blockPublicAccess: true, intendedReader: { principal: { AWS: a.iam('role', 'statement-service') } }, dataClass: 'account statements', coldGb: 18000, hasLifecycle: false },

    {
      kind: 'iam-policy', id: 'payments-deploy-policy', arn: a.iam('policy', 'payments-deploy-policy'), name: 'payments-deploy-policy', tf: 'payments_deploy', attachedTo: 'payments-deploy-role',
      policy: policy(allow('*', '*')),
      observed: [
        { sid: 'DeployPaymentsService', actions: ['ecs:DescribeServices', 'ecs:UpdateService'], resources: [a.regional('ecs', 'service/prod/payments-api')] },
        { sid: 'ReadReleaseArtifacts', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::finpay-releases/payments/*'] },
      ],
    },
    {
      kind: 'iam-policy', id: 'ci-pipeline-policy', arn: a.iam('policy', 'ci-pipeline-policy'), name: 'ci-pipeline-policy', tf: 'ci_pipeline', attachedTo: 'ci-pipeline-role',
      policy: policy(allow(['lambda:CreateFunction', 'lambda:UpdateFunctionCode', 'iam:PassRole'], '*')),
      observed: [
        { sid: 'UpdateFunctions', actions: ['lambda:CreateFunction', 'lambda:UpdateFunctionCode'], resources: [a.regional('lambda', 'function:finpay-*')] },
        { sid: 'PassLambdaRoleOnly', actions: ['iam:PassRole'], resources: [a.iam('role', 'finpay-lambda-exec')], condition: { StringEquals: { 'iam:PassedToService': 'lambda.amazonaws.com' } } },
      ],
    },
    { kind: 'iam-trust', id: 'partner-recon-role', arn: a.iam('role', 'partner-recon-role'), name: 'partner-recon-role', tf: 'partner_recon', policy: openTrust, partnerAccount: '444455556666', externalId: 'finpay-recon-7f3a91c2' },
    {
      kind: 'iam-policy', id: 'analytics-readers-policy', arn: a.iam('policy', 'analytics-readers-policy'), name: 'analytics-readers-policy', tf: 'analytics_readers', attachedTo: 'analytics-readers',
      policy: policy(allow('s3:*', '*')),
      observed: [
        { sid: 'ListAnalyticsBucket', actions: ['s3:ListBucket'], resources: ['arn:aws:s3:::finpay-analytics'] },
        { sid: 'ReadAnalyticsObjects', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::finpay-analytics/*'] },
      ],
    },
    {
      kind: 'iam-policy', id: 'support-tooling-policy', arn: a.iam('policy', 'support-tooling-policy'), name: 'support-tooling-policy', tf: 'support_tooling', attachedTo: 'support-tooling-role',
      policy: policy(allow(['dynamodb:GetItem', 'dynamodb:Query', 'dynamodb:PutItem', 'dynamodb:DeleteItem'], a.regional('dynamodb', 'table/support-cases'))),
      observed: [{ sid: 'ReadSupportCases', actions: ['dynamodb:GetItem', 'dynamodb:Query'], resources: [a.regional('dynamodb', 'table/support-cases')] }],
    },
    {
      kind: 'iam-policy', id: 'ledger-read-policy', arn: a.iam('policy', 'ledger-read-policy'), name: 'ledger-read-policy', tf: 'ledger_read', attachedTo: 'ledger-read-role',
      policy: policy(allow(['rds-data:ExecuteStatement'], a.regional('rds', 'cluster:ledger-read'))),
      observed: [{ sid: 'ReadLedger', actions: ['rds-data:ExecuteStatement'], resources: [a.regional('rds', 'cluster:ledger-read')] }],
    },
    { kind: 'iam-key', id: 'svc-settlement-export', arn: a.iam('user', 'svc-settlement-export'), name: 'svc-settlement-export', tf: 'settlement_export', keyId: 'AKIAIOSFODNN1EXAMPLE', ageDays: 412, lastUsedDays: 1 },
    {
      kind: 'iam-group', id: 'finance-ops', arn: a.iam('group', 'finance-ops'), name: 'finance-ops', tf: 'finance_ops', consoleUsers: 14, usersWithoutMfa: 5,
      policy: policy(allow(['ce:GetCostAndUsage', 'budgets:ViewBudget'], '*', 'ViewBilling')),
    },
  ],
};
