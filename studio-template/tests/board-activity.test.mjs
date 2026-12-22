import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { emptyPlan, planSchema, imagesOf } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';
import { digest } from '../projects/files.mjs';
import {
  boardChain,
  boardPath,
  canParent,
  moveBoard,
  removeBoard,
  treeRows,
  drawing,
  canvasImages,
  openComments,
} from '../projects/board-data.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { defaultProjectScope, projectContext } from '../projects/project-context.mjs';
import { selectedText, selectionContext } from '../projects/selection.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { prepareProject, replayProposal, updateProject } from '../projects/project-change.mjs';

function scene() {
  const p = emptyPlan('Notebook');
  const world = p.boards[0];
  world.title = 'World';
  const add = (title, parent) => ({ title, parent, id: uid(), cards: [], edges: [] });
  const pass = add('Mountain pass', world.id),
    village = add('Village', pass.id),
    port = add('Port', world.id);
  p.boards.push(pass, port, village);
  const card = {
    title: 'Water village',
    id: uid(),
    text: 'Village with a river',
    kind: 'idea_card',
    image: null,
    color: 'ink',
    x: 0,
    y: 0,
  };
  village.cards.push(card);
  const target = { kind: 'cards', id: village.id, cards: [card.id] };
  return { p, world, pass, port, village, card, target };
}
const note = (text, resolved = false) => ({ author: 'user', id: uid(), text, created: 111, resolved });
test('old flat boards stay flat and hierarchy order is independent of physical storage', () => {
  const old = emptyPlan('Old board');
  assert.deepEqual(planSchema.parse(old), old);
  const { p, world, pass, port, village } = scene();
  assert.deepEqual(
    treeRows(p.boards).map((r) => [r.board.title, r.depth, r.children]),
    [
      ['World', 0, 2],
      ['Mountain pass', 1, 1],
      ['Village', 2, 0],
      ['Port', 1, 0],
    ],
  );
  assert.equal(boardPath(p.boards, village.id), 'World / Mountain pass / Village');
  assert.equal(canParent(p.boards, pass.id, village.id), false);
  assert.throws(() => moveBoard(p.boards, world.id, village.id));
  assert.throws(() => moveBoard(p.boards, pass.id, uid()));
  const reparent = moveBoard(p.boards, pass.id, port.id);
  assert.equal(boardPath(reparent, village.id), 'World / Port / Mountain pass / Village');
  const reorder = moveBoard(p.boards, pass.id, world.id, 1);
  assert.deepEqual(
    treeRows(reorder).map((r) => r.board.id),
    [world.id, port.id, pass.id, village.id],
  );
  const cleared = moveBoard(reparent, pass.id, null);
  assert.equal(boardPath(cleared, village.id), 'Mountain pass / Village');
  const after = removeBoard(p.boards, pass.id);
  assert.equal(boardPath(after, village.id), 'World / Village');
  assert.deepEqual(after.at(-1).cards, village.cards);
  assert.equal(boardPath(removeBoard(after, world.id), village.id), 'Village');
  assert.throws(() => removeBoard([world], world.id));
  assert.equal(village.parent, pass.id);
  assert.deepEqual(planSchema.parse(p), p);
});
test('reject broken trees, duplicate ids, unsupported statuses and malformed discussions on import', () => {
  for (const bad of [
    (s) => (s.world.parent = s.world.id),
    (s) => (s.world.parent = s.village.id),
    (s) => (s.pass.parent = uid()),
    (s) => (s.village.status = 'approved'),
    (s) => (s.card.comments = [note(' ')]),
    (s) => (s.card.comments = [{ ...note('id clash'), id: s.port.id }]),
    (s) => (s.card.comments = [{ ...note('impossible'), created: -5 }]),
    (s) => (s.card.comments = [{ ...note('bad author'), author: 'unknown' }]),
    (s) => (s.card.comments = Array.from({ length: 101 }, () => note('x'))),
    (s) => (s.card.attachments = [{ id: s.card.id, title: 'ref', blob: '0'.repeat(64) }]),
    (s) =>
      (s.card.attachments = Array.from({ length: 13 }, () => ({
        id: uid(),
        title: 'ref',
        blob: '1'.repeat(64),
      }))),
    (s) => (s.card.attachments = [{ id: uid(), title: 'layer', blob: '1'.repeat(64), base: '2'.repeat(64) }]),
  ]) {
    const sample = scene();
    bad(sample);
    assert.equal(planSchema.safeParse(sample.p).success, false);
  }
  assert.throws(() => boardChain([], uid()));
});
const line = {
  tool: 'line',
  weight: 3,
  color: '#187bac',
  points: [
    [0, 0],
    [15, 20],
  ],
};
const sketch = { width: 80, height: 80, marks: [line] };
test('editable sketches enforce dimensions, tool semantics, colours, point and stroke budgets', () => {
  for (const mark of [
    { ...line, points: [[1, 2]] },
    { ...line, tool: 'label' },
    { ...line, text: 'ignored' },
    {
      ...line,
      points: [
        [0, 0],
        [0, 81],
      ],
    },
    { ...line, weight: 100 },
    { ...line, color: 'url(unknown)' },
    { ...line, tool: 'html' },
  ])
    assert.equal(drawing.safeParse({ ...sketch, marks: [mark] }).success, false);
  const pen = { ...line, tool: 'pen', points: Array.from({ length: 4096 }, () => [0, 0]) };
  for (const invalid of [
    { marks: [] },
    { height: 1921 },
    { marks: Array(601).fill(line) },
    { marks: Array(8).fill(pen) },
  ])
    assert.equal(drawing.safeParse({ ...sketch, ...invalid }).success, false);
  assert.deepEqual(drawing.parse(sketch), sketch);
});
function sample(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-board-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const { p, village, card, target } = scene();
  const files = ['signal', 'foil-blue', 'foil', 'course'].map((name) =>
    readFileSync(new URL('../projects/harbour/' + name + '.png', import.meta.url)),
  );
  const [base, marked, other, plain] = files.map(digest);
  const original = { id: uid(), title: 'Route', blob: marked, base, drawing: sketch };
  const photo = { id: uid(), title: 'Water', blob: plain };
  card.comments = [note('Old question', true), note('Can we cross?')];
  card.status = 'partial';
  card.image = base;
  card.attachments = [original, photo];
  const privateCard = {
    ...card,
    id: uid(),
    title: 'Other',
    comments: [note('Unrelated comment')],
    image: other,
    attachments: [],
  };
  village.cards.push(privateCard);
  const item = store.make(p, new Map(files.map((f) => [digest(f), f])));
  const prompt = 'Develop this idea';
  const pictures = canvasImages(item.plan, target);
  const scope = selectionContext(item.plan, target);
  const body = {
    agent: 'codex',
    id: uid(),
    revision: item.revision,
    consent: true,
    mode: 'Plan',
    target,
    prompt,
    projectScope: true,
    images: [],
    edit: false,
    textOnly: false,
    canvasImages: pictures.map(({ card, media, blob }) => ({ card, media, blob })),
    reviewed: JSON.stringify(
      selectedText(item.plan, null, null, false, null, scope, { prompt, target }, pictures),
    ),
  };
  const parse = (patch) => parseRequest(store, {}, item.id, { ...body, ...patch });
  return {
    root,
    item,
    store,
    files,
    pictures,
    body,
    parse,
    base,
    marked,
    other,
    plain,
    privateCard,
    card,
    village,
  };
}
test('backups include the original, composited preview and strokes, even after removing a separate original', (t) => {
  const { store, item, base, marked, other, plain } = sample(t);
  const p = structuredClone(item.plan);
  p.boards.at(-1).cards[0].image = null;
  assert.deepEqual(new Set(imagesOf(p)), new Set([base, marked, other, plain]));
  const archive = store.backup(item.id, p);
  assert.deepEqual(store.copy(archive).plan, p);
  delete archive.images[base];
  assert.throws(() => store.copy(archive));
});
test('Chat receives only explicitly picked PNGs on selected cards, with current status and open questions', (t) => {
  const s = sample(t);
  const { input, record } = s.parse({});
  assert.equal(input.context.project.boardPath, 'World / Mountain pass / Village');
  assert.deepEqual(input.context.selection.cards[0].comments, [{ author: 'user', text: 'Can we cross?' }]);
  assert.equal(input.context.selection.cards[0].status, 'partial');
  assert.doesNotMatch(s.body.reviewed, /Unrelated comment|Old question/);
  assert.equal(input.images.length, 2);
  assert.deepEqual(
    input.context.visuals.map((v) => v.title),
    ['Route', 'Water'],
  );
  assert.deepEqual(
    input.images.map((v) => v.kind),
    ['sketch', 'canvas'],
  );
  assert.deepEqual(
    input.images.map((v) => v.bytes),
    [s.files[1], s.files[3]],
  );
  assert.ok(record.images.every((v) => !('bytes' in v)));
  const selected = selectionContext(s.item.plan, s.body.target);
  const text = JSON.stringify(selectedText(s.item.plan, null, null, false, null, selected));
  assert.doesNotMatch(text, /Route|Water"|Unrelated comment|Old question/);
  const one = s.body.canvasImages[0];
  const hidden = { card: s.privateCard.id, media: s.privateCard.id, blob: s.other };
  for (const bad of [
    { target: undefined },
    { target: { kind: 'board', id: s.village.id } },
    { reviewed: '{}' },
    { textOnly: true },
    { agent: 'local' },
    { revision: uid() },
    { edit: true },
    { reference: { review: uid() } },
    { canvasImages: [one, one] },
    { canvasImages: [hidden] },
    { canvasImages: [{ ...one, blob: s.base }] },
    { canvasImages: [{ ...one, card: uid() }] },
    { canvasImages: [{ ...one, media: uid() }] },
    { canvasImages: [{ ...one, path: 'not allowed' }] },
    { canvasImages: [{ card: s.card.id, media: s.card.id, blob: s.base }] },
    { canvasImages: [] },
    { canvasImages: Array(5).fill(one) },
  ])
    assert.throws(() => s.parse(bad));
  const elsewhere = s.store.make(emptyPlan('Other'));
  assert.throws(() => parseRequest(s.store, {}, elsewhere.id, { ...s.body, revision: elsewhere.revision }));
  assert.deepEqual(s.store.get(s.item.id), s.item);
});
test('feedback is reviewed, deterministic across replay, reversible and guarded against stale media', (t) => {
  const { store, parse, root, item, card } = sample(t);
  const { record } = parse({});
  const ops = [
    { tool: 'feedback', subject: card.id, status: 'discuss', comment: 'Does the bridge lead to the market?' },
  ];
  prepareProject(store, {}, record, ops);
  assert.equal(record.proposal.changes[0].action, 'feedback');
  assert.deepEqual(store.get(item.id), item);
  const before = replayProposal(store, {}, record).plan;
  const entry = before.boards.at(-1).cards[0];
  assert.equal(entry.status, 'discuss');
  assert.equal(openComments(entry).at(-1).author, 'codex');
  assert.equal(openComments(entry).at(-1).created, record.created);
  const changed = structuredClone(record);
  changed.images[0].blob = '1'.repeat(64);
  assert.throws(() => replayProposal(store, {}, changed));
  const control = { dir: root, emit() {}, signal: new AbortController().signal };
  updateProject(store, {}, record, control, false);
  const saved = store.get(item.id);
  assert.deepEqual(saved.plan, before);
  record.restoreRevision = saved.revision;
  updateProject(store, {}, record, control, true);
  assert.deepEqual(store.get(item.id).plan, item.plan);
});
test('local planner supports nesting, card ideas, user-directed status and bilingual comments with no engine', () => {
  const { p, world, card, village, target } = scene();
  function apply(prompt, selection = target) {
    const scope = projectContext(p, prompt, selection);
    const result = localPlan({ prompt, context: { project: scope } });
    assert.equal(result.decision, 'project', result.reply);
    return proposeProject(p, scope, result.operations, uid, undefined, 555, 'local').plan;
  }
  assert.equal(defaultProjectScope(target, null, 'Develop this idea'), true);
  const next = apply('Develop this idea').boards.at(-1);
  assert.equal(new Set(next.cards.slice(1).map((c) => c.x)).size, 1);
  assert.equal(new Set(next.cards.slice(1).map((c) => c.y)).size, 3);
  assert.equal(next.cards.length, 4);
  assert.equal(next.edges.length, 3);
  assert.equal(next.cards[0].comments[0].author, 'local');
  assert.equal(next.cards[0].status, undefined);
  assert.equal(apply('標記為部分完成').boards.at(-1).cards[0].status, 'partial');
  assert.equal(apply('Mark this card as implemented.').boards.at(-1).cards[0].status, 'done');
  const board = { kind: 'board', id: village.id };
  const mark = apply('Mark this board as in progress');
  assert.equal(mark.boards.at(-1).status, 'doing');
  assert.equal(mark.boards.at(-1).cards[0].status, undefined);
  assert.equal(defaultProjectScope(target, null, 'Mark it as in progress'), true);
  assert.equal(
    localPlan({ prompt: 'Mark this card as implemented', context: { project: projectContext(p, '', board) } })
      .decision,
    'clarify',
  );
  assert.equal(apply('留言：要在哪裏過橋？', board).boards.at(-1).comments[0].text, '要在哪裏過橋？');
  assert.equal(apply('Create child board “Market”', board).boards.at(-1).parent, village.id);
  assert.equal(apply('新增子白板「渡口」', target).boards.at(-1).parent, village.id);
  const scope = projectContext(p, '', board);
  assert.throws(() => proposeProject(p, scope, [{ tool: 'nest', board: world.id, parent: village.id }]));
  assert.throws(() =>
    proposeProject(p, scope, [{ tool: 'feedback', subject: card.id, status: null, comment: '' }]),
  );
  assert.throws(() =>
    proposeProject(p, scope, [{ tool: 'feedback', subject: uid(), status: 'done', comment: 'unseen' }]),
  );
  assert.equal(p.scenes.length, 0);
  assert.equal(p.boards.length, 4);
  assert.equal(card.comments, undefined);
});
