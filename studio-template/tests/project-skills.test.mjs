import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { createGameCode } from '../projects/game-code.mjs';
import { chatDefault } from '../projects/chat-models.mjs';
import { gameDirectory } from '../projects/engine-files.mjs';
import { taskSteps, taskProgress, checklist, toggleStep } from '../projects/task-steps.mjs';
import { assetService } from '../projects/asset-service.mjs';
import { characterService } from '../projects/characters.mjs';
import { selectionContext } from '../projects/selection.mjs';
import { implementationImpact } from '../projects/implementation-impact.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { retainLinks } from '../projects/design.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { selectedText } from '../projects/selection.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { checkDesign } from '../projects/intelligence.mjs';
import { setHumanOnly, reusableExchange } from '../projects/audience.mjs';
import {
  saveStandard,
  ruleConflicts,
  followRules,
  confirmedRules,
  ruleDocument,
  ruleSeed,
} from '../projects/standards.mjs';
import { guidanceFor, skillDraft, skillMarkdown, projectCommand } from '../projects/project-skills.mjs';
import { nativeSkills, githubMarkdown, readSkillSource } from '../projects/native-skills.mjs';

const sample =
  '---\nname: pixel-rig\ndescription: >-\n  Rig a pixel character\n  in 3D\nallowed-tools: anything\n---\n\nSet one pivot per limb.';
function pixel() {
  const p = saveStandard(emptyPlan('Islands'), {
    standard: { key: 'Character height', value: '64 px', aliases: 'traveller, 冒險者' },
    newDocument: 'Art direction',
    reason: 'Match the village doors.',
  });
  p.intelligence.skills = [{ id: uid(), ...skillDraft(sample) }];
  return planSchema.parse(p);
}
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'project-guidance-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(join(root, 'studio'));
  const project = store.make(pixel());
  const session = {};
  const run = (body) => nativeSkills(store, session, project.id, body);
  const preview = (destination = '.agents', remove = false) =>
    run({
      action: 'preview',
      destination,
      revision: store.get(project.id).revision,
      name: 'pixel-rig',
      remove,
    });
  return { store, project, root, run, preview };
}
test('skill import keeps Markdown and drops tool privileges, stays local and loads on demand', () => {
  const p = pixel();
  const s = p.intelligence.skills[0];
  assert.equal(s.description, 'Rig a pixel character in 3D');
  assert.equal(s.body, 'Set one pivot per limb.');
  assert.doesNotMatch(skillMarkdown(s), /anything|allowed-tools/);
  assert.equal(skillDraft(skillMarkdown(s)).name, s.name);
  assert.equal(guidanceFor(emptyPlan('Other game'), '$pixel-rig'), undefined);
  assert.equal(guidanceFor(p, 'How to rig a pixel character?').skills.length, 1);
  assert.equal(guidanceFor(p, 'Write the battle intro').skills.length, 0);
  assert.equal(projectCommand('Install this project skill', true), 'skill');
  assert.equal(projectCommand('Add a new skill tree for the hero'), undefined);
  assert.equal(projectCommand('Please add a healing skill for the traveller.'), undefined);
  assert.equal(projectCommand('幫我新增一個火焰技能'), undefined);
  assert.equal(projectCommand('Can you help me to setup the skills for this repo only?'), 'skill');
  assert.equal(projectCommand('新增專案技能'), 'skill');
  assert.equal(projectCommand('/skill skill-tree: Group the skill tree by class.'), 'skill');
  assert.equal(projectCommand('Could you add this skill?', true), 'skill');
  assert.equal(projectCommand('Add a rule for the battle scene'), undefined);
  assert.equal(projectCommand('https://github.com/example/abc/blob/main/rig/SKILL.md'), 'skill');
  assert.equal(projectCommand('我決定角色高度是64像素'), 'rule');
  assert.deepEqual(ruleSeed('I decided the character needs to be 64px.'), {
    key: 'Character height',
    value: '64 px',
  });
  assert.equal(guidanceFor(p, '$pixel-rig-extra').skills.length, 0);
  s.mode = 'manual';
  assert.equal(guidanceFor(p, 'Rig a pixel character').skills.length, 0);
  const guidance = guidanceFor(p, '$pixel-rig');
  assert.equal(guidance.skills[0].name, 'pixel-rig');
  s.mode = 'off';
  assert.equal(guidanceFor(p, '$pixel-rig').skills.length, 0);
  assert.equal(reusableExchange({ context: { guidance } }, p), false);
});

test('a quoted reply can use an unchanged skill excerpt, never a hidden skill or an edited excerpt', () => {
  const p = pixel();
  const s = p.intelligence.skills[0];
  s.body = 'Rig the pixel character.\n'.repeat(300).trim();
  const guidance = guidanceFor(p, 'Rig a pixel character');
  const reply = { context: { guidance } };
  assert.equal(guidance.skills[0].truncated, true);
  assert.equal(reusableExchange(reply, p), true);
  assert.equal(reusableExchange(reply, setHumanOnly(p, s.id, true)), false);
  s.body = 'Use another method.\n' + s.body;
  assert.equal(reusableExchange(reply, p), false);
});

test('numeric rule conflicts, one-time overrides and unrelated sizes', () => {
  const p = pixel(),
    rules = confirmedRules(p);
  const q = 'Draw a 96px hero, keep the icon at 24px.';
  const found = ruleConflicts(rules, q);
  assert.deepEqual(ruleDocument(p, 'Turn duration'), { id: '', art: false });
  assert.equal(ruleDocument(p, 'Character height').id, p.documents[0].id);
  assert.equal(found.length, 1);
  assert.equal(followRules(q, found), 'Draw a 64 px hero, keep the icon at 24px.');
  assert.equal(ruleConflicts(rules, 'The hero is 64pixels, 125 ms').length, 0);
  assert.equal(ruleConflicts(rules, 'Draw a 96px title icon').length, 0);
  const mixed = 'Draw a 96px hero with a 24px sword icon and 2px outline.';
  assert.equal(followRules(mixed, ruleConflicts(rules, mixed)), mixed.replace('96px', '64 px'));
  assert.equal(ruleConflicts(rules, 'A character with a 1px outline').length, 0);
  assert.equal(ruleConflicts(rules, 'A 30px wide character').length, 0);
  assert.equal(ruleConflicts(rules, '冒險者改成 96 像素').length, 1);
  assert.equal(ruleConflicts(rules, 'Change to 96px', 'Character').length, 1);
  assert.deepEqual(guidanceFor(p, q, null, true).rules[0].exception, ['96px']);
  assert.equal(guidanceFor(p, q).rules[0].exception, undefined);
  const request = selectedText(p, null, null, false, null, undefined, undefined);
  assert.deepEqual(request.context, {});
});

test('one decision links a visible Bible source, pauses on external edits and survives a design backup', (t) => {
  const { store, project } = fixture(t);
  const path = join(store.folder(project.id), '.gamestudio', 'README.md');
  assert.match(readFileSync(path, 'utf8'), /Confirmed project rules[\s\S]+Character height — 64 px/);
  const p = project.plan;
  assert.equal(p.sections[0].document, p.documents[0].id);
  const other = store.copy(store.backup(project.id, p));
  assert.deepEqual(confirmedRules(other.plan), confirmedRules(p));
  assert.equal(guidanceFor(other.plan, '$pixel-rig').skills.length, 1);
  const edit = structuredClone(p);
  edit.sections[0].text = '72 px';
  assert.deepEqual(confirmedRules(retainLinks(edit, p)), []);
  const source = setHumanOnly(p, p.documents[0].id, true);
  assert.deepEqual(confirmedRules(source), []);
  const hidden = setHumanOnly(source, p.intelligence.skills[0].id, true);
  assert.equal(guidanceFor(hidden, '$pixel-rig'), undefined);
  store.save(project.id, project.revision, hidden);
  assert.doesNotMatch(readFileSync(path, 'utf8'), /Character height|64 px|pixel-rig/);
});

test('native installation requires exact preview and does not cross profiles or overwrite unrelated files', (t) => {
  const { run, preview, store, project, root } = fixture(t);
  const apply = (ticket) => run({ action: 'apply', ticket });
  const entry = preview();
  assert.equal(entry.path, '.agents/skills/pixel-rig/SKILL.md');
  assert.equal(existsSync(join(entry.root, '.agents')), false);
  assert.throws(
    () => nativeSkills(store, {}, project.id, { action: 'apply', ticket: entry.ticket }),
    /preview/i,
  );
  assert.throws(
    () => nativeSkills(store, { skillPreview: {} }, uid(), { action: 'apply', ticket: entry.ticket }),
    /preview/i,
  );
  apply(entry.ticket);
  assert.equal(readFileSync(join(entry.root, entry.path), 'utf8'), entry.next);
  assert.equal(run({ action: 'list' })[0].state, 'installed');
  assert.throws(() => apply(entry.ticket));
  const older = preview('.claude');
  store.save(project.id, project.revision, { ...project.plan, name: 'Updated' });
  assert.throws(() => apply(older.ticket), /preview/i);
  const other = preview('.claude');
  apply(other.ticket);
  const remove = preview('.claude', true);
  assert.equal(remove.prior, other.next);
  apply(remove.ticket);
  assert.equal(existsSync(join(entry.root, other.path)), false);
  const update = preview();
  writeFileSync(join(entry.root, entry.path), 'written by another editor');
  assert.throws(() => apply(update.ticket), /untouched/);
  assert.throws(() => preview('.agents', true), /untouched/);
  assert.equal(readFileSync(join(entry.root, entry.path), 'utf8'), 'written by another editor');
  assert.throws(() => preview('../../.agents'));
  const outside = join(root, 'other');
  mkdirSync(outside);
  const second = store.make(pixel());
  const folder = store.folder(second.id);
  symlinkSync(outside, join(folder, '.agents'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(
    () =>
      nativeSkills(store, {}, second.id, {
        action: 'preview',
        revision: second.revision,
        destination: '.agents',
        name: 'pixel-rig',
        remove: false,
      }),
    /without links/,
  );
  assert.equal(existsSync(join(outside, 'skills')), false);
});

test('GitHub source review requests only a bounded Markdown file, no credentials or redirects', async () => {
  const source = 'https://github.com/author/game/tree/main/skills/pixel-rig';
  const raw = 'https://raw.githubusercontent.com/author/game/main/skills/pixel-rig/SKILL.md';
  assert.equal(githubMarkdown(source), raw);
  for (const bad of [
    'https://localhost/skill.md',
    source + '?auth=secret',
    source.replace('github.com', 'github.com.example'),
    source + '/..',
    raw.replace('.md', '.js'),
  ])
    assert.throws(() => githubMarkdown(bad));
  const result = await readSkillSource(source, async (url, init) => {
    assert.equal(url, raw);
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    return new Response(sample);
  });
  assert.equal(result.text, sample);
  await assert.rejects(
    readSkillSource(raw, async () => new Response('x'.repeat(100000))),
    /96 KB/,
  );
});

test('a conflicting model proposal waits even in Auto and accepts a one-time reviewed exception', async (t) => {
  const { project, store } = fixture(t);
  const agent = {
    id: 'codex',
    async run() {
      return {
        decision: 'project',
        reply: 'A new sprite.',
        checks: [],
        operations: [
          { tool: 'asset', kind: 'sprite', title: 'Hero', brief: 'Draw a 96px hero.', scene: null },
        ],
      };
    },
  };
  const jobs = createJobs(store, {}, { agent });
  t.after(() => jobs.dispose());
  const { plan, id, revision } = project;
  const request = (prompt, exception = false) => ({
    id: uid(),
    revision,
    agent: 'codex',
    projectScope: true,
    mode: 'Auto',
    consent: true,
    edit: false,
    prompt,
    textOnly: true,
    exception,
    images: [],
    reviewed: JSON.stringify(selectedText(plan, null, null, false, null, null, { prompt, exception })),
  });
  assert.throws(() => jobs.start(id, request('Draw a 96px hero')), /project rule/);
  const turn = jobs.start(id, request('Draw my hero'));
  const done = async () => {
    for (let i = 0; i < 30 && jobs.active.has(id); i++) await setImmediate();
    return jobs.projectJobs(id).find((j) => j.id === turn.id);
  };
  const result = await done();
  assert.equal(result.status, 'waiting', result.error);
  assert.equal(result.proposal.conflicts[0].expected, '64 px');
  assert.equal(store.get(id).revision, revision);
  jobs.control(id, turn.id, 'approve', { revision, planHash: result.planHash });
  assert.equal((await done()).status, 'updated');
  const changed = store.get(id).plan;
  assert.ok(checkDesign(changed).issues.some((i) => i.code === 'projectRule'));
  assert.equal(confirmedRules(changed)[0].value, '64 px');
});

test('multi-step retrieval follows linked records through a crowded project and stops at hidden sources', () => {
  const p = pixel();
  const start = { id: uid(), title: 'Grapple', text: 'Test the rope.' };
  const mid = { id: uid(), title: 'Input timing', text: 'Hold to aim.' };
  const end = { id: uid(), title: 'Device guides', text: 'Provide a gamepad cue.' };
  p.sections.push(
    start,
    ...Array.from({ length: 100 }, (_, i) => ({ id: uid(), title: 'Note ' + i, text: 'x'.repeat(1000) })),
    mid,
    end,
  );
  p.intelligence.dependencies = [
    { subject: start.id, depends: mid.id, reason: 'controls' },
    { subject: mid.id, depends: end.id, reason: 'cue' },
  ];
  const target = { id: start.id, kind: 'section' };
  const ctx = projectContext(p, 'Assess this.', target);
  assert.deepEqual(ctx.rows.find((r) => r.id === end.id).via, [start.id, mid.id]);
  assert.equal(ctx.truncated, true);
  const privateCtx = projectContext(setHumanOnly(p, mid.id, true), 'Assess this.', target);
  assert.doesNotMatch(JSON.stringify(privateCtx), /Input timing|Device guides/);
});

test('Markdown references improve retrieval without turning links into dependencies', () => {
  const p = pixel();
  const s = { id: uid(), title: 'Outfit', text: 'See [[Art direction]].' };
  p.sections.push(s);
  const context = () => projectContext(p, 'What is related?', { kind: 'section', id: s.id }).rows;
  const linked = context().find((r) => r.id === p.sections[0].id);
  assert.deepEqual(linked.via, [s.id]);
  assert.deepEqual(context().find((r) => r.id === s.id).depends, []);
  s.text = '~~~md\n[[Art direction]]\n~~~';
  assert.equal(context().find((r) => r.id === linked.id).via, undefined);
});

test('source impact shows identifiers and actual lines only for the selected visible design', () => {
  const p = pixel(),
    section = p.sections[0];
  const asset = {
    id: uid(),
    kind: 'sprite',
    name: 'Hero',
    brief: 'Rig',
    scenes: [],
    sections: [section.id],
    versions: [],
    selected: null,
  };
  p.assets = [asset];
  const files = [
    { path: 'hero.gd', text: 'extends Node2D\nconst CHARACTER_HEIGHT = 96\nvar characterHeight = 64' },
  ];
  const impact = implementationImpact(p, section.id, files);
  assert.ok(impact.related.some((r) => r.title === 'Hero'));
  assert.deepEqual(
    impact.matches.map((m) => m.line),
    [2, 3],
  );
  assert.equal(impact.matches[0].expected, '64 px');
  assert.equal(implementationImpact(setHumanOnly(p, section.id, true), section.id, files), undefined);
});

test('numbered plans become editable steps, keep code samples and resume after a backup', (t) => {
  const { store, project } = fixture(t);
  const note = 'Plan\r\n1. Set pivot\r\n2. Test pose\r\n~~~md\r\n3. Ignore this\r\n- [ ] Example\r\n~~~';
  const list = checklist(note);
  assert.equal(taskSteps(list).length, 2);
  const updated = toggleStep(list, taskSteps(list)[0]);
  assert.ok(updated.endsWith('~~~md\r\n3. Ignore this\r\n- [ ] Example\r\n~~~'));
  assert.equal(toggleStep(updated, taskSteps(updated)[0]), list);
  const task = {
    id: uid(),
    title: 'Rig the hero',
    status: 'progress',
    note: updated,
    criteria: 'Check silhouette',
  };
  const saved = store.save(project.id, project.revision, { ...project.plan, tasks: [task] });
  const p = store.copy(store.backup(project.id, saved.plan)).plan;
  assert.deepEqual(taskProgress(p.tasks[0].note), { number: 2, total: 2, completed: 1, next: 'Test pose' });
  assert.equal(selectionContext(p, { kind: 'task', id: task.id }).progress.next, 'Test pose');
  assert.equal(selectionContext(setHumanOnly(p, task.id, true), { kind: 'task', id: task.id }), undefined);
});

test('code requests use only the explicitly chosen provider, reviewed guidance and source files', async (t) => {
  const { store, project, root } = fixture(t);
  const folder = join(root, 'game');
  mkdirSync(folder);
  writeFileSync(join(folder, 'hero.js'), 'export const height = 30;');
  writeFileSync(join(folder, 'sibling.js'), '// UNSELECTED');
  const game = { ...gameDirectory(folder, store, project.id), token: uid(), kind: 'three' };
  const calls = [];
  const resolve = (id) => ({
    id,
    available: () => true,
    run: async (input) => {
      calls.push({ id, input });
      return {
        summary: 'Use the saved size.',
        edits: [{ file: 1, find: 'height = 30', replace: 'height = 64' }],
        checks: [],
      };
    },
  });
  const service = createGameCode(
    store,
    { binding: () => game, busy: () => false },
    resolve('codex'),
    resolve,
  );
  const session = {};
  const run = (body) => service.run(session, project.id, body, new AbortController().signal);
  const section = project.plan.sections[0].id;
  const base = { revision: project.revision, token: game.token, section };
  const scope = await run({ ...base, action: 'read', files: ['hero.js'] });
  const prompt = 'Use $pixel-rig and fix the height.';
  const guide = guidanceFor(project.plan, prompt, { kind: 'section', id: section });
  for (const provider of ['codex', 'claude', 'agy', 'deepseek']) {
    const req = {
      ...base,
      action: 'propose',
      provider,
      scope: scope.id,
      prompt,
      requestId: uid(),
      consent: true,
      generation: chatDefault(provider),
      reviewedGuidance: JSON.stringify(guide),
    };
    await assert.rejects(run({ ...req, reviewedGuidance: '{}' }), /skills and rules/);
    await assert.rejects(run({ ...req, prompt: 'Use 96 px for the hero.' }), /project rule/);
    const proposal = await run(req);
    assert.ok(proposal.id);
    assert.equal(calls.at(-1).id, provider);
    const { input } = calls.at(-1);
    assert.deepEqual(input.context.implementation.guidance, guide);
    assert.doesNotMatch(JSON.stringify(input), /sibling|UNSELECTED/);
    assert.equal(readFileSync(join(folder, 'hero.js'), 'utf8'), 'export const height = 30;');
    await assert.rejects(run(req), /already sent/);
  }
  assert.equal(calls.length, 4);
  const failure = createGameCode(
    store,
    { binding: () => game, busy: () => false },
    resolve('codex'),
    (id) => ({
      ...resolve(id),
      run: async () => {
        throw Error('Offline');
      },
    }),
  );
  const review = await failure.run(
    session,
    project.id,
    { ...base, action: 'read', files: ['hero.js'] },
    new AbortController().signal,
  );
  await assert.rejects(
    failure.run(
      session,
      project.id,
      {
        ...base,
        action: 'propose',
        provider: 'claude',
        scope: review.id,
        prompt,
        requestId: uid(),
        consent: true,
        generation: chatDefault('claude'),
        reviewedGuidance: JSON.stringify(guide),
      },
      new AbortController().signal,
    ),
    /Offline/,
  );
  assert.equal(calls.length, 4);
});

test('sprite generation enforces rule choice server-side and does not inherit previous exceptions', async (t) => {
  const { project, store } = fixture(t);
  const asset = {
    id: uid(),
    kind: 'sprite',
    name: 'Hero',
    brief: 'Character',
    scenes: [],
    sections: [],
    versions: [],
    selected: null,
  };
  const item = store.save(project.id, project.revision, { ...project.plan, assets: [asset] });
  const calls = [];
  const png = readFileSync(new URL('../public/harbour-target.png', import.meta.url));
  const agent = {
    id: 'codex',
    available: () => true,
    artwork: async (input) => {
      calls.push(input);
      return png;
    },
  };
  const jobs = createJobs(store, {}, { agent });
  const assets = assetService(store, jobs);
  const chars = characterService(store, {}, jobs, { assets });
  const signal = new AbortController().signal;
  const run = (prompt, exception = false) =>
    assets.run(
      project.id,
      'generate',
      {
        revision: item.revision,
        asset: asset.id,
        provider: 'codex',
        requestId: uid(),
        prompt,
        consent: true,
        includeImage: false,
        exception,
      },
      signal,
    );
  await assert.rejects(run('Use a 96 px hero.'), /project rule/);
  assert.equal(calls.length, 0);
  await run('Use a 96 px hero.', true);
  assert.match(calls[0].prompt, /96 px \(this request only\)/);
  assert.doesNotMatch(calls[0].prompt, /64 px|Set one pivot/);
  await run('A gold silhouette');
  assert.match(calls[1].prompt, /Character height — 64 px/);
  const req = {
    requestId: uid(),
    provider: 'codex',
    revision: item.revision,
    prompt: '96 px tall',
    slot: 'traveler',
    consent: true,
  };
  await assert.rejects(chars.operate(project.id, 'art', req, signal), /project rule/);
  await chars.operate(project.id, 'art', { ...req, prompt: 'Standing in profile.' }, signal);
  assert.match(calls[2].prompt, /Character height — 64 px/);
  jobs.dispose();
});
