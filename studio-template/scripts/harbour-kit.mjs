import { randomUUID as id } from 'node:crypto';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createObject, placeReference } from '../projects/objects.mjs';
import { digest } from '../projects/files.mjs';
import { emptyScreen, makeLayer } from '../projects/screen-layout.mjs';
import { newClip, newTrack, newEvent } from '../projects/creative.mjs';
import { creativePack } from '../projects/creative-pack.mjs';
import { makePixels } from '../projects/pixel-assets.mjs';
import { writeBibleImage } from '../projects/markdown-images.mjs';
import { lanternSheet, wave } from './creative-fixture.mjs';

// An optional walkthrough built through the same project, candidate and
// export code as the editor. No personal path or account is needed.
export function harbourKit() {
  const root = mkdtempSync(join(tmpdir(), 'studio-sample-'));
  try {
    const store = createStore(root);
    const plan = emptyPlan('Lantern Harbour');
    Object.assign(plan, {
      pitch: 'A last ferry leaves a rain-soaked pier. The lantern signals when it is safe to board.',
      audience: 'Players who enjoy a short, quiet exploration game.',
      core: 'Look for the signal. Ring the boarding bell. Confirm the departure.',
      question: 'Can players tell when boarding starts with the sound muted?',
      platform: 'Desktop · keyboard and pointer',
      scope: 'One pier, one departure, one clear signal.',
    });
    const fromFile = (path) => readFileSync(new URL(path, import.meta.url));
    const photo = fromFile('../../examples/lantern-harbour/lantern.png');
    const before = fromFile('../../examples/lantern-harbour/before.png');
    const pier = fromFile('../public/harbour-target.png');
    const sheet = lanternSheet(),
      bell = wave(),
      wood = wave('step');
    const prop = makePixels(photo, { action: 'relief', side: 96, depth: 12, colors: [] });
    const media = (...list) => new Map(list.map((bytes) => [digest(bytes), bytes]));
    const lantern = 'Original lantern generated with OpenAI Codex, converted locally in Studio.';
    function asset(name, kind, bytes, credit, reference) {
      const v = {
        id: id(),
        created: Date.UTC(2026, 11, 27),
        source: 'local',
        format: kind === 'model' ? 'glb' : kind === 'audio' ? 'wav' : 'png',
        blob: digest(bytes),
        name,
        credit,
        prompt: '',
        reference,
      };
      return {
        id: id(),
        kind,
        name,
        brief: name,
        sections: [],
        scenes: [],
        versions: [v],
        selected: v.id,
        reference,
      };
    }
    const [icon, model, sprite, chime, knock] = (plan.assets = [
      asset('Gate lantern', 'image', photo, lantern),
      asset('Brass lantern relief', 'model', prop, lantern, digest(photo)),
      asset('Boarding signal · strip', 'sprite', sheet, 'Original eight-frame pixel animation from Studio.'),
      asset('Bell', 'audio', bell, 'Studio Sounds Lab'),
      asset('Wood knock', 'audio', wood, 'Studio Sounds Lab'),
    ]);
    const doc = (title, slug, parentId = 'overview') => ({ id: id(), title, slug, parentId });
    const boarding = doc('Boarding', 'boarding'),
      art = doc('Night palette', 'night-palette', boarding.id);
    plan.documents = [boarding, art];
    const section = (title, text, document) => {
      const s = { id: id(), title, text, document };
      plan.sections.push(s);
      return s;
    };
    const goal = section(
      'A signal at the gate',
      '**Playtest goal**\n\nAt the last pier, one clear cue should tell the player that boarding is open.\n\n1. Look at the gate.\n2. Listen for the bell and watch the button pulse.\n3. Try the same action with the sound off.\n\n' +
        writeBibleImage({ name: 'The last ferry', blob: digest(pier) }),
    );
    const cue = createObject(plan, {
      kind: 'mechanic',
      title: 'Boarding bell',
      body: 'Ring once on frame 3. The button pulses even when the speaker is muted.',
      properties: [{ name: 'Trigger', value: '200 ms' }],
    });
    cue.document = boarding.id;
    const change = section(
      'Pier 3 caption',
      'For the Godot preview, change the **Mode** label from “Local preview” to “Pier 3”. Keep its position and colour.\n\nFor the browser preview, change the label on the **play** button in index.html from “Play” to “Ring bell”. Keep the existing ID, keyboard behaviour and timing.\n\n**Before the change · Godot**\n\n' +
        writeBibleImage({ name: 'Original Godot caption', blob: digest(before) }),
      boarding.id,
    );
    const direction = section(
      'Warm signals, cool water',
      'Use amber #ffb54a for actions, jade #08684c for the handle and navy #102339 for shadows. Preserve the open gap under the handle.\n\n' +
        writeBibleImage({ name: 'Gate lantern', blob: digest(photo) }),
      art.id,
    );
    plan.artDirection = direction.id;
    const retired = section(
      'Retired experiment',
      'An early idea required three different tickets. Keep one action for the playtest.',
      boarding.id,
    );
    plan.humanOnly = [retired.id];
    const core = { id: id(), name: 'Core', color: '#cc464a' };
    plan.tags = [core];
    plan.tagged = { [goal.id]: [core.id], [cue.id]: [core.id] };
    const screen = (title) => {
      const s = createObject(plan, {
        kind: 'interface',
        title,
        body: 'Keep the action inside the lower-right safe area.',
      });
      s.document = boarding.id;
      return s;
    };
    const gate = screen('Departure gate'),
      result = screen('Pass accepted');
    let button;
    for (const s of [gate, result]) {
      const start = s === gate,
        layout = (s.layout = { ...emptyScreen(), insets: { top: 3, right: 4, bottom: 4, left: 4 } });
      const panel = {
        ...makeLayer(layout, 'panel', 'Boarding pass'),
        x: 873,
        y: 452,
        width: 348,
        height: 210,
        horizontal: 'end',
        vertical: 'end',
        safe: true,
        component: start,
        fill: '#102339',
        opacity: 96,
        radius: 19,
      };
      const layer = (kind, text, x, y, width, height) => ({
        ...makeLayer(layout, kind, text, digest(photo)),
        x,
        y,
        width,
        height,
        parent: panel.id,
      });
      const action = {
        ...layer('button', start ? 'Board ferry' : 'Back to gate', 895, 579, 304, 62),
        fill: start ? '#ffc471' : '#93e6cb',
        color: '#102339',
        fontSize: 25,
        bold: true,
        autoFit: true,
        target: start ? result.id : gate.id,
      };
      if (start) button = action;
      layout.layers = [
        makeLayer(layout, 'image', 'Harbour', digest(pier), true),
        panel,
        layer('image', 'Lantern', 889, 472, 80, 85),
        {
          ...layer('text', start ? 'PIER 03' : 'TICKET VALID', 980, 473, 214, 28),
          color: '#97d7c2',
          fontSize: 16,
          align: 'left',
          autoFit: true,
        },
        {
          ...layer('text', start ? 'Last ferry' : 'Welcome aboard', 980, 503, 216, 48),
          color: '#fff4d2',
          fontSize: 28,
          align: 'left',
          autoFit: true,
        },
        action,
      ];
    }
    const clip = {
      ...newClip('Lantern rises', sprite.selected, 8, 1),
      times: [100, 100, 120, 120, 120, 100, 100, 140],
      loop: false,
    };
    const event = {
      ...newEvent('Boarding bell', clip.id),
      frame: 2,
      screen: gate.id,
      layer: button.id,
      tracks: [
        { ...newTrack(chime.selected), gain: 74 },
        { ...newTrack(knock.selected), gain: 40, delay: 100 },
      ],
    };
    plan.creative = { clips: [clip], events: [event] };
    icon.sections = [direction.id];
    model.sections = [direction.id];
    sprite.sections = [cue.id];
    chime.sections = [cue.id];
    knock.sections = [cue.id];
    const board = plan.boards[0];
    board.title = 'Boarding loop';
    board.kind = 'flowchart';
    const pins = [goal, cue, gate].map((s, i) =>
      placeReference(plan, board, s.id, id(), { x: i * 360, y: 30 }),
    );
    board.edges = pins
      .slice(1)
      .map((p, i) => ({ id: id(), from: pins[i].id, to: p.id, label: i ? 'Pulse' : 'Read', tone: 'human' }));
    const look = {
      id: id(),
      parent: board.id,
      title: 'Lantern studies',
      kind: 'moodboard',
      cards: [],
      edges: [],
    };
    plan.boards.push(look);
    [direction, icon, model].forEach((s, i) => placeReference(plan, look, s.id, id(), { x: i * 375, y: 0 }));
    plan.tasks = [
      {
        id: id(),
        title: 'Confirm the pier caption',
        note: 'Compare both viewport sizes before and after the label change.',
        criteria: 'Mode reads Pier 3. The rest of the scene has not moved.',
        status: 'queued',
        target: { kind: 'section', id: change.id },
      },
    ];
    const item = store.make(plan, media(photo, pier, sheet, before), new Map(), media(bell, wood), media(prop));
    const backup = store.backup(item.id, item.plan);
    const imported = store.copy(backup);
    const game = creativePack(store, imported.id, {
      id: event.id,
      revision: imported.revision,
      format: 'zip',
      kind: 'cue',
    });
    const files = {
      'Lantern Harbour.studio.json': Buffer.from(JSON.stringify(backup)),
      'START HERE.md': fromFile('../../examples/lantern-harbour/README.md'),
      LICENSE: fromFile('../../LICENSE'),
    };
    for (const [path, bytes] of Object.entries(unzipSync(game.bytes))) files['Game/' + path] = bytes;
    return Buffer.from(zipSync(files, { level: 6 }));
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
