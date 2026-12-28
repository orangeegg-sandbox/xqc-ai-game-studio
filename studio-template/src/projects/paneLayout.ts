import type { BibleMode } from './BibleMarkdown';

export type Direction = 'right' | 'down';
export type Edge = Direction | 'left' | 'up';
export type Tab = { doc: string; mode: BibleMode; section: string };
export type TabDrag = { doc: string; from?: number };
export const minPaneWidth = 344;
export type Pane = {
  id: number;
  doc: string;
  tabs: Tab[];
  map: boolean;
  history: string[];
  jump?: { section: string; heading?: number };
};
export type ViewChange = Partial<Pick<Pane, 'map' | 'history' | 'jump'> & Pick<Tab, 'mode' | 'section'>>;

type Fork = { axis: Direction; ratio: number; first: Group; second: Group };
type Group = Pane | Fork;
export type Layout = { root: Group; active: number };
export const paneLimit = 8;
const gutter = 7;

export function page(id: number, doc: string, mode: BibleMode): Pane {
  return { id, doc, tabs: [{ doc, mode, section: '' }], history: [], map: false };
}

export function activeTab(pane: Pane) {
  return pane.tabs.find((t) => t.doc === pane.doc)!;
}

export function changeView(pane: Pane, change: ViewChange): Pane {
  const { mode, section, ...props } = change;
  const tab = activeTab(pane);
  const next = { ...tab, mode: mode ?? tab.mode, section: section ?? tab.section };
  const tabs =
    next.mode === tab.mode && next.section === tab.section
      ? pane.tabs
      : pane.tabs.map((t) => (t === tab ? next : t));
  if (tabs === pane.tabs && Object.entries(props).every(([k, v]) => pane[k as keyof Pane] === v)) return pane;
  return { ...pane, ...props, tabs };
}

// A normal visit uses the current view. Explicitly opening a tab keeps the
// previous page. Returning to a tab never creates a duplicate in that group.
export function visitPage(pane: Pane, doc: string, changes: ViewChange = {}, keep = false): Pane {
  if (pane.doc === doc) return changeView(pane, changes);
  const tab = { doc, mode: activeTab(pane).mode, section: '' };
  const tabs = pane.tabs.some((t) => t.doc === doc)
    ? pane.tabs
    : keep
      ? [...pane.tabs, tab]
      : pane.tabs.map((t) => (t.doc === pane.doc ? tab : t));
  return changeView(
    {
      ...pane,
      doc,
      tabs,
      jump: undefined,
      history: [...pane.history.slice(-9), pane.doc],
    },
    changes,
  );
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

export function splitPane(layout: Layout, id: number, edge: Edge, doc?: string, moving?: Tab): Layout {
  const panes = leaves(layout.root);
  const source = panes.find((p) => p.id === id);
  if (!source || panes.length >= paneLimit) return layout;
  const active = Math.max(...panes.map((p) => p.id)) + 1;
  const tab = moving ?? source.tabs.find((t) => t.doc === (doc ?? source.doc));
  const next = page(active, doc ?? source.doc, activeTab(source).mode);
  if (tab) next.tabs = [tab];
  if (tab?.section) next.jump = { section: tab.section };
  const axis = edge === 'left' || edge === 'right' ? 'right' : 'down';
  const [first, second] = edge === 'left' || edge === 'up' ? [next, source] : [source, next];
  return {
    root: replaceGroup(layout.root, source, { axis, ratio: 0.5, first, second })!,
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

function withoutTab(pane: Pane, doc: string) {
  const index = pane.tabs.findIndex((t) => t.doc === doc);
  if (index < 0) return pane;
  const tabs = pane.tabs.filter((t) => t.doc !== doc);
  const history = pane.history.filter((id) => id !== doc);
  if (doc !== pane.doc) return { ...pane, tabs, history };
  return {
    ...pane,
    tabs,
    history,
    map: false,
    jump: undefined,
    doc: (tabs[index] ?? tabs[index - 1]).doc,
  };
}

export function closeTab(layout: Layout, id: number, doc: string): Layout {
  const pane = leaves(layout.root).find((p) => p.id === id);
  if (!pane || !pane.tabs.some((t) => t.doc === doc)) return layout;
  if (pane.tabs.length === 1) return closePane(layout, id);
  return { ...layout, root: replaceGroup(layout.root, pane, withoutTab(pane, doc))! };
}

// Positions are gaps in the original strip. Account for removing a dragged
// tab before that gap, including the two no-op gaps around the tab itself.
export function placeTab(
  layout: Layout,
  drag: TabDrag,
  id: number,
  edge?: Edge,
  gap?: number,
  copy = false,
): Layout {
  const panes = leaves(layout.root);
  const target = panes.find((p) => p.id === id);
  const source = panes.find((p) => p.id === drag.from);
  const moving = source?.tabs.find((t) => t.doc === drag.doc);
  if (!target || (drag.from !== undefined && !moving)) return layout;
  const same = source === target;
  if (edge && panes.length >= paneLimit) return layout;
  // Splitting the only tab in its own group is the same as Split right/down.
  const removeSource = source && !copy && (!same || (edge && source.tabs.length > 1));
  if (edge) {
    const split = splitPane(layout, id, edge, drag.doc, moving);
    return removeSource ? closeTab(split, source.id, drag.doc) : split;
  }
  const base = removeSource ? closeTab(layout, source.id, drag.doc) : layout;
  let next = visitPage(target, drag.doc, { map: false }, true);
  const at = target.tabs.findIndex((t) => t.doc === drag.doc);
  if (gap !== undefined || (at === -1 && moving)) {
    const tabs = next.tabs.filter((t) => t.doc !== drag.doc);
    const index = gap === undefined ? tabs.length : gap - Number(at >= 0 && at < gap);
    tabs.splice(index, 0, at >= 0 ? target.tabs[at] : (moving ?? activeTab(next)));
    next = { ...next, tabs };
  }
  return { root: replaceGroup(base.root, target, next)!, active: id };
}

export function pruneTabs(layout: Layout, valid: Set<string>, home: string): Layout {
  let root = layout.root;
  for (const pane of leaves(root)) {
    const tabs = pane.tabs.filter((t) => valid.has(t.doc));
    if (tabs.length === pane.tabs.length && pane.history.every((id) => valid.has(id))) continue;
    const history = pane.history.filter((id) => valid.has(id));
    if (!tabs.length) tabs.push({ doc: home, mode: activeTab(pane).mode, section: '' });
    const next = valid.has(pane.doc)
      ? { ...pane, tabs, history }
      : { ...pane, tabs, history, doc: tabs[0].doc, jump: undefined, map: false };
    root = replaceGroup(root, pane, next)!;
  }
  return root === layout.root ? layout : { ...layout, root };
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
  return JSON.stringify(layout, [
    'root',
    'active',
    'axis',
    'ratio',
    'first',
    'second',
    'id',
    'doc',
    'tabs',
    'mode',
  ]);
}

export function restoreLayout(raw: string, valid: Set<string>): Layout | undefined {
  // Eight panes, each with up to 200 project documents plus Overview.
  if (!raw || raw.length > 160 * 1024) return;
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
    const { id, doc } = data;
    if (
      typeof id !== 'number' ||
      !Number.isSafeInteger(id) ||
      id < 0 ||
      id > 1e6 ||
      seen.has(id) ||
      seen.size >= paneLimit ||
      typeof doc !== 'string'
    )
      throw Error();
    seen.add(id);
    // Older preferences store a single { doc, mode } directly on the pane.
    const saved = data.tabs === undefined ? [data] : data.tabs;
    if (!Array.isArray(saved) || saved.length > 201) throw Error();
    const tabs: Tab[] = [];
    const ids = new Set<string>();
    for (const item of saved) {
      const { doc, mode } = item;
      if (typeof doc !== 'string' || !valid.has(doc) || ids.has(doc)) continue;
      if (mode !== 'edit' && mode !== 'markdown' && mode !== 'preview') throw Error();
      tabs.push({ doc, mode, section: '' });
      ids.add(doc);
    }
    if (!tabs.length) return null;
    return { id, doc: ids.has(doc) ? doc : tabs[0].doc, tabs, map: false, history: [] };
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
