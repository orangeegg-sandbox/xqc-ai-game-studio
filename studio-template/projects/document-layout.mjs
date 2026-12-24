import { hierarchy, tree } from 'd3-hierarchy';
import { relatedPages } from './document-graph.mjs';

export const cardWidth = 196,
  cardHeight = 112;

function rounded(points, radius) {
  const towards = ([x, y], [u, v]) => [
    x + Math.sign(u - x) * Math.min(radius, Math.abs(u - x) / 2),
    y + Math.sign(v - y) * Math.min(radius, Math.abs(v - y) / 2),
  ];
  let path = 'M' + points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    path += ' L' + towards(p, points[i - 1]) + ' Q' + p + ' ' + towards(p, points[i + 1]);
  }
  return path + ' L' + points.at(-1);
}

// Layout in breadth/depth coordinates so both orientations use the same
// routing rules. A virtual root packs disconnected trees without linking them.
export function documentLayout(graph, horizontal = false, localId = '') {
  const scope = localId ? relatedPages(graph, localId) : new Set(graph.ids);
  const heightPerCard = horizontal ? 72 : cardHeight;
  const breadth = horizontal ? heightPerCard : cardWidth;
  const depth = horizontal ? cardWidth : cardHeight;
  const gap = 96;
  const orient = (u, v) => (horizontal ? [v, u] : [u, v]);
  const roots = graph.ids.filter((id) => scope.has(id) && !scope.has(graph.parent.get(id)));
  const root = hierarchy('', (id) =>
    id ? graph.children.get(id).filter((child) => scope.has(child)) : roots,
  );
  const rows = tree()
    .nodeSize([breadth + (horizontal ? 18 : 24), depth + gap])
    .separation((a, b) => (a.parent === b.parent ? 1 : 1.16))(root)
    .descendants()
    .slice(1);
  const start = Math.min(...rows.map((n) => n.x));
  const end = Math.max(...rows.map((n) => n.x));
  const pad = 56;
  const span = end - start + breadth + pad * 2;
  const [width, height] = orient(span, root.height * (depth + gap) - gap + pad * 2);
  /** @type {{id:string,x:number,y:number,u:number,v:number,rank:number}[]} */
  const nodes = rows.map((n) => {
    const u = n.x - start + breadth / 2 + pad;
    const v = n.y - gap - depth / 2 + pad;
    const [x, y] = orient(u, v);
    return { id: n.data, x, y, u, v, rank: n.depth - 1 };
  });
  const positions = new Map(nodes.map((n) => [n.id, n]));
  const edges = [];
  function route(from, to, cross, points) {
    const path = rounded(
      points.map(([u, v]) => orient(u, v)),
      cross ? 22 : 9,
    );
    edges.push({ from, to, cross, path });
  }
  for (const b of nodes) {
    const a = positions.get(graph.parent.get(b.id));
    if (!a) continue;
    const rail = (a.v + b.v) / 2;
    const first = [a.u, a.v + depth / 2],
      last = [b.u, b.v - depth / 2 - 3];
    route(a.id, b.id, false, a.u === b.u ? [first, last] : [first, [a.u, rail], [b.u, rail], last]);
  }
  // Each cross-link leaves by a separate port. Stay in the gaps between
  // ranks and, for links spanning ranks, run down the outside gutter.
  let lane = 0;
  for (const { from, to } of graph.cross) {
    const a = positions.get(from),
      b = positions.get(to);
    if (!a || !b) continue;
    const dir = a.v <= b.v ? 1 : -1;
    const side = a.u + b.u <= span ? -1 : 1;
    const offset = 18 + (lane++ % 5) * 5;
    const first = [a.u + side * 22, a.v + (dir * depth) / 2];
    const last = [b.u - side * 22, b.v + (a.v === b.v ? 1 : -dir) * (depth / 2 + 3)];
    const out = first[1] + dir * offset;
    const into = last[1] - dir * offset;
    if (a.v === b.v) {
      const bend = first[1] + offset + 29;
      const path =
        'M' +
        orient(...first) +
        ' C' +
        orient(first[0], bend) +
        ' ' +
        orient(last[0], bend) +
        ' ' +
        orient(...last);
      edges.push({ from, to, cross: true, path });
    } else if (Math.abs(a.rank - b.rank) === 1) {
      route(from, to, true, [first, [first[0], out], [last[0], out], last]);
    } else {
      const gutter = side < 0 ? pad - offset : span - pad + offset;
      route(from, to, true, [first, [first[0], out], [gutter, out], [gutter, into], [last[0], into], last]);
    }
  }
  return { width, height, nodes, edges, heightPerCard };
}
