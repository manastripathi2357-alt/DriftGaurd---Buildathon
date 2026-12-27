import { useMemo, useRef, useState } from 'react';
import { FindingsQueue, TABS, type Tab } from './components/FindingsQueue';
import { KpiStrip } from './components/KpiStrip';
import { LeakageChart } from './components/LeakageChart';
import { PrintReport } from './components/PrintReport';
import { TopBar } from './components/TopBar';
import { Topology } from './components/Topology';
import { Workbench } from './components/Workbench';
import { SNAPSHOTS } from './data';
import { WASTE_30_DAYS_AGO } from './data/trends';
import { auditSnapshot, computeMetrics } from './engine/audit';
import type { Finding, Service } from './engine/types';
import { prefersReducedMotion } from './lib/motion';
import { buildMarkdownReport, downloadText, reportDate } from './lib/report';
import { buildScript, scriptName } from './lib/script';

const NONE: ReadonlySet<string> = new Set();

function search(findings: Finding[], query: string): Finding[] {
  const q = query.trim().toLowerCase();
  if (!q) return findings;
  // A service name matches that service only. "nat" would otherwise also hit "unattached".
  const byService = findings.filter((f) => f.service.toLowerCase() === q);
  if (byService.length > 0) return byService;
  return findings.filter((f) => [f.title, f.resourceId, f.resourceName, f.arn, f.ruleId].some((v) => v.toLowerCase().includes(q)));
}

function toggled(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

export default function App() {
  const [envId, setEnvId] = useState(SNAPSHOTS[0].id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [service, setService] = useState<Service | null>(null);
  const [query, setQuery] = useState('');
  /** Simulated fixes per environment, so switching back keeps them. */
  const [fixes, setFixes] = useState<Record<string, ReadonlySet<string>>>({});
  const workbench = useRef<HTMLElement>(null);

  const snapshot = SNAPSHOTS.find((s) => s.id === envId) ?? SNAPSHOTS[0];
  const fixed = fixes[envId] ?? NONE;
  const findings = useMemo(() => auditSnapshot(snapshot), [snapshot]);
  const original = useMemo(() => computeMetrics(findings, NONE), [findings]);
  const metrics = useMemo(() => computeMetrics(findings, fixed), [findings, fixed]);

  const scoped = search(findings, query).filter((f) => !service || f.service === service);
  const visible = scoped.filter((TABS.find((t) => t.id === tab) ?? TABS[0]).match);
  const selected = findings.find((f) => f.id === selectedId);
  // Follow the filters, so the workbench always shows a finding that is in the queue.
  const active = (selected && visible.includes(selected) ? selected : visible[0]) ?? selected ?? findings[0];

  const activeFixed = fixed.has(active.id);
  const otherScore = computeMetrics(findings, toggled(fixed, active.id)).healthScore;
  const points = Math.abs(metrics.healthScore - otherScore);

  const setFixed = (next: ReadonlySet<string>) => setFixes((prev) => ({ ...prev, [envId]: next }));

  function clearFilters() {
    setTab('all');
    setService(null);
    setQuery('');
  }

  function selectEnvironment(id: string) {
    if (id === envId) return;
    setEnvId(id);
    setSelectedId(null);
    clearFilters();
  }

  function selectFinding(id: string) {
    setSelectedId(id);
    // On stacked layouts the workbench is below the queue.
    if (!window.matchMedia('(min-width: 75rem)').matches) {
      workbench.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  return (
    <>
      <div className="flex min-h-dvh flex-col print:hidden desk:h-[max(100dvh,800px)]">
        <TopBar
          snapshots={SNAPSHOTS}
          active={snapshot}
          query={query}
          onSelect={selectEnvironment}
          onQuery={setQuery}
          onPrint={() => window.print()}
          onExport={() =>
            downloadText(
              `driftguard-${snapshot.id}-${reportDate(snapshot)}.md`,
              buildMarkdownReport(snapshot, findings, fixed, metrics),
            )
          }
        />
        <main className="mx-auto flex w-full max-w-[1760px] min-h-0 flex-1 flex-col gap-3 px-4 pt-3">
          <KpiStrip
            current={metrics}
            original={original}
            costFindings={findings.filter((f) => f.category === 'cost' && !fixed.has(f.id)).length}
            waste30DaysAgo={WASTE_30_DAYS_AGO[snapshot.id]}
          />
          <div
            key={envId}
            className="grid min-h-0 flex-1 animate-enter grid-cols-1 gap-3 desk:grid-cols-[minmax(0,26fr)_minmax(0,32fr)_minmax(0,42fr)] desk:grid-rows-[minmax(0,1fr)]"
          >
            <div className="grid min-h-0 grid-cols-1 gap-3 md:max-desk:grid-cols-2 desk:flex desk:flex-col">
              <Topology findings={findings} fixed={fixed} selected={service} onSelect={setService} />
              <LeakageChart waste={metrics.wasteByService} selected={service} onSelect={setService} />
            </div>
            <FindingsQueue
              scoped={scoped}
              visible={visible}
              fixed={fixed}
              activeId={active.id}
              tab={tab}
              service={service}
              allFixed={metrics.openCount === 0}
              onTab={setTab}
              onClearService={() => setService(null)}
              onClearFilters={clearFilters}
              onSelect={selectFinding}
              onFixAll={() => setFixed(new Set(findings.map((f) => f.id)))}
              onReset={() => setFixed(NONE)}
            />
            <Workbench
              ref={workbench}
              finding={active}
              fixed={activeFixed}
              points={points}
              onToggle={() => setFixed(toggled(fixed, active.id))}
              onDownloadScript={() => downloadText(scriptName(active), buildScript(active, snapshot), 'text/x-shellscript')}
            />
          </div>
          <footer className="pb-2 text-[13px] leading-4 text-muted">
            Synthetic AWS data captured {reportDate(snapshot)}, at approximate on-demand rates. Simulated fixes change this dashboard
            only.
          </footer>
        </main>
      </div>
      <PrintReport snapshot={snapshot} findings={findings} fixed={fixed} metrics={metrics} />
    </>
  );
}
