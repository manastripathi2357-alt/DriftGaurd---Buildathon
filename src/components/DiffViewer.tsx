import { useMemo, type ReactNode } from 'react';
import type { Patch } from '../engine/types';
import { diffLines, type DiffLine } from '../lib/diff';

const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|(#.*$)|\b(resource|removed|jsonencode|true|false|null)\b|\b(\d+)\b/g;

/** Light colouring for JSON and HCL. Keys and punctuation keep the default ink. */
function highlight(text: string) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const [whole, string, colon, comment, keyword] = m;
    if (string && colon) continue;
    const color = string ? 'text-blue-700' : comment ? 'text-slate-500' : keyword ? 'text-violet-700' : 'text-amber-800';
    parts.push(text.slice(last, m.index));
    parts.push(
      <span key={m.index} className={color}>
        {whole}
      </span>,
    );
    last = m.index + whole.length;
  }
  parts.push(text.slice(last));
  return parts;
}

function Line({ line, side }: { line: DiffLine | null; side: 'before' | 'after' }) {
  if (!line) return <div className="bg-slate-50" />;
  // Wrapped lines hang under their own indentation.
  const hang = line.text.length - line.text.trimStart().length + 2;
  const removed = side === 'before';
  const tint = !line.changed ? '' : removed ? 'bg-critical-bg' : 'bg-ok-bg';
  return (
    <div className={`flex min-w-0 pr-1 ${tint}`}>
      <span className="w-6 shrink-0 select-none pr-1 text-right text-slate-500">{line.number}</span>
      <span className={`w-3 shrink-0 select-none font-bold ${removed ? 'text-critical' : 'text-ok'}`}>
        {line.changed ? (removed ? '-' : '+') : ''}
      </span>
      <code
        className="min-w-0 flex-1 whitespace-pre-wrap break-all"
        style={{ paddingLeft: `${hang}ch`, textIndent: `-${hang}ch` }}
      >
        {highlight(line.text)}
      </code>
    </div>
  );
}

export function DiffViewer({ patch, className = '' }: { patch: Patch; className?: string }) {
  const rows = useMemo(() => diffLines(patch.before, patch.after), [patch]);
  return (
    <div className={`flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-lg border border-line ${className}`}>
      <div
        className="min-h-0 flex-1 overflow-auto bg-white scroll-thin"
        tabIndex={0}
        role="region"
        aria-label={`Changes in ${patch.filename}`}
      >
        <div className="flex min-h-full min-w-[430px] flex-col">
          <div className="sticky top-0 z-10 grid grid-cols-2 bg-ink text-[13px] font-bold leading-4 text-white">
            <div className="border-r border-slate-700 px-3 py-2">Current Drift - Vulnerable/Over-provisioned</div>
            <div className="px-3 py-2">Proposed Least-Privilege / Right-Sized Patch</div>
          </div>
          <div className="relative flex-1 py-1.5 font-mono text-[11.5px] leading-5">
            <div className="absolute inset-y-0 left-1/2 w-px bg-line" aria-hidden />
            {rows.map((row, i) => (
              <div key={i} className="grid grid-cols-2">
                <Line line={row.left} side="before" />
                <Line line={row.right} side="after" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
