import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { emptyPlan, imagesOf, planSchema } from '../projects/model.mjs';
import { createObject } from '../projects/objects.mjs';
import { emptyScreen, fitLayer, resizeScreen, screenLayout } from '../projects/screen-layout.mjs';
import { retainLinks } from '../projects/design.mjs';
import { mergePlans } from '../projects/shared-plan.mjs';
import { agentPlan, visibility, privateReview } from '../projects/audience.mjs';
import { projectContext, sources } from '../projects/project-context.mjs';
import { selectionContext } from '../projects/selection.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { markdownPages, importPage } from '../projects/markdown-pages.mjs';

const id = randomUUID;
const art = 'a'.repeat(64),
  preview = 'b'.repeat(64);
const box = () => ({
  id: id(),
  x: 90,
  y: 100,
  width: 260,
  height: 72,
  hidden: false,
  locked: false,
  opacity: 100,
});
const button = (target) => ({
  ...box(),
  kind: 'button',
  name: 'Next',
  fill: '#534396',
  radius: 12,
  text: 'Start journey',
  fontSize: 26,
  color: '#ffffff',
  align: 'left',
  bold: true,
  target,
});
const image = () => ({ ...box(), kind: 'image', name: 'Lantern painting', fit: 'cover', blob: art });
function project() {
  const p = emptyPlan('Harbour');
  const a = createObject(p, { kind: 'interface', title: 'Start', body: 'A quiet start.' });
  const b = createObject(p, { kind: 'interface', title: 'Harbour shop', body: 'Stock up.' });
  return { p, a, b };
}

test('old screens stay empty and layout geometry, links and identities are checked on save', () => {
  const { p, a, b } = project();
  assert.deepEqual(planSchema.parse(p), p);
  const l = button(b.id);
  a.layout = { ...emptyScreen(), layers: [l, image()] };
  assert.deepEqual(planSchema.parse(p), p);
  assert.ok(imagesOf(p).has(art));
  for (const change of [
    { id: b.id },
    { width: 2000 },
    { height: 0 },
    { x: -10 },
    { y: 700 },
    { name: 'x'.repeat(101) },
    { target: id() },
    { target: a.id },
    { fill: 'url(x)' },
    { src: 'script' },
    { fontSize: 300 },
    { opacity: 101 },
    { text: 'x'.repeat(501) },
  ]) {
    a.layout.layers[0] = { ...l, ...change };
    assert.equal(planSchema.safeParse(p).success, false, JSON.stringify(change));
  }
  a.layout.layers = [l];
  const scaled = resizeScreen(a.layout, 720, 1280);
  assert.equal(scaled.layers[0].id, l.id);
  assert.equal(resizeScreen(scaled, 1280, 720).layers[0].fontSize, l.fontSize);
  assert.ok(screenLayout.safeParse(scaled).success);
  const tiny = fitLayer(scaled, { ...l, x: 1500, y: -23, height: 1 });
  assert.deepEqual([tiny.x, tiny.y, tiny.height], [460, 0, 8]);
  const deleted = retainLinks({ ...p, sections: [a] }, p);
  assert.equal(deleted.sections[0].layout.layers[0].target, null);
  assert.equal(l.target, b.id);
  assert.ok(planSchema.safeParse(deleted).success);
  a.object.kind = 'character';
  assert.equal(planSchema.safeParse(p).success, false);
});

test('a first layer per editor merges by identity and conflicting changes to one field need review', () => {
  const { p, b } = project();
  const mine = structuredClone(p),
    other = structuredClone(p);
  mine.sections[0].layout = { ...emptyScreen(), layers: [button(b.id)] };
  other.sections[0].layout = { ...emptyScreen(), layers: [image()] };
  const result = mergePlans(p, mine, other);
  assert.ok(result.valid);
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.plan.sections[0].layout.layers.length, 2);
  const left = structuredClone(result.plan),
    right = structuredClone(result.plan);
  left.sections[0].layout.layers[0].x = 120;
  right.sections[0].layout.layers[0].x = 160;
  right.sections[0].layout.layers[1].y = 70;
  const merged = mergePlans(result.plan, left, right, ['mine']);
  assert.equal(merged.conflicts.length, 1);
  assert.equal(merged.plan.sections[0].layout.layers[0].x, 120);
  assert.equal(merged.plan.sections[0].layout.layers[1].y, 70);
});

test('the planner can use reviewed layers and library images without gaining file or generation access', () => {
  const { p, a, b } = project();
  const l = button(null);
  a.layout = {
    ...emptyScreen(),
    layers: [l, { ...button(null), hidden: true }, { ...button(null), locked: true }],
  };
  const source = {
    id: id(),
    kind: 'image',
    name: 'Pier',
    versions: [
      {
        id: id(),
        blob: art,
        source: 'manual',
        format: 'png',
        name: 'Pier art',
        prompt: '',
        credit: '',
        created: 1,
      },
    ],
    scenes: [],
    sections: [],
    selected: null,
    brief: '',
  };
  p.assets = [source];
  const focus = { kind: 'section', id: a.id, layer: l.id };
  const scope = projectContext(p, 'Design the Harbour shop and Pier', focus, null, 'edit');
  assert.equal(scope.rows.find((r) => r.id === a.id).layout.selected, l.id);
  assert.equal(selectionContext(p, focus).detail, 'Next');
  assert.equal(selectionContext(p, { ...focus, layer: a.layout.layers[1].id }), undefined);
  const request = (change) => ({ tool: 'editLayer', screen: a.id, layer: l.id, change });
  const add = {
    tool: 'addLayer',
    screen: a.id,
    name: 'Art',
    bounds: { x: 0, y: 0, width: 280, height: 180 },
    content: { kind: 'image', asset: source.id, version: source.versions[0].id },
  };
  const result = proposeProject(p, scope, [request({ text: 'Pay fare' }), request({ target: b.id }), add]);
  const output = result.plan.sections[0].layout.layers;
  assert.equal(output[0].text, 'Pay fare');
  assert.equal(output[0].target, b.id);
  assert.equal(output.at(-1).blob, art);
  assert.equal(a.layout.layers.length, 3);
  assert.ok(result.changes.every((row) => row.tab === 'ui-hud' && row.id === a.id));
  assert.ok(!JSON.stringify(result.changes).includes(art));
  assert.ok(!JSON.stringify(scope).includes(art));
  const simple = request({ text: 'Try this' });
  for (const op of [
    { ...simple, layer: a.layout.layers[1].id },
    { ...simple, layer: a.layout.layers[2].id },
    request({ target: a.id }),
    request({ value: 33 }),
    request({ color: 'url(a)' }),
    request({ bounds: { x: 1220, y: 300, width: 300, height: 80 } }),
    { ...add, content: { ...add.content, blob: art } },
    { ...add, content: { ...add.content, version: id() } },
  ])
    assert.throws(() => proposeProject(p, scope, [op]));
  assert.throws(() => proposeProject(p, { ...scope, access: 'read' }, [simple]));
  assert.throws(() => proposeProject({ ...p, humanOnly: [a.id] }, scope, [simple]));
  assert.throws(() => proposeProject({ ...p, humanOnly: [source.id] }, scope, [add]));
  assert.throws(() => proposeProject({ ...p, humanOnly: [b.id] }, scope, [request({ target: b.id })]));
  for (const prompt of [
    'Add button "Continue"',
    '新增文字「回到碼頭」',
    'Set layer text to "Board"',
    '設定圖層文字為「登船」',
  ]) {
    const answer = localPlan({ prompt, context: { project: scope } });
    assert.equal(answer.decision, 'project');
    assert.ok(proposeProject(p, scope, answer.operations).changes.length);
  }
});

test('agent-facing Markdown and Chat reflect the layout, keep external prose edits, and exclude restricted imagery and screens', () => {
  const { p, a, b } = project();
  a.layout = {
    ...emptyScreen(),
    layers: [button(b.id), image(), { ...button(null), hidden: true, text: 'Unused wording' }],
  };
  b.media = [{ id: id(), name: 'Secret image', blob: art, size: 'PNG' }];
  const version = {
    id: id(),
    side: 'B',
    source: 'manual',
    blob: preview,
    created: 1,
    captureId: null,
    label: 'Draft',
    layoutInputs: [art],
  };
  const r = {
    id: id(),
    name: 'Design',
    route: 'arrival',
    sections: [a.id],
    scenes: [],
    versions: [version],
    target: null,
    active: version.id,
    approved: null,
    notes: [],
  };
  p.reviews = [r];
  p.tasks = [
    {
      id: id(),
      title: 'Check the private painting',
      note: '',
      criteria: '',
      status: 'queued',
      target: { kind: 'section', id: a.id, layer: a.layout.layers[1].id },
    },
  ];
  const exportDoc = () => markdownPages(p, (s) => s.id + '.md').get('overview');
  const doc = exportDoc();
  assert.match(doc.text, /Start journey/);
  assert.doesNotMatch(doc.text, /Unused wording/);
  const next = importPage(
    p,
    doc.path,
    doc.text.replace('A quiet start.', 'Begin at sunset.'),
    'overview',
  ).plan;
  assert.equal(next.sections[0].text, 'Begin at sunset.');
  assert.deepEqual(next.sections[0].layout, a.layout);
  assert.throws(() => importPage(p, doc.path, doc.text.replace('Start journey', 'Injected'), 'overview'));
  p.humanOnly = [b.id];
  assert.ok(planSchema.safeParse(p).success);
  const policy = visibility(p);
  assert.ok(policy.hidden.has(p.tasks[0].id));
  assert.ok(policy.media.has(art) && policy.media.has(preview));
  assert.ok(privateReview(policy, r, { right: version.id }));
  const rows = sources(agentPlan(p));
  assert.match(JSON.stringify(rows), /Start journey/);
  for (const text of [exportDoc().text, JSON.stringify(rows)]) {
    for (const value of [b.id, art, preview, 'Lantern painting', 'Harbour shop', 'Unused wording'])
      assert.ok(!text.includes(value), value);
  }
  p.humanOnly = [a.id];
  assert.doesNotMatch(exportDoc().text, /Start journey/);
  assert.ok(visibility(p).media.has(art));
});
