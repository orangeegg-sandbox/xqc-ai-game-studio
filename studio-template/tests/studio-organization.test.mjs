import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planSchema, emptyPlan } from '../projects/model.mjs';
import { projectOutputSchema } from '../projects/codex.mjs';
import { projectContext, defaultProjectScope } from '../projects/project-context.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { setTag, assignTag, deleteTag, tagQuery } from '../projects/tags.mjs';
import { agentPlan, setHumanOnly } from '../projects/audience.mjs';
import { retainLinks } from '../projects/design.mjs';
import { createStore } from '../projects/store.mjs';
import { claudeSession } from '../projects/claude-sessions.mjs';
import { cliTurn } from '../projects/cli-agents.mjs';
import { selectionContext } from '../projects/selection.mjs';

const split = 'Split sections 3–6 into separate documents and link them from Overview & Core Loop.';
function example() {
  const p = emptyPlan('Harbour Gate');
  p.sections = ['Introduction', 'Brief', 'Town Interaction', 'Character', 'Party', 'Battle'].map(
    (title, i) => ({
      id: id(),
      title: i + 1 + '. ' + title,
      text: i === 5 ? 'A very long note. '.repeat(200) : 'Content ' + i,
    }),
  );
  p.boards[0].sections = [p.sections[4].id];
  p.boards[0].cards = [
    { id: id(), title: 'Task', text: 'Write notes', x: 0, y: 0, image: null, color: 'mint' },
  ];
  return p;
}

test('all project agents can split existing sections, link pages and target new pages in one proposal', () => {
  const p = example(),
    target = { kind: 'section', id: p.sections[1].id };
  const c = projectContext(p, split, target);
  assert.equal(defaultProjectScope(target, null, split), true);
  assert.equal(c.documents[0].id, 'overview');
  const r = localPlan({ prompt: split, context: { project: c } });
  const schema = JSON.stringify(projectOutputSchema());
  for (const name of ['document', 'moveSection', 'writeSection', 'linkDocument', 'tag'])
    assert.ok(schema.includes('"' + name + '"'));
  const next = proposeProject(p, c, r.operations).plan;
  assert.equal(next.documents.length, 4);
  assert.equal(next.sections.filter((s) => !s.document).length, 3);
  assert.deepEqual(next.sections.slice(0, 2), p.sections.slice(0, 2));
  assert.deepEqual(next.boards, p.boards);
  for (const [i, d] of next.documents.entries()) {
    const s = next.sections.find((s) => s.document === d.id);
    assert.equal(s.id, p.sections[i + 2].id);
    assert.equal(s.text, p.sections[i + 2].text);
    assert.ok(next.sections.at(-1).text.includes('[[' + d.title + ']]'));
  }
  const after = proposeProject(next, projectContext(next, 'Create a game bible document', target), [
    { tool: 'document', title: 'Playtest', linkFrom: 'overview' },
    { tool: 'writeSection', document: '@document', title: 'Arrival', text: '- First\n  - Next' },
    { tool: 'tag', subject: '@section', name: 'Core', enabled: true, color: '#cc0033' },
    { tool: 'tag', subject: '@document', name: 'Core', enabled: true, color: null },
    { tool: 'linkDocument', from: '@document', to: next.documents[2].id },
  ]).plan;
  assert.equal(after.sections.filter((s) => s.title === 'Related documents' && !s.document).length, 1);
  assert.equal(after.sections.find((s) => s.title === 'Arrival').document, after.documents.at(-1).id);
  assert.equal(after.tags.length, 1);
  assert.equal(Object.keys(after.tagged).length, 2);
  assert.equal(p.documents, undefined);
});

test('unavailable pages and hidden records cannot be targeted even when a provider guesses their IDs', () => {
  const p = example(),
    doc = { id: id(), title: 'Hidden', slug: 'hidden' };
  p.documents = [doc];
  p.sections[5].document = doc.id;
  const hidden = setHumanOnly(p, doc.id, true);
  const scope = projectContext(hidden, split);
  assert.ok(!JSON.stringify(scope).includes(doc.id));
  assert.equal(localPlan({ prompt: split, context: { project: scope } }).decision, 'clarify');
  for (const op of [
    { tool: 'writeSection', document: doc.id, title: 'Blocked', text: 'Test' },
    { tool: 'moveSection', document: 'overview', section: p.sections[5].id },
    { tool: 'tag', subject: doc.id, name: 'Core', color: null, enabled: true },
    { tool: 'linkDocument', from: 'overview', to: doc.id },
    { tool: 'document', title: 'New', linkFrom: doc.id },
  ])
    assert.throws(() => proposeProject(hidden, scope, [op]));
});

test('a newly created empty page stays in scope for section creation and tagging', () => {
  let p = example();
  const run = (prompt, target) => {
    const project = projectContext(p, prompt, target);
    const result = localPlan({ prompt, context: { project } });
    assert.equal(result.decision, 'project');
    p = proposeProject(p, project, result.operations).plan;
  };
  run('Create document "Weather" and link it to Overview');
  const target = { kind: 'document', id: p.documents[0].id };
  assert.equal(selectionContext(p, target).title, 'Weather');
  run('Tag this document "Core" #cc3355', target);
  assert.equal(p.tagged[target.id][0], p.tags[0].id);
  run('Add a section called "Wind"', target);
  assert.equal(p.sections.at(-1).document, target.id);
  run('Move section "2. Brief" to "Weather"', target);
  assert.equal(p.sections[1].document, target.id);
});

test('shared tags filter boards, cards, documents and sections, respect audience and clean up after deletion', () => {
  const core = { id: id(), name: 'Core', color: '#ff3030' },
    extra = { id: id(), name: 'Core Art', color: '#47cb98' };
  let p = setTag(setTag(example(), core), extra);
  const [a, b] = p.sections,
    board = p.boards[0];
  p = assignTag(p, [a.id, board.id, board.cards[0].id], core.id, true);
  p = assignTag(p, [b.id], extra.id, true);
  assert.equal(tagQuery(p, '#Core Art').matches(a.id), false);
  assert.equal(tagQuery(p, 'find #core').matches(board.id), true);
  const filter = projectContext(p, 'List #Core');
  assert.deepEqual(new Set(filter.rows.map((r) => r.id)), new Set([a.id, board.id, board.cards[0].id]));
  assert.match(localPlan({ prompt: 'List #Core', context: { project: filter } }).reply, /Introduction/);
  assert.throws(() => setTag(p, { id: id(), name: 'core', color: '#000000' }));
  assert.throws(() => setTag(p, { ...extra, color: 'red;display:none' }));
  assert.throws(() => planSchema.parse({ ...p, tagged: { [id()]: [core.id] } }));
  const hidden = setHumanOnly(p, b.id, true);
  assert.ok(!JSON.stringify(agentPlan(hidden)).includes('Core Art'));
  assert.ok(!JSON.stringify(projectContext(hidden, 'list tags')).includes(extra.id));
  const moved = retainLinks({ ...p, sections: p.sections.filter((s) => s !== a) }, p);
  assert.equal(moved.tagged[a.id], undefined);
  assert.ok(moved.tagged[board.id].includes(core.id));
  p = deleteTag(p, core.id);
  assert.deepEqual(p.tagged, { [b.id]: [extra.id] });
  assert.deepEqual(planSchema.parse(p), p);
});

test('a missing tag never falls back to an unfiltered project index', () => {
  const project = projectContext(example(), 'List #Misspelled');
  assert.deepEqual(project.rows, []);
  assert.deepEqual(project.documents, []);
  assert.match(localPlan({ prompt: 'List #Misspelled', context: { project } }).reply, /No tagged items/);
});

test('Claude sessions use native persistence per project and thread, reset after privacy changes, never broaden CLI tools', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'claude-native-test-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const store = createStore(root);
  const p = store.make(example());
  const job = { project: p.id, thread: id(), context: {} };
  const first = claudeSession(store, job, true);
  assert.equal(first.cwd, store.folder(p.id));
  const input = {
    model: 'default',
    effort: 'default',
    mode: 'Ask',
    prompt: 'A question',
    history: [],
    images: [],
    context: {},
  };
  const { args } = cliTurn('claude', input, undefined, first);
  assert.ok(args.includes('--session-id') && !args.includes('--no-session-persistence'));
  assert.equal(args[args.indexOf('--tools') + 1], '');
  for (const flag of [
    '--safe-mode',
    '--restricted',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-chrome',
  ])
    assert.ok(args.includes(flag));
  first.confirm(id());
  assert.equal(job.claudeSession, undefined);
  first.confirm(first.id);
  assert.equal(job.claudeSession.id, first.id);
  const second = claudeSession(createStore(root), job, true);
  assert.equal(second.resume, true);
  const resumed = cliTurn('claude', input, undefined, second).args;
  assert.equal(resumed[resumed.indexOf('--resume') + 1], first.id);
  assert.notEqual(claudeSession(store, { ...job, thread: id() }, true).id, first.id);
  assert.notEqual(
    claudeSession(store, { ...job, context: { project: { filter: ['Core'] } } }, true).id,
    first.id,
  );
  store.save(p.id, p.revision, setHumanOnly(p.plan, p.plan.sections[0].id, true));
  const next = claudeSession(store, job, true);
  assert.notEqual(next.id, first.id);
  next.confirm(next.id);
  claudeSession(store, job, false);
  assert.equal(claudeSession(store, job, true).resume, false);
  assert.ok(cliTurn('claude', input).args.includes('--no-session-persistence'));
});
