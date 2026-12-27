import type { Snapshot } from '../engine/types';
import { allow, arns, policy, publicRead } from './builders';

const account = '222233334444';
const region = 'us-east-1';
const a = arns(region, account);

export const saas: Snapshot = {
  id: 'early-saas',
  name: 'Early-Stage SaaS',
  region,
  accountId: account,
  summary: 'Fast-moving startup account',
  capturedAt: '2026-12-20T06:00:00Z',
  resources: [
    { kind: 'ec2', id: 'i-01a5e8c3f7029bd46', arn: a.ec2('instance', 'i-01a5e8c3f7029bd46'), name: 'web-api', tf: 'web_api', instanceType: 't3.large', production: true, avgCpu: 29, maxCpu: 64, scheduled: false },
    { kind: 'ec2', id: 'i-02b6f9d4a813ace57', arn: a.ec2('instance', 'i-02b6f9d4a813ace57'), name: 'background-worker', tf: 'background_worker', instanceType: 'm5.2xlarge', production: true, avgCpu: 4, maxCpu: 11, scheduled: false },
    { kind: 'ec2', id: 'i-03c70ae5b924bdf68', arn: a.ec2('instance', 'i-03c70ae5b924bdf68'), name: 'load-test-runner', tf: 'load_test_runner', instanceType: 'c5.4xlarge', production: false, avgCpu: 0.3, maxCpu: 1.2, scheduled: false },
    { kind: 'ec2', id: 'i-04d81bf6ca35ce079', arn: a.ec2('instance', 'i-04d81bf6ca35ce079'), name: 'investor-demo', tf: 'investor_demo', instanceType: 'm5.xlarge', production: false, avgCpu: 0.6, maxCpu: 2.1, scheduled: false },

    { kind: 'rds', id: 'app-primary', arn: a.rds('app-primary'), name: 'app-primary', tf: 'app_primary', instanceClass: 'db.m5.large', engine: 'postgres', multiAz: false, baselineMultiAz: false, maxCpu: 52 },
    { kind: 'rds', id: 'metrics-sandbox', arn: a.rds('metrics-sandbox'), name: 'metrics-sandbox', tf: 'metrics_sandbox', instanceClass: 'db.m5.large', engine: 'postgres', multiAz: true, baselineMultiAz: false, maxCpu: 40 },

    { kind: 'nat', id: 'nat-05e92c07db46df18a', arn: a.ec2('natgateway', 'nat-05e92c07db46df18a'), name: 'main-egress', tf: 'main_egress', vpcId: 'vpc-0b2c3d4e5f6071829', subnetId: 'subnet-0b2c3d4e5f607182a', processedGb: 3900, s3Gb: 2600 },
    { kind: 'nat', id: 'nat-06fa3d18ec57e029b', arn: a.ec2('natgateway', 'nat-06fa3d18ec57e029b'), name: 'old-vpc-egress-a', tf: 'old_vpc_egress_a', vpcId: 'vpc-0c3d4e5f60718293a', subnetId: 'subnet-0c3d4e5f60718293b', processedGb: 0, s3Gb: 0 },
    { kind: 'nat', id: 'nat-070b4e29fd68f13ac', arn: a.ec2('natgateway', 'nat-070b4e29fd68f13ac'), name: 'old-vpc-egress-b', tf: 'old_vpc_egress_b', vpcId: 'vpc-0c3d4e5f60718293a', subnetId: 'subnet-0c3d4e5f60718293c', processedGb: 0.4, s3Gb: 0 },

    { kind: 'ebs-volume', id: 'vol-081c5f3a0e79024bd', arn: a.ec2('volume', 'vol-081c5f3a0e79024bd'), name: 'mongo-migration', tf: 'mongo_migration', sizeGb: 1000, volumeType: 'gp2', attachedTo: null, detachedDays: 131 },
    { kind: 'ebs-volume', id: 'vol-092d604b1f8a135ce', arn: a.ec2('volume', 'vol-092d604b1f8a135ce'), name: 'elastic-old-node', tf: 'elastic_old_node', sizeGb: 500, volumeType: 'gp3', attachedTo: null, detachedDays: 88 },
    { kind: 'ebs-volume', id: 'vol-0a3e715c209b246df', arn: a.ec2('volume', 'vol-0a3e715c209b246df'), name: 'web-api-root', tf: 'web_api_root', sizeGb: 100, volumeType: 'gp3', attachedTo: 'web-api', detachedDays: 0 },
    { kind: 'ebs-snapshots', id: 'snap-0b4f826d31ac357e0', arn: a.ec2('snapshot', 'snap-0b4f826d31ac357e0'), name: 'mongo-backup', tf: 'mongo_backup', count: 16, totalGb: 1240, oldestDays: 402, sourceVolumeExists: false },

    { kind: 's3', id: 'launchly-user-uploads', arn: a.s3('launchly-user-uploads'), name: 'launchly-user-uploads', tf: 'user_uploads', policy: publicRead('launchly-user-uploads'), blockPublicAccess: false, intendedReader: { principal: { Service: 'cloudfront.amazonaws.com' }, condition: { StringEquals: { 'AWS:SourceArn': `arn:aws:cloudfront::${account}:distribution/E1EXAMPLE2SAAS` } } }, dataClass: 'customer uploads', coldGb: 310, hasLifecycle: false },
    { kind: 's3', id: 'launchly-db-backups', arn: a.s3('launchly-db-backups'), name: 'launchly-db-backups', tf: 'db_backups', policy: publicRead('launchly-db-backups'), blockPublicAccess: false, intendedReader: { principal: { AWS: a.iam('role', 'backup-restore') } }, dataClass: 'database backups', coldGb: 4800, hasLifecycle: false },

    {
      kind: 'iam-policy', id: 'app-server-policy', arn: a.iam('policy', 'app-server-policy'), name: 'app-server-policy', tf: 'app_server', attachedTo: 'app-server-role',
      policy: policy(allow('*', '*')),
      observed: [
        { sid: 'ReadWriteUploads', actions: ['s3:GetObject', 's3:PutObject'], resources: ['arn:aws:s3:::launchly-user-uploads/*'] },
        { sid: 'SendJobs', actions: ['sqs:SendMessage'], resources: [a.regional('sqs', 'background-jobs')] },
        { sid: 'ReadAppSecret', actions: ['secretsmanager:GetSecretValue'], resources: [a.regional('secretsmanager', 'secret:app/production-*')] },
      ],
    },
    {
      kind: 'iam-policy', id: 'webhook-lambda-policy', arn: a.iam('policy', 'webhook-lambda-policy'), name: 'webhook-lambda-policy', tf: 'webhook_lambda', attachedTo: 'webhook-lambda-role',
      policy: policy(allow('dynamodb:*', '*')),
      observed: [{ sid: 'WriteWebhookEvents', actions: ['dynamodb:PutItem', 'dynamodb:GetItem'], resources: [a.regional('dynamodb', 'table/webhook-events')] }],
    },
    { kind: 'iam-key', id: 'github-deploy', arn: a.iam('user', 'github-deploy'), name: 'github-deploy', tf: 'github_deploy', keyId: 'AKIAIOSFODNN2EXAMPLE', ageDays: 268, lastUsedDays: 0 },
  ],
};
