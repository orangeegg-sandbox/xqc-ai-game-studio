import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fixture, pickChatAgent, pickMode } from './studio-browser.mjs';
import { builtInModels } from '../projects/chat-models.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';

// Keep all generated code outside both the design project and Studio.
const sandbox = mkdtempSync(join(tmpdir(), 'studio-parallel-'));
const game = join(sandbox, 'Lantern Dash');
mkdirSync(game);
const build = 'Build a prototype first. I will add the character art later.';
const research = 'Compare keyboard controls for the lantern race.';
const art = 'Add a lantern asset brief for the night market.';
const change = 'Make the lantern worth 3 points.';
const auto = 'Make the lantern worth 5 points.';
const gates = new Map([build, research, art].map((prompt) => [prompt, Promise.withResolvers()]));
const calls = [],
  cancelled = [];
const source = {
  'index.html':
    '<!doctype html>\n<meta charset="utf-8">\n<title>Lantern Dash</title>\n<link rel="stylesheet" href="style.css">\n<h1>Lantern Dash</h1>\n<button>Catch a lantern</button>\n<output>0</output>\n<script src="game.js"></script>',
  'game.js':
    'let points = 0;\nconst value = 1;\ndocument.querySelector("button").onclick = () => {\n  points += value;\n  document.querySelector("output").textContent = String(points);\n};\n',
  'style.css':
    'body { background: #181914; color: #ffe8ae; text-align: center; font: 18px system-ui; }\nbutton { padding: 10px; }\noutput { margin-left: 1em; }',
};
function agent(id) {
  return {
    id,
    available: () => true,
    check: async () => ({ version: 'offline', images: true }),
    models: () => builtInModels[id],
    discover: async () => builtInModels[id],
    async run(input, { signal, emit, nativeClaude }) {
      const p = input.prompt;
      calls.push({ id, input, native: !!nativeClaude });
      const wait = gates.get(p);
      if (wait) {
        emit(
          'turn',
          p === build
            ? 'Preparing the playable scene'
            : p === art
              ? 'Checking the art direction'
              : 'Reviewing control options',
        );
        await Promise.race([
          wait.promise,
          new Promise((_, reject) =>
            signal.addEventListener(
              'abort',
              () => {
                cancelled.push(p);
                reject(signal.reason);
              },
              { once: true },
            ),
          ),
        ]);
      }
      const code = input.context.implementation;
      if (code) {
        const edits =
          p === build
            ? code.files.map((f) => ({ file: f.file, find: '', replace: source[f.path] }))
            : [
                {
                  file: code.files.find((f) => f.path === 'game.js').file,
                  find: 'const value = ' + (p === change ? '1' : p.startsWith('Propose') ? '5' : '3') + ';',
                  replace:
                    'const value = ' + (p === change ? '3' : p.startsWith('Propose') ? '7' : '5') + ';',
                },
              ];
        return {
          summary:
            p === build
              ? 'A small **Lantern Dash** scene with a playable score counter.'
              : 'Updated the lantern score.',
          checks: ['Catch a lantern and watch the score.'],
          edits,
        };
      }
      if (p === art)
        return {
          decision: 'project',
          reply: '**Night market** · paper lantern.',
          checks: [],
          operations: [
            { tool: 'asset', kind: 'image', title: 'Paper lantern', brief: 'Warm amber light.', scene: null },
          ],
        };
      return {
        decision: 'answer',
        reply: 'Try the arrow keys.',
        checks: [],
        ...(input.context.project ? { operations: null } : { nextX: null }),
      };
    },
  };
}
try {
  await fixture(
    async ({ root, page, button, click, url, shot, context }) => {
      page.setDefaultTimeout(10500);
      const store = createStore(root);
      const plan = emptyPlan('Lantern Dash');
      const section = {
        id: randomUUID(),
        title: 'First playable scene',
        text: 'Tap a lantern to collect points in the night market.',
      };
      plan.sections = [section];
      const item = store.make(plan);
      const chat = page.locator('.sf-chat'),
        sidebar = page.locator('.ch-rail');
      const draft = chat.getByLabel('Chat message', { exact: true });
      const mode = button('Approval mode', chat);
      const modal = page.locator('dialog[open]').last();
      const status = (s) => chat.locator('.chat-turn[data-status="' + s + '"]').last();
      const footer = chat.locator('.ct-send');
      const send = async (text) => {
        await draft.fill(text);
        await footer.click();
      };
      const close = () => click('Close', modal);
      const scope = () => click('Change game files', chat);
      const checkFits = async () => {
        const bad = await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              '.ct-game-badge,.ct-heading,.ct-game-result,.ct-running-count,.ct-running-list:popover-open,.ct-send,.ct-chat,.ch-rail,.ct-game-scope,.sf-dialog[open],.sf-dialog-body,.gc-bar',
            ),
          ].flatMap((el) => {
            const r = el.getBoundingClientRect();
            if (!r.width) return [];
            return el.scrollWidth > el.clientWidth + 2 ||
              r.right > innerWidth + 1 ||
              r.left < -1 ||
              (el.matches('.ct-send,dialog,.ct-running-list') && (r.top < 0 || r.bottom > innerHeight + 1))
              ? [el.className + ' ' + el.scrollWidth + '/' + el.clientWidth]
              : [];
          }),
        );
        assert.deepEqual(bad, []);
      };
      const start = url + '?project=' + item.id + '&tab=bible&view=bible&section=' + section.id + '&notour=1';
      await page.goto(start);
      await click('Studio chat', page.locator('header.studio-top'));
      await click('Maximize chat', chat);
      await draft.waitFor();
      await send(build);
      await modal.getByLabel('Game folder', { exact: true }).fill(game);
      await click('Connect game', modal);
      const newFiles = modal.locator('textarea');
      await newFiles.waitFor();
      assert.equal(await newFiles.inputValue(), 'index.html\ngame.js\nstyle.css');
      await click('Review files', modal);
      await button('Enable reviewed edits', modal).waitFor();
      await checkFits();
      assert.deepEqual(readdirSync(game), []);
      assert.equal(calls.length, 0);
      await click('Enable reviewed edits', modal);
      await chat.locator('.ct-game-badge').waitFor();
      assert.equal(await draft.innerText(), build);
      assert.equal(calls.length, 0);
      await click('Send plan', chat);
      await button('Stop', chat).waitFor();
      await click('Running chats', chat);
      await click('New parallel chat', chat);
      await chat.locator('.ct-game-badge').waitFor({ state: 'detached' });
      await pickChatAgent(page, 'claude');
      await pickMode(page, 'Ask');
      await send(research);
      await button('Stop', chat).waitFor();
      await click('New chat', sidebar);
      await pickChatAgent(page, 'codex');
      await pickMode(page, 'Auto');
      await click('Project access', chat);
      await click('Edit project', chat);
      await send(art);
      await button('Stop', chat).waitFor();
      await click('Running chats', chat);
      const list = chat.locator('.ct-running-list:popover-open');
      await list.getByRole('button', { name: 'Stop · ' + research, exact: true }).waitFor();
      assert.equal(await list.locator('.ct-running-open[aria-current]').count(), 3);
      await sidebar.locator('.ch-thread .ct-spin').nth(2).waitFor();
      assert.equal(await sidebar.locator('.ch-thread .ct-spin').count(), 3);
      await checkFits();
      assert.deepEqual(
        calls.map((c) => c.id),
        ['codex', 'claude', 'codex'],
      );
      assert.ok(!JSON.stringify(calls[0].input).includes(game));
      assert.deepEqual(
        calls[0].input.context.implementation.files.map((f) => f.path),
        Object.keys(source),
      );
      assert.ok(!calls[1].input.context.implementation && !calls[2].input.context.implementation);
      await shot('chat-parallel');
      await click('Stop · ' + research, list);
      await list
        .getByRole('button', { name: 'Stop · ' + research, exact: true })
        .waitFor({ state: 'detached' });
      assert.deepEqual(cancelled, [research]);
      await click('View running chat · ' + build, list);
      await button('Stop', chat).waitFor();
      await chat.locator('.ct-game-badge').waitFor();
      assert.match(await mode.getAttribute('title'), /Plan/);
      assert.equal(await chat.locator('.chat-turn').count(), 1);
      assert.equal(await chat.locator('.chat-log').getByText(art, { exact: true }).count(), 0);
      // Deliver a history page that was read before the last provider event.
      // The newer event must win even when it arrives while switching chats.
      await page.route(
        /\/agent\/history\/[a-f0-9-]{36}$/,
        async (route) => {
          const response = await route.fetch();
          assert.equal((await response.json()).jobs.at(-1).status, 'thinking');
          gates.get(art).resolve();
          await button('Running chats', chat).filter({ hasText: '1' }).waitFor();
          await route.fulfill({ response });
        },
        { times: 1 },
      );
      await click(art, sidebar);
      await status('updated').getByText('Night market', { exact: true }).waitFor();
      assert.equal(store.get(item.id).plan.assets.at(-1).name, 'Paper lantern');
      await button('Running chats', chat).filter({ hasText: '1' }).waitFor();
      assert.equal(await button('Stop', chat).count(), 0);
      await click(research, sidebar);
      await status('cancelled').waitFor();
      assert.match(await mode.getAttribute('title'), /Ask/);
      assert.match(await button('Chat model', chat).getAttribute('title'), /Claude Code/);
      await click(build, sidebar);
      await button('Stop', chat).waitFor();
      assert.match(await button('Chat model', chat).getAttribute('title'), /Codex/);
      gates.get(build).resolve();
      await click('Review game changes', chat);
      await modal.locator('.gc-new').first().waitFor();
      assert.equal(await modal.locator('.gc-file').count(), 3);
      assert.deepEqual(readdirSync(game), []);
      await checkFits();
      // This public illustration never includes the host's temporary path.
      await page.screenshot({
        path: resolve('../.studio/checks/chat-game-review.png'),
        style:
          '.ct-game-folder span {font-size:0} .ct-game-folder span::after {content:"Lantern Dash";font-size:12px}',
      });
      await click('Apply reviewed changes', modal);
      await status('implemented').waitFor();
      await button('Test in game', chat).waitFor();
      for (const [path, text] of Object.entries(source))
        assert.equal(readFileSync(join(game, path), 'utf8'), text);
      await click('Test in game', chat);
      await modal.getByRole('checkbox').check();
      const playerReady = context.waitForEvent('page');
      await click('Play scene', modal);
      const player = await playerReady;
      await player.getByText('Catch a lantern').click();
      assert.equal(await player.locator('output').innerText(), '1');
      assert.notEqual(new URL(player.url()).origin, new URL(url).origin);
      await player.close();
      await click('Stop preview', modal);
      await close();

      await pickMode(page, 'Ask');
      await send(change);
      await click('Review game changes', chat);
      await modal.locator('.gc-new').filter({ hasText: 'value = 3' }).waitFor();
      const script = () => readFileSync(join(game, 'game.js'), 'utf8');
      assert.match(script(), /value = 1/);
      await click('Apply reviewed changes', modal);
      await modal.waitFor({ state: 'detached' });
      assert.match(script(), /value = 3/);
      await pickMode(page, 'Auto');
      await button('Review files', modal).waitFor();
      await click('Cancel', modal);
      assert.match(await mode.getAttribute('title'), /Ask/);
      await pickMode(page, 'Auto');
      await click('Review files', modal);
      await click('Allow Auto for these files', modal);
      await modal.waitFor({ state: 'detached' });
      assert.match(await mode.getAttribute('title'), /Auto/);
      await page.setViewportSize({ width: 1024, height: 640 });
      await click('Restore chat to side', chat);
      await checkFits();
      await send(auto);
      const autoTurn = chat.locator('.chat-turn').filter({ hasText: auto });
      await button('Restore original files', autoTurn).waitFor();
      assert.match(script(), /value = 5/);
      assert.equal(await chat.locator('.chat-turn[data-status=implemented]').count(), 3);
      await checkFits();
      await click('Restore original files', autoTurn);
      await button('Confirm restore', modal).waitFor();
      await checkFits();
      await click('Confirm restore', modal);
      await status('restored').waitFor();
      assert.match(script(), /value = 3/);
      assert.equal(await chat.locator('.ct-game-badge').count(), 0);
      await click('Project access', chat);
      await click('Edit game files', chat);
      await button('Review files', modal).waitFor();
      await modal.getByRole('checkbox', { name: 'game.js', exact: true }).check();
      await click('Review files', modal);
      await click('Allow Auto for these files', modal);
      await scope();
      await click('Cancel', modal);
      await pickChatAgent(page, 'claude');
      await chat.locator('.ct-game-badge').waitFor({ state: 'detached' });
      await pickChatAgent(page, 'codex');
      assert.equal(await chat.locator('.ct-game-badge').count(), 0);
      // Repeat the reported flow in charcoal mode, using the second Chat window.
      await click('Toggle light or dark mode', page.locator('header.studio-top'));
      await pickChatAgent(page, 'claude');
      await click('Project access', chat);
      await click('Edit project', chat);
      const prototype =
        'I think you can build a prototype first, the model and reference image will come later.';
      await draft.fill(prototype);
      await click('Maximize chat', chat);
      const opening = page.waitForEvent('popup');
      await click('Open Chat in a separate window', chat);
      const detached = await opening;
      await detached.setViewportSize({ width: 820, height: 720 });
      const otherChat = detached.locator('.sf-chat'),
        dialog = detached.locator('dialog[open]');
      await click('Run Auto', otherChat);
      await button('Send as design request', dialog).waitFor();
      assert.equal(calls.length, 5);
      await dialog.getByRole('checkbox', { name: 'game.js', exact: true }).check();
      await click('Review files', dialog);
      await button('Allow Auto for these files', dialog).waitFor();
      assert.equal(await dialog.locator('.gc-file').count(), 1);
      assert.equal(await dialog.locator('.gc-file pre').textContent(), script());
      await detached.waitForFunction(
        () => [...document.fonts].some((f) => f.family === 'Inter Variable' && f.status === 'loaded'),
        undefined,
        { timeout: 12000 },
      );
      const area = await dialog.boundingBox();
      assert.ok(area.x >= 0 && area.y >= 0 && area.x + area.width <= 820 && area.y + area.height <= 720);
      await detached.screenshot({
        path: resolve('../.studio/checks/chat-game-scope.png'),
        style:
          '.ct-game-folder span {font-size:0} .ct-game-folder span::after {content:"Lantern Dash";font-size:12px}',
      });
      await click('Allow Auto for these files', dialog);
      await otherChat.locator('.ct-game-badge').waitFor();
      assert.equal(calls.length, 5);
      await click('Run Auto', otherChat);
      await otherChat.locator('.chat-turn[data-status=implemented]').filter({ hasText: prototype }).waitFor();
      assert.match(script(), /value = 5/);
      assert.equal(calls.at(-1).id, 'claude');
      assert.equal(calls.at(-1).native, false);
      assert.deepEqual(
        calls.at(-1).input.context.implementation.files.map((f) => f.path),
        ['game.js'],
      );
      await detached.close();
      await chat.locator('.ct-game-badge').waitFor();
      await shot('chat-game-auto');
      await pickMode(page, 'Plan');
      await send('Propose another scoring change.');
      await click('Cancel plan', chat);
      await status('declined').waitFor();
      await draft.fill('Unsent question');
      assert.equal(await footer.isEnabled(), true);
      assert.match(script(), /value = 5/);
      await draft.fill('');
      await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
      await page.reload();
      if (!(await chat.isVisible())) await page.locator('#studio-chat-toggle').click();
      await chat.locator('.chat-turn[data-status=restored]').waitFor();
      assert.equal(await chat.locator('.ct-game-badge').count(), 0);
      await chat.locator('button.ct-access').click();
      await click('編輯遊戲檔案', chat);
      await modal.locator('#chat-game-folder').waitFor();
      await checkFits();
      await shot('chat-game-zh');
      assert.equal(calls.length, 7);
      assert.ok(existsSync(join(game, 'index.html')));
      console.log(
        'Three active chats, independent stop, asset change during coding, delayed history page, Plan + Ask review, trusted play, Auto escalation, restore, detached Claude, cancel and reload passed.',
      );
    },
    { agent: agent('codex'), agents: { claude: agent('claude') } },
    { development: process.argv.includes('--dev'), detached: true },
  );
} finally {
  for (const wait of gates.values()) wait.resolve();
  rmSync(sandbox, { recursive: true, force: true });
}
