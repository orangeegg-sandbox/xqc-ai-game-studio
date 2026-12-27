import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { marked } from 'marked';
import {
  ancestors,
  documentGraph,
  filterDocuments,
  moveDocument,
  relatedPages,
} from '../projects/document-graph.mjs';
import { cardWidth, documentLayout } from '../projects/document-layout.mjs';
import { agentPlan } from '../projects/audience.mjs';
import { documentRemoval } from '../projects/bible-documents.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { syncMarkdown } from '../projects/markdown-files.mjs';

const page = (id, title, source = '', parentId) => ({
  id,
  title,
  slug: title.toLowerCase().replaceAll(' ', '-'),
  parentId,
  sections: [{ id: id + '-start', title: 'Start', markdown: { source, tokens: marked.lexer(source) } }],
});
const overview = (source) => page('overview', 'Overview & Core Loop', source);
const docs = [
  overview('[[Combat|Fighting]] [[Party]] [[Walk]] [[party]]'),
  page('b', 'Combat', '[[party]] [[Village-square]]'),
  page('p', 'Party', '[[Combat]] [[Village Square]] [[Overview & Core Loop]]'),
  page('w', 'Walk', '[[Walk]] [[Missing]]'),
  page('v', 'Village Square', '[[Walk]]'),
  page('n', 'Orphan'),
  page('c', 'Detached cycle', '[[Loop]]'),
  page('l', 'Loop', '[[Detached cycle]]'),
];

test('first shortest link wins, with directed cross-links, aliases, cycles and independent roots', () => {
  const g = documentGraph(docs);
  assert.deepEqual(g.roots, ['overview', 'n', 'c']);
  assert.deepEqual(g.children.get('overview'), ['b', 'p', 'w']);
  assert.deepEqual(ancestors(g, 'v'), ['overview', 'b']);
  assert.deepEqual(g.incoming.get('v'), ['b', 'p']);
  assert.deepEqual(g.cross, [
    { from: 'b', to: 'p' },
    { from: 'p', to: 'overview' },
    { from: 'p', to: 'b' },
    { from: 'p', to: 'v' },
    { from: 'v', to: 'w' },
    { from: 'l', to: 'c' },
  ]);
  assert.deepEqual(relatedPages(g, 'b'), new Set(['b', 'overview', 'p', 'v']));
  const local = documentLayout(g, false, 'v');
  assert.deepEqual(new Set(local.nodes.map((n) => n.id)), new Set(['v', 'b', 'p', 'w']));
  assert.ok(local.edges.every((e) => e.from !== 'overview' && e.to !== 'overview'));
  assert.deepEqual(documentGraph(docs).parent, g.parent);
});

test('cached wiki names resolve again after a rename, a new target or a Markdown edit', () => {
  const root = overview('[[New ferry]]');
  const current = page('a', 'New ferry');
  const renamed = { ...current, title: 'Another', slug: 'another' };
  const replacement = page('b', 'New ferry');
  assert.deepEqual(documentGraph([root, current]).outgoing.get('overview'), ['a']);
  assert.deepEqual(documentGraph([root, renamed]).outgoing.get('overview'), []);
  assert.deepEqual(documentGraph([root, renamed, replacement]).outgoing.get('overview'), ['b']);
  const edit = overview('[[Another]]');
  assert.deepEqual(documentGraph([edit, renamed, replacement]).outgoing.get('overview'), ['a']);
});

test('code examples do not establish relationships and legacy references still resolve', () => {
  const start = overview('~~~md\n[[Party]]\n~~~\n\n\x60[[Combat]]\x60\n\n- **[[Walk]]**');
  start.sections[0].bullets = [{ text: '[[Village Square]]' }];
  const old = { id: 'old', title: 'Earlier', sections: [{ summary: '[[Overview &amp; Core Loop]]' }] };
  const g = documentGraph([start, ...docs.slice(1), old]);
  assert.deepEqual(g.outgoing.get('overview'), ['w', 'v']);
  assert.deepEqual(g.outgoing.get('old'), ['overview']);
});

test('search and combined tags reveal ancestors, with untagged or empty results and no changes to parentage', () => {
  const g = documentGraph(docs);
  const tags = { v: ['a'], 'v-start': ['b'], b: ['a'] };
  const find = (q = '', ids = [], empty = false) => filterDocuments(g, docs, tags, q, ids, empty);
  const match = find('village', ['a', 'b']);
  assert.deepEqual([...match.matches], ['v']);
  assert.deepEqual(match.visible, new Set(['overview', 'b', 'v']));
  assert.deepEqual(find('Village').matches, new Set(['v']));
  assert.ok(!find('', [], true).matches.has('v'));
  assert.ok(find('', [], true).matches.has('n'));
  assert.equal(find('nothing matches').visible.size, 0);
  assert.deepEqual(g.children.get('overview'), ['b', 'p', 'w']);
});

test('both orientations keep a wide branch level, separate all cards and handle deep cyclic projects', () => {
  const pages = [overview('')];
  for (let i = 1; i < 60; i++) {
    const parentId = i <= 12 ? 'overview' : String(i - 12);
    pages.push(
      page(
        String(i),
        'Page ' + i,
        '[[Page ' + (((i + 14) % 59) + 1) + ']] [[Page 1]] [[Overview & Core Loop]]',
        parentId,
      ),
    );
  }
  const graph = documentGraph(pages);
  for (const horizontal of [false, true]) {
    const layout = documentLayout(graph, horizontal);
    assert.equal(layout.nodes.length, pages.length);
    assert.equal(layout.edges.filter((e) => !e.cross).length, 59);
    assert.equal(layout.edges.filter((e) => e.cross).length, graph.cross.length);
    assert.equal(
      new Set(layout.nodes.filter((n) => Number(n.id) <= 12).map((n) => (horizontal ? n.x : n.y))).size,
      1,
    );
    assert.ok(layout.nodes.some((n) => n.rank >= 5));
    for (const a of layout.nodes) {
      assert.ok(a.x >= cardWidth / 2 && a.x <= layout.width - cardWidth / 2);
      assert.ok(a.y >= layout.heightPerCard / 2 && a.y <= layout.height - layout.heightPerCard / 2);
      for (const b of layout.nodes)
        if (a !== b)
          assert.ok(Math.abs(a.x - b.x) >= cardWidth || Math.abs(a.y - b.y) >= layout.heightPerCard);
    }
    assert.ok(layout.edges.every((e) => !e.path.includes('NaN')));
  }
});

test('manual placement survives save, file sync, backup and deletion without changing prose or privacy', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'studio-tree-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const store = createStore(tmp);
  const p = emptyPlan('Paper Harbour');
  const a = id(),
    b = id(),
    c = id();
  p.documents = [
    { id: a, title: 'Town', slug: 'town' },
    { id: b, title: 'Ferry', slug: 'ferry' },
    { id: c, title: 'Port', slug: 'port', parentId: b },
  ];
  p.sections = [{ id: id(), title: 'Places', text: '[[Ferry]] [[Town]]' }];
  const root = store.make(p);
  const file = join(store.folder(root.id), '.gamestudio', 'game-bible', 'Overview & Core Loop.md');
  const source = readFileSync(file, 'utf8');
  const graph = documentGraph([
    overview('[[Ferry]] [[Town]]'),
    page(a, 'Town'),
    page(b, 'Ferry'),
    page(c, 'Port', '', b),
  ]);
  assert.equal(moveDocument(p, graph, b, c), p);
  assert.equal(moveDocument(p, graph, b, b), p);
  assert.equal(moveDocument(p, graph, 'overview', a), p);
  assert.equal(moveDocument(p, graph, a, 'missing'), p);
  const moved = moveDocument(p, graph, b, a);
  const saved = store.save(root.id, root.revision, moved);
  assert.equal(readFileSync(file, 'utf8'), source);
  const sync = syncMarkdown(store, root.id, { revision: saved.revision });
  assert.ok(sync.modified[b] > 0);
  assert.deepEqual(sync.conflicts, []);
  assert.deepEqual(store.get(root.id).plan, moved);
  assert.deepEqual(store.copy(store.backup(root.id, moved)).plan, moved);
  assert.equal(agentPlan({ ...moved, humanOnly: [a] }).documents.find((d) => d.id === b).parentId, undefined);
  const removed = documentRemoval(moved, b).apply(moved, false);
  assert.equal(planSchema.parse(removed).documents.find((d) => d.id === c).parentId, a);
  assert.equal(moveDocument(moved, graph, b, null).documents[1].parentId, null);
  assert.deepEqual(moveDocument(moved, graph, b, undefined), p);
  for (const invalid of [c, id(), b]) {
    const bad = structuredClone(moved);
    bad.documents[1].parentId = invalid;
    assert.equal(planSchema.safeParse(bad).success, false);
  }
});
