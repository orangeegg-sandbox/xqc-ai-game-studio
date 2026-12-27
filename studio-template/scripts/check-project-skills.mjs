import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fixture, pickMode, setChatScope, pickChatAgent } from './studio-browser.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';

const markdown = [
  '---',
  'name: pixel-rig',
  'description: Rig a pixel character for a 3D scene.',
  '---',
  '',
  '# Rig a pixel character',
  '',
  '1. Split the arms, legs and torso into separate layers.',
  '2. Pin each pivot to a whole pixel at the joint.',
  '3. Rotate the rig and check the silhouette at game size.',
].join('\n');
const calls = [];
const reads = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'fixture', images: true }),
  async artwork() {
    throw Error('Previewing a rule must not request generation');
  },
  async run(input) {
    calls.push(input);
    const guidance = input.context.guidance;
    const sprite = input.prompt === 'Create a sprite for the bridge keeper.';
    const reply = !guidance
      ? 'No guidance included.'
      : guidance.rules[0]?.exception
        ? 'Use 96 px for this one hero.'
        : guidance.skills.length
          ? 'Use $pixel-rig for this pose. Match the **64 px** rule.'
          : 'Use the saved 64 px height.';
    return {
      reply,
      checks: [],
      decision: sprite ? 'project' : 'answer',
      ...(input.context.project
        ? {
            operations: sprite
              ? [
                  {
                    tool: 'asset',
                    title: 'Bridge hero',
                    kind: 'sprite',
                    brief: 'Draw a 96px hero.',
                    scene: null,
                  },
                ]
              : null,
          }
        : { nextX: null }),
    };
  },
};
const skillFetch = async (url) => {
  reads.push(url);
  return new Response(markdown);
};

await fixture(
  async ({ root, url, page, click, button, shot, save }) => {
    page.setDefaultTimeout(9500);
    const store = createStore(root);
    const design = emptyPlan('Firefly Village');
    design.assets = [
      {
        id: randomUUID(),
        name: 'Traveller',
        kind: 'sprite',
        brief: 'Hero',
        generationPrompt: 'Paint a 96px hero.',
        scenes: [],
        sections: [],
        versions: [],
        selected: null,
      },
    ];
    const project = store.make(design);
    const other = store.create('Other game');
    const game = store.folder(project.id);
    const header = page.locator('header.studio-top');
    const modal = page.getByRole('dialog').last();
    const chat = page.locator('.sf-chat');
    const draft = chat.getByLabel('Chat message', { exact: true });
    const label = (name) => modal.getByLabel(name, { exact: true });
    const send = async (text) => {
      await draft.fill(text);
      await draft.press('Enter');
    };
    const start = async (p) => {
      await page.goto(url + '?project=' + p.id + '&view=bible&tab=bible&notour=1');
      await header.locator('#studio-chat-toggle').click({ modifiers: ['Shift'] });
      await draft.waitFor();
    };
    const dismiss = async () => {
      await click('Close', modal);
      await modal.waitFor({ state: 'hidden' });
    };
    const expectReply = async (n) => {
      await page.waitForFunction(
        (count) => document.querySelectorAll('.chat-turn[data-status=answered]').length === count,
        n,
      );
    };
    await start(project);
    await pickChatAgent(page, 'local');
    await chat.getByLabel('Chat files', { exact: true }).setInputFiles({
      name: 'SKILL.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(markdown),
    });
    await button('Remove attachment · SKILL.md', chat).waitFor();
    await send('Add this project skill');
    await label('Skill name').waitFor();
    assert.equal(await label('Skill name').inputValue(), 'pixel-rig');
    await label('Trigger phrases (optional)').fill('rig, rigging, 骨架');
    await shot('project-skill-editor');
    await click('Save project skill', modal);
    await button('Preview install', modal).waitFor();
    assert.equal(calls.length, 0);
    assert.equal(reads.length, 0);
    const native = join(game, '.agents', 'skills', 'pixel-rig', 'SKILL.md');
    assert.equal(existsSync(native), false);
    await click('Preview install', modal);
    await modal.locator('pre.kg-file').waitFor();
    assert.match(await modal.locator('pre.kg-file').textContent(), /whole pixel/);
    assert.equal(existsSync(native), false);
    await click('Cancel', modal);
    assert.equal(existsSync(native), false);
    await click('Preview install', modal);
    await click('Install for this project', modal);
    await modal.getByText('Installed in this project only.').waitFor();
    assert.match(readFileSync(native, 'utf8'), /whole pixel/);
    assert.equal(existsSync(join(store.folder(other.id), '.agents')), false);
    await dismiss();
    await send('I decided the character needs to be 64px.');
    await label('Confirmed value').waitFor();
    assert.equal(await label('Confirmed value').inputValue(), '64 px');
    assert.equal(await label('Document title').inputValue(), 'Art direction');
    await label('Reason').fill('Keep every traveller in scale with the village doors.');
    await shot('project-rule-editor');
    await click('Confirm project rule', modal);
    await button('Open in Game Bible', modal).waitFor();
    assert.equal(calls.length, 0);
    assert.match(readFileSync(join(game, '.gamestudio', 'game-bible', 'Art direction.md'), 'utf8'), /64 px/);
    assert.equal(store.get(project.id).plan.intelligence.decisions.length, 1);
    await click('Open in Game Bible', modal);
    await page.getByText('Character height', { exact: true }).first().waitFor();
    await shot('project-rule-bible');
    const ruleFile = join(game, '.gamestudio', 'game-bible', 'Art direction.md');
    const originalRule = readFileSync(ruleFile, 'utf8');
    writeFileSync(ruleFile, originalRule.replace('64 px', '72 px'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await button('Review project rule').waitFor({ timeout: 15000 });
    assert.doesNotMatch(
      readFileSync(join(game, '.gamestudio', 'README.md'), 'utf8'),
      /Confirmed project rules/,
    );
    await click('Review project rule');
    await click('Use the edited Bible text', modal);
    assert.equal(await label('Confirmed value').inputValue(), '72 px');
    await click('Confirm project rule', modal);
    await button('Open in Game Bible', modal).waitFor();
    assert.match(readFileSync(join(game, '.gamestudio', 'README.md'), 'utf8'), /Character height — 72 px/);
    await dismiss();
    await click('Studio chat', header);
    await draft.waitFor();
    await send('/rule Character height = 64 px');
    await label('Confirmed value').waitFor();
    assert.equal(await label('Confirmed value').inputValue(), '64 px');
    await click('Confirm project rule', modal);
    await button('Open in Game Bible', modal).waitFor();
    await dismiss();
    assert.equal(store.get(project.id).plan.intelligence.decisions[0].revisions.length, 3);
    assert.equal(store.get(project.id).plan.sections.length, 1);
    assert.equal(readFileSync(ruleFile, 'utf8'), originalRule);
    await pickChatAgent(page, 'codex');
    await pickMode(page, 'Auto');
    await send('Rig a 96px hero for a 3D scene.');
    await button('Follow rule and send', modal).waitFor();
    assert.equal(calls.length, 0);
    await shot('project-rule-conflict');
    await click('Follow rule and send', modal);
    await expectReply(1);
    assert.equal(calls[0].prompt, 'Rig a 64 px hero for a 3D scene.');
    assert.equal(calls[0].context.guidance.skills[0].name, 'pixel-rig');
    await send('Draw a 96px hero.');
    await click('Send as exception', modal);
    await expectReply(2);
    assert.equal(calls[1].prompt, 'Draw a 96px hero.');
    assert.deepEqual(calls[1].context.guidance.rules[0].exception, ['96px']);
    await send('Draw this character.');
    await expectReply(3);
    assert.equal(calls[2].context.guidance.rules[0].value, '64 px');
    assert.equal(calls[2].context.guidance.rules[0].exception, undefined);
    await send('Create a sprite for the bridge keeper.');
    await button('Approve one-time exception', chat).waitFor();
    assert.equal(store.get(project.id).plan.assets?.length, 1);
    await click('Cancel plan', chat);
    await chat.locator('.chat-turn[data-status=declined]').waitFor();
    await setChatScope(page, 'selection');
    await send('Use $pixel-rig.');
    await expectReply(4);
    assert.equal(calls.at(-1).context.guidance, undefined);
    await setChatScope(page, 'smart');
    await send('/skill https://github.com/example/art/blob/main/pixel-rig/SKILL.md');
    await button('Load from GitHub', modal).waitFor();
    assert.equal(reads.length, 0);
    await click('Load from GitHub', modal);
    await page.waitForFunction(() =>
      document.querySelector('dialog textarea')?.value.includes('whole pixel'),
    );
    assert.equal(reads.length, 1);
    await dismiss();
    await start(project);
    await draft.fill('$pixel-rig');
    await chat.locator('.ct-knowledge').filter({ hasText: 'pixel-rig' }).waitFor();
    await click('Skills & rules', chat);
    await modal.getByText('$pixel-rig', { exact: true }).waitFor();
    await shot('project-skills');
    await click('Human only', modal);
    await click('A native copy is still available to coding agents. Review copies', modal);
    await click('Review removal', modal);
    await click('Remove native copy', modal);
    await modal.getByText('Native copy removed.').waitFor();
    assert.equal(existsSync(native), false);
    await click('Project skills 1', modal);
    await click('Human only', modal);
    await button('Use in Chat', modal).waitFor();
    await save();
    await dismiss();
    await click('Close chat', chat);
    const nav = header.locator('nav');
    await click('Assets', nav);
    await click('Prompt & handoff');
    await label('Provider').selectOption('codex');
    const generate = button('Generate once with Codex', modal);
    await generate.waitFor();
    assert.equal(await generate.isDisabled(), true);
    await click('Allow once', modal);
    assert.equal(await generate.isDisabled(), false);
    await modal.getByText(/Character height — 96px \(this request only\)/).waitFor();
    await modal.getByLabel('Generation prompt').fill('Paint a 120px hero.');
    assert.equal(await generate.isDisabled(), true);
    await click('Follow rule', modal);
    assert.equal(await modal.getByLabel('Generation prompt').inputValue(), 'Paint a 64 px hero.');
    assert.equal(await generate.isDisabled(), false);
    await shot('project-rule-asset');
    await dismiss();
    await nav.getByRole('button', { name: /^Tasks/ }).click();
    await click('New task');
    await label('Task title').fill('Rig the traveller');
    await label('Task notes').fill('1. Split the sprite\n2. Position the pivots\n3. Check the silhouette');
    await click('Use steps as a checklist', modal);
    await click('Create task', modal);
    await page.getByRole('checkbox', { name: 'Split the sprite' }).check();
    await save();
    await page.reload();
    const resume = button('Resume in Chat');
    await page.locator('.tk-card').filter({ hasText: 'Rig the traveller' }).click();
    await resume.waitFor();
    assert.ok(await page.getByRole('checkbox', { name: 'Split the sprite' }).isChecked());
    await shot('project-steps');
    await resume.click();
    await draft.filter({ hasText: 'Continue this implementation plan' }).waitFor();
    const prior = calls.length;
    await draft.press('Enter');
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('.chat-turn[data-status=answered]')).some((n) =>
        n.textContent.includes('Continue this implementation plan'),
      ),
    );
    assert.equal(calls.length, prior + 1);
    assert.equal(calls.at(-1).context.selection.progress.next, 'Position the pivots');
    await click('Close chat', chat);
    await start(other);
    await send('How do I rig a 96px hero?');
    await expectReply(1);
    assert.equal(calls.at(-1).context.guidance, undefined);
    await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
    await page.setViewportSize({ width: 390, height: 715 });
    await page.goto(url + '?project=' + project.id + '&tab=canvas&notour=1');
    await header.locator('#studio-chat-toggle').click({ modifiers: ['Shift'] });
    await click('技能與規則', chat);
    await modal.getByText('$pixel-rig', { exact: true }).waitFor();
    await shot('project-skills-zh');
    assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    console.log(
      'Project skills, native confirmation, rule publishing, Auto override, guided context, read-only sources and isolated projects passed.',
    );
  },
  { agent, skillFetch },
  { development: process.argv.includes('--dev') },
);
