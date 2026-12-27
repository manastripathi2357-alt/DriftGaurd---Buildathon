import { CheckCircle2, Wrench, X } from 'lucide-react';
import type { Finding, Service } from '../engine/types';
import { money } from '../lib/format';
import { Pill, SEVERITY } from './badges';

export type Tab = 'all' | 'critical' | 'cost' | 'iam';

export const TABS: { id: Tab; label: string; match: (f: Finding) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'critical', label: 'Critical', match: (f) => f.severity === 'critical' },
  { id: 'cost', label: 'Cost Waste', match: (f) => f.category === 'cost' },
  { id: 'iam', label: 'IAM Drift', match: (f) => f.category === 'iam' },
];

interface Props {
  /** Findings after search and service filter, before the tab filter. */
  scoped: Finding[];
  visible: Finding[];
  fixed: ReadonlySet<string>;
  activeId: string;
  tab: Tab;
  service: Service | null;
  allFixed: boolean;
  onTab: (tab: Tab) => void;
  onClearService: () => void;
  onClearFilters: () => void;
  onSelect: (id: string) => void;
  onFixAll: () => void;
  onReset: () => void;
}

export function FindingsQueue(p: Props) {
  const textButton =
    'rounded-md px-1.5 py-0.5 text-sm text-muted underline-offset-4 transition-colors hover:text-ink hover:underline disabled:pointer-events-none disabled:opacity-40';
  return (
    <section className="card flex min-h-0 flex-col max-desk:max-h-[640px]" aria-labelledby="queue-heading">
      <div className="px-4 pt-3">
        <h2 id="queue-heading" className="text-base font-bold">
          Active Findings &amp; Remediation Queue
        </h2>
        <div role="group" aria-label="Filter findings" className="mt-2.5 flex gap-0.5 overflow-x-auto rounded-lg bg-slate-100 p-1 scroll-thin">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={p.tab === t.id}
              onClick={() => p.onTab(t.id)}
              className={`flex-auto whitespace-nowrap rounded-md px-1.5 py-1 text-sm transition-[background-color,color,box-shadow] duration-200 ${
                p.tab === t.id ? 'bg-white font-bold text-ink shadow-card' : 'text-muted hover:text-ink'
              }`}
            >
              {t.label} ({p.scoped.filter(t.match).length})
            </button>
          ))}
        </div>
        <div className="flex min-h-9 items-center gap-1 py-1">
          {p.service && (
            <button
              type="button"
              onClick={p.onClearService}
              aria-label={`Remove ${p.service} filter`}
              className="mr-auto inline-flex animate-pop items-center gap-1 rounded-full bg-ink py-0.5 pl-2.5 pr-1.5 text-sm text-white hover:bg-slate-700"
            >
              {p.service}
              <X className="size-3.5" aria-hidden />
            </button>
          )}
          <button type="button" onClick={p.onFixAll} disabled={p.allFixed} className={`-ml-1.5 ${textButton} ${p.service ? '!ml-0' : ''}`}>
            Simulate all
          </button>
          {p.fixed.size > 0 && (
            <button type="button" onClick={p.onReset} className={textButton}>
              Reset
            </button>
          )}
        </div>
      </div>

      {p.visible.length === 0 ? (
        <div className="px-4 py-14 text-center text-muted">
          <p>No findings match these filters.</p>
          <button type="button" onClick={p.onClearFilters} className="mt-1 font-bold text-ink underline underline-offset-4">
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="relative min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4 pt-0.5 scroll-thin" aria-label="Findings">
          {p.visible.map((f) => {
            const active = f.id === p.activeId;
            const isFixed = p.fixed.has(f.id);
            return (
              <li key={f.id}>
                <button
                  type="button"
                  aria-current={active}
                  onClick={() => p.onSelect(f.id)}
                  className={`block w-full rounded-xl border bg-white px-3 py-2.5 text-left transition-[border-color,box-shadow] duration-200 ${
                    active ? 'border-ink shadow-[0_0_0_1px_#0F172A]' : 'border-line hover:border-slate-400 hover:shadow-card'
                  }`}
                >
                  <span className="flex items-start gap-2">
                    <span
                      className={`mt-[6px] size-2.5 shrink-0 rounded-full transition-colors duration-300 ${isFixed ? 'bg-ok' : SEVERITY[f.severity].dot}`}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">{SEVERITY[f.severity].label}: </span>
                      <span className="block font-bold leading-5">{f.title}</span>
                      <span className={`mt-0.5 block text-sm ${f.monthlySavings === 0 ? 'text-muted' : isFixed ? 'text-muted line-through' : 'text-ink'}`}>
                        {f.monthlySavings > 0 ? `${money(f.monthlySavings)}/mo cost impact` : 'Access risk, no direct cost'}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-xs leading-5 text-muted" title={f.arn}>
                        {f.arn}
                      </span>
                      <span className="block truncate text-sm text-muted" title={f.observed}>
                        {f.observed}
                      </span>
                      <span className="mt-1.5 block">
                        {isFixed ? (
                          <Pill tone="ok">
                            <CheckCircle2 className="size-3.5" aria-hidden />
                            Simulated Fix Applied
                          </Pill>
                        ) : (
                          <Pill tone="neutral">
                            <Wrench className="size-3" aria-hidden />
                            Active Remediation available
                          </Pill>
                        )}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
