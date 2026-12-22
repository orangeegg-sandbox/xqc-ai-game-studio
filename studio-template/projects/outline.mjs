// One route per line. A shared name creates a single scene at a fork or join.
export function parseOutline(raw) {
  const text = raw.trim();
  const nodes = new Map(),
    edges = [],
    linked = new Set();
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length > 36 || text.length > 4200)
    throw Error('Keep the outline under 36 routes and 4,200 characters.');
  let start;
  for (const line of lines) {
    const steps = line.split(/\s*(?:->|→|>|＞)\s*/u);
    if (steps.length < 2) throw Error('Separate scene names with > on each line.');
    let prev;
    for (const raw of steps) {
      const [title, action = '', ...extra] = raw.split('|').map((t) => t.trim());
      if (!title || title.length > 130 || action.length > 480 || extra.length)
        throw Error('Use a scene name and an optional action after |.');
      const key = title.toLowerCase();
      if (!nodes.has(key)) nodes.set(key, { key, title, action, depth: 0, out: 0 });
      const node = nodes.get(key);
      if (action && node.action && action !== node.action) throw Error('Choose one action for each scene.');
      if (action) node.action = action;
      if (prev) {
        if (prev === node) throw Error('Use two different scenes for a route.');
        const id = JSON.stringify([prev.key, key]);
        if (!linked.has(id)) {
          linked.add(id);
          edges.push([prev.key, key]);
          prev.out++;
        }
      } else {
        if (start && start !== key) throw Error('Start each route with the same scene.');
        start = key;
      }
      prev = node;
    }
  }
  if (nodes.size < 2 || nodes.size > 36 || edges.length > 72)
    throw Error('Use 2–36 scenes and up to 72 connections.');
  const queue = [start],
    seen = new Set(queue);
  for (let i = 0; i < queue.length; i++)
    for (const [from, to] of edges)
      if (from === queue[i] && !seen.has(to)) {
        nodes.get(to).depth = nodes.get(from).depth + 1;
        seen.add(to);
        queue.push(to);
      }
  const lanes = new Map();
  for (const key of queue) {
    const n = nodes.get(key);
    n.lane = lanes.get(n.depth) ?? 0;
    lanes.set(n.depth, n.lane + 1);
  }
  return { nodes: [...nodes.values()], edges, start };
}
