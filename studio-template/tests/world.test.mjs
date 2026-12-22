import { lanternPaths } from '../projects/lantern-paths.mjs';
import { parseOutline } from '../projects/outline.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { messageContext } from '../projects/selection.mjs';
import { worldBriefIds, implementationRows } from '../projects/brief.mjs';
import { sources } from '../projects/project-context.mjs';
import { storyData } from '../projects/delivery.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createStore } from '../projects/store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { emptyIntelligence, retainLinks } from '../projects/design.mjs';
import { checkDesign, inspectRoutes } from '../projects/intelligence.mjs';
import {
  defaultRoom,
  layoutOf,
  makeFeature,
  stepInto,
  floorOf,
  routeState,
  crossExit,
} from '../projects/world.mjs';

function demo() {
  const p = emptyPlan('Promise');
  p.scenes = ['Start', 'Hill', 'Vale', 'Gate', 'Home'].map((title, i) => ({
    id: uid(),
    title,
    kind: i === 4 ? 'ending' : 'explore',
    x: i * 300,
    y: 0,
    action: 'Visit ' + title,
    intent: '',
    outcome: '',
    image: null,
    grants: i === 1 ? 'Bell' : i === 2 ? 'Flame' : '',
    room: defaultRoom(i),
  }));
  p.links = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4, 'Bell'],
  ].map(([from, to, requires]) => ({
    id: uid(),
    from: p.scenes[from].id,
    to: p.scenes[to].id,
    label: 'Path',
    both: false,
    requires: requires ?? '',
  }));
  p.start = p.scenes[0].id;
  return p;
}
test('branch inventory stays local, a loop can escape and incomplete searches avoid false reports', () => {
  const p = demo();
  const [s, h, v, g, e] = p.scenes;
  let r = inspectRoutes(p);
  assert.deepEqual(r.finish, [s.id, h.id, g.id, e.id]);
  assert.deepEqual(r.trapPath(g.id), [s.id, v.id, g.id]);
  assert.ok(!r.traps.has(s.id));
  p.links[2].both = true;
  r = inspectRoutes(p);
  assert.equal(r.traps.size, 0);
  p.links[2].both = false;
  p.links[2].requires = 'Flame';
  r = inspectRoutes(p);
  assert.equal(r.solvable, false);
  assert.equal(r.reached.has(e.id), false);
  assert.ok(checkDesign(p).issues.some((i) => i.code === 'locked'));
  p.links[2].requires = 'Lost';
  assert.ok(checkDesign(p).issues.some((i) => i.code === 'missingKey'));
  r = inspectRoutes(p, undefined, 1);
  assert.ok(r.partial);
  assert.equal(r.traps.size, 0);
});
test('actual walk, backtracking, objective checks, obstacles and structural analysis agree', () => {
  const p = demo(),
    start = p.scenes[0],
    r = start.room;
  const talk = makeFeature('character', 'Bell maker', 6, 5);
  talk.required = true;
  r.features.push(talk);
  const byId = new Map(layoutOf(p).map((row) => [row.scene.id, row]));
  const first = byId.get(p.start),
    exit = first.exits[0];
  const steps = [stepInto(first)];
  assert.ok(floorOf(r).path(steps[0], exit).length > 0);
  assert.equal(crossExit(steps, byId, exit.edge.id), steps);
  Object.assign(steps[0], { x: exit.x, y: exit.y });
  assert.equal(crossExit(steps, byId, exit.edge.id), steps);
  steps[0].done.push(talk.id);
  const crossed = crossExit(steps, byId, exit.edge.id);
  assert.ok(routeState(crossed, byId).items.has('Bell'));
  assert.ok(!routeState(crossed.slice(0, -1), byId).items.has('Bell'));
  const wall = { ...makeFeature('wall', 'Fence', 4, 0), w: 1, h: r.height };
  r.features.push(wall);
  assert.deepEqual(floorOf(r).path(r.spawn, exit), []);
  const before = checkDesign(p);
  assert.equal(before.routes.solvable, false);
  assert.ok(before.issues.some((i) => i.code === 'stranded' && i.subject === talk.id));
  assert.equal(before.issues.filter((i) => i.code === 'blocked').length, 2);
  wall.h--;
  assert.equal(checkDesign(p).routes.solvable, true);
  r.spawn.x = 4;
  assert.ok(checkDesign(p).issues.some((i) => i.code === 'spawn'));
});
test('invalid map data is rejected and manually detached references are cleaned on save', () => {
  const p = demo(),
    r = p.scenes[0].room;
  const mark = makeFeature('encounter', 'Sentinel', 5, 2);
  const rule = { id: uid(), when: 'approach', then: 'halt' };
  p.rules.push(rule);
  mark.rule = rule.id;
  r.features = [mark];
  r.doors = [{ x: 12, y: 4, link: p.links[0].id }];
  assert.deepEqual(planSchema.parse(p), p);
  const bad = (update) => {
    const copy = structuredClone(p);
    update(copy.scenes[0].room);
    assert.throws(() => planSchema.parse(copy));
  };
  bad((room) => (room.features[0].asset = uid()));
  bad((room) => (room.features[0].id = p.start));
  bad((room) => (room.features[0].x = room.width));
  bad((room) => (room.features[0].x = -1));
  bad((room) => (room.features[0].h = 5));
  bad((room) => (room.doors[0].link = p.links[2].id));
  p.rules = [];
  p.links.shift();
  assert.throws(() => planSchema.parse(p));
  const clean = planSchema.parse(retainLinks(p));
  assert.deepEqual(clean.scenes[0].room.doors, []);
  assert.equal(clean.scenes[0].room.features[0].rule, null);
  assert.equal(mark.rule, rule.id);
});
test('constraints distinguish explicit rule use from wording, and impact analysis terminates on cycles', () => {
  const p = demo(),
    g = p.scenes[3];
  const f = makeFeature('encounter', 'Hack the lock', 6, 4);
  g.room.features = [f];
  const rule = { id: uid(), when: 'Hack', then: 'Open' };
  p.rules = [rule];
  p.intelligence = emptyIntelligence();
  const v = {
    title: 'No technology',
    reason: 'Silent room',
    date: 42,
    scene: g.id,
    section: null,
    rule: rule.id,
    terms: 'hack,入侵',
    policy: 'avoid',
    active: true,
  };
  const dec = { id: uid(), revisions: [v] };
  p.intelligence.decisions = [dec];
  const has = (code) => checkDesign(p).issues.some((i) => i.code === code);
  assert.ok(has('mention') && has('unused'));
  f.rule = rule.id;
  assert.ok(has('forbidden') && !has('unused'));
  const task = {
    id: uid(),
    title: 'Audio',
    status: 'queued',
    note: '',
    criteria: '',
    target: { kind: 'scene', id: g.id },
  };
  p.tasks = [task];
  p.intelligence.dependencies = [{ subject: rule.id, depends: task.id, reason: 'Feedback' }];
  p.intelligence.estimates = [{ subject: task.id, hours: 3.5 }];
  p.intelligence.capacity = 3;
  assert.ok(has('budget'));
  const impact = checkDesign(p).index.impact(rule.id);
  assert.ok(impact.some((i) => i.id === task.id && i.depth === 3));
  assert.equal(new Set(impact.map((i) => i.id)).size, impact.length);
  assert.ok(!impact.some((i) => i.id === rule.id));
  dec.revisions.push({ ...v, active: false });
  assert.ok(!has('forbidden'));
  assert.deepEqual(planSchema.parse(p).intelligence, p.intelligence);
  dec.revisions.push({ ...v, policy: 'require', terms: '', scene: p.scenes[1].id });
  assert.ok(has('required'));
  p.intelligence.dependencies.push({ subject: p.scenes[1].id, depends: rule.id, reason: 'needed here' });
  assert.ok(!has('required'));
  p.intelligence.dependencies.push(p.intelligence.dependencies[0]);
  assert.throws(() => planSchema.parse(p));
});
test('a blank project can be sketched from one message. Rooms with the same name join across branches', () => {
  const p = emptyPlan('Test');
  const prompt = '燈籠旅程\n茶屋 | 接火 > 朱橋 > 門 > 內庭\n茶屋 → 山路 → 門 → 祭壇';
  const ctx = messageContext(p, prompt);
  const answer = localPlan({ prompt, context: { project: ctx } });
  const { plan } = proposeProject(p, ctx, answer.operations);
  assert.equal(plan.sections[0].text, '燈籠旅程');
  assert.equal(plan.scenes[0].action, '接火');
  assert.equal(plan.scenes.length, 6);
  assert.equal(plan.storyboard.length, 6);
  assert.equal(plan.scenes.filter((r) => r.kind === 'ending').length, 2);
  assert.equal(inspectRoutes(plan).reached.size, 6);
  assert.throws(() => proposeProject(plan, ctx, answer.operations));
  for (const bad of ['A > A', 'A > B\nB > C', 'A > B >', 'A | X > B\nA | Y > C'])
    assert.throws(() => parseOutline(bad));
  const room = plan.scenes[1];
  const edit = (prompt, selection) => {
    const project = messageContext(plan, prompt, selection);
    return localPlan({ prompt, context: { project } });
  };
  for (const request of ['Place a camera “Watch” at 5, 4', '在 5,4 放置鏡頭「觀景」']) {
    const r = edit(request, { kind: 'scene', id: room.id });
    assert.equal(r.operations[0].kind, 'camera');
    assert.equal(r.operations[0].scene, room.id);
  }
});
test('offline checks and impact queries are bounded to the current design and use the same results as the UI', () => {
  const p = lanternPaths();
  function ask(prompt, target) {
    return localPlan({ prompt, context: { project: messageContext(p, prompt, target) } });
  }
  assert.match(ask('檢查企劃').reply, /6\/6.*16 \/ 18.*\n.*規則未連接到場景/);
  assert.match(ask('Check project').reply, /6\/6.*16 \/ 18/);
  const r = ask('What depends on this?', { kind: 'rule', id: p.rules[0].id });
  assert.equal(r.decision, 'answer');
  assert.match(r.reply, /Try both endings/);
  assert.doesNotMatch(r.reply, /Echo|Bamboo path/i);
  assert.equal(ask('哪些項目依賴這個？').operations, null);
  assert.equal(messageContext(p, 'Add a scene').assessment, undefined);
});
test('map backups and handoffs keep rooms, gate positions and active sources but keep hidden notes out of engine files', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-world-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const p = lanternPaths();
  p.scenes[0].room.features[0].note = 'Private blocking note';
  p.scenes[0].room.doors = [];
  const entry = store.make(p),
    copy = store.copy(store.backup(entry.id, p));
  assert.deepEqual(copy.plan, p);
  const ids = worldBriefIds(p);
  assert.ok(!ids.includes(p.rules.at(-1).id));
  const scope = worldBriefIds(p, p.scenes[1].id);
  assert.ok(!scope.includes(p.scenes[0].id));
  const rows = implementationRows(
    p,
    sources(p).filter((i) => ids.includes(i.id)),
  );
  const intro = rows.find((r) => r.id === p.start);
  assert.match(intro.body, /map 0, 10/);
  assert.ok(intro.body.includes('Cross the bridge [Letter] @ 19, 4'));
  assert.ok(!storyData(p, []).scenes.some((s) => s.room));
  const data = storyData(p, [], true);
  assert.equal(data.scenes[0].room.doors.length, 2);
  assert.doesNotMatch(JSON.stringify(data), /Private blocking note|optional echo|Keep the gate free/);
});

test('only generated route arrows follow renames and removals. Hand-drawn annotations are retained', () => {
  const p = lanternPaths(),
    a = p.scenes[1],
    b = p.scenes[4];
  const added = { id: uid(), from: a.id, to: b.id, label: 'Visit the grove', both: false, requires: '' };
  const link = retainLinks({ ...p, links: [...p.links, added] }, p);
  const board = link.boards[0],
    arrow = board.edges.at(-1);
  assert.equal(arrow.route, added.id);
  assert.equal(arrow.label, added.label);
  assert.equal(p.boards[0].edges.length, board.edges.length - 1);
  const hand = { id: uid(), from: arrow.from, to: arrow.to, label: 'Drawing', tone: 'human' };
  board.edges.push(hand);
  const renamed = retainLinks({ ...link, links: [...p.links, { ...added, label: 'New route' }] }, link);
  assert.equal(renamed.boards[0].edges.at(-2).label, 'New route');
  const removed = retainLinks({ ...renamed, links: p.links }, renamed);
  assert.deepEqual(removed.boards[0].edges, [...p.boards[0].edges, hand]);
  assert.doesNotThrow(() => planSchema.parse(removed));
  const op = { tool: 'route', from: a.id, to: b.id, label: added.label, requires: '' };
  const automatic = proposeProject(
    p,
    { rows: p.scenes.map((s) => ({ kind: 'scene', id: s.id })), selected: [] },
    [op],
  );
  assert.equal(automatic.plan.boards[0].edges.at(-1).route, automatic.plan.links.at(-1).id);
  assert.equal(automatic.changes.filter((c) => c.kind === 'board').length, 1);
});

test('a plain Bible exclusion raises an advisory for one room and never changes the author’s words', () => {
  for (const [name, text, object] of [
    ['Temple', 'The player cannot use technology inside the temple.', 'Hacking console'],
    ['神殿', '神殿內不可使用科技。', '入侵裝置'],
  ]) {
    const p = demo(),
      scene = p.scenes[2];
    scene.title = name;
    p.sections = [{ id: uid(), title: 'Design', text }];
    const f = makeFeature('encounter', object, 6, 2);
    p.scenes[0].room.features = [f];
    assert.ok(!checkDesign(p).issues.some((i) => i.code === 'mention'));
    p.scenes[0].room.features = [];
    scene.room.features = [f];
    const old = structuredClone(p);
    const message = checkDesign(p).issues.find((i) => i.code === 'mention');
    assert.equal(message.other, p.sections[0].id);
    assert.equal(message.level, 'warning');
    assert.equal(message.subject, scene.id);
    assert.equal(message.detail, f.id);
    assert.deepEqual(p, old);
    p.scenes[4].title = name;
    assert.ok(!checkDesign(p).issues.some((i) => i.code === 'mention'));
  }
});
