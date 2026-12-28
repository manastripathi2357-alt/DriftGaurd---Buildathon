import { Check, ChevronDown, Download, FileText, Search, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Snapshot } from '../engine/types';

interface Props {
  snapshots: Snapshot[];
  active: Snapshot;
  query: string;
  onSelect: (id: string) => void;
  onQuery: (query: string) => void;
  onExport: () => void;
  onPrint: () => void;
}

function EnvironmentMenu({ snapshots, active, onSelect }: Pick<Props, 'snapshots' | 'active' | 'onSelect'>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const items = [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
          const step = e.key === 'ArrowDown' ? 1 : -1;
          items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Environment: ${active.name} (${active.region})`}
        onClick={() => setOpen(!open)}
        className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-ink pl-4 pr-3 font-bold text-white transition-colors hover:bg-slate-700"
      >
        {active.name} ({active.region})
        <ChevronDown className={`size-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Environment"
          className="absolute left-0 top-11 z-30 w-80 max-w-[calc(100vw-2rem)] origin-top-left animate-pop rounded-xl border border-line bg-white p-1.5 shadow-lift"
        >
          {snapshots.map((s) => (
            <button
              key={s.id}
              type="button"
              role="menuitemradio"
              aria-checked={s.id === active.id}
              onClick={() => {
                onSelect(s.id);
                close();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none"
            >
              <span className="flex-1">
                <span className="block font-bold leading-5">{s.name}</span>
                <span className="block text-sm leading-5 text-muted">
                  {s.region} · {s.summary}
                </span>
              </span>
              {s.id === active.id && <Check className="size-4 text-ok-ink" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TopBar({ snapshots, active, query, onSelect, onQuery, onExport, onPrint }: Props) {
  return (
    <header className="relative z-20 border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1760px] flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-2.5 min-[1340px]:flex-nowrap">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-ink text-white">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <h1 className="text-xl font-bold tracking-tight">DriftGuard</h1>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-bold text-ok-ink">
            <span className="size-1.5 rounded-full bg-ok" aria-hidden />
            LIVE AUDIT
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-[1340px]:flex-nowrap">
          <EnvironmentMenu snapshots={snapshots} active={active} onSelect={onSelect} />
          {snapshots
            .filter((s) => s.id !== active.id)
            .map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelect(s.id)}
                className="h-9 whitespace-nowrap rounded-full border border-line bg-white px-3.5 text-muted transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-ink"
              >
                {s.name}
              </button>
            ))}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:flex-nowrap min-[1340px]:ml-auto min-[1340px]:w-auto">
          <label className="relative min-w-0 flex-1 basis-full sm:basis-auto min-[1340px]:w-52 min-[1340px]:flex-none min-[1500px]:w-72">
            <span className="sr-only">Search findings by resource ID, service or title</span>
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-500" aria-hidden />
            <input
              type="text"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 transition-colors placeholder:text-slate-500 hover:border-slate-400"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onQuery('')}
                className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={onExport}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 font-bold transition-colors hover:bg-slate-50"
          >
            <Download className="size-4" aria-hidden />
            Export Report
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 font-bold transition-colors hover:bg-slate-50"
          >
            <FileText className="size-4" aria-hidden />
            Audit PDF
          </button>
        </div>
      </div>
    </header>
  );
}
