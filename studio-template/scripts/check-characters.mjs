// All projects and working copies in this test are disposable. Aseprite is
// real, its GUI launch is replaced by a scripted edit, and the AI is offline.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { unzipSync } from 'fflate';
import { fixture } from './studio-browser.mjs';
import { aseprite, executable, extension } from '../projects/aseprite.mjs';
import { externalScene } from '../projects/hotaru.mjs';
import { digest, pngInfo } from '../projects/files.mjs';

const original = externalScene();
const pkg = unzipSync(extension());
assert.deepEqual(Object.keys(pkg).sort(), ['package.json', 'studio.lua']);
assert.equal(JSON.parse(Buffer.from(pkg['package.json'])).contributes.scripts[0].path, './studio.lua');
assert.deepEqual(readFileSync('aseprite/Studio-Characters.aseprite-extension'), extension());
const exe = executable();
assert.ok(exe, 'Set STUDIO_ASEPRITE to your installed copy of Aseprite.');
const invoked = [];
let artwork;
const spriteTool = {
  ...aseprite,
  async open(path) {
    invoked.push(path);
    assert.match(path, /edit\.aseprite$/);
    const dir = dirname(path);
    writeFileSync(join(dir, 'extension.lua'), pkg['studio.lua']);
    writeFileSync(
      join(dir, 'exercise.lua'),
      `
      local dir=app.params.test
      dofile(app.fs.joinPath(dir,'extension.lua'))
      local commands={}
      init({newCommand=function(_,c) commands[c.id]=c end})
      local s=app.open(app.fs.joinPath(dir,'edit.aseprite'))
      assert(commands.HotaruStudioPublish.onenabled())
      assert(s.width==64 and s.height==64 and #s.layers==6 and #s.tags==16 and #s.frames==128)
      local layer=s:newLayer()
      layer.name='Golden pin'
      for index=1,8 do
        local art=Image(6,6,ColorMode.RGB)
        art:clear(app.pixelColor.rgba(255,198,33,255))
        s:newCel(layer,index,art,Point(22,14))
      end
      s.frames[1].duration=.282
      assert(commands.HotaruStudioPublish.onclick(),'Native publish command failed')
      s.tags[1].name='invalid'
      assert(not commands.HotaruStudioPublish.onclick(),'Wrong tags must not overwrite saved work')
      s:saveAs(app.fs.joinPath(dir,'invalid.aseprite'))
      local poses=Image(192,64,ColorMode.RGB)
      for n,f in ipairs({1,9,25}) do poses:drawSprite(s,f,Point((n-1)*64,0)) end
      poses:saveAs(app.fs.joinPath(dir,'three.png'))
      local turn=Sprite(192,64,ColorMode.RGB)
      turn:newCel(turn.layers[1],1,poses)
      assert(commands.HotaruStudioGeneratetraveler.onclick())
      assert(#app.activeSprite.frames==128)
      local one=Sprite(64,64,ColorMode.RGB)
      one:newCel(one.layers[1],1,Image(poses,Rectangle(64,0,64,64)))
      assert(commands.HotaruStudioGeneratekeeper.onclick())
      assert(#app.activeSprite.frames==8)
      print('COMMANDS_PASSED')
    `,
    );
    const { stdout } = await promisify(execFile)(
      exe,
      ['--noinapp', '--batch', '--script-param', 'test=' + dir, '--script', join(dir, 'exercise.lua')],
      { cwd: dir, windowsHide: true, timeout: 35000 },
    );
    assert.match(stdout, /COMMANDS_PASSED/);
    await assert.rejects(
      aseprite.convert({
        slot: 'traveler',
        document: readFileSync(join(dir, 'invalid.aseprite')),
        signal: new AbortController().signal,
      }),
      /標籤/,
    );
    artwork = readFileSync(join(dir, 'three.png'));
  },
};
let calls = 0;
const agent = {
  id: 'codex',
  available: () => true,
  async artwork({ slot, images }) {
    assert.equal(slot, 'traveler');
    assert.equal(images.length, 1);
    calls++;
    return artwork;
  },
  async run() {
    throw Error('No chat during this check');
  },
};

await fixture(
  async ({ root, page, button, click, shot }) => {
    page.setDefaultTimeout(26000);
    const nav = () =>
      page
        .locator('header.studio-top nav')
        .getByRole('button', { name: /^Assets/ })
        .click();
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof summary').waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const project = join(root, 'projects', id);
    const state = () => JSON.parse(readFileSync(join(project, 'project.json'), 'utf8'));
    const get = (n = 0) => state().plan.sprites.characters[n];
    const latest = () => state().plan.reviews[0].versions.at(-1);
    const proof = () => JSON.parse(readFileSync(join(project, 'evidence', latest().captureId + '.json')));
    const first = latest();
    await click('Create character');
    await page.getByRole('dialog', { name: 'New character' }).waitFor();
    await page
      .locator('.sc-connector')
      .filter({ hasText: /Aseprite \d/ })
      .waitFor();
    await shot('character-draft');
    await click('Generate animation');
    await button('Try in game').waitFor();
    await click('Pause animation');
    const firstVersion = get().versions[0];
    assert.equal(firstVersion.times.length, 128);
    assert.equal(firstVersion.layers.length, 6);
    assert.equal(firstVersion.atlas, original.actors.traveler);
    assert.equal(calls, 0);
    await click('Idle');
    await click('Frame 1');
    await page.locator('.sc-stage .sc-frame').waitFor();
    await shot('character-library');
    await page.locator('.sc-connector').click();
    const pluginFile = page.waitForEvent('download');
    await click('Download Aseprite extension');
    assert.deepEqual(readFileSync(await (await pluginFile).path()), extension());
    await click('Close');
    await click('Lantern');
    await click('Walk');
    await page.getByLabel('Direction').selectOption('2');
    await click('Frame 4');
    assert.equal(await page.locator('.sc-stage').getAttribute('data-current'), '115');
    await shot('character-lantern');
    await click('Edit in Aseprite');
    await page.getByText(/Save in Aseprite with Ctrl/).waitFor();
    await page.getByText(/Plugin edits in/).waitFor();
    assert.equal(invoked.length, 1);
    assert.equal(get().versions.length, 1);
    await click('Sync changes');
    await page.getByText(/Changes synced/).waitFor();
    assert.equal(get().versions.length, 2);
    const edited = get().versions[1];
    assert.equal(edited.origin, 'aseprite');
    assert.equal(edited.native, digest(readFileSync(invoked[0])), 'Keep the exact edited source');
    assert.equal(edited.times[0], 282);
    assert.ok(edited.layers.includes('Golden pin'));
    assert.notEqual(edited.atlas, firstVersion.atlas);
    assert.equal(get().versions[0].native, firstVersion.native);
    await click('Try in game');
    await page.locator('img.sc-shot').waitFor();
    assert.equal(latest().id, first.id);
    assert.equal(state().plan.sprites.equipped.traveler, null);
    await click('Apply and capture');
    await page.locator('.rv-proof').waitFor();
    assert.equal(state().plan.sprites.equipped.traveler, edited.id);
    assert.equal(proof().actors.traveler, edited.atlas);
    assert.notEqual(latest().blob, first.blob);
    assert.equal(original.build, externalScene().build);
    await nav();
    await click('Restore default character');
    await click('Restore and capture');
    await page.locator('.rv-proof').waitFor();
    assert.equal(state().plan.sprites.equipped.traveler, null);
    assert.equal(proof().actors.traveler, firstVersion.atlas);
    await nav();
    // A second save in the same editor still belongs to the original working copy.
    const editDir = dirname(invoked[0]);
    const saveAgain = join(editDir, 'save-again.lua');
    writeFileSync(
      saveAgain,
      `
   local s=app.open(app.fs.joinPath(app.params.test,'edit.aseprite'))
   s.frames[2].duration=.309
   s:saveAs(s.filename)
 `,
    );
    await promisify(execFile)(
      exe,
      ['--noinapp', '--batch', '--script-param', 'test=' + editDir, '--script', saveAgain],
      { cwd: editDir, windowsHide: true, timeout: 35000 },
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByText(/Edits detected in v1/).waitFor();
    await click('Sync changes');
    await page.getByText(/Changes synced/).waitFor();
    assert.equal(get().versions.length, 3);
    assert.equal(get().versions[2].times[1], 309);
    assert.equal(get().versions[2].native, digest(readFileSync(invoked[0])));
    assert.equal(get().versions[1].native, edited.native);
    assert.equal(get().versions[0].native, firstVersion.native);
    await page.locator('.sc-ready').waitFor({ state: 'detached' });
    await page.getByLabel('Character version').selectOption(firstVersion.id);
    await click('New version');
    await click('Scarf #027974');
    await click('Generate animation');
    await page.getByText(/Version saved/).waitFor();
    assert.equal(get().versions.length, 4);
    assert.notEqual(get().versions[3].atlas, firstVersion.atlas);
    await page.getByLabel('Character version').selectOption(edited.id);
    await click('Export');
    const pack = page.waitForEvent('download');
    await click('Download character pack');
    const files = unzipSync(readFileSync(await (await pack).path()));
    assert.equal(digest(files['sprites/traveler.png']), edited.atlas);
    assert.equal(digest(files['design/traveler.aseprite']), edited.native);
    assert.equal(JSON.parse(Buffer.from(files['sprites/traveler.json'])).meta.frameTags.length, 16);
    await click('Close');
    await click('燈婆婆');
    await shot('character-keeper-draft');
    await click('Generate animation');
    await page.getByText(/Version saved/).waitFor();
    assert.equal(get(1).versions[0].atlas, original.actors.keeper);
    assert.equal(await page.locator('.sc-start').count(), 0);
    await click('Pause animation');
    await click('Frame 1');
    await shot('character-keeper');
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Toggle light or dark mode');
    await shot('character-small');
    const crop = await page
      .locator('.sc-concept.closeup')
      .evaluate((el) => ({ height: el.clientHeight, square: el.firstElementChild.clientWidth }));
    assert.ok(crop.square <= crop.height + 1);
    assert.ok(await page.locator('.sc-workspace').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.setViewportSize({ width: 1440, height: 900 });
    await click('New character');
    await click('AI artwork');
    await page.getByLabel('Character description').fill('Test fixture');
    assert.equal(calls, 0);
    await click('Generate with Codex');
    await button('Generate animation').waitFor();
    assert.equal(calls, 1);
    const artFile = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download artwork' }).click();
    assert.deepEqual(readFileSync(await (await artFile).path()), artwork);
    await click('Generate animation');
    await page.getByText(/Version saved/).waitFor();
    assert.equal(get(2).versions[0].origin, 'codex');
    await click('New character');
    await page.getByLabel('Animation type').selectOption('keeper');
    await page.getByLabel('Character name').fill('描圖測試');
    await click('Trace concept');
    const trace = page.getByLabel('Character outline editor');
    await trace.waitFor();
    const worldPoint = async (x, y) =>
      trace.evaluate(
        (el, [x, y]) => {
          const pt = new DOMPoint(x, y).matrixTransform(el.getScreenCTM());
          return { x: pt.x, y: pt.y };
        },
        [x, y],
      );
    const pointer = async (x, y) => {
      const xy = await worldPoint(x, y);
      await page.mouse.move(xy.x, xy.y);
    };
    await pointer(255, 370);
    await page.mouse.down();
    await pointer(374, 525);
    await page.mouse.up();
    await page.getByText(/Click or trace/).waitFor();
    for (const [x, y] of [
      [291, 386],
      [326, 386],
      [342, 410],
      [337, 437],
      [350, 455],
      [336, 504],
      [298, 504],
      [286, 464],
      [300, 438],
      [281, 421],
    ]) {
      await pointer(x, y);
      await page.mouse.down();
      await page.mouse.up();
    }
    await shot('character-trace');
    await click('Use artwork');
    await click('Generate animation');
    await page.getByText(/Version saved/).waitFor();
    assert.equal(get(3).versions[0].origin, 'local');
    assert.equal(get(3).versions[0].times.length, 8);
    assert.equal(get(3).versions[0].reference, state().plan.reviews[0].versions[0].blob);
    assert.equal(calls, 1);
    const dl = page.waitForEvent('download');
    await click('Export backup');
    const backup = readFileSync(await (await dl).path());
    const saved = JSON.parse(backup);
    assert.ok(Object.keys(saved.sources).length >= 5);
    assert.equal(digest(Buffer.from(saved.sources[edited.native], 'base64')), edited.native);
    await click('My projects');
    await page
      .getByLabel('Import backup file')
      .setInputFiles({ name: 'actors.json', mimeType: 'application/json', buffer: backup });
    await page.waitForURL((u) => u.searchParams.get('project') !== id && u.searchParams.has('project'));
    await nav();
    await button('Edit in Aseprite').waitFor();
    await page.getByLabel('Character version').selectOption(edited.id);
    await click('Export');
    const layerFile = page.waitForEvent('download');
    await click('.aseprite source');
    assert.equal(digest(readFileSync(await (await layerFile).path())), edited.native);
    assert.deepEqual(pngInfo(Buffer.from(saved.images[edited.atlas], 'base64')), {
      width: 512,
      height: 1024,
    });
    console.log(
      'Verified actual Aseprite generation, both packaged commands and publish callback, native edit, sync, scene preview/apply/restore, local tracing, mock cloud and layered backup.',
    );
  },
  { agent, spriteTool },
);
