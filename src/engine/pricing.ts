import type { Region } from './types';

/**
 * Bundled rate card: approximate Linux on-demand rates in USD, fixed so that
 * every audit is reproducible offline. It is not a live price feed.
 */
interface RateCard {
  /** Hourly rate of the `.large` size, per EC2 family. */
  ec2Large: Record<string, number>;
  /** GPU sizes do not scale linearly, so they are listed individually. */
  ec2Gpu: Record<string, number>;
  /** Hourly Single-AZ PostgreSQL rate of the `.large` size, per RDS family. */
  rdsLarge: Record<string, number>;
  gp2: number;
  gp3: number;
  snapshot: number;
  natHour: number;
  natGb: number;
  s3Standard: number;
  s3Ia: number;
}

export const HOURS_PER_MONTH = 730;

export const RATES: Record<Region, RateCard> = {
  'us-east-1': {
    ec2Large: { m5: 0.096, c5: 0.085, t3: 0.0832 },
    ec2Gpu: { 'g4dn.2xlarge': 0.752, 'g5.12xlarge': 5.672 },
    rdsLarge: { 'db.m5': 0.178, 'db.r5': 0.25 },
    gp2: 0.1,
    gp3: 0.08,
    snapshot: 0.05,
    natHour: 0.045,
    natGb: 0.045,
    s3Standard: 0.023,
    s3Ia: 0.0125,
  },
  'ap-south-1': {
    ec2Large: { m5: 0.101, c5: 0.085, t3: 0.0896 },
    ec2Gpu: {},
    rdsLarge: { 'db.m5': 0.253, 'db.r5': 0.285 },
    gp2: 0.114,
    gp3: 0.0912,
    snapshot: 0.05,
    natHour: 0.056,
    natGb: 0.056,
    s3Standard: 0.025,
    s3Ia: 0.0138,
  },
  'ap-southeast-2': {
    ec2Large: { m5: 0.12, c5: 0.111, t3: 0.1056 },
    ec2Gpu: { 'g4dn.2xlarge': 0.978, 'g5.12xlarge': 7.374 },
    rdsLarge: { 'db.m5': 0.247, 'db.r5': 0.3 },
    gp2: 0.12,
    gp3: 0.096,
    snapshot: 0.055,
    natHour: 0.059,
    natGb: 0.059,
    s3Standard: 0.025,
    s3Ia: 0.0138,
  },
};

/** Sizes the right-sizing rules may choose from, smallest first. */
const SIZE_UNITS: Record<string, number> = {
  large: 1,
  xlarge: 2,
  '2xlarge': 4,
  '4xlarge': 8,
};

function splitType(type: string): { family: string; size: string } {
  const dot = type.lastIndexOf('.');
  return { family: type.slice(0, dot), size: type.slice(dot + 1) };
}

function linearRate(rates: Record<string, number>, type: string): number {
  const { family, size } = splitType(type);
  const base = rates[family];
  const units = SIZE_UNITS[size];
  if (base === undefined || units === undefined) throw new Error(`No rate for ${type}`);
  return base * units;
}

export function isGpu(type: string): boolean {
  return /^[gp]\d/.test(type);
}

export function ec2Hourly(region: Region, type: string): number {
  return RATES[region].ec2Gpu[type] ?? linearRate(RATES[region].ec2Large, type);
}

export function rdsHourly(region: Region, instanceClass: string, multiAz: boolean): number {
  return linearRate(RATES[region].rdsLarge, instanceClass) * (multiAz ? 2 : 1);
}

export const PEAK_CPU_CEILING = 70;

/**
 * Smallest size in the same family whose projected peak CPU stays at or under
 * the ceiling, assuming load scales inversely with vCPU count.
 */
export function rightSize(type: string, maxCpu: number): { type: string; projectedPeak: number } {
  const { family, size } = splitType(type);
  const units = SIZE_UNITS[size];
  if (units !== undefined) {
    for (const [candidate, candidateUnits] of Object.entries(SIZE_UNITS)) {
      const projectedPeak = maxCpu * (units / candidateUnits);
      if (candidateUnits < units && projectedPeak <= PEAK_CPU_CEILING) {
        return { type: `${family}.${candidate}`, projectedPeak: Math.round(projectedPeak) };
      }
    }
  }
  return { type, projectedPeak: maxCpu };
}
