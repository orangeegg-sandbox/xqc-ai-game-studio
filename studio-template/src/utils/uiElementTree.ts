export interface UiElementNode {
  id: string;
  label: string;
  kind: 'component' | 'element';
  parentId: string | null;
  widgetId: string;
  depth: number;
  pathLabels: string[];
  children: UiElementNode[];
}

export interface UiElementRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface UiElementMetrics {
  id: string;
  label: string;
  path: string;
  width: number;
  height: number;
  padding: string;
  fontSize: string;
  fontWeight: string;
  color: string;
  backgroundColor: string;
  contrastRatio: number | null;
  wcagGrade: 'AAA' | 'AA' | 'AA Large' | 'Low' | null;
  smallTargetWarning: boolean;
}

export type VisionSimMode =
  | 'normal'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'grayscale';

export const VISION_SIM_OPTIONS: { id: VisionSimMode; label: string; matrix?: string }[] = [
  { id: 'normal', label: 'Normal' },
  {
    id: 'protanopia',
    label: 'Protanopia',
    matrix: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
  },
  {
    id: 'deuteranopia',
    label: 'Deuteranopia',
    matrix: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
  },
  {
    id: 'tritanopia',
    label: 'Tritanopia',
    matrix: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
  },
  {
    id: 'grayscale',
    label: 'Grayscale',
    matrix: '0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0',
  },
];

export interface ScannedUiTree {
  roots: UiElementNode[];
  byId: Record<string, UiElementNode>;
  ordered: UiElementNode[];
}

/**
 * Scans the live interactive HUD stage DOM for `[data-ui-id]` nodes (ignoring aria-hidden ghosts)
 * and builds a real Parent -> Child component hierarchy.
 */
export function scanUiElementTree(stageRoot: HTMLElement | null): ScannedUiTree {
  if (!stageRoot) return { roots: [], byId: {}, ordered: [] };

  const rawEls = Array.from(stageRoot.querySelectorAll<HTMLElement>('[data-ui-id]')).filter(
    (el) => !el.closest('[aria-hidden="true"]')
  );

  const byId: Record<string, UiElementNode> = {};
  const roots: UiElementNode[] = [];

  for (const el of rawEls) {
    const id = el.getAttribute('data-ui-id');
    if (!id || byId[id]) continue;

    const label = el.getAttribute('data-ui-label') || id;
    const parentEl = el.parentElement?.closest<HTMLElement>('[data-ui-id]') ?? null;
    const parentId =
      parentEl && !parentEl.closest('[aria-hidden="true"]')
        ? parentEl.getAttribute('data-ui-id')
        : null;

    const parentNode = parentId ? byId[parentId] ?? null : null;
    const widgetId =
      el.getAttribute('data-ui-widget') ||
      parentNode?.widgetId ||
      id;

    const node: UiElementNode = {
      id,
      label,
      kind: parentNode ? 'element' : 'component',
      parentId: parentNode ? parentNode.id : null,
      widgetId,
      depth: parentNode ? parentNode.depth + 1 : 0,
      pathLabels: parentNode ? [...parentNode.pathLabels, label] : [label],
      children: [],
    };

    byId[id] = node;
    if (parentNode) {
      parentNode.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const ordered: UiElementNode[] = [];
  const walk = (nodes: UiElementNode[]) => {
    for (const n of nodes) {
      ordered.push(n);
      if (n.children.length > 0) walk(n.children);
    }
  };
  walk(roots);

  return { roots, byId, ordered };
}

/**
 * Returns the DOM ancestor chain `[deepest, ..., rootComponent]` of `[data-ui-id]` elements
 * under the pointer target.
 */
export function getUiChainFromTarget(target: EventTarget | null): string[] {
  if (!(target instanceof Element)) return [];
  const chain: string[] = [];
  let cur: Element | null = target;
  while (cur) {
    if (cur.getAttribute('aria-hidden') === 'true') return [];
    const uiId = cur.getAttribute('data-ui-id');
    if (uiId && !chain.includes(uiId)) {
      chain.push(uiId);
    }
    cur = cur.parentElement;
  }
  return chain;
}

export function findUiElementInStage(
  stageRoot: HTMLElement | null,
  elementId: string
): HTMLElement | null {
  if (!stageRoot) return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(elementId)
      : elementId.replace(/"/g, '\\"');
  const candidates = Array.from(
    stageRoot.querySelectorAll<HTMLElement>(`[data-ui-id="${escaped}"]`)
  );
  return candidates.find((el) => !el.closest('[aria-hidden="true"]')) ?? null;
}

export function measureUiElementRect(
  stageRoot: HTMLElement | null,
  elementId: string
): UiElementRect | null {
  if (!stageRoot) return null;
  const el = findUiElementInStage(stageRoot, elementId);
  if (!el) return null;
  const stageBox = stageRoot.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return null;
  return {
    id: elementId,
    left: box.left - stageBox.left,
    top: box.top - stageBox.top,
    width: box.width,
    height: box.height,
  };
}

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseCssColor(raw: string): RgbaColor | null {
  const m = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] !== undefined ? Number(m[4]) : 1,
  };
}

function blendOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  };
}

function resolveAccumulatedBackground(el: HTMLElement): RgbaColor {
  const layers: RgbaColor[] = [];
  let cur: HTMLElement | null = el;
  while (cur) {
    const bg = parseCssColor(getComputedStyle(cur).backgroundColor);
    if (bg && bg.a > 0.01) {
      layers.unshift(bg);
      if (bg.a >= 0.99) break;
    }
    cur = cur.parentElement;
  }
  let acc: RgbaColor = { r: 20, g: 23, b: 32, a: 1 }; // stage fallback dark ground
  for (const layer of layers) {
    acc = blendOver(layer, acc);
  }
  return acc;
}

function relativeLuminance(c: RgbaColor): number {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

function computeContrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function measureUiElementMetrics(
  stageRoot: HTMLElement | null,
  node: UiElementNode | null
): UiElementMetrics | null {
  if (!stageRoot || !node) return null;
  const el = findUiElementInStage(stageRoot, node.id);
  if (!el) return null;

  const box = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const fg = parseCssColor(cs.color);
  const bg = resolveAccumulatedBackground(el);
  const ratio = fg ? Number(computeContrastRatio(fg, bg).toFixed(2)) : null;

  let wcagGrade: UiElementMetrics['wcagGrade'] = null;
  if (ratio !== null) {
    if (ratio >= 7) wcagGrade = 'AAA';
    else if (ratio >= 4.5) wcagGrade = 'AA';
    else if (ratio >= 3) wcagGrade = 'AA Large';
    else wcagGrade = 'Low';
  }

  const isButtonLike =
    el.tagName === 'BUTTON' ||
    el.getAttribute('role') === 'button' ||
    /button|btn|slot|tab|cta/i.test(node.id) ||
    /button|slot|cta/i.test(node.label);

  const width = Math.round(box.width);
  const height = Math.round(box.height);

  return {
    id: node.id,
    label: node.label,
    path: node.pathLabels.join(' › '),
    width,
    height,
    padding: `${Math.round(parseFloat(cs.paddingTop) || 0)}px ${Math.round(parseFloat(cs.paddingRight) || 0)}px ${Math.round(parseFloat(cs.paddingBottom) || 0)}px ${Math.round(parseFloat(cs.paddingLeft) || 0)}px`,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    color: cs.color,
    backgroundColor: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
    contrastRatio: ratio,
    wcagGrade,
    smallTargetWarning: isButtonLike && (width < 44 || height < 36),
  };
}
