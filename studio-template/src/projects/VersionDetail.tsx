import { useMemo } from 'react';
import { useText, type Label } from '../language';

type Value = { before?: unknown; after?: unknown };
type Line = Value & { path: string[] };
const fields: Record<string, Label> = {
  name: 'Name',
  title: 'Title',
  text: 'Text',
  cards: 'Cards',
  layers: 'Layers',
  tracks: 'Tracks',
  times: 'Frame times',
  clip: 'Sprite clips',
  layout: 'Layout',
  master: 'Master volume',
  gain: 'Gain',
  notes: 'Notes',
  image: 'Image',
  description: 'Description',
  brief: 'Design brief',
  status: 'Status',
  width: 'Width',
  height: 'Height',
  label: 'Label',
  selected: 'Selected for export',
  tags: 'Tags',
};
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const describe = (v: Record<string, unknown>) =>
  [v.title, v.name, v.label, v.text].find((w) => typeof w === 'string' && w.trim()) as string | undefined;
function values(row: Value, title: (key: string) => string) {
  const lines: Line[] = [];
  // A board can contain hundreds of cards. Compare matching IDs, then expose
  // only changed fields in the summary. Full records remain available below.
  function walk(before: unknown, after: unknown, path: string[]) {
    if (lines.length > 80 || before === after || JSON.stringify(before) === JSON.stringify(after)) return;
    if (
      path.length < 6 &&
      (record(before) || record(after)) &&
      (before == null || record(before)) &&
      (after == null || record(after))
    ) {
      const left = before ?? {},
        right = after ?? {};
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        if (key !== 'id') walk(left[key], right[key], [...path, title(key)]);
      }
      return;
    }
    if (
      path.length < 5 &&
      Array.isArray(before) &&
      Array.isArray(after) &&
      [...before, ...after].every((v) => record(v) && typeof v.id === 'string')
    ) {
      const left = new Map(before.map((v) => [v.id, v])),
        right = new Map(after.map((v) => [v.id, v]));
      const names = new Map<string, string>();
      for (const key of new Set([...left.keys(), ...right.keys()])) {
        const name =
          describe(left.get(key) ?? right.get(key))
            ?.trim()
            .slice(0, 70) || '#' + (names.size + 1);
        names.set(key, name);
        walk(left.get(key), right.get(key), [...path, name]);
      }
      const common = (a: Map<string, unknown>, b: Map<string, unknown>) =>
        [...a.keys()].filter((k) => b.has(k)).map((k) => names.get(k));
      walk(common(left, right), common(right, left), [...path, title('order')]);
      return;
    }
    lines.push({ before, after, path });
  }
  walk(row.before, row.after, []);
  return { lines: lines.slice(0, 80), more: lines.length > 80 };
}
const print = (v: unknown) =>
  v === undefined
    ? '—'
    : typeof v === 'string'
      ? v
      : Array.isArray(v) && v.every((x) => typeof x === 'string' || typeof x === 'number')
        ? v.join(' · ')
        : JSON.stringify(v, null, 2);
function Highlight({ line, side }: { line: Value; side: 'before' | 'after' }) {
  const text = print(line[side]),
    other = print(line[side === 'before' ? 'after' : 'before']);
  if (line[side] === undefined) return <>—</>;
  if (text === other) return <>{text}</>;
  let a = 0,
    b = 0;
  const n = Math.min(text.length, other.length);
  while (a < n && text[a] === other[a]) a++;
  while (a + b < n && text[text.length - 1 - b] === other[other.length - 1 - b]) b++;
  if (a > 0 && /[\uD800-\uDBFF]/.test(text[a - 1])) a--;
  if (b > 0 && /[\uDC00-\uDFFF]/.test(text[text.length - b])) b--;
  return (
    <>
      {text.slice(0, a)}
      <mark>{text.slice(a, text.length - b)}</mark>
      {text.slice(text.length - b)}
    </>
  );
}
export function VersionDetail({ row, left, right }: { row: Value; left: string; right: string }) {
  const ui = useText();
  const { lines, more } = useMemo(
    () =>
      values(row, (k) =>
        k === 'order'
          ? ui('Record order')
          : Object.hasOwn(fields, k)
            ? ui(fields[k])
            : k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (s) => s.toUpperCase()),
      ),
    [row, ui],
  );
  return (
    <div className="vh-side">
      {(['before', 'after'] as const).map((side) => (
        <section key={side} data-side={side}>
          <small>{side === 'before' ? left : right}</small>
          <div className="vh-values" tabIndex={0}>
            {lines.map((line, i) => (
              <div key={i}>
                {!!line.path.length && <small>{line.path.join(' › ')}</small>}
                <p>
                  <Highlight line={line} side={side} />
                </p>
              </div>
            ))}
            {more && (
              <small>{ui('Showing the first 80 changes. Expand the full record for the rest.')}</small>
            )}
            {(typeof row[side] === 'object' || !lines.length) && (
              <details>
                <summary>{ui('Full record')}</summary>
                <pre>{JSON.stringify(row[side], null, 2) ?? '—'}</pre>
              </details>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
