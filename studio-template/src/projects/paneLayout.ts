import type { BibleMode } from './BibleMarkdown';

export type Direction = 'right' | 'down';
export const minPaneWidth = 344;
export type Pane = {
  id: number;
  doc: string;
  mode: BibleMode;
  map: boolean;
  history: string[];
  section: string;
  jump?: { section: string; heading?: number };
};

type Fork = { axis: Direction; ratio: number; first: Group; second: Group };
type Group = Pane | Fork;
export type Layout = { root: Group; active: number };
export const paneLimit = 8;
const gutter = 7;

export function page(id: number, doc: string, mode: BibleMode): Pane {
  return { id, doc, mode, section: '', history: [], map: false };
}

export function leaves(root: Group): Pane[] {
  return 'id' in root ? [root] : [...leaves(root.first), ...leaves(root.second)];
}

export function replaceGroup(root: Group, target: Group, next: Group | null): Group | null {
  if (root === target) return next;
  if ('id' in root) return root;
  const first = replaceGroup(root.first, target, next);
  const second = replaceGroup(root.second, target, next);
  if (!first || !second) return first ?? second;
  return first === root.first && second === root.second ? root : { ...root, first, second };
}

export function splitPane(layout: Layout, id: number, axis: Direction, doc?: string): Layout {
  const panes = leaves(layout.root);
  const source = panes.find((p) => p.id === id);
  if (!source || panes.length >= paneLimit) return layout;
  const active = Math.max(...panes.map((p) => p.id)) + 1;
  const second = page(active, doc ?? source.doc, source.mode);
  if (second.doc === source.doc && source.section) {
    second.section = source.section;
    second.jump = { section: source.section };
  }
  return {
    root: replaceGroup(layout.root, source, { axis, ratio: 0.5, first: source, second })!,
    active,
  };
}

export function closePane(layout: Layout, id: number): Layout {
  const panes = leaves(layout.root);
  const index = panes.findIndex((p) => p.id === id);
  if (index < 0 || panes.length === 1) return layout;
  return {
    root: replaceGroup(layout.root, panes[index], null)!,
    active: layout.active === id ? (panes[index - 1] ?? panes[1]).id : layout.active,
  };
}

// A drag produces several updates, and each one replaces the fork object.
// Resolve the divider's path against the latest layout on every move.
export function resizePane(layout: Layout, path: string, ratio: number): Layout {
  let group = layout.root;
  for (const step of path) {
    if ('id' in group) return layout;
    group = step === '0' ? group.first : group.second;
  }
  if ('id' in group || group.ratio === ratio) return layout;
  return { ...layout, root: replaceGroup(layout.root, group, { ...group, ratio })! };
}

// Never save prose, selections, history or pending navigation in browser preferences.
export function serializeLayout(layout: Layout) {
  return JSON.stringify(layout, ['root', 'active', 'axis', 'ratio', 'first', 'second', 'id', 'doc', 'mode']);
}

export function restoreLayout(raw: string, valid: Set<string>): Layout | undefined {
  if (!raw || raw.length > 4096) return;
  const seen = new Set<number>();
  function read(value: unknown, depth: number): Group | null {
    if (depth >= paneLimit || !value || typeof value !== 'object') throw Error();
    const data = value as Record<string, unknown>;
    if ('axis' in data) {
      const { axis, ratio } = data;
      if ((axis !== 'right' && axis !== 'down') || typeof ratio !== 'number' || !(ratio > 0 && ratio < 1))
        throw Error();
      const first = read(data.first, depth + 1);
      const second = read(data.second, depth + 1);
      return first && second ? { axis, ratio, first, second } : (first ?? second);
    }
    const { id, doc, mode } = data;
    if (
      typeof id !== 'number' ||
      !Number.isSafeInteger(id) ||
      id < 0 ||
      id > 1e6 ||
      seen.has(id) ||
      seen.size >= paneLimit ||
      typeof doc !== 'string' ||
      (mode !== 'edit' && mode !== 'markdown' && mode !== 'preview')
    )
      throw Error();
    seen.add(id);
    return valid.has(doc) ? page(id, doc, mode) : null;
  }
  try {
    const data = JSON.parse(raw);
    const root = read(data.root, 0);
    if (!root) return;
    const panes = leaves(root);
    return { root, active: panes.find((p) => p.id === data.active)?.id ?? panes[0].id };
  } catch {
    return;
  }
}

type Size = { width: number; height: number };
type Rect = Size & { left: number; top: number };
type Bar = { fork: Fork; rect: Rect; size: number; min: number; max: number; space: number; path: string };

// Output a flat list. A split or close changes an editor's rectangle, never
// its React parent or key, so its DOM selection and scroll position survive.
export function paneGeometry(root: Group, available: Size) {
  const sizes = new Map<Group, Size>();
  function measure(group: Group): Size {
    let size = { width: minPaneWidth, height: 234 };
    if ('axis' in group) {
      const a = measure(group.first),
        b = measure(group.second);
      size =
        group.axis === 'right'
          ? { width: a.width + gutter + b.width, height: Math.max(a.height, b.height) }
          : { width: Math.max(a.width, b.width), height: a.height + gutter + b.height };
    }
    sizes.set(group, size);
    return size;
  }
  const minimum = measure(root);
  const panes: { pane: Pane; rect: Rect }[] = [],
    bars: Bar[] = [];
  function place(group: Group, rect: Rect, path: string) {
    if ('id' in group) {
      panes.push({ pane: group, rect });
      return;
    }
    const side = group.axis === 'right';
    const dimension = side ? 'width' : 'height';
    const start = side ? 'left' : 'top';
    const space = rect[dimension] - gutter;
    const min = sizes.get(group.first)![dimension],
      max = space - sizes.get(group.second)![dimension];
    const size = Math.max(min, Math.min(max, Math.round(space * group.ratio)));
    const edge = rect[start] + size;
    bars.push({
      fork: group,
      path,
      min,
      max,
      size,
      space,
      rect: { ...rect, [start]: edge, [dimension]: gutter },
    });
    place(group.first, { ...rect, [dimension]: size }, path + '0');
    place(group.second, { ...rect, [start]: edge + gutter, [dimension]: space - size }, path + '1');
  }
  const width = Math.max(minimum.width, available.width);
  const height = Math.max(minimum.height, available.height);
  place(root, { width, height, left: 0, top: 0 }, '');
  return { width, height, panes, bars };
}
