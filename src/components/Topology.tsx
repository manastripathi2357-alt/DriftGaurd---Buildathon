import { Archive, Cloud, Database, HardDrive, KeyRound, Network, Server, type LucideIcon } from 'lucide-react';
import type { Finding, Service } from '../engine/types';
import { money } from '../lib/format';

interface Props {
  findings: Finding[];
  fixed: ReadonlySet<string>;
  selected: Service | null;
  onSelect: (service: Service | null) => void;
}

const NODE = { width: 114, height: 54 };
const VIEW = { width: 340, height: 262 };
const CENTER = { x: VIEW.width / 2, y: VIEW.height / 2 };

const NODES: { service: Service; label: string; Icon: LucideIcon; side: 'left' | 'right'; row: 0 | 1 | 2 }[] = [
  { service: 'RDS', label: 'RDS', Icon: Database, side: 'left', row: 0 },
  { service: 'IAM', label: 'IAM', Icon: KeyRound, side: 'right', row: 0 },
  { service: 'EC2', label: 'EC2', Icon: Server, side: 'left', row: 1 },
  { service: 'S3', label: 'S3', Icon: Archive, side: 'right', row: 1 },
  { service: 'NAT', label: 'NAT Gateway', Icon: Network, side: 'left', row: 2 },
  { service: 'EBS', label: 'EBS', Icon: HardDrive, side: 'right', row: 2 },
];

const COLORS = {
  critical: { ink: '#DC2626', fill: '#FEF2F2', line: '#FECACA' },
  high: { ink: '#D97706', fill: '#FFFBEB', line: '#FDE68A' },
  calm: { ink: '#64748B', fill: '#F8FAFC', line: '#CBD5E1' },
};

/** Short description of the worst open finding, where a cost total would say less. */
const RULE_LABELS: Record<string, string> = {
  'IAM-001': 'admin-role',
  'IAM-002': 'open PassRole',
  'IAM-003': 'wildcard access',
  'IAM-004': 'unused access',
  'IAM-005': 'open trust',
  'IAM-006': 'unrotated key',
  'IAM-007': 'no MFA',
  'S3-001': 'public exposure',
  'EBS-001': 'unattached',
  'EBS-003': 'stale snapshots',
};

function subLabel(open: Finding[]): string {
  if (open.length === 0) return 'no open drift';
  const waste = money(open.reduce((sum, f) => sum + f.monthlySavings, 0));
  if (open[0].service === 'NAT') return open.every((f) => f.ruleId === 'NAT-001') ? `${waste}/mo idle` : `${waste}/mo waste`;
  return RULE_LABELS[open[0].ruleId] ?? `${waste} waste`;
}

export function Topology({ findings, fixed, selected, onSelect }: Props) {
  const nodes = NODES.map((n) => {
    // Findings arrive most severe first.
    const open = findings.filter((f) => f.service === n.service && !fixed.has(f.id));
    const worst = open[0]?.severity;
    const x = n.side === 'left' ? 1 : VIEW.width - NODE.width - 1;
    const y = 1 + n.row * ((VIEW.height - NODE.height - 2) / 2);
    const edgeX = n.side === 'left' ? x + NODE.width : x;
    const edgeY = y + NODE.height / 2;
    const bend = (CENTER.x + edgeX) / 2;
    return {
      ...n,
      open,
      x,
      y,
      path: `M${CENTER.x} ${CENTER.y} C${bend} ${CENTER.y} ${bend} ${edgeY} ${edgeX} ${edgeY}`,
      flowing: worst === 'critical' || worst === 'high',
      color: COLORS[worst === 'critical' || worst === 'high' ? worst : 'calm'],
      sub: subLabel(open),
    };
  });

  return (
    <section className="card px-4 pb-3 pt-3" aria-labelledby="topology-heading">
      <h2 id="topology-heading" className="text-base font-bold">
        AWS Cloud Topology &amp; Drift Nodes
      </h2>
      <svg
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        className="mx-auto mt-2.5 block w-full max-w-[420px] overflow-visible"
        role="group"
        aria-label="Services connected to the VPC"
      >
        {nodes.map((n) => (
          <path
            key={n.service}
            d={n.path}
            fill="none"
            stroke={n.flowing ? n.color.ink : '#CBD5E1'}
            strokeWidth={1.5}
            strokeDasharray={n.flowing ? '6 4' : undefined}
            className={`transition-[stroke,opacity] duration-300 ${n.flowing ? 'animate-flow' : ''}`}
            opacity={selected && selected !== n.service ? 0.25 : 0.8}
          />
        ))}

        <g transform={`translate(${CENTER.x} ${CENTER.y})`} aria-hidden>
          <circle r={29} fill="#0F172A" />
          <Cloud x={-9} y={-19} width={18} height={18} color="#FFFFFF" />
          <text y={14} textAnchor="middle" fill="#FFFFFF" fontSize={13} fontWeight={700}>
            VPC
          </text>
        </g>

        {nodes.map((n) => {
          const active = selected === n.service;
          const toggle = () => onSelect(active ? null : n.service);
          return (
            <g
              key={n.service}
              transform={`translate(${n.x} ${n.y})`}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${n.label}: ${n.sub}, ${n.open.length} open`}
              onClick={toggle}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle();
                }
              }}
              className="group cursor-pointer outline-none transition-opacity duration-200"
              opacity={selected && !active ? 0.55 : 1}
            >
              <rect
                width={NODE.width}
                height={NODE.height}
                rx={10}
                fill={n.color.fill}
                stroke={active ? '#0F172A' : n.color.line}
                strokeWidth={active ? 2 : 1}
                className="transition-[fill,stroke] duration-300 group-hover:stroke-slate-500 group-focus-visible:stroke-ink group-focus-visible:[stroke-width:2.5]"
              />
              <n.Icon x={9} y={9} width={16} height={16} color={n.color.ink} aria-hidden />
              <text x={31} y={22} fontSize={13.5} fontWeight={700} fill="#0F172A">
                {n.label}
              </text>
              <text x={9} y={42} fontSize={13} fill="#475569">
                {n.sub}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}
