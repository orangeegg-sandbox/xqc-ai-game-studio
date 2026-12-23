import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import { lanternGuard } from '../projects/lantern-guard.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { agentPlan, setHumanOnly, visibility, reusableExchange } from '../projects/audience.mjs';
import { artGuide, artPrompt } from '../projects/art-direction.mjs';
import { retainLinks } from '../projects/design.mjs';
import { placeReference, promoteCard } from '../projects/objects.mjs';
import { boardBriefIds, implementationRows, worldBriefIds, briefText } from '../projects/brief.mjs';
import { selectionContext, designExcerpt, selectedText, messageContext } from '../projects/selection.mjs';
import { projectContext, sources } from '../projects/project-context.mjs';
import { canvasImages, moveBoard, removeBoard } from '../projects/board-data.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { createStore } from '../projects/store.mjs';
import { assetService } from '../projects/asset-service.mjs';
import { characterService } from '../projects/characters.mjs';
import { digest } from '../projects/files.mjs';

const target = (b, ...cards) => ({ kind: 'cards', id: b.id, cards: cards.map((c) => c.id) });
const old =
  /Static snare|Crystal overload|violet coil|magenta crown|Arcade bloom|Cyan lightning|discarded private note/i;
function files(t) {
  const home = mkdtempSync(join(tmpdir(), 'studio-guard-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const { plan, images } = lanternGuard(),
    store = createStore(home);
  return { item: store.make(plan, images), store, images };
}
test('legacy files keep their exact shape. Bad audiences and art pointers fail validation', () => {
  const p = emptyPlan('Flat boards');
  assert.deepEqual(planSchema.parse(p), p);
  assert.equal(agentPlan(p), p);
  assert.equal(artGuide(p), undefined);
  const id = p.boards[0].id;
  for (const extra of [
    { humanOnly: [uid()] },
    { humanOnly: [id, id] },
    { humanOnly: [42] },
    { artDirection: id },
    { artDirection: uid() },
  ])
    assert.equal(planSchema.safeParse({ ...p, ...extra }).success, false);
});
test('human records, media and links survive a full backup, while all AI lookups use the restricted view', (t) => {
  const { item, store } = files(t);
  const p = item.plan,
    [b] = p.boards;
  const source = p.sections.find((s) => s.title === 'Static snare');
  const blank = b.cards.at(-1);
  blank.comments = [
    { id: uid(), author: 'user', text: 'discarded private note', resolved: false, created: 1 },
  ];
  const first = b.cards[0],
    shadow = b.cards[3];
  b.edges.push({ id: uid(), from: first.id, to: shadow.id, label: 'discarded private note' });
  p.intelligence.dependencies.push({
    subject: first.id,
    depends: shadow.id,
    reason: 'discarded private note',
  });
  p.intelligence.estimates.push({ subject: shadow.id, hours: 99 });
  p.intelligence.decisions.push({
    id: uid(),
    revisions: [
      {
        title: 'Static snare',
        policy: 'note',
        terms: '',
        reason: 'discarded private note',
        section: source.id,
        rule: null,
        scene: null,
        date: 100,
        active: true,
      },
    ],
  });
  p.tasks = [
    {
      id: uid(),
      title: 'Static snare',
      status: 'queued',
      target: { kind: 'board', id: b.id },
      note: 'discarded private note',
      criteria: '',
      sourceCards: [blank.id],
    },
  ];
  const original = structuredClone(p);
  const backup = store.backup(item.id, p);
  const copy = store.copy(backup);
  assert.deepEqual(copy.plan, p);
  const human = sources(p);
  assert.ok(human.some((r) => r.title === 'Static snare'));
  const view = agentPlan(p);
  assert.equal(view.boards[0].cards.length, 4);
  assert.equal(view.intelligence.dependencies.length, p.intelligence.dependencies.length - 1);
  assert.equal(view.tasks.length, 0);
  assert.equal(selectionContext(p, target(b, first, shadow)), undefined);
  assert.equal(selectionContext(p, { kind: 'section', id: source.id }), undefined);
  const board = { kind: 'board', id: b.id };
  const data = [
    selectionContext(p, board),
    projectContext(p, 'Suggest variants', board),
    messageContext(p, 'What depends on this?', target(b, first)),
    messageContext(p, 'Check project', board),
    designExcerpt(p, { sections: p.sections.map((s) => s.id), scenes: [] }),
    selectedText(p, null, null, false, null, selectionContext(p, board), {
      prompt: 'Check project',
      target: board,
    }),
  ];
  const ids = boardBriefIds(p, b);
  const selected = implementationRows(
    p,
    human.filter((s) => ids.includes(s.id)),
  );
  data.push(briefText({ purpose: 'implementation', selected, goal: '', criteria: '' }));
  const text = JSON.stringify(data);
  assert.doesNotMatch(text, old);
  for (const hidden of visibility(p).hidden) assert.ok(!text.includes(hidden), 'hidden ID ' + hidden);
  assert.match(text, /Perfect guard/);
  assert.deepEqual(p, original);
  assert.equal(visibility(setHumanOnly(p, source.id, false)).hidden.has(shadow.id), false);
});
test('nesting and removing a private branch do not silently publish it. Shared pins and local captions have distinct ownership', () => {
  const { plan } = lanternGuard(),
    [parent, flow, timing, art] = plan.boards;
  const p = setHumanOnly(plan, parent.id, true);
  const view = agentPlan(p);
  assert.equal(view.boards.length, 1);
  assert.equal(view.boards[0].id, art.id);
  assert.ok(view.sections.some((s) => s.title === 'Perfect guard'));
  assert.equal(visibility(p).hidden.has(flow.cards[0].id), true);
  assert.equal(projectContext(p, '', { kind: 'board', id: parent.id }).board, undefined);
  assert.deepEqual(boardBriefIds(p, flow), []);
  for (const boards of [moveBoard(p.boards, flow.id, null), removeBoard(p.boards, parent.id)]) {
    const changed = planSchema.parse(retainLinks({ ...p, boards }, p));
    assert.ok(changed.humanOnly.includes(flow.id));
    assert.ok(visibility(changed).hidden.has(timing.id));
  }
  const restored = setHumanOnly(p, parent.id, false);
  assert.deepEqual(restored, plan);
  const doc = setHumanOnly(plan, plan.documents[0].id, true);
  const docView = agentPlan(doc);
  assert.equal(
    docView.sections.some((s) => s.title === 'Perfect guard'),
    false,
  );
  assert.equal(docView.boards[1].cards.length, 1);
  assert.equal(docView.boards[2].cards.length, 0);
  assert.equal(docView.boards[1].edges.length, 0);
});
test('protect a promoted idea, its pins, copied scene and references. Never lose source protection when detaching', () => {
  const { plan: p } = lanternGuard(),
    b = p.boards[0];
  const next = structuredClone(p),
    page = next.boards[0];
  const promoted = promoteCard(next, page, page.cards.at(-1), 'ability');
  const saved = planSchema.parse(retainLinks(next, p));
  assert.ok(saved.humanOnly.includes(promoted.id));
  assert.ok(!saved.humanOnly.includes(b.cards.at(-1).id));
  assert.equal(selectionContext(saved, target(b, b.cards.at(-1))), undefined);
  const detached = retainLinks(
    { ...saved, sections: saved.sections.filter((s) => s.id !== promoted.id) },
    saved,
  );
  assert.ok(detached.humanOnly.includes(b.cards.at(-1).id));
  const section = p.sections.find((s) => s.title === 'Static snare');
  const alias = placeReference(p, p.boards[3], section.id);
  assert.ok(!agentPlan(p).boards[3].cards.some((c) => c.id === alias.id));
  const shadow = b.cards.at(-1);
  const scene = {
    id: uid(),
    title: 'Static snare',
    kind: 'combat',
    action: shadow.text,
    intent: '',
    outcome: '',
    grants: '',
    x: 0,
    y: 0,
    image: null,
  };
  p.scenes = [scene];
  p.start = scene.id;
  p.storyboard = [{ section: section.id, scene: scene.id, card: shadow.id }];
  p.assets[0].scenes = [scene.id];
  p.assets[0].brief = 'discarded private note';
  const view = agentPlan(planSchema.parse(p));
  assert.equal(view.start, null);
  assert.equal(view.scenes.length, 0);
  assert.ok(!view.assets.some((a) => a.id === p.assets[0].id));
  assert.ok(!worldBriefIds(p).includes(scene.id));
  assert.doesNotMatch(JSON.stringify(messageContext(p, 'Check world')), old);
});
test('the server refuses hidden selections, mixed choices, stale visual requests, reused messages and hidden model actions', (t) => {
  const { item, store } = files(t),
    p = item.plan,
    b = p.boards[0],
    active = target(b, b.cards[1]),
    hidden = target(b, b.cards[3]);
  const send = (patch = {}, prior) =>
    parseRequest(
      store,
      {},
      item.id,
      {
        id: uid(),
        agent: 'codex',
        mode: 'Plan',
        consent: true,
        edit: false,
        revision: item.revision,
        textOnly: true,
        prompt: 'Check',
        target: active,
        images: [],
        reviewed: JSON.stringify(selectedText(p, null, null, false, null, selectionContext(p, active))),
        ...patch,
      },
      () => prior,
    );
  const { record, input } = send();
  assert.doesNotMatch(JSON.stringify(input), old);
  assert.ok(!JSON.stringify(input).includes(b.cards[3].reference));
  assert.ok(reusableExchange(record, p));
  for (const req of [
    { target: hidden },
    { target: target(b, b.cards[0], b.cards[3]) },
    { target: { kind: 'section', id: b.cards[3].reference } },
    { target: { kind: 'cards', id: b.id, cards: [b.cards[5].id] } },
    { direction: uid() },
    { reviewed: 'untrusted' },
  ])
    assert.throws(() => send(req));
  const past = { ...record, reply: 'discarded private note', audience: undefined };
  assert.throws(() => send({ follow: uid() }, past), /human-only context/);
  const ops = [{ tool: 'feedback', subject: b.cards[3].id, status: 'done', comment: 'hidden' }];
  const context = projectContext(p, 'mark', active);
  context.rows.push({ kind: 'card', id: b.cards[3].id, title: 'forged row' });
  assert.throws(() => proposeProject(p, context, ops));
  assert.deepEqual(store.get(item.id), item);
});
test('art direction is scoped, bounded and opt-in for image bytes. Private assets and duplicate picture aliases fail at the service', async (t) => {
  const { store, item, images } = files(t);
  const p = item.plan,
    guide = artGuide(p),
    lamp = p.assets[0],
    photo = guide.blob,
    art = p.boards[3];
  assert.match(guide.body, /#FFC56B/);
  const see = projectContext(p, 'make an image', { kind: 'asset', id: lamp.id });
  assert.equal(see.artDirection, p.artDirection);
  assert.equal(projectContext(p, 'quiet', { kind: 'asset', id: p.assets[3].id }).artDirection, undefined);
  const current = selectionContext(p, { kind: 'asset', id: lamp.id });
  const visual = selectedText(p, null, null, false, null, current, null, [], guide.id);
  assert.equal(visual.context.artDirection.text, guide.body);
  assert.doesNotMatch(JSON.stringify(visual), /Arcade bloom|Cyan lightning|Traveller silhouette/);
  assert.equal(selectedText(p, null, null, false, null, current).context.artDirection, undefined);
  const calls = [];
  const jobs = {
    agent: {},
    artwork: async (id, request, input) => {
      calls.push(input);
      return images.get(photo);
    },
  };
  const provider = assetService(store, jobs),
    avatar = characterService(store, {}, jobs);
  const signal = new AbortController().signal;
  const pack = {
    asset: lamp.id,
    revision: item.revision,
    includeImage: false,
    prompt: 'Show the warning flame.',
    direction: guide.id,
  };
  const run = (action, args) => provider.run(item.id, action, args, signal);
  const filesA = unzipSync(await run('handoff', pack));
  assert.equal(Buffer.from(filesA['BRIEF.md']).toString(), artPrompt(pack.prompt, guide));
  assert.ok(!filesA['reference.png']);
  const filesB = unzipSync(await run('handoff', { ...pack, directionImage: true }));
  assert.equal(digest(filesB['reference.png']), photo);
  const actor = {
    slot: 'keeper',
    prompt: 'Watch guard',
    consent: true,
    revision: item.revision,
    requestId: uid(),
    direction: guide.id,
  };
  await avatar.operate(item.id, 'art', actor, signal);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].prompt, artPrompt(actor.prompt, guide));
  assert.deepEqual(calls[0].images, []);
  await assert.rejects(run('handoff', { ...pack, asset: p.assets[3].id }));
  await assert.rejects(run('handoff', { ...pack, includeImage: true, directionImage: true }));
  const hidden = setHumanOnly(p, guide.id, true);
  hidden.assets[0].reference = photo;
  const copy = placeReference(hidden, hidden.boards[0], lamp.id);
  copy.image = photo;
  const changed = store.save(item.id, item.revision, hidden);
  assert.equal(artGuide(changed.plan), undefined);
  assert.equal(canvasImages(changed.plan, target(art, art.cards[1])).length, 0);
  assert.equal(canvasImages(changed.plan, target(p.boards[0], copy)).length, 0);
  await assert.rejects(run('handoff', pack));
  await assert.rejects(run('handoff', { ...pack, revision: changed.revision }), /art direction changed/);
  await assert.rejects(
    run('handoff', { ...pack, revision: changed.revision, direction: undefined, includeImage: true }),
    /Human-only images/,
  );
  await assert.rejects(
    avatar.operate(
      item.id,
      'art',
      { ...actor, direction: undefined, revision: changed.revision, reference: photo },
      signal,
    ),
    /Human-only/,
  );
  const locked = store.save(item.id, changed.revision, setHumanOnly(changed.plan, lamp.id, true));
  await assert.rejects(
    run('generate', {
      ...pack,
      direction: undefined,
      revision: locked.revision,
      consent: true,
      provider: 'codex',
      requestId: uid(),
    }),
    /Human-only/,
  );
  assert.equal(calls.length, 1);
});
test('all-private branches yield an empty board context. The agent cannot silently use a private default board.', () => {
  const p = emptyPlan('Blank');
  p.humanOnly = [p.boards[0].id];
  p.boards[0].title = 'Static snare';
  const ctx = messageContext(p, 'Check project');
  assert.doesNotMatch(JSON.stringify(ctx), old);
  assert.equal(
    ctx.rows.some((r) => r.kind === 'board'),
    false,
  );
  assert.throws(() => proposeProject(p, ctx, [{ tool: 'outline', board: null, routes: 'A > B', pitch: '' }]));
});

test('mirror exclusion reaches earlier storyboard aliases, the art guide and reviews even when the plan is reordered', () => {
  const { plan: p } = lanternGuard();
  const section = p.sections.find((s) => s.id === p.artDirection),
    board = p.boards[3];
  const copies = ['Front view', 'Return view'].map((title) => ({
    id: uid(),
    title,
    action: 'Same content',
    intent: '',
    outcome: '',
    grants: '',
    kind: 'story',
    image: null,
    x: 0,
    y: 0,
  }));
  const cards = copies.map((x) => ({
    id: uid(),
    title: x.title,
    text: x.action,
    image: null,
    color: 'ink',
    x: 12,
    y: 40,
  }));
  board.cards.push(...cards);
  p.scenes = copies;
  p.start = copies[0].id;
  p.storyboard = copies.map((s, i) => ({ scene: s.id, section: section.id, card: cards[i].id }));
  const view = agentPlan(planSchema.parse(setHumanOnly(p, cards[1].id, true)));
  assert.equal(view.scenes.length, 0);
  assert.equal(view.start, null);
  assert.equal(artGuide(view), undefined);
  assert.equal(view.storyboard.length, 0);
  assert.equal(
    view.sections.some((s) => s.id === section.id),
    false,
  );
});
test('a private section cannot be reattached by a review, task, asset reference or a saved prompt', (t) => {
  const { item, store } = files(t);
  const p = item.plan,
    art = artGuide(p);
  const v = {
    id: uid(),
    blob: art.blob,
    side: 'A',
    label: 'Old light',
    source: 'reference',
    captureId: null,
    created: 1,
  };
  const review = {
    id: uid(),
    name: 'Old approach',
    sections: [art.id],
    scenes: [],
    route: 'arrival',
    versions: [v],
    target: v.id,
    active: null,
    notes: [],
  };
  p.reviews = [review];
  p.tasks = [
    {
      id: uid(),
      title: 'Review old light',
      note: 'Static snare',
      criteria: '',
      status: 'queued',
      target: { kind: 'review', id: review.id, left: v.id },
    },
  ];
  const saved = store.save(item.id, item.revision, setHumanOnly(p, art.id, true));
  const active = agentPlan(saved.plan);
  assert.equal(active.reviews.length, 0);
  assert.equal(active.tasks.length, 0);
  const req = {
    id: uid(),
    revision: saved.revision,
    agent: 'codex',
    consent: true,
    edit: false,
    textOnly: true,
    mode: 'Plan',
    reference: { review: review.id, left: v.id },
    prompt: 'review',
    reviewed: '{}',
    images: [],
  };
  assert.throws(() => parseRequest(store, {}, item.id, req), /Human-only/);
  assert.equal(designExcerpt(saved.plan, review).sections.length, 0);
  assert.doesNotMatch(
    JSON.stringify(projectContext(saved.plan, 'Old light')),
    /Old approach|Old light|indigo shadow|Static snare/,
  );
});
test('long documents prioritise structured colour rules, respect the excerpt budget and do not send adjacent private material', () => {
  const { plan: p } = lanternGuard(),
    section = p.sections.find((s) => s.id === p.artDirection);
  section.text = '<b>Slate</b> ' + 'blue '.repeat(800) + 'unused footer';
  section.rich = true;
  const guide = artGuide(p);
  assert.equal(guide.shortened, true);
  assert.ok(guide.body.length <= 1400);
  assert.match(guide.body, /#FFC56B/);
  assert.match(guide.body, /Slate/);
  assert.doesNotMatch(guide.body, /unused footer|<b>|Arcade bloom/);
  const next = retainLinks({ ...p, sections: p.sections.filter((s) => s.id !== section.id) }, p);
  assert.equal(next.artDirection, undefined);
});
