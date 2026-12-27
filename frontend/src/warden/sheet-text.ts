/** Reads rows pasted from Excel or a CSV file: tabs, commas or semicolons, with optional quotes. */
export function parseTable(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = ['\t', ';', ','].find((s) => first.includes(s)) ?? ',';
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep || c === '\n') {
      rows[rows.length - 1].push(cell.trim());
      cell = '';
      if (c === '\n') rows.push([]);
    } else cell += c;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

const NAMES: Record<string, RegExp> = { name: /name/, email: /mail/, phone: /phone|mobile|contact/, course: /course|class|program/, room: /room/, gender: /gender|sex/ };
export interface Row { name?: string; email?: string; phone?: string; course?: string; room?: string; gender?: string }

/** Matches columns by their headings, in any order. */
export function toRows(text: string): { rows: Row[]; missing: string[] } {
  const [head = [], ...body] = parseTable(text);
  const at = Object.fromEntries(Object.entries(NAMES).map(([k, re]) => [k, head.findIndex((h) => re.test(h.toLowerCase()) && !/father|mother|parent|guardian|hostel/.test(h.toLowerCase()))]));
  const missing = ['name', 'email'].filter((k) => at[k] < 0);
  if (missing.length) return { rows: [], missing };
  return {
    missing,
    rows: body.map((cells) => {
      const row: Row = {};
      for (const [k, i] of Object.entries(at)) if (i >= 0 && cells[i]) row[k as keyof Row] = cells[i];
      if (row.gender) row.gender = /^(f|g|w)/i.test(row.gender) ? 'female' : 'male';
      return row;
    }),
  };
}

/** A cell starting with = + - or @ would run as a formula when the file is opened. */
const safe = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export function download(name: string, rows: unknown[][]) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${rows.map((r) => r.map(safe).join(',')).join('\r\n')}`], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}
