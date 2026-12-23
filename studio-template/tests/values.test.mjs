import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { workshop } from '../projects/workshop.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { calculate, milliseconds, interpolate, resolveValues, valueCatalog } from '../projects/values.mjs';
import { agentPlan, setHumanOnly, visibility } from '../projects/audience.mjs';
import { retainLinks } from '../projects/design.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { selectedText, messageContext, selectionContext } from '../projects/selection.mjs';
import { recall, memoryState } from '../projects/recall.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { prepareProject, replayProposal, updateProject } from '../projects/project-change.mjs';
import { checkDesign } from '../projects/intelligence.mjs';
import { createStore } from '../projects/store.mjs';
import { exportValues, inspectValues, implementationSummary } from '../projects/connectors.mjs';
import { artGuide } from '../projects/art-direction.mjs';
const scene = (p, n = 0, i = 1) => ({ kind: 'cards', id: p.boards[n].id, cards: [p.boards[n].cards[i].id] });
const prop = (p, name) => [...valueCatalog(p).values()].find((o) => o.field.name === name).field;
function command(p, prompt, t = scene(p)) {
  const request = { prompt, target: t };
  const { context } = selectedText(
    p,
    null,
    null,
    false,
    null,
    selectionContext(p, t),
    request,
    [],
    undefined,
    request,
  );
  const { project } = context;
  const answer = localPlan({ prompt, context });
  if (answer.decision !== 'project') return answer;
  return proposeProject(p, project, answer.operations);
}
function storage(t) {
  const folder = mkdtempSync(join(tmpdir(), 'studio-linked-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const { plan, images } = workshop(),
    store = createStore(folder),
    item = store.make(plan, images);
  return { folder, item, store };
}
test('bounded formulas support signed numbers, precedence, rounding, units, rates and exact text aliases', () => {
  assert.equal(calculate('A', ['#FF0077']), '#FF0077');
  assert.equal(calculate('A - B', ['600 ms', '200 ms']), '400 ms');
  assert.equal(calculate('A * (1 - B)', ['80 HP', '25%']), '60 HP');
  assert.equal(calculate('max(0, A - B)', ['2 coins', '5 coins']), '0 coins');
  assert.equal(calculate('floor(A / B)', ['14', '3']), '4');
  assert.equal(calculate('-A + round(B / 3) * 2 + ceil(.1)', ['-5', '6']), '10');
  assert.equal(calculate('min(A, B)', ['4 tris', '6 tris']), '4 tris');
  assert.equal(calculate('A / B', ['40 HP', '8 HP']), '5');
  assert.equal(milliseconds('0.6 s', 'duration'), 600);
  assert.equal(milliseconds('0 ms', 'start'), 0);
  assert.equal(interpolate('{A} uses {B}. {A}!', ['Mina', '25 MP']), 'Mina uses 25 MP. Mina!');
});
test('invalid references, expressions, units, dimensions and stale cached values fail without execution', () => {
  for (const [expr, values] of [
    ['A + B', ['1 HP', '1 ms']],
    ['A*B', ['4 coins', '7 HP']],
    ['A/B', ['1', '0']],
    ['A/0', ['2 ms']],
    ['A*2', ['#e60']],
    ['A+B', ['1']],
    ['1', ['1']],
    ['A(4)', ['1']],
    ['A.toString()', ['2']],
    ['globalThis.process', ['2']],
    ['((((((A', ['3']],
    ['('.repeat(60) + 'A' + ')'.repeat(60), ['4']],
    ['A**3', ['2']],
    ['A+1', ['1000000000000']],
    ['A + Infinity', ['1']],
    ['A; alert(42)', ['2']],
    ['A + 2e2', ['1']],
    ['A ?? 0', ['1']],
  ])
    assert.throws(() => calculate(expr, values), expr);
  for (const bad of ['0 ms', '-1 ms', '0.01 ms', '4000000 ms', '21 tiles', '45', '2.0001 s'])
    assert.throws(() => milliseconds(bad, 'duration'));
  assert.throws(() => interpolate('no marker', ['1']));
  assert.throws(() => interpolate('{B}', ['0']));
  const { plan } = workshop();
  for (const edit of [
    (p) => (prop(p, 'Opens at').formula.inputs[0] = prop(p, 'Opens at').id),
    (p) => (prop(p, 'Opens at').formula.inputs[0] = uid()),
    (p) => (prop(p, 'Opens at').value = 'forged'),
    (p) => (prop(p, 'Window').id = prop(p, 'Recovery').id),
    (p) => (p.boards[2].cards[1].timing.start = 888),
    (p) => (p.rules[0].when = 'wrong'),
    (p) => (p.rules[0].whenBinding.template = 'unlinked'),
    (p) => (p.boards[2].cards[1].bindings.duration = prop(p, 'Sale price').id),
    (p) => (p.boards[2].cards[1].bindings.duration = uid()),
    (p) => delete p.boards[2].cards[1].timing,
  ]) {
    const trial = structuredClone(plan);
    edit(trial);
    assert.equal(planSchema.safeParse(trial).success, false);
  }
  assert.deepEqual(planSchema.parse(plan), plan);
  const flat = emptyPlan('Before');
  assert.deepEqual(planSchema.parse(flat), flat);
  assert.equal(resolveValues(flat), flat);
});
test('one guard change updates formula, rule and cue while preserving authored prose and identifying its older value', () => {
  const { plan: p } = workshop(),
    before = structuredClone(p);
  const { plan, changes } = command(p, 'Set Window to 200 ms');
  assert.deepEqual(p, before);
  assert.equal(prop(plan, 'Opens at').value, '400 ms');
  assert.equal(plan.rules[0].when, 'The player taps guard in the last 200 ms before impact');
  const cue = plan.boards[2].cards[1];
  assert.deepEqual(cue.timing, { start: 400, duration: 200, lane: 2 });
  const checks = checkDesign(plan);
  assert.equal(changes.filter((c) => c.action === 'calculate').length, 3);
  const note = plan.sections.find((s) => s.title === 'First playtest note');
  assert.match(note.text, /160 ms/);
  assert.ok(checks.issues.some((i) => i.code === 'oldValue' && i.subject === note.id));
  assert.ok(checks.index.impact(plan.boards[0].cards[1].reference).some((v) => v.id === cue.id));
  const revised = structuredClone(plan);
  revised.sections.find((s) => s.id === note.id).text = 'Check the new 200 ms window.';
  assert.equal(retainLinks(revised, plan).valueReviews, undefined);
  assert.throws(() => command(p, 'Set Window to 701 ms'));
  assert.throws(() => command(p, 'Set Opens at to 300 ms'));
  assert.throws(() => command(p, 'Set Wind-up to nonsense', scene(p, 0, 0)));
  const renamed = structuredClone(plan);
  prop(renamed, 'Window').name = 'Deflect';
  prop(renamed, 'Deflect').value = '190 ms';
  const moved = retainLinks(renamed, plan);
  assert.equal(moved.boards[2].cards[1].timing.start, 410);
  assert.equal(moved.boards[2].cards[1].timing.duration, 190);
  assert.match(moved.rules[0].when, /190 ms/);
});
test('crafting, damage, budget, colour and export guidance follow the same property graph', () => {
  const { plan: p } = workshop();
  const market = command(p, 'Set Unit price to 20 coins', scene(p, 4, 0)).plan;
  for (const [key, value] of [
    ['Unit cost', '65 coins'],
    ['Margin', '-10 coins'],
    ['Batch size', '4'],
    ['Batch profit', '-40 coins'],
  ])
    assert.equal(prop(market, key).value, value);
  assert.equal(checkDesign(market).issues.filter((i) => i.code === 'valueLimit').length, 2);
  assert.equal(prop(command(p, 'Set Armour to 50%').plan, 'Damage taken').value, '40 HP');
  const art = command(p, 'Set Key light to #AC4321', scene(p, 5, 0)).plan;
  assert.equal(prop(art, 'Warm rim').value, '#AC4321');
  assert.match(artGuide(art).body, /#AC4321/);
  const render = command(p, 'Set Instances to 6', scene(p, 5, 2)).plan;
  assert.equal(prop(render, 'Remaining').value, '-1200 tris');
  assert.ok(checkDesign(render).issues.some((i) => i.code === 'valueLimit'));
  assert.equal(prop(p, 'Remaining').value, '2000 tris');
});
test('what-if questions and explanations stay read-only. New formulas use reviewed sources and cannot overwrite one', () => {
  const { plan: p } = workshop(),
    before = structuredClone(p);
  const reply = command(p, 'What if I set Window to 200 ms?');
  assert.equal(reply.decision, 'answer');
  assert.match(reply.reply, /400–600 ms/);
  assert.equal(reply.operations, null);
  assert.match(command(p, 'Explain Opens at').reply, /Wind-up = 600 ms/);
  assert.match(command(p, '如果將Window改為200 ms？').reply, /400 ms/);
  assert.deepEqual(p, before);
  const { plan } = command(p, 'Calculate Double = [Window] * 2');
  assert.equal(prop(plan, 'Double').value, '320 ms');
  assert.throws(() => command(p, 'Calculate Window = [Window] * 2'));
  assert.throws(() => command(p, 'Calculate Cheat = globalThis([Window])'));
  const ctx = projectContext(p, '', scene(p));
  const card = p.boards[2].cards[1];
  ctx.rows.push({ kind: 'card', id: card.id });
  assert.throws(() =>
    proposeProject(p, ctx, [{ tool: 'cue', card: card.id, timing: { start: 3, duration: 4, lane: 1 } }]),
  );
});
test('memory uses approved revisions only, checks source freshness and removes private derived outputs transitively', () => {
  const { plan: p } = workshop(),
    g = scene(p),
    shop = scene(p, 4, 0);
  assert.deepEqual(
    recall(p, '', g).map((m) => m.title),
    ['Keep the impact fixed'],
  );
  assert.equal(recall(p, '', shop)[0].title, 'Keep crafting affordable');
  assert.match(command(p, 'What do you remember?').reply, /Preserve the signal/);
  const market = command(p, 'Set Unit price to 20 coins', shop).plan;
  assert.equal(memoryState(market, market.intelligence.decisions[1].revisions.at(-1)), 'changed');
  assert.equal(recall(market, '', shop).length, 0);
  const retired = structuredClone(p);
  retired.intelligence.decisions[0].revisions.at(-1).active = false;
  assert.deepEqual(recall(retired, '', g), []);
  const secret = p.boards[4].cards[0].reference;
  const guarded = setHumanOnly(p, secret, true);
  const policy = visibility(guarded),
    safe = agentPlan(guarded);
  assert.ok(policy.hidden.has(p.boards[4].cards[3].reference));
  assert.ok(policy.hidden.has(p.rules[1].id));
  assert.doesNotMatch(
    JSON.stringify(messageContext(guarded, 'Check project', g)),
    /Cedar blank|Unit cost|Batch profit|Keep crafting affordable/,
  );
  assert.doesNotMatch(JSON.stringify(recall(safe, 'What do you remember?', g)), /Keep crafting affordable/);
  const lamp = setHumanOnly(p, p.artDirection, true);
  assert.ok(visibility(lamp).hidden.has(p.boards[5].cards[1].reference));
  assert.equal(artGuide(lamp), undefined);
  assert.equal(
    agentPlan(lamp).sections.some((s) => s.title === 'Bridge finish'),
    false,
  );
});
test('direct recall questions cannot bypass the memory checkbox through a project assessment', () => {
  const { plan } = workshop();
  const target = scene(plan);
  const scope = selectionContext(plan, target);
  for (const prompt of ['What do you remember?', '顯示專案記憶']) {
    const query = { prompt, target };
    const without = selectedText(plan, null, null, false, null, scope, query);
    const withRecall = selectedText(plan, null, null, false, null, scope, query, [], undefined, query);
    assert.doesNotMatch(
      JSON.stringify(without),
      /Keep the impact fixed|Preserve the signal|Keep crafting affordable/,
    );
    assert.doesNotMatch(localPlan({ prompt, context: without.context }).reply, /Keep the impact fixed/);
    assert.match(localPlan({ prompt, context: withRecall.context }).reply, /Keep the impact fixed/);
    assert.deepEqual(without.context.project, withRecall.context.project);
  }
});

test('copying a project keeps value mappings and leaves implementation checks with the original', (t) => {
  const { store, item } = storage(t);
  const { plan, id } = item;
  const plugin = plan.connectors[0].manifest.id;
  const packet = exportValues(plan, id, plugin, 'godot');
  const raw = JSON.stringify({ ...packet, format: 'studio-runtime-1' });
  plan.connectors[0].checks.push(inspectValues(plan, id, plugin, 'godot', 'guard.json', raw));
  const backup = store.backup(id, plan);
  const copy = store.copy(backup);
  assert.notEqual(copy.id, id);
  assert.equal(implementationSummary(backup.plan)[0].matched, 7);
  assert.deepEqual(implementationSummary(copy.plan), []);
  assert.deepEqual(exportValues(copy.plan, copy.id, plugin, 'godot'), { ...packet, project: copy.id });
  assert.throws(
    () => inspectValues(copy.plan, copy.id, plugin, 'godot', 'guard.json', raw),
    /different project/,
  );
});

test('server rebuilds the reviewed memory and replays a derived edit with full backup and undo', (t) => {
  const { item, store, folder } = storage(t),
    p = item.plan,
    target = scene(p),
    prompt = 'Set Window to 200 ms';
  const reviewed = selectedText(
    p,
    null,
    null,
    false,
    null,
    selectionContext(p, target),
    { prompt, target },
    [],
    undefined,
    { prompt, target },
  );
  const body = {
    id: uid(),
    revision: item.revision,
    agent: 'local',
    mode: 'Plan',
    projectScope: true,
    prompt,
    target,
    images: [],
    textOnly: true,
    recall: true,
    consent: true,
    edit: false,
    reviewed: JSON.stringify(reviewed),
  };
  const { record, input } = parseRequest(store, {}, item.id, body);
  assert.equal(input.context.memory.length, 1);
  assert.throws(() => parseRequest(store, {}, item.id, { ...body, recall: false }));
  assert.throws(() =>
    parseRequest(store, {}, item.id, { ...body, reviewed: body.reviewed.replace('600 ms', '900 ms') }),
  );
  prepareProject(store, {}, record, localPlan(input).operations);
  assert.equal(store.get(item.id).revision, item.revision);
  const preview = replayProposal(store, {}, record).plan;
  assert.equal(prop(preview, 'Opens at').value, '400 ms');
  const control = { dir: folder, signal: new AbortController().signal, emit() {} };
  updateProject(store, {}, record, control, false);
  const next = store.get(item.id);
  assert.deepEqual(next.plan, preview);
  const copy = store.copy(store.backup(next.id, next.plan));
  assert.deepEqual(copy.plan, next.plan);
  assert.equal(recall(copy.plan, '', target)[0].title, 'Keep the impact fixed');
  record.restoreRevision = next.revision;
  updateProject(store, {}, record, control, true);
  assert.deepEqual(store.get(item.id).plan, p);
});

test('numeric shorthand retains source units and long note edits pause even when the visible excerpt is unchanged', () => {
  const { plan } = workshop();
  assert.equal(prop(command(plan, 'Set Window to 200').plan, 'Opens at').value, '400 ms');
  assert.match(command(plan, 'What if I set Window to 200?').reply, /400–600 ms/);
  const v = plan.intelligence.decisions[0].revisions[0];
  const section = plan.sections.find((s) => s.id === v.section);
  section.text = 'A'.repeat(2400);
  v.basis = section.text.slice(0, 1200);
  const changed = structuredClone(plan);
  changed.sections.find((s) => s.id === v.section).text += ' new tail';
  const updated = retainLinks(changed, plan);
  assert.equal(recall(updated, '', scene(plan)).length, 0);
  assert.ok(checkDesign(updated).issues.some((i) => i.code === 'memoryChanged'));
});
