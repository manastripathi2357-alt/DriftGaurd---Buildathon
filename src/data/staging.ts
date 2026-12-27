import type { Snapshot } from '../engine/types';
import { allow, arns, openTrust, policy, roleRead } from './builders';

const account = '333344445555';
const region = 'ap-southeast-2';
const a = arns(region, account);

export const staging: Snapshot = {
  id: 'staging',
  name: 'Over-Provisioned Staging',
  region,
  accountId: account,
  summary: 'Always-on test environment',
  capturedAt: '2026-12-20T06:00:00Z',
  resources: [
    { kind: 'ec2', id: 'i-0c5a937e42bd468f1', arn: a.ec2('instance', 'i-0c5a937e42bd468f1'), name: 'ml-training-staging', tf: 'ml_training', instanceType: 'g5.12xlarge', production: false, avgCpu: 9, maxCpu: 48, scheduled: false },
    { kind: 'ec2', id: 'i-0d6ba48f53ce57902', arn: a.ec2('instance', 'i-0d6ba48f53ce57902'), name: 'inference-staging', tf: 'inference', instanceType: 'g4dn.2xlarge', production: false, avgCpu: 7, maxCpu: 33, scheduled: false },
    { kind: 'ec2', id: 'i-0e7cb59064df68a13', arn: a.ec2('instance', 'i-0e7cb59064df68a13'), name: 'staging-app-1', tf: 'staging_app_1', instanceType: 'm5.4xlarge', production: false, avgCpu: 3, maxCpu: 8, scheduled: false },
    { kind: 'ec2', id: 'i-0f8dc6a175e079b24', arn: a.ec2('instance', 'i-0f8dc6a175e079b24'), name: 'integration-runner', tf: 'integration_runner', instanceType: 'c5.4xlarge', production: false, avgCpu: 18, maxCpu: 57, scheduled: false },
    { kind: 'ec2', id: 'i-009ed7b286f18ac35', arn: a.ec2('instance', 'i-009ed7b286f18ac35'), name: 'qa-browser-grid', tf: 'qa_browser_grid', instanceType: 'c5.xlarge', production: false, avgCpu: 22, maxCpu: 63, scheduled: true },

    { kind: 'rds', id: 'staging-main', arn: a.rds('staging-main'), name: 'staging-main', tf: 'staging_main', instanceClass: 'db.m5.2xlarge', engine: 'postgres', multiAz: true, baselineMultiAz: false, maxCpu: 38 },
    { kind: 'rds', id: 'staging-analytics', arn: a.rds('staging-analytics'), name: 'staging-analytics', tf: 'staging_analytics', instanceClass: 'db.r5.xlarge', engine: 'postgres', multiAz: false, baselineMultiAz: false, maxCpu: 21 },

    { kind: 'ebs-volume', id: 'vol-01afe8c39702abd46', arn: a.ec2('volume', 'vol-01afe8c39702abd46'), name: 'training-scratch', tf: 'training_scratch', sizeGb: 2000, volumeType: 'gp3', attachedTo: null, detachedDays: 63 },
    { kind: 'ebs-volume', id: 'vol-02b0f9d4a813bce57', arn: a.ec2('volume', 'vol-02b0f9d4a813bce57'), name: 'staging-app-data', tf: 'staging_app_data', sizeGb: 800, volumeType: 'gp2', attachedTo: 'staging-app-1', detachedDays: 0 },
    { kind: 'ebs-snapshots', id: 'snap-03c10ae5b924cdf68', arn: a.ec2('snapshot', 'snap-03c10ae5b924cdf68'), name: 'pre-upgrade', tf: 'pre_upgrade', count: 42, totalGb: 6400, oldestDays: 517, sourceVolumeExists: false },
    { kind: 'ebs-snapshots', id: 'snap-04d21bf6ca35de079', arn: a.ec2('snapshot', 'snap-04d21bf6ca35de079'), name: 'load-test-seed', tf: 'load_test_seed', count: 9, totalGb: 1800, oldestDays: 233, sourceVolumeExists: false },

    { kind: 'nat', id: 'nat-05e32c07db46ef18a', arn: a.ec2('natgateway', 'nat-05e32c07db46ef18a'), name: 'staging-egress-c', tf: 'staging_egress_c', vpcId: 'vpc-0d4e5f60718293a4b', subnetId: 'subnet-0d4e5f60718293a4c', processedGb: 1.8, s3Gb: 0 },

    { kind: 's3', id: 'acme-staging-assets', arn: a.s3('acme-staging-assets'), name: 'acme-staging-assets', tf: 'staging_assets', policy: roleRead('acme-staging-assets', a.iam('role', 'staging-app')), blockPublicAccess: true, intendedReader: { principal: { AWS: a.iam('role', 'staging-app') } }, dataClass: 'test assets', coldGb: 200, hasLifecycle: false },

    {
      kind: 'iam-policy', id: 'staging-developers-policy', arn: a.iam('policy', 'staging-developers-policy'), name: 'staging-developers-policy', tf: 'staging_developers', attachedTo: 'staging-developers',
      policy: policy(allow('*', '*')),
      observed: [
        { sid: 'ReadLogs', actions: ['logs:FilterLogEvents', 'logs:GetLogEvents'], resources: [a.regional('logs', 'log-group:/staging/*')] },
        { sid: 'RestartStagingServices', actions: ['ecs:UpdateService'], resources: [a.regional('ecs', 'service/staging/*')] },
      ],
    },
    {
      kind: 'iam-policy', id: 'terraform-runner-policy', arn: a.iam('policy', 'terraform-runner-policy'), name: 'terraform-runner-policy', tf: 'terraform_runner', attachedTo: 'terraform-runner-role',
      policy: policy(allow(['iam:*', 'ec2:*'], '*')),
      observed: [
        { sid: 'ManageStagingInstances', actions: ['ec2:StartInstances', 'ec2:StopInstances'], resources: [a.ec2('instance', '*')], condition: { StringEquals: { 'aws:ResourceTag/Environment': 'staging' } } },
        { sid: 'PassStagingAppRole', actions: ['iam:PassRole'], resources: [a.iam('role', 'staging-app')], condition: { StringEquals: { 'iam:PassedToService': 'ec2.amazonaws.com' } } },
      ],
    },
    { kind: 'iam-trust', id: 'vendor-loadtest-role', arn: a.iam('role', 'vendor-loadtest-role'), name: 'vendor-loadtest-role', tf: 'vendor_loadtest', policy: openTrust, partnerAccount: '555566667777', externalId: 'staging-loadtest-4b8e02d6' },
    {
      kind: 'iam-policy', id: 'qa-automation-policy', arn: a.iam('policy', 'qa-automation-policy'), name: 'qa-automation-policy', tf: 'qa_automation', attachedTo: 'qa-automation-role',
      policy: policy(allow('sqs:*', '*')),
      observed: [{ sid: 'UseTestQueues', actions: ['sqs:SendMessage', 'sqs:ReceiveMessage', 'sqs:DeleteMessage'], resources: [a.regional('sqs', 'staging-*')] }],
    },
    { kind: 'iam-key', id: 'svc-artifact-sync', arn: a.iam('user', 'svc-artifact-sync'), name: 'svc-artifact-sync', tf: 'artifact_sync', keyId: 'AKIAIOSFODNN3EXAMPLE', ageDays: 143, lastUsedDays: 6 },
  ],
};
