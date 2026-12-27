import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  emptyScreen,
  makeLayer,
  screenLayout,
  resizeScreen,
  changeLayer,
  copyLayers,
  sharedComponent,
  componentStylePreview,
  detachStyles,
  paintedLayers,
  layerTree,
  layoutContext,
  safeBounds,
  removeLayer,
  screenSummary,
  inside,
  boundsFor,
} from '../projects/screen-layout.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { createObject } from '../projects/objects.mjs';
import { visibility, agentPlan } from '../projects/audience.mjs';
import { retainLinks } from '../projects/design.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { selectionContext } from '../projects/selection.mjs';
import { mergePlans } from '../projects/shared-plan.mjs';

const layout = () => {
  const frame = emptyScreen();
  const panel = {
    ...makeLayer(frame, 'panel', 'Status'),
    x: 910,
    y: 510,
    width: 340,
    height: 190,
    horizontal: 'end',
    vertical: 'end',
    component: true,
  };
  const title = {
    ...makeLayer(frame, 'text', 'Pier'),
    x: 930,
    y: 532,
    width: 300,
    height: 60,
    horizontal: 'stretch',
    vertical: 'start',
    parent: panel.id,
    text: 'Local time',
    autoFit: true,
  };
  const button = {
    ...makeLayer(frame, 'button', 'Buy'),
    x: 930,
    y: 612,
    width: 300,
    height: 68,
    horizontal: 'stretch',
    vertical: 'end',
    parent: panel.id,
  };
  frame.layers = [panel, title, button];
  return { frame, panel, title, button };
};
const rect = (l) => [l.x, l.y, l.width, l.height];
const safe = { left: 5, top: 5, right: 5, bottom: 5 };

test('simulation preserves all authored geometry, pins to edges and reports infeasible constraints', () => {
  const { frame, panel, title, button } = layout();
  const start = structuredClone(frame);
  const clipped = new Set();
  const portrait = resizeScreen(frame, 390, 844, undefined, clipped);
  assert.deepEqual(rect(portrait.layers[0]), [20, 634, 340, 190]);
  assert.deepEqual(rect(portrait.layers[1]), [40, 656, 300, 60]);
  assert.deepEqual(rect(portrait.layers[2]), [40, 736, 300, 68]);
  assert.deepEqual([...clipped], []);
  assert.deepEqual(frame, start);
  const tv = resizeScreen(frame, 1680, 720);
  assert.equal(tv.layers[2].x, button.x + 400);
  assert.equal(tv.layers[1].fontSize, title.fontSize);
  const tiny = resizeScreen(frame, 240, 240, undefined, clipped);
  assert.ok(clipped.has(panel.id));
  assert.ok(screenLayout.safeParse(tiny).success);
  assert.deepEqual(rect(tiny.layers[1]), [20, 52, 200, 60]);
  const center = changeLayer(frame, panel, { horizontal: 'center', vertical: 'center' });
  assert.equal(resizeScreen(center, 1680, 720).layers[0].x, panel.x + 200);
  const changed = changeLayer(frame, panel, { x: 50, y: 40, width: 560, height: 350 });
  assert.deepEqual(rect(changed.layers[1]), [70, 62, 520, 60]);
  assert.deepEqual(rect(changed.layers[2]), [70, 302, 520, 68]);
});

test('nested controls scale type and corners only when the containing panel resizes', () => {
  const { frame, panel, button } = layout();
  delete button.horizontal;
  delete button.vertical;
  button.fontSize = 30;
  const phone = resizeScreen(frame, 390, 844);
  assert.equal(phone.layers[2].fontSize, 30);
  assert.equal(phone.layers[2].radius, button.radius);
  assert.deepEqual(resizeScreen(phone, 1280, 720), frame);
  const half = changeLayer(frame, panel, { width: 170, height: 95 });
  assert.equal(half.layers[2].fontSize, 15);
  assert.equal(half.layers[2].radius, button.radius / 2);
  assert.deepEqual(
    layerTree(frame, true).map((n) => n.layer.name),
    ['Status', 'Buy', 'Pier'],
  );
});

test('root safe insets constrain a panel and its children at every size including asymmetric cutouts', () => {
  const { frame, panel } = layout();
  const fitted = changeLayer(frame, panel, { safe: true });
  const adjusted = resizeScreen(fitted, 1280, 720, safe);
  assert.deepEqual(safeBounds(adjusted), { x: 64, y: 36, width: 1152, height: 648 });
  assert.equal(adjusted.layers[0].x, 846);
  const phone = { top: 7, bottom: 3, left: 0, right: 5 };
  for (const w of [240, 320, 390, 768, 960, 1366, 1680, 1920])
    for (const h of [240, 390, 720, 1024, 1080, 1920]) {
      const view = resizeScreen(adjusted, w, h, phone);
      assert.ok(screenLayout.safeParse(view).success);
      for (const l of view.layers) assert.ok(inside(l, boundsFor(view, l)));
    }
  assert.deepEqual(frame.insets, undefined);
  assert.equal(frame.layers[0].safe, undefined);
});

test('reject malformed frames, cycles, out-of-container bounds, unsafe padding and unsupported constraints', () => {
  const { frame, panel, title } = layout();
  assert.ok(screenLayout.safeParse(frame).success);
  const testPatch = (i, patch) =>
    screenLayout.safeParse({
      ...frame,
      layers: frame.layers.map((l, n) => (i === n ? { ...l, ...patch } : l)),
    }).success;
  for (const change of [
    { id: panel.id },
    { parent: title.id },
    { parent: randomUUID() },
    { safe: true },
    { x: 20 },
    { width: 339 },
    { horizontal: 'css' },
    { autoFit: 'true' },
  ])
    assert.equal(testPatch(1, change), false, JSON.stringify(change));
  assert.equal(testPatch(0, { parent: panel.id }), false);
  const second = { ...panel, id: randomUUID(), parent: panel.id };
  assert.ok(!screenLayout.safeParse({ ...frame, layers: [{ ...panel, parent: second.id }, second] }).success);
  assert.ok(!screenLayout.safeParse({ ...frame, insets: { ...safe, left: 26 } }).success);
  assert.ok(!screenLayout.safeParse({ ...frame, insets: { ...safe, css: 'test' } }).success);
});

test('a component copy is one independent subtree, with new IDs and only live destinations', () => {
  const { frame, panel, button } = layout(),
    destination = randomUUID();
  button.target = destination;
  const copy = copyLayers(frame, panel.id, emptyScreen(), {
    originScreen: randomUUID(),
    screen: destination,
  });
  assert.equal(copy.frame.layers.length, 3);
  assert.deepEqual(
    copy.frame.layers.map((l) => l.parent),
    [undefined, copy.root, copy.root],
  );
  assert.ok(copy.frame.layers.every((l) => !l.component && !frame.layers.some((v) => v.id === l.id)));
  assert.ok(copy.frame.layers.every((l) => !l.styleLink));
  assert.equal(copy.frame.layers[2].target, null);
  assert.deepEqual(rect(copy.frame.layers[0]), [470, 265, 340, 190]);
  assert.deepEqual(rect(copy.frame.layers[2]), [490, 367, 300, 68]);
  assert.ok(screenLayout.safeParse(copy.frame).success);
  const released = removeLayer(copy.frame, copy.root);
  assert.ok(released.layers.every((l) => !l.parent));
  assert.deepEqual(rect(released.layers[1]), rect(copy.frame.layers[2]));
  assert.ok(screenLayout.safeParse(released).success);
  const full = {
    ...emptyScreen(),
    layers: Array.from({ length: 62 }, () => makeLayer(frame, 'panel', 'UI')),
  };
  assert.equal(copyLayers(frame, panel.id, full), undefined);
});

function linkedPanel() {
  const { frame, panel, title, button } = layout();
  const plan = emptyPlan('Harbour');
  const source = createObject(plan, { kind: 'interface', title: 'Source', body: '' });
  const dest = createObject(plan, { kind: 'interface', title: 'Destination', body: '' });
  source.layout = frame;
  const copy = copyLayers(frame, panel.id, emptyScreen(), {
    originScreen: source.id,
    screen: dest.id,
    linkStyles: true,
  });
  dest.layout = copy.frame;
  const preview = () => componentStylePreview(dest.layout, copy.root, source, visibility(plan));
  return { plan, source, dest, panel, title, button, root: copy.root, preview };
}

test('linked styles are opt-in, ID-based and preserve local content, navigation and geometry', () => {
  const { plan, source, dest, panel, title, button, root, preview } = linkedPanel();
  assert.equal(preview().frame, dest.layout);
  const [box, text, action] = dest.layout.layers;
  text.name = 'Evening';
  text.text = 'Meet me at 7';
  text.horizontal = 'start';
  action.target = source.id;
  action.x -= 5;
  Object.assign(panel, { fill: '#002211', radius: 6, opacity: 30, name: 'After midnight' });
  Object.assign(title, { text: 'New source', color: '#123456', fontSize: 18, bold: false, align: 'right' });
  delete title.autoFit;
  Object.assign(button, { fill: '#abcdef', text: 'Buy another', target: dest.id });
  source.layout.layers.reverse();
  dest.layout.layers = [box, action, text];
  const original = structuredClone(plan);
  const next = preview();
  assert.deepEqual(plan, original);
  assert.deepEqual(
    next.changes.map((c) => c.layer.id),
    [root, action.id, text.id],
  );
  assert.deepEqual(next.frame.layers, [
    { ...box, fill: '#002211', radius: 6, opacity: 30 },
    { ...action, fill: '#abcdef' },
    { ...text, color: '#123456', fontSize: 18, bold: false, align: 'right', autoFit: undefined },
  ]);
  dest.layout = next.frame;
  assert.equal(preview().frame, dest.layout);
  const persisted = planSchema.parse(JSON.parse(JSON.stringify(plan)));
  const [a, b] = persisted.sections;
  a.layout.layers.at(-1).opacity = 72;
  assert.equal(componentStylePreview(b.layout, root, a, visibility(persisted)).frame.layers[0].opacity, 72);
  const duplicate = copyLayers(dest.layout, root, dest.layout);
  assert.ok(duplicate.frame.layers.slice(3).every((l) => !l.styleLink && l.originScreen === source.id));
});

test('style updates never replace image artwork or meter data, and detach preserves provenance', () => {
  const { plan, source, dest, panel } = linkedPanel();
  const image = makeLayer(source.layout, 'image', 'Badge', 'b'.repeat(64));
  const meter = makeLayer(source.layout, 'meter', 'Tickets');
  for (const l of [image, meter]) {
    Object.assign(l, { parent: panel.id, x: 930, y: 520, width: 42, height: 42 });
    source.layout.layers.push(l);
  }
  const copy = copyLayers(source.layout, panel.id, emptyScreen(), {
    originScreen: source.id,
    screen: dest.id,
    linkStyles: true,
  });
  dest.layout = copy.frame;
  Object.assign(image, { fit: 'cover', opacity: 68, blob: 'a'.repeat(64) });
  Object.assign(meter, { value: 10, color: '#ABCDEF' });
  const { frame } = componentStylePreview(dest.layout, copy.root, source, visibility(plan));
  assert.deepEqual(frame.layers[3], { ...dest.layout.layers[3], fit: 'cover', opacity: 68 });
  assert.deepEqual(frame.layers[4], { ...dest.layout.layers[4], color: '#ABCDEF' });
  dest.layout = detachStyles(frame, copy.root);
  assert.ok(!dest.layout.layers[0].styleLink);
  assert.ok(dest.layout.layers.every((l) => l.originScreen === source.id));
  plan.humanOnly = [source.id];
  assert.ok(visibility(plan).hidden.has(dest.id));
  assert.equal(agentPlan(plan).sections.length, 0);
});

test('locks, removed or released children and replacement layers never silently acquire a style update', () => {
  const { dest, source, panel, title, button, root, preview } = linkedPanel();
  const [box, text, action] = dest.layout.layers;
  Object.assign(panel, { radius: 4 });
  Object.assign(title, { color: '#234567' });
  Object.assign(button, { fill: '#456789' });
  box.locked = true;
  assert.equal(preview().frame, dest.layout);
  assert.equal(detachStyles(dest.layout, root), dest.layout);
  box.locked = false;
  const enclosing = { ...box, styleLink: undefined, locked: true, id: randomUUID() };
  dest.layout.layers.push(enclosing);
  box.parent = enclosing.id;
  assert.equal(preview().frame, dest.layout);
  assert.equal(detachStyles(dest.layout, root), dest.layout);
  enclosing.locked = false;
  action.locked = true;
  text.hidden = true;
  assert.equal(preview().skipped, 2);
  text.hidden = false;
  delete text.parent;
  assert.equal(preview().skipped, 2);
  text.parent = root;
  action.locked = false;
  source.layout.layers[1] = { ...title, id: randomUUID() };
  assert.equal(preview().skipped, 1);
  assert.equal(preview().frame.layers[1], text);
  dest.layout = removeLayer(dest.layout, action.id);
  assert.equal(preview().skipped, 2);
  assert.ok(screenLayout.safeParse(preview().frame).success);
  source.layout = removeLayer(source.layout, panel.id);
  assert.equal(preview(), undefined);
});

test('private, unshared or removed originals never reveal styles and stale origin metadata is rejected', () => {
  const { plan, source, dest, panel, title, button, preview } = linkedPanel();
  const link = dest.layout.layers[0].styleLink;
  link.screen = randomUUID();
  assert.ok(!planSchema.safeParse(plan).success);
  link.screen = source.id;
  link.children.push(link.children[0]);
  assert.ok(!planSchema.safeParse(plan).success);
  link.children.pop();
  assert.ok(planSchema.safeParse(plan).success);
  panel.component = false;
  assert.equal(preview(), undefined);
  panel.component = true;
  title.hidden = true;
  assert.equal(preview(), undefined);
  title.hidden = false;
  button.target = dest.id;
  plan.humanOnly = [dest.id];
  assert.equal(preview(), undefined);
  plan.humanOnly = [source.id];
  assert.equal(sharedComponent(source, panel.id, visibility(plan)), undefined);
  assert.equal(preview(), undefined);
  assert.equal(agentPlan(plan).sections.length, 0);
  const after = retainLinks({ ...plan, sections: [dest] }, plan);
  assert.ok(planSchema.safeParse(after).success);
  assert.deepEqual(after.humanOnly, [dest.id]);
  assert.ok(after.sections[0].layout.layers.every((l) => !l.originScreen && !l.styleLink));
  assert.equal(agentPlan(after).sections.length, 0);
});

test('inherited visibility and locks apply to agent selection, proposed moves and Markdown', () => {
  const { frame, panel, title } = layout(),
    plan = emptyPlan('Harbour');
  const section = createObject(plan, { kind: 'interface', title: 'Counter', body: '' });
  section.layout = frame;
  const target = { kind: 'section', id: section.id, layer: title.id };
  const scope = projectContext(plan, 'Move this layer', target, null, 'edit');
  const change = (layer, patch) =>
    proposeProject(plan, scope, [{ tool: 'editLayer', screen: section.id, layer: layer.id, change: patch }]);
  const move = { bounds: { x: 100, y: 100, width: 340, height: 190 } };
  const next = change(panel, move).plan.sections[0].layout;
  assert.deepEqual(rect(next.layers[1]), [120, 122, 300, 60]);
  assert.throws(() => change(title, move));
  panel.locked = true;
  assert.ok(layoutContext(section).layers.every((l) => l.locked));
  assert.throws(() => change(title, { text: 'Changed' }));
  panel.locked = false;
  title.locked = true;
  assert.throws(() => change(panel, move));
  panel.hidden = true;
  assert.equal(paintedLayers(frame).length, 0);
  assert.equal(selectionContext(plan, target), undefined);
  assert.doesNotMatch(screenSummary(section), /Local time/);
  assert.equal(layoutContext(section).count, 0);
  assert.throws(() => change(title, { text: 'Hidden' }));
});

test('component copies inherit Human only if the original later becomes private, even after removal', () => {
  const { frame, panel } = layout(),
    plan = emptyPlan('Harbour');
  const source = createObject(plan, { kind: 'interface', title: 'Source', body: '' });
  const dest = createObject(plan, { kind: 'interface', title: 'Copy', body: '' });
  source.layout = frame;
  dest.layout = copyLayers(frame, panel.id, emptyScreen(), {
    originScreen: source.id,
    screen: dest.id,
  }).frame;
  assert.ok(planSchema.safeParse(plan).success);
  plan.humanOnly = [source.id];
  assert.ok(visibility(plan).hidden.has(dest.id));
  assert.equal(agentPlan(plan).sections.length, 0);
  const after = retainLinks({ ...plan, sections: [dest] }, plan);
  assert.ok(planSchema.safeParse(after).success);
  assert.deepEqual(after.humanOnly, [dest.id]);
  assert.equal(agentPlan(after).sections.length, 0);
});

test('shared geometry changes merge with text edits and never silently orphan a child', () => {
  const { frame, panel } = layout(),
    plan = emptyPlan('Harbour');
  const section = createObject(plan, { kind: 'interface', title: 'Screen', body: '' });
  section.layout = frame;
  const a = structuredClone(plan),
    b = structuredClone(plan);
  a.sections[0].layout = changeLayer(frame, panel, { x: 220 });
  b.sections[0].layout.layers[1].text = 'Revised';
  const merged = mergePlans(plan, a, b);
  assert.ok(merged.valid);
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.plan.sections[0].layout.layers[1].text, 'Revised');
  assert.equal(merged.plan.sections[0].layout.layers[1].x, 240);
  assert.deepEqual(
    layerTree(merged.plan.sections[0].layout).map((l) => l.depth),
    [0, 1, 1],
  );
});
