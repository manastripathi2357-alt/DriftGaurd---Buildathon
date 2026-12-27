export interface DiffLine {
  number: number;
  text: string;
  changed: boolean;
}

export interface DiffRow {
  left: DiffLine | null;
  right: DiffLine | null;
}

/** Line diff by longest common subsequence, with changed runs aligned side by side. */
export function diffLines(before: string, after: string): DiffRow[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const rows: DiffRow[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flush = () => {
    for (let k = 0; k < Math.max(removed.length, added.length); k++) {
      rows.push({ left: removed[k] ?? null, right: added[k] ?? null });
    }
    removed = [];
    added = [];
  };

  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      rows.push({
        left: { number: i + 1, text: a[i], changed: false },
        right: { number: j + 1, text: b[j], changed: false },
      });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1])) {
      removed.push({ number: i + 1, text: a[i], changed: true });
      i++;
    } else {
      added.push({ number: j + 1, text: b[j], changed: true });
      j++;
    }
  }
  flush();
  return rows;
}
