/** Serialises plain JSON values as Terraform (HCL) expressions, laid out like `terraform fmt`. */
export function toHcl(value: unknown, depth = 0): string {
  const pad = '  '.repeat(depth);
  const inner = '  '.repeat(depth + 1);

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.length === 1 && typeof value[0] !== 'object') return `[${toHcl(value[0])}]`;
    return `[\n${value.map((v) => `${inner}${toHcl(v, depth + 1)}`).join(',\n')}\n${pad}]`;
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, v]) => ({
      key: /^[A-Za-z_][\w-]*$/.test(key) ? key : JSON.stringify(key),
      text: toHcl(v, depth + 1),
    }));
    if (entries.length === 0) return '{}';
    const lines: string[] = [];
    // Align "=" across each run of single-line attributes.
    for (let i = 0; i < entries.length; ) {
      let end = i;
      while (end < entries.length && !entries[end].text.includes('\n')) end++;
      const run = entries.slice(i, Math.max(end, i + 1));
      const width = Math.max(...run.map((e) => e.key.length));
      lines.push(...run.map((e) => `${inner}${e.key.padEnd(width)} = ${e.text}`));
      i += run.length;
    }
    return `{\n${lines.join('\n')}\n${pad}}`;
  }

  return JSON.stringify(value);
}
