import { money, num } from '../lib/format';
import { toHcl } from './hcl';
import { HOURS_PER_MONTH, RATES, ec2Hourly, isGpu, rdsHourly, rightSize } from './pricing';
import type {
  EbsSnapshotSetResource,
  EbsVolumeResource,
  Ec2Resource,
  Finding,
  IamAccessKeyResource,
  IamGroupResource,
  IamPolicyResource,
  IamTrustResource,
  NatResource,
  Patch,
  PolicyDocument,
  PolicyStatement,
  RdsResource,
  Region,
  Resource,
  S3Resource,
  Service,
  Severity,
} from './types';

/* ---------- Thresholds ---------- */

const IDLE_MAX_CPU = 5;
const IDLE_NAT_GB = 5;
const NAT_S3_MIN_GB = 500;
const UNATTACHED_DAYS = 14;
const STALE_SNAPSHOT_DAYS = 180;
const KEY_MAX_AGE_DAYS = 90;
const KEY_HIGH_AGE_DAYS = 180;
const S3_COLD_MIN_GB = 1000;
const HIGH_COST_USD = 400;
const BUSINESS_HOURS_PER_WEEK = 60; // 08:00-20:00, Monday to Friday
const HOURS_PER_WEEK = 168;

/* ---------- Helpers ---------- */

const cents = (value: number) => Math.round(value * 100) / 100;
const rate = (value: number) => `$${Number(value.toFixed(4))}`;
const json = (value: unknown) => JSON.stringify(value, null, 2);
const list = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const costSeverity = (monthly: number): Severity => (monthly >= HIGH_COST_USD ? 'high' : 'medium');

const terraform = (filename: string, before: string, after: string): Patch => ({
  language: 'hcl',
  filename,
  before,
  after,
});
const config = (name: string, before: unknown, after: unknown): Patch => ({
  language: 'json',
  filename: `${name}.json`,
  before: json(before),
  after: json(after),
});
/** Terraform 1.7+ syntax for deleting a managed resource. */
const removed = (address: string) => `removed {
  from = ${address}

  lifecycle {
    destroy = true
  }
}`;
/** Shell lines that write a JSON document to a temp file held in $DOCUMENT. */
const documentFile = (value: unknown) => `DOCUMENT="$(mktemp)"
cat > "$DOCUMENT" <<'JSON'
${json(value)}
JSON`;

type FindingBody = Omit<
  Finding,
  'id' | 'ruleId' | 'service' | 'resourceId' | 'resourceName' | 'arn' | 'monthlySavings' | 'category' | 'severity'
>;

function base(ruleId: string, service: Service, resource: Resource) {
  return {
    id: `${ruleId}:${resource.id}`,
    ruleId,
    service,
    resourceId: resource.id,
    resourceName: resource.name,
    arn: resource.arn,
  };
}

function costFinding(
  ruleId: string,
  service: Service,
  resource: Resource,
  body: FindingBody & { math: NonNullable<Finding['math']> },
): Finding {
  const math = {
    current: { ...body.math.current, monthly: cents(body.math.current.monthly) },
    proposed: { ...body.math.proposed, monthly: cents(body.math.proposed.monthly) },
  };
  const monthlySavings = cents(math.current.monthly - math.proposed.monthly);
  return {
    ...base(ruleId, service, resource),
    ...body,
    math,
    category: 'cost',
    severity: costSeverity(monthlySavings),
    monthlySavings,
  };
}

function accessFinding(
  ruleId: string,
  service: Service,
  resource: Resource,
  severity: Severity,
  body: Omit<FindingBody, 'math'>,
): Finding {
  return { ...base(ruleId, service, resource), ...body, math: null, category: 'iam', severity, monthlySavings: 0 };
}

/* ---------- EC2: at most one cost finding per instance, so savings never overlap ---------- */

function auditEc2(r: Ec2Resource, region: Region): Finding | null {
  const hourly = ec2Hourly(region, r.instanceType);
  const monthly = hourly * HOURS_PER_MONTH;
  const current = {
    label: `${r.instanceType}, running 24/7`,
    formula: `${rate(hourly)}/hr × ${HOURS_PER_MONTH} hr`,
    monthly,
  };
  const instance = (type: string) => `resource "aws_instance" "${r.tf}" {
  ami           = var.ami_id
  instance_type = "${type}"

  tags = {
    Name = "${r.name}"
  }
}`;
  const filename = `ec2_${r.tf}.tf`;
  const state = (type: string, name: string) => ({ InstanceId: r.id, InstanceType: type, State: { Name: name } });

  if (r.maxCpu < IDLE_MAX_CPU) {
    return costFinding('EC2-001', 'EC2', r, {
      title: `Idle ${r.instanceType} instance still running`,
      baseline: 'Instances under 5% peak CPU for 30 days are stopped',
      observed: `Running, ${r.avgCpu}% average and ${r.maxCpu}% peak CPU over 30 days`,
      rootCause: `${r.name} has done no meaningful work for 30 days but bills for every hour it stays up.`,
      math: { current, proposed: { label: 'Stopped', formula: 'No compute charge while stopped', monthly: 0 } },
      steps: [
        'Confirm with the owner that nothing depends on the instance.',
        'Apply the patch to stop it. The attached volumes stay in place and keep billing.',
        'After 14 quiet days, take a final snapshot and terminate it.',
      ],
      terraform: terraform(
        filename,
        instance(r.instanceType),
        `${instance(r.instanceType)}

resource "aws_ec2_instance_state" "${r.tf}" {
  instance_id = aws_instance.${r.tf}.id
  state       = "stopped"
}`,
      ),
      config: config(r.name, state(r.instanceType, 'running'), state(r.instanceType, 'stopped')),
      commands: [`aws ec2 stop-instances --instance-ids ${r.id}`, `aws ec2 wait instance-stopped --instance-ids ${r.id}`],
    });
  }

  const target = isGpu(r.instanceType) ? null : rightSize(r.instanceType, r.maxCpu);
  const resizedHourly = target ? ec2Hourly(region, target.type) : hourly;
  const resizeSaving = (hourly - resizedHourly) * HOURS_PER_MONTH;

  const scheduledHours = cents((HOURS_PER_MONTH * BUSINESS_HOURS_PER_WEEK) / HOURS_PER_WEEK);
  const scheduleSaving = !r.production && !r.scheduled ? hourly * (HOURS_PER_MONTH - scheduledHours) : 0;

  if (resizeSaving <= 0 && scheduleSaving <= 0) return null;

  if (target && resizeSaving >= scheduleSaving) {
    return costFinding('EC2-002', 'EC2', r, {
      title: `Oversized ${r.instanceType}, fits on ${target.type}`,
      baseline: 'Peak CPU between 40% and 70% of provisioned capacity',
      observed: `${r.avgCpu}% average and ${r.maxCpu}% peak CPU over 30 days`,
      rootCause: `${r.name} was sized for load that never arrived. On ${target.type} its peak would be about ${target.projectedPeak}% CPU.`,
      math: {
        current,
        proposed: {
          label: `${target.type}, running 24/7`,
          formula: `${rate(resizedHourly)}/hr × ${HOURS_PER_MONTH} hr`,
          monthly: resizedHourly * HOURS_PER_MONTH,
        },
      },
      steps: [
        'Check memory use, which CPU metrics do not show.',
        'Apply the patch in a maintenance window. The instance restarts once.',
        'Watch CPU and latency for 48 hours before closing the finding.',
      ],
      terraform: terraform(filename, instance(r.instanceType), instance(target.type)),
      config: config(r.name, state(r.instanceType, 'running'), state(target.type, 'running')),
      commands: [
        '# The instance is offline until the last command finishes.',
        `aws ec2 stop-instances --instance-ids ${r.id}`,
        `aws ec2 wait instance-stopped --instance-ids ${r.id}`,
        `aws ec2 modify-instance-attribute --instance-id ${r.id} --instance-type Value=${target.type}`,
        `aws ec2 start-instances --instance-ids ${r.id}`,
        `aws ec2 wait instance-running --instance-ids ${r.id}`,
      ],
    });
  }

  const scheduleConfig = (action: 'stop' | 'start', hour: number) => ({
    Name: `${r.name}-${action}`,
    ScheduleExpression: `cron(0 ${hour} ? * MON-FRI *)`,
    Target: `arn:aws:scheduler:::aws-sdk:ec2:${action}Instances`,
  });
  const scheduleCommand = (action: 'stop' | 'start', hour: number) => `aws scheduler create-schedule \\
  --name ${r.name}-${action} \\
  --schedule-expression 'cron(0 ${hour} ? * MON-FRI *)' \\
  --flexible-time-window Mode=OFF \\
  --target '{"Arn":"arn:aws:scheduler:::aws-sdk:ec2:${action}Instances","RoleArn":"'"$SCHEDULER_ROLE_ARN"'","Input":"{\\"InstanceIds\\":[\\"${r.id}\\"]}"}'`;
  const schedule = (action: 'stop' | 'start', hour: number) => `resource "aws_scheduler_schedule" "${r.tf}_${action}" {
  name                = "${r.name}-${action}"
  schedule_expression = "cron(0 ${hour} ? * MON-FRI *)"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = "arn:aws:scheduler:::aws-sdk:ec2:${action}Instances"
    role_arn = var.scheduler_role_arn
    input    = jsonencode({ InstanceIds = [aws_instance.${r.tf}.id] })
  }
}`;

  return costFinding('EC2-003', 'EC2', r, {
    title: `Non-production ${r.instanceType} running 24/7`,
    baseline: 'Non-production compute runs 08:00–20:00, Monday to Friday',
    observed: 'No stop schedule. Runs nights and weekends',
    rootCause: `${r.name} is used in working hours only, yet ${Math.round((1 - BUSINESS_HOURS_PER_WEEK / HOURS_PER_WEEK) * 100)}% of its billed hours fall outside them.`,
    math: {
      current,
      proposed: {
        label: `${r.instanceType}, 60 hr per week`,
        formula: `${rate(hourly)}/hr × ${scheduledHours} hr`,
        monthly: hourly * scheduledHours,
      },
    },
    steps: [
      'Agree the working hours with the team and set the schedule time zone.',
      'Create a scheduler role limited to starting and stopping this instance.',
      'Apply the patch and confirm the first stop and start.',
    ],
    terraform: terraform(
      filename,
      instance(r.instanceType),
      `${instance(r.instanceType)}\n\n${schedule('stop', 20)}\n\n${schedule('start', 8)}`,
    ),
    config: config(
      r.name,
      { ...state(r.instanceType, 'running'), Schedules: [] },
      { ...state(r.instanceType, 'running'), Schedules: [scheduleConfig('stop', 20), scheduleConfig('start', 8)] },
    ),
    commands: [
      ': "${SCHEDULER_ROLE_ARN:?Set SCHEDULER_ROLE_ARN to a role that can stop and start this instance}"',
      scheduleCommand('stop', 20),
      scheduleCommand('start', 8),
    ],
  });
}

/* ---------- RDS ---------- */

function auditRds(r: RdsResource, region: Region): Finding | null {
  const db = (instanceClass: string, multiAz: boolean) => `resource "aws_db_instance" "${r.tf}" {
  identifier     = "${r.id}"
  engine         = "${r.engine}"
  instance_class = "${instanceClass}"
  multi_az       = ${multiAz}
}`;
  const hourly = rdsHourly(region, r.instanceClass, r.multiAz);
  const current = {
    label: `${r.instanceClass}, ${r.multiAz ? 'Multi-AZ' : 'Single-AZ'}`,
    formula: `${rate(hourly)}/hr × ${HOURS_PER_MONTH} hr`,
    monthly: hourly * HOURS_PER_MONTH,
  };
  const filename = `rds_${r.tf}.tf`;
  const state = (instanceClass: string, multiAz: boolean) => ({
    DBInstanceIdentifier: r.id,
    DBInstanceClass: instanceClass,
    Engine: r.engine,
    MultiAZ: multiAz,
  });

  if (r.multiAz && !r.baselineMultiAz) {
    const single = rdsHourly(region, r.instanceClass, false);
    return costFinding('RDS-001', 'RDS', r, {
      title: 'Multi-AZ enabled outside the approved baseline',
      baseline: 'multi_az = false',
      observed: 'multi_az = true, changed outside Terraform',
      rootCause: `${r.name} is not a tier-1 database, but a console change gave it a standby that doubles its instance cost.`,
      math: {
        current,
        proposed: {
          label: `${r.instanceClass}, Single-AZ`,
          formula: `${rate(single)}/hr × ${HOURS_PER_MONTH} hr`,
          monthly: single * HOURS_PER_MONTH,
        },
      },
      steps: [
        'Confirm the recovery objectives allow a restore from backup.',
        'Check that automated backups are on and recent.',
        'Apply the patch in the next maintenance window.',
      ],
      terraform: terraform(filename, db(r.instanceClass, true), db(r.instanceClass, false)),
      config: config(r.id, state(r.instanceClass, true), state(r.instanceClass, false)),
      commands: [
        '# Takes effect in the next maintenance window.',
        `aws rds modify-db-instance --db-instance-identifier ${r.id} --no-multi-az --no-apply-immediately`,
      ],
    });
  }

  const target = rightSize(r.instanceClass, r.maxCpu);
  if (target.type === r.instanceClass) return null;
  const resized = rdsHourly(region, target.type, r.multiAz);
  return costFinding('RDS-002', 'RDS', r, {
    title: `Oversized ${r.instanceClass}, fits on ${target.type}`,
    baseline: 'Peak CPU between 40% and 70% of provisioned capacity',
    observed: `${r.maxCpu}% peak CPU over 30 days`,
    rootCause: `${r.name} runs far below capacity. On ${target.type} its peak would be about ${target.projectedPeak}% CPU${r.multiAz ? ', with Multi-AZ kept on' : ''}.`,
    math: {
      current,
      proposed: {
        label: `${target.type}, ${r.multiAz ? 'Multi-AZ' : 'Single-AZ'}`,
        formula: `${rate(resized)}/hr × ${HOURS_PER_MONTH} hr`,
        monthly: resized * HOURS_PER_MONTH,
      },
    },
    steps: [
      'Check freeable memory and connection counts against the smaller class.',
      'Take a manual snapshot.',
      'Apply the patch in a maintenance window. Expect a short failover.',
    ],
    terraform: terraform(filename, db(r.instanceClass, r.multiAz), db(target.type, r.multiAz)),
    config: config(r.id, state(r.instanceClass, r.multiAz), state(target.type, r.multiAz)),
    commands: [
      `aws rds create-db-snapshot --db-instance-identifier ${r.id} --db-snapshot-identifier ${r.id}-before-resize`,
      `aws rds wait db-snapshot-available --db-snapshot-identifier ${r.id}-before-resize`,
      '# Takes effect in the next maintenance window.',
      `aws rds modify-db-instance --db-instance-identifier ${r.id} --db-instance-class ${target.type} --no-apply-immediately`,
    ],
  });
}

/* ---------- EBS ---------- */

function auditVolume(r: EbsVolumeResource, region: Region): Finding | null {
  const gbRate = RATES[region][r.volumeType];
  const current = {
    label: `${num(r.sizeGb)} GB ${r.volumeType}`,
    formula: `${rate(gbRate)}/GB × ${num(r.sizeGb)} GB`,
    monthly: gbRate * r.sizeGb,
  };
  const volume = (type: string) => `resource "aws_ebs_volume" "${r.tf}" {
  availability_zone = "${region}a"
  size              = ${r.sizeGb}
  type              = "${type}"
}`;
  const filename = `ebs_${r.tf}.tf`;
  const state = (type: string) => ({
    VolumeId: r.id,
    Size: r.sizeGb,
    VolumeType: type,
    State: r.attachedTo === null ? 'available' : 'in-use',
  });

  if (r.attachedTo === null) {
    if (r.detachedDays < UNATTACHED_DAYS) return null;
    return costFinding('EBS-001', 'EBS', r, {
      title: `Unattached ${num(r.sizeGb)} GB volume`,
      baseline: `Volumes detached for ${UNATTACHED_DAYS}+ days are deleted`,
      observed: `Detached for ${r.detachedDays} days`,
      rootCause: `The instance that used ${r.name} was terminated, but the volume was left behind and still bills for its full size.`,
      math: { current, proposed: { label: 'Volume deleted', formula: 'No storage charge', monthly: 0 } },
      steps: [
        `If the data may be needed, snapshot it first. That costs up to ${money(cents(RATES[region].snapshot * r.sizeGb), 2)}/mo and is not deducted here.`,
        'Remove the resource from Terraform and apply.',
        'Set delete_on_termination on future volumes.',
      ],
      terraform: terraform(filename, volume(r.volumeType), removed(`aws_ebs_volume.${r.tf}`)),
      config: config(r.name, { Volumes: [state(r.volumeType)] }, { Volumes: [] }),
      commands: [
        '# Keeps a final snapshot. Delete it once you are sure the data is not needed.',
        `SNAPSHOT_ID="$(aws ec2 create-snapshot --volume-id ${r.id} --description 'Final copy of ${r.name}' --query SnapshotId --output text)"`,
        'aws ec2 wait snapshot-completed --snapshot-ids "$SNAPSHOT_ID"',
        `aws ec2 delete-volume --volume-id ${r.id}`,
      ],
    });
  }

  if (r.volumeType === 'gp2') {
    const gp3 = RATES[region].gp3;
    return costFinding('EBS-002', 'EBS', r, {
      title: `${num(r.sizeGb)} GB volume on previous-generation gp2`,
      baseline: 'General-purpose volumes use gp3',
      observed: `gp2, attached to ${r.attachedTo}`,
      rootCause: `${r.name} predates the gp3 standard. gp3 costs less per GB and lets you set IOPS separately from size.`,
      math: {
        current,
        proposed: {
          label: `${num(r.sizeGb)} GB gp3`,
          formula: `${rate(gp3)}/GB × ${num(r.sizeGb)} GB`,
          monthly: gp3 * r.sizeGb,
        },
      },
      steps: [
        'Check peak IOPS. gp3 includes 3,000; anything above that is billed separately.',
        'Apply the patch. The change happens online with no detach.',
      ],
      terraform: terraform(filename, volume('gp2'), volume('gp3')),
      config: config(r.name, state('gp2'), state('gp3')),
      commands: [`aws ec2 modify-volume --volume-id ${r.id} --volume-type gp3`],
    });
  }
  return null;
}

function auditSnapshots(r: EbsSnapshotSetResource, region: Region): Finding | null {
  if (r.oldestDays < STALE_SNAPSHOT_DAYS || r.sourceVolumeExists) return null;
  const gbRate = RATES[region].snapshot;
  const details = {
    ResourceTypes: ['VOLUME'],
    TargetTags: [{ Key: 'Backup', Value: 'daily' }],
    Schedules: [
      { Name: 'daily', CreateRule: { Interval: 24, IntervalUnit: 'HOURS', Times: ['03:00'] }, RetainRule: { Count: 14 } },
    ],
  };
  return costFinding('EBS-003', 'EBS', r, {
    title: `${r.count} stale snapshots of a deleted volume`,
    baseline: `Snapshots expire within ${STALE_SNAPSHOT_DAYS} days`,
    observed: `Oldest is ${r.oldestDays} days old, source volume deleted`,
    rootCause: `${r.name} snapshots were taken by hand with no expiry, and outlived the volume they protected.`,
    math: {
      current: {
        label: `${num(r.totalGb)} GB of snapshots`,
        formula: `${rate(gbRate)}/GB × ${num(r.totalGb)} GB`,
        monthly: gbRate * r.totalGb,
      },
      proposed: { label: 'Snapshots deleted', formula: 'No storage charge', monthly: 0 },
    },
    steps: [
      'Check that no AMI or retention policy refers to the snapshots.',
      'Delete the existing set. A lifecycle policy only manages snapshots it creates.',
      'Apply the patch so future snapshots expire on their own.',
    ],
    terraform: terraform(
      `snapshots_${r.tf}.tf`,
      `# ${r.count} manual snapshots, no expiry
resource "aws_ebs_snapshot" "${r.tf}" {
  count     = ${r.count}
  volume_id = var.source_volume_id
}`,
      `resource "aws_dlm_lifecycle_policy" "${r.tf}" {
  description        = "Daily snapshots, 14 kept"
  execution_role_arn = var.dlm_role_arn
  state              = "ENABLED"

  policy_details {
    resource_types = ["VOLUME"]
    target_tags    = { Backup = "daily" }

    schedule {
      name = "daily"

      create_rule {
        interval      = 24
        interval_unit = "HOURS"
        times         = ["03:00"]
      }

      retain_rule {
        count = 14
      }
    }
  }
}`,
    ),
    config: config(
      r.name,
      { ManualSnapshots: r.count, StoredGiB: r.totalGb, LifecyclePolicies: [] },
      {
        ManualSnapshots: 0,
        StoredGiB: 0,
        LifecyclePolicies: [{ Description: 'Daily snapshots, 14 kept', State: 'ENABLED', PolicyDetails: details }],
      },
    ),
    commands: [
      ': "${DLM_ROLE_ARN:?Set DLM_ROLE_ARN to the Data Lifecycle Manager role}"',
      documentFile(details),
      `aws dlm create-lifecycle-policy --description 'Daily snapshots, 14 kept' --state ENABLED \\
  --execution-role-arn "$DLM_ROLE_ARN" --policy-details "file://$DOCUMENT"`,
      `SNAPSHOT_IDS="$(aws ec2 describe-snapshots --owner-ids self \\
  --filters 'Name=tag:Name,Values=${r.name}' --query 'Snapshots[].SnapshotId' --output text)"`,
      `echo "Snapshots to delete: $SNAPSHOT_IDS"
read -r -p "Delete these snapshots permanently? Type yes: " CONFIRM_DELETE
[ "$CONFIRM_DELETE" = "yes" ] || exit 1
for SNAPSHOT_ID in $SNAPSHOT_IDS; do
  aws ec2 delete-snapshot --snapshot-id "$SNAPSHOT_ID"
done`,
    ],
  });
}

/* ---------- NAT ---------- */

function auditNat(r: NatResource, region: Region): Finding | null {
  const { natHour, natGb } = RATES[region];
  const nat = `resource "aws_nat_gateway" "${r.tf}" {
  allocation_id = aws_eip.${r.tf}.id
  subnet_id     = "${r.subnetId}"
}`;
  const filename = `nat_${r.tf}.tf`;

  if (r.processedGb < IDLE_NAT_GB) {
    return costFinding('NAT-001', 'NAT', r, {
      title: 'Idle NAT gateway with almost no traffic',
      baseline: `Gateways under ${IDLE_NAT_GB} GB per month are removed`,
      observed: `${r.processedGb} GB processed in 30 days`,
      rootCause: `${r.name} serves subnets with no active workloads. NAT gateways bill by the hour even with no traffic.`,
      math: {
        current: {
          label: 'Gateway hours and data',
          formula: `${rate(natHour)}/hr × ${HOURS_PER_MONTH} hr + ${rate(natGb)}/GB × ${r.processedGb} GB`,
          monthly: natHour * HOURS_PER_MONTH + natGb * r.processedGb,
        },
        proposed: { label: 'Gateway deleted', formula: 'No hourly charge', monthly: 0 },
      },
      steps: [
        `Remove the 0.0.0.0/0 routes in ${r.vpcId} that point to the gateway.`,
        'Apply the patch to delete the gateway.',
        'Release its Elastic IP, which bills separately when left behind.',
      ],
      terraform: terraform(filename, nat, removed(`aws_nat_gateway.${r.tf}`)),
      config: config(
        r.name,
        { NatGateways: [{ NatGatewayId: r.id, VpcId: r.vpcId, SubnetId: r.subnetId, State: 'available' }] },
        { NatGateways: [] },
      ),
      commands: [
        `ALLOCATION_ID="$(aws ec2 describe-nat-gateways --nat-gateway-ids ${r.id} \\
  --query 'NatGateways[0].NatGatewayAddresses[0].AllocationId' --output text)"`,
        `aws ec2 delete-nat-gateway --nat-gateway-id ${r.id}`,
        `aws ec2 wait nat-gateway-deleted --nat-gateway-ids ${r.id}`,
        'aws ec2 release-address --allocation-id "$ALLOCATION_ID"',
      ],
    });
  }

  if (r.s3Gb >= NAT_S3_MIN_GB) {
    return costFinding('NAT-002', 'NAT', r, {
      title: 'S3 traffic routed through a NAT gateway',
      baseline: 'S3 traffic uses a gateway VPC endpoint',
      observed: `${num(r.s3Gb)} of ${num(r.processedGb)} GB processed goes to S3`,
      rootCause: `${r.vpcId} has no S3 endpoint, so same-region S3 traffic pays NAT data processing that a free endpoint avoids.`,
      math: {
        current: {
          label: 'S3 data through NAT',
          formula: `${rate(natGb)}/GB × ${num(r.s3Gb)} GB`,
          monthly: natGb * r.s3Gb,
        },
        proposed: { label: 'S3 data through endpoint', formula: 'Gateway endpoints have no charge', monthly: 0 },
      },
      steps: [
        'Apply the patch to add the endpoint to the private route tables.',
        'Check bucket policies that allow access by NAT IP address.',
        'Confirm the drop in NAT BytesOutToDestination.',
      ],
      terraform: terraform(
        filename,
        nat,
        `${nat}

resource "aws_vpc_endpoint" "${r.tf}_s3" {
  vpc_id            = "${r.vpcId}"
  service_name      = "com.amazonaws.${region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = var.private_route_table_ids
}`,
      ),
      config: config(
        r.name,
        { VpcId: r.vpcId, NatGatewayId: r.id, VpcEndpoints: [] },
        {
          VpcId: r.vpcId,
          NatGatewayId: r.id,
          VpcEndpoints: [{ VpcEndpointType: 'Gateway', ServiceName: `com.amazonaws.${region}.s3` }],
        },
      ),
      commands: [
        `ROUTE_TABLE_IDS="$(aws ec2 describe-route-tables --filters 'Name=route.nat-gateway-id,Values=${r.id}' \\
  --query 'RouteTables[].RouteTableId' --output text)"`,
        `# Left unquoted on purpose: one argument per route table.
# shellcheck disable=SC2086
aws ec2 create-vpc-endpoint --vpc-id ${r.vpcId} --vpc-endpoint-type Gateway \\
  --service-name com.amazonaws.${region}.s3 --route-table-ids $ROUTE_TABLE_IDS`,
      ],
    });
  }
  return null;
}

/* ---------- S3 ---------- */

const isPublicPrincipal = (s: PolicyStatement) =>
  s.Principal === '*' || (typeof s.Principal === 'object' && list(s.Principal.AWS).includes('*'));

const bucketAccess = (r: S3Resource, document: PolicyDocument, blocked: boolean) => `resource "aws_s3_bucket_public_access_block" "${r.tf}" {
  bucket                  = "${r.id}"
  block_public_acls       = ${blocked}
  block_public_policy     = ${blocked}
  ignore_public_acls      = ${blocked}
  restrict_public_buckets = ${blocked}
}

resource "aws_s3_bucket_policy" "${r.tf}" {
  bucket = "${r.id}"
  policy = jsonencode(${toHcl(document, 1)})
}`;

function auditS3(r: S3Resource, region: Region): Finding[] {
  const findings: Finding[] = [];
  const isPublic = (s: PolicyStatement) => s.Effect === 'Allow' && isPublicPrincipal(s) && !s.Condition;

  if (!r.blockPublicAccess && r.policy.Statement.some(isPublic)) {
    const after: PolicyDocument = {
      Version: '2012-10-17',
      Statement: r.policy.Statement.map((s) =>
        isPublic(s)
          ? {
              Sid: 'AllowIntendedReaderOnly',
              Effect: 'Allow',
              Principal: r.intendedReader.principal,
              Action: 's3:GetObject',
              Resource: `${r.arn}/*`,
              ...(r.intendedReader.condition ? { Condition: r.intendedReader.condition } : {}),
            }
          : s,
      ),
    };
    findings.push(
      accessFinding('S3-001', 'S3', r, 'critical', {
        title: `Public bucket exposes ${r.dataClass}`,
        baseline: 'Block Public Access on, one named reader',
        observed: 'Policy allows Principal "*", Block Public Access off',
        rootCause: `Anyone on the internet can read objects in ${r.id}. The bucket holds ${r.dataClass}.`,
        steps: [
          'Turn on all four Block Public Access settings now.',
          'Replace the bucket policy with the patch.',
          'Review access logs for reads by unknown callers and follow your incident process.',
        ],
        terraform: terraform(`s3_${r.tf}.tf`, bucketAccess(r, r.policy, false), bucketAccess(r, after, true)),
        config: config(`${r.id}-policy`, r.policy, after),
        commands: [
          `aws s3api put-public-access-block --bucket ${r.id} \\
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true`,
          documentFile(after),
          `aws s3api put-bucket-policy --bucket ${r.id} --policy "file://$DOCUMENT"`,
        ],
      }),
    );
  }

  if (!r.hasLifecycle && r.coldGb >= S3_COLD_MIN_GB) {
    const { s3Standard, s3Ia } = RATES[region];
    const lifecycle = {
      Rules: [
        {
          ID: 'cold-to-ia',
          Status: 'Enabled',
          Filter: {},
          Transitions: [{ Days: 60, StorageClass: 'STANDARD_IA' }],
        },
      ],
    };
    const bucket = `resource "aws_s3_bucket" "${r.tf}" {
  bucket = "${r.id}"
}`;
    findings.push(
      costFinding('S3-002', 'S3', r, {
        title: `${num(r.coldGb)} GB of cold data in S3 Standard`,
        baseline: 'Objects move to Standard-IA after 60 days',
        observed: 'No lifecycle rule',
        rootCause: `${num(r.coldGb)} GB in ${r.id} has not been read for 60 days but is billed at the frequent-access rate.`,
        math: {
          current: {
            label: 'S3 Standard',
            formula: `${rate(s3Standard)}/GB × ${num(r.coldGb)} GB`,
            monthly: s3Standard * r.coldGb,
          },
          proposed: {
            label: 'S3 Standard-IA',
            formula: `${rate(s3Ia)}/GB × ${num(r.coldGb)} GB`,
            monthly: s3Ia * r.coldGb,
          },
        },
        steps: [
          'Check retention requirements for the data.',
          'Apply the patch. Moves complete within a day or two.',
          'Allow for one-off transition requests and per-GB retrieval fees, which are not deducted here.',
        ],
        terraform: terraform(
          `s3_${r.tf}_lifecycle.tf`,
          bucket,
          `${bucket}

resource "aws_s3_bucket_lifecycle_configuration" "${r.tf}" {
  bucket = aws_s3_bucket.${r.tf}.id

  rule {
    id     = "cold-to-ia"
    status = "Enabled"

    filter {}

    transition {
      days          = 60
      storage_class = "STANDARD_IA"
    }
  }
}`,
        ),
        config: config(`${r.id}-lifecycle`, { Rules: [] }, lifecycle),
        commands: [
          documentFile(lifecycle),
          `aws s3api put-bucket-lifecycle-configuration --bucket ${r.id} --lifecycle-configuration "file://$DOCUMENT"`,
        ],
      }),
    );
  }
  return findings;
}

/* ---------- IAM ---------- */

/** Builds a policy that allows only the calls seen in access history. */
export function leastPrivilege(r: IamPolicyResource): PolicyDocument {
  return {
    Version: '2012-10-17',
    Statement: r.observed.map((u) => ({
      Sid: u.sid,
      Effect: 'Allow',
      Action: u.actions,
      Resource: u.resources,
      ...(u.condition ? { Condition: u.condition } : {}),
    })),
  };
}

function auditIamPolicy(r: IamPolicyResource): Finding | null {
  const allows = r.policy.Statement.filter((s) => s.Effect === 'Allow');
  const granted = allows.flatMap((s) => list(s.Action));
  const used = new Set(r.observed.flatMap((u) => u.actions));
  const onAll = (s: PolicyStatement) => list(s.Resource).includes('*');
  const usedText = `${used.size} ${used.size === 1 ? 'action' : 'actions'}`;

  const minimal = leastPrivilege(r);
  const managedPolicy = (document: PolicyDocument) => `resource "aws_iam_policy" "${r.tf}" {
  name   = "${r.name}"
  policy = jsonencode(${toHcl(document, 1)})
}`;

  const shared = {
    baseline: `Only the ${usedText} used in the last 90 days`,
    steps: [
      `Review the patch with the owner of ${r.attachedTo}, including jobs that run less than quarterly.`,
      'Publish it as a new policy version and keep the old one for rollback.',
      'Watch CloudTrail for AccessDenied events for 7 days.',
    ],
    terraform: terraform(`iam_${r.tf}.tf`, managedPolicy(r.policy), managedPolicy(minimal)),
    config: config(r.name, r.policy, minimal),
    commands: [
      documentFile(minimal),
      `aws iam create-policy-version --policy-arn ${r.arn} --policy-document "file://$DOCUMENT" --set-as-default`,
    ],
  };

  if (allows.some((s) => list(s.Action).includes('*') && onAll(s))) {
    return accessFinding('IAM-001', 'IAM', r, 'critical', {
      ...shared,
      title: 'Full administrator access through "*" policy',
      observed: 'Action "*" on Resource "*"',
      rootCause: `${r.attachedTo} can do anything in the account but used only ${usedText} in 90 days. A leaked credential would mean full account takeover.`,
    });
  }
  if (allows.some((s) => onAll(s) && list(s.Action).some((a) => a === 'iam:PassRole' || a === 'iam:*'))) {
    return accessFinding('IAM-002', 'IAM', r, 'critical', {
      ...shared,
      title: 'Privilege escalation through unrestricted PassRole',
      observed: 'iam:PassRole on Resource "*"',
      rootCause: `${r.attachedTo} can hand any role in the account to a service it controls, including administrator roles.`,
    });
  }
  const wildcard = granted.find((a) => a.endsWith(':*'));
  if (wildcard) {
    return accessFinding('IAM-003', 'IAM', r, 'high', {
      ...shared,
      title: `Service-wide "${wildcard}" permission`,
      observed: `${wildcard} granted, ${usedText} used`,
      rootCause: `${r.attachedTo} holds every ${wildcard.split(':')[0]} permission, including destructive ones it has never called.`,
    });
  }
  const unused = granted.filter((a) => !used.has(a));
  if (unused.length > 0) {
    return accessFinding('IAM-004', 'IAM', r, 'medium', {
      ...shared,
      title: `${unused.length} unused permissions on ${r.attachedTo}`,
      observed: `${unused.join(', ')} not used in 90 days`,
      rootCause: `${r.attachedTo} kept permissions from earlier work that it no longer needs.`,
    });
  }
  return null;
}

function auditTrust(r: IamTrustResource): Finding | null {
  const open = (s: PolicyStatement) => s.Effect === 'Allow' && isPublicPrincipal(s) && !s.Condition;
  if (!r.policy.Statement.some(open)) return null;
  const after: PolicyDocument = {
    Version: '2012-10-17',
    Statement: r.policy.Statement.map((s) =>
      open(s)
        ? {
            ...s,
            Principal: { AWS: `arn:aws:iam::${r.partnerAccount}:root` },
            Condition: { StringEquals: { 'sts:ExternalId': r.externalId } },
          }
        : s,
    ),
  };
  const role = (document: PolicyDocument) => `resource "aws_iam_role" "${r.tf}" {
  name               = "${r.name}"
  assume_role_policy = jsonencode(${toHcl(document, 1)})
}`;
  return accessFinding('IAM-005', 'IAM', r, 'critical', {
    title: 'Role can be assumed by any AWS account',
    baseline: `Trust limited to account ${r.partnerAccount} with an external ID`,
    observed: 'Trust policy allows Principal "*" with no condition',
    rootCause: `The trust policy on ${r.name} was opened during partner setup and never closed. Any AWS account can take the role.`,
    steps: [
      'Agree a new external ID with the partner.',
      'Apply the trust policy patch.',
      'Revoke active sessions and review AssumeRole events in CloudTrail.',
    ],
    terraform: terraform(`iam_${r.tf}.tf`, role(r.policy), role(after)),
    config: config(`${r.name}-trust`, r.policy, after),
    commands: [
      documentFile(after),
      `aws iam update-assume-role-policy --role-name ${r.name} --policy-document "file://$DOCUMENT"`,
    ],
  });
}

function auditKey(r: IamAccessKeyResource): Finding | null {
  if (r.ageDays <= KEY_MAX_AGE_DAYS) return null;
  const key = (status: string) => `resource "aws_iam_access_key" "${r.tf}" {
  user   = "${r.name}"
  status = "${status}"
}`;
  const state = (status: string) => ({ UserName: r.name, AccessKeyId: r.keyId, Status: status });
  return accessFinding('IAM-006', 'IAM', r, r.ageDays > KEY_HIGH_AGE_DAYS ? 'high' : 'medium', {
    title: `Access key not rotated for ${r.ageDays} days`,
    baseline: `Keys rotated every ${KEY_MAX_AGE_DAYS} days`,
    observed: `${r.keyId} is ${r.ageDays} days old, last used ${r.lastUsedDays} days ago`,
    rootCause: `${r.name} relies on a long-lived key with no rotation. If it leaked, it would still work today.`,
    steps: [
      'Move the workload to an IAM role, or issue a new key.',
      'Apply the patch to deactivate the old key. This can be undone.',
      'Delete the key after 7 days without errors.',
    ],
    terraform: terraform(`iam_key_${r.tf}.tf`, key('Active'), key('Inactive')),
    config: config(`${r.name}-access-key`, state('Active'), state('Inactive')),
    commands: [`aws iam update-access-key --user-name ${r.name} --access-key-id ${r.keyId} --status Inactive`],
  });
}

function auditGroup(r: IamGroupResource): Finding | null {
  const enforcesMfa = r.policy.Statement.some(
    (s) => s.Effect === 'Deny' && s.Condition?.BoolIfExists?.['aws:MultiFactorAuthPresent'] === 'false',
  );
  if (enforcesMfa || r.usersWithoutMfa === 0) return null;
  const after: PolicyDocument = {
    Version: '2012-10-17',
    Statement: [
      ...r.policy.Statement,
      {
        Sid: 'DenyAllWithoutMfa',
        Effect: 'Deny',
        NotAction: [
          'iam:CreateVirtualMFADevice',
          'iam:EnableMFADevice',
          'iam:GetUser',
          'iam:ListMFADevices',
          'iam:ListVirtualMFADevices',
          'iam:ResyncMFADevice',
          'sts:GetSessionToken',
        ],
        Resource: '*',
        Condition: { BoolIfExists: { 'aws:MultiFactorAuthPresent': 'false' } },
      },
    ],
  };
  const groupPolicy = (document: PolicyDocument) => `resource "aws_iam_group_policy" "${r.tf}" {
  name   = "${r.name}-console"
  group  = "${r.name}"
  policy = jsonencode(${toHcl(document, 1)})
}`;
  return accessFinding('IAM-007', 'IAM', r, 'high', {
    title: `Console access without MFA for ${r.usersWithoutMfa} users`,
    baseline: 'MFA required for every console user',
    observed: `${r.usersWithoutMfa} of ${r.consoleUsers} users in ${r.name} have no MFA device`,
    rootCause: `Nothing in the ${r.name} policy requires MFA, so a stolen password alone is enough to sign in.`,
    steps: [
      'Tell the affected users and give them a date to enrol.',
      'Apply the patch. Users without MFA can then only enrol a device.',
      'Check that no automation uses credentials from this group.',
    ],
    terraform: terraform(`iam_${r.tf}.tf`, groupPolicy(r.policy), groupPolicy(after)),
    config: config(`${r.name}-policy`, r.policy, after),
    commands: [
      documentFile(after),
      `aws iam put-group-policy --group-name ${r.name} --policy-name ${r.name}-console --policy-document "file://$DOCUMENT"`,
    ],
  });
}

/* ---------- Dispatch ---------- */

export function auditResource(r: Resource, region: Region): Finding[] {
  const one = (f: Finding | null) => (f ? [f] : []);
  switch (r.kind) {
    case 'ec2':
      return one(auditEc2(r, region));
    case 'rds':
      return one(auditRds(r, region));
    case 'ebs-volume':
      return one(auditVolume(r, region));
    case 'ebs-snapshots':
      return one(auditSnapshots(r, region));
    case 'nat':
      return one(auditNat(r, region));
    case 's3':
      return auditS3(r, region);
    case 'iam-policy':
      return one(auditIamPolicy(r));
    case 'iam-trust':
      return one(auditTrust(r));
    case 'iam-key':
      return one(auditKey(r));
    case 'iam-group':
      return one(auditGroup(r));
  }
}
