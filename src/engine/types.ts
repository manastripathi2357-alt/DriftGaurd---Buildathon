export type Severity = 'critical' | 'high' | 'medium';
export type Category = 'iam' | 'cost';
export type Service = 'EC2' | 'RDS' | 'S3' | 'IAM' | 'EBS' | 'NAT';
export type Region = 'ap-south-1' | 'us-east-1' | 'ap-southeast-2';

/* ---------- IAM documents ---------- */

export interface PolicyStatement {
  Sid?: string;
  Effect: 'Allow' | 'Deny';
  Principal?: string | Record<string, string | string[]>;
  Action?: string | string[];
  NotAction?: string[];
  Resource?: string | string[];
  Condition?: Record<string, Record<string, string | string[]>>;
}

export interface PolicyDocument {
  Version: '2012-10-17';
  Statement: PolicyStatement[];
}

/* ---------- Snapshot resources ---------- */

interface BaseResource {
  /** AWS resource ID, or the name for IAM and S3. */
  id: string;
  arn: string;
  name: string;
  /** Local name used in generated Terraform. */
  tf: string;
}

export interface Ec2Resource extends BaseResource {
  kind: 'ec2';
  instanceType: string;
  production: boolean;
  /** 30-day CPU utilisation, percent. */
  avgCpu: number;
  maxCpu: number;
  /** True when an off-hours stop schedule already exists. */
  scheduled: boolean;
}

export interface RdsResource extends BaseResource {
  kind: 'rds';
  instanceClass: string;
  engine: string;
  multiAz: boolean;
  /** Multi-AZ setting in the approved baseline. */
  baselineMultiAz: boolean;
  maxCpu: number;
}

export interface EbsVolumeResource extends BaseResource {
  kind: 'ebs-volume';
  sizeGb: number;
  volumeType: 'gp2' | 'gp3';
  attachedTo: string | null;
  detachedDays: number;
}

export interface EbsSnapshotSetResource extends BaseResource {
  kind: 'ebs-snapshots';
  count: number;
  totalGb: number;
  oldestDays: number;
  sourceVolumeExists: boolean;
}

export interface NatResource extends BaseResource {
  kind: 'nat';
  vpcId: string;
  subnetId: string;
  processedGb: number;
  /** Share of processedGb whose destination is S3 in the same region. */
  s3Gb: number;
}

export interface S3Resource extends BaseResource {
  kind: 's3';
  policy: PolicyDocument;
  blockPublicAccess: boolean;
  /** The only principal that should read the bucket. */
  intendedReader: { principal: Record<string, string>; condition?: PolicyStatement['Condition'] };
  dataClass: string;
  /** GB in Standard not read for 60+ days. */
  coldGb: number;
  hasLifecycle: boolean;
}

export interface ObservedUsage {
  sid: string;
  actions: string[];
  resources: string[];
  condition?: PolicyStatement['Condition'];
}

export interface IamPolicyResource extends BaseResource {
  kind: 'iam-policy';
  attachedTo: string;
  policy: PolicyDocument;
  /** Calls actually made in the last 90 days, from access history. */
  observed: ObservedUsage[];
}

export interface IamTrustResource extends BaseResource {
  kind: 'iam-trust';
  policy: PolicyDocument;
  partnerAccount: string;
  externalId: string;
}

export interface IamAccessKeyResource extends BaseResource {
  kind: 'iam-key';
  keyId: string;
  ageDays: number;
  lastUsedDays: number;
}

export interface IamGroupResource extends BaseResource {
  kind: 'iam-group';
  policy: PolicyDocument;
  consoleUsers: number;
  usersWithoutMfa: number;
}

export type Resource =
  | Ec2Resource
  | RdsResource
  | EbsVolumeResource
  | EbsSnapshotSetResource
  | NatResource
  | S3Resource
  | IamPolicyResource
  | IamTrustResource
  | IamAccessKeyResource
  | IamGroupResource;

export interface Snapshot {
  id: string;
  name: string;
  region: Region;
  accountId: string;
  summary: string;
  capturedAt: string;
  resources: Resource[];
}

/* ---------- Findings ---------- */

export interface MathLine {
  label: string;
  formula: string;
  monthly: number;
}

export interface CostMath {
  current: MathLine;
  proposed: MathLine;
}

export interface Patch {
  language: 'hcl' | 'json';
  filename: string;
  before: string;
  after: string;
}

export interface Finding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  category: Category;
  service: Service;
  resourceId: string;
  resourceName: string;
  arn: string;
  /** Monthly savings in USD, rounded to cents. Zero for pure access findings. */
  monthlySavings: number;
  baseline: string;
  observed: string;
  rootCause: string;
  math: CostMath | null;
  steps: string[];
  terraform: Patch;
  /** The same change as resource configuration or policy JSON. */
  config: Patch;
  /** AWS CLI commands that make the change, used in the downloadable script. */
  commands: string[];
}
