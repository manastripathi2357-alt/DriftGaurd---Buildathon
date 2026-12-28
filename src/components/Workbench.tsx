import { ArrowRight, Check, Copy, FileCode2, Maximize2, Play, RotateCcw, X } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState } from 'react';
import type { Finding } from '../engine/types';
import { money } from '../lib/format';
import { copyText } from '../lib/report';
import { DiffViewer } from './DiffViewer';
import { SeverityBadge } from './badges';

interface Props {
  finding: Finding;
  fixed: boolean;
  /** Posture points this finding is worth given the other simulated fixes. */
  points: number;
  onToggle: () => void;
  onDownloadScript: () => void;
}

type PatchTab = 'terraform' | 'config';
const PATCH_TABS: { id: PatchTab; label: string }[] = [
  { id: 'terraform', label: 'Terraform Patch' },
  { id: 'config', label: 'Configuration Patch' },
];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 1800);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <button
      type="button"
      onClick={async () => setState((await copyText(text)) ? 'done' : 'failed')}
      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold transition-colors hover:bg-slate-50"
    >
      {state === 'done' ? <Check className="size-4 animate-pop text-ok-ink" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span aria-live="polite">{state === 'done' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}</span>
    </button>
  );
}

export const Workbench = forwardRef<HTMLElement, Props>(function Workbench(
  { finding, fixed, points, onToggle, onDownloadScript },
  ref,
) {
  const [tab, setTab] = useState<PatchTab>('terraform');
  const patch = finding[tab];
  const expanded = useRef<HTMLDialogElement>(null);
  const impact = [
    finding.monthlySavings > 0 ? `+${money(finding.monthlySavings)}/mo savings` : null,
    `Posture +${points}${points === 1 ? 'pt' : 'pts'}`,
  ]
    .filter(Boolean)
    .join(' | ');

  return (
    <section ref={ref} className="card flex min-h-0 min-w-0 scroll-mt-3 flex-col" aria-labelledby="workbench-heading">
      <div className="border-b border-line px-4 py-3">
        <h2 id="workbench-heading" className="truncate text-base font-bold" title={finding.arn}>
          Remediation Workbench: <span className="font-mono text-sm">{finding.resourceId}</span>
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={fixed}
            onClick={onToggle}
            className="inline-flex items-center gap-2 rounded-full font-bold"
          >
            <span className={`relative h-6 w-11 rounded-full transition-colors duration-200 ${fixed ? 'bg-ok' : 'bg-slate-400'}`}>
              <span
                className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-soft ${fixed ? 'translate-x-5' : ''}`}
              />
            </span>
            Simulate Remediation
          </button>
          <span
            key={`${finding.id}-${fixed}`}
            role="status"
            className={`animate-pop rounded-full border px-2.5 py-0.5 text-sm tabular-nums ${
              fixed ? 'border-ok-line bg-ok-bg font-bold text-ok-ink' : 'border-line bg-canvas text-muted'
            }`}
          >
            {fixed ? 'Simulating' : 'Would give'}: {impact}
          </span>
        </div>
      </div>

      <div key={finding.id} className="flex min-h-0 flex-1 animate-enter flex-col gap-2.5 overflow-y-auto px-4 py-3 scroll-thin">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-bold leading-6">{finding.title}</h3>
            <SeverityBadge severity={finding.severity} />
          </div>
          <p className="mt-0.5 leading-5 text-muted">{finding.rootCause}</p>
          {finding.math && (
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-3 rounded-lg bg-slate-50 px-3 py-1.5 text-sm leading-5">
              {[finding.math.current, finding.math.proposed].map((line, i) => (
                <div key={i} className={`min-w-0 ${i ? 'order-3' : 'order-1'}`} title={line.formula}>
                  <div className="text-muted">{line.label}</div>
                  <div className="font-bold tabular-nums">{money(line.monthly, 2)}</div>
                </div>
              ))}
              <ArrowRight className="order-2 size-4 text-slate-500" aria-hidden />
              <div className="order-4 text-right">
                <div className="text-muted">Saved per month</div>
                <div className="font-bold tabular-nums text-ok-ink">{money(finding.monthlySavings, 2)}</div>
              </div>
            </div>
          )}
          <details className="group mt-1.5 text-sm">
            <summary className="w-fit cursor-pointer rounded text-muted transition-colors hover:text-ink">
              Rollout steps ({finding.steps.length})
            </summary>
            <ol className="mt-1 animate-enter list-decimal space-y-0.5 pl-5 leading-5">
              {finding.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </details>
        </div>

        <div className="flex items-end gap-4 border-b border-line" role="group" aria-label="Patch format">
          {PATCH_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-1.5 transition-colors ${
                tab === t.id ? 'border-ink font-bold text-ink' : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
          <span className="ml-auto min-w-0 truncate pb-1.5 font-mono text-xs text-muted" title={patch.filename}>
            {patch.filename}
          </span>
          <button
            type="button"
            onClick={() => expanded.current?.showModal()}
            aria-label="Expand diff"
            title="Expand diff"
            className="-ml-2 mb-1 grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-slate-100 hover:text-ink"
          >
            <Maximize2 className="size-4" aria-hidden />
          </button>
        </div>

        <DiffViewer key={tab} patch={patch} className="max-desk:max-h-[520px]" />
      </div>

      <dialog
        ref={expanded}
        aria-label={`Changes in ${patch.filename}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto h-[86dvh] w-[min(1240px,94vw)] max-w-none rounded-xl bg-white p-0 text-ink shadow-lift backdrop:bg-ink/40 open:animate-pop print:hidden"
      >
        <div className="flex h-full flex-col gap-3 p-4">
          <div className="flex items-center gap-3">
            <h3 className="min-w-0 truncate font-mono text-sm">{patch.filename}</h3>
            <span className="ml-auto">
              <CopyButton text={patch.after} label="Copy" />
            </span>
            <button
              type="button"
              onClick={() => expanded.current?.close()}
              aria-label="Close"
              className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <DiffViewer patch={patch} />
        </div>
      </dialog>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
        <CopyButton key={`${finding.id}-${tab}`} text={patch.after} label={`Copy ${tab === 'terraform' ? 'Terraform' : 'Configuration'} Patch`} />
        <button
          type="button"
          onClick={onDownloadScript}
          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold transition-colors hover:bg-slate-50"
        >
          <FileCode2 className="size-4" aria-hidden />
          Download Script (.sh)
        </button>
        <button
          type="button"
          onClick={onToggle}
          className={`ml-auto inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 text-sm font-bold transition-colors duration-200 ${
            fixed ? 'border-slate-300 bg-white text-ink hover:bg-slate-50' : 'border-ink bg-ink text-white hover:bg-slate-700'
          }`}
        >
          {fixed ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          {fixed ? 'Revert Simulated Fix' : 'Apply Simulated Fix'}
        </button>
      </div>
    </section>
  );
});
