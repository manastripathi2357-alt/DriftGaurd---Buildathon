import { AlertOctagon, AlertTriangle, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Severity } from '../engine/types';

const TONES = {
  critical: 'border-critical-line bg-critical-bg text-critical-ink',
  high: 'border-high-line bg-high-bg text-high-ink',
  ok: 'border-ok-line bg-ok-bg text-ok-ink',
  neutral: 'border-line bg-canvas text-muted',
} as const;

export type Tone = keyof typeof TONES;

export function Pill({ tone, children, className = '' }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-px text-[13px] font-bold transition-colors duration-300 ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export const SEVERITY: Record<Severity, { label: string; tone: Tone; dot: string }> = {
  critical: { label: 'Critical', tone: 'critical', dot: 'bg-critical' },
  high: { label: 'High', tone: 'high', dot: 'bg-high' },
  medium: { label: 'Medium', tone: 'neutral', dot: 'bg-slate-500' },
};

const ICONS = { critical: AlertOctagon, high: AlertTriangle, medium: Info };

export function SeverityBadge({ severity }: { severity: Severity }) {
  const Icon = ICONS[severity];
  return (
    <Pill tone={SEVERITY[severity].tone}>
      <Icon className="size-3.5" aria-hidden />
      {SEVERITY[severity].label}
    </Pill>
  );
}
