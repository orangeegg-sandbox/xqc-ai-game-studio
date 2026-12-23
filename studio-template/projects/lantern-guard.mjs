import { readFileSync } from 'node:fs';
import { randomUUID as uid } from 'node:crypto';
import { resolveValues } from './values.mjs';
import { emptyPlan, planSchema } from './model.mjs';
import { createObject, placeReference } from './objects.mjs';
import { digest } from './files.mjs';
export function lanternGuard() {
  const p = emptyPlan('Hotaru · Lantern Guard');
  p.pitch = 'One duel on a narrow bridge. Read the lantern before the guard swings.';
  p.core = 'Read the light, guard at the right moment, then choose to counter or retreat.';
  p.audience = 'New action RPG players who want to win through observation.';
  p.question = 'Can a first-time player spot the counter window without a HUD prompt?';
  p.platform = 'Desktop · keyboard';
  p.scope = 'One opponent, one bridge, two responses.';
  p.checks = { progression: 'none', rooms: 'off' };
  const images = new Map();
  const image = (name) => {
    const file = readFileSync(new URL('../public/' + name + '.png', import.meta.url)),
      blob = digest(file);
    images.set(blob, file);
    return blob;
  };
  const keyArt = image('teahouse-study'),
    poses = image('hotaru-poses');
  const doc = (title, slug) => ({ title, id: uid(), slug });
  p.sections.push({
    id: uid(),
    title: 'Read the lantern',
    text: 'A desktop action RPG study. Try both branches in Canvas, then inspect Attack timing. Check whether the light can be read without a button prompt. The shared art direction lives under Visual language.',
  });
  const combatDoc = doc('The bridge duel', 'duel'),
    artDoc = doc('Visual language', 'art');
  p.documents = [combatDoc, artDoc];
  const design = (doc, kind, title, body, fields = {}) => {
    const s = createObject(p, {
      kind,
      title,
      body,
      properties: Object.entries(fields).map(([name, value]) => ({ name, value })),
      asset: null,
    });
    s.document = doc.id;
    return s;
  };
  const foe = design(
    combatDoc,
    'enemy',
    'Lantern guard',
    'Lift the lantern before each swing. The sleeve and handle must not cover the light.',
    { 'Wind-up': '600 ms', Reach: '2 tiles' },
  );
  const guard = design(
    combatDoc,
    'mechanic',
    'Perfect guard',
    'Tap guard during the final beat. A clean deflection exposes the guard. Holding still protects you but earns no opening.',
    { Window: '160 ms', Input: 'Space' },
  );
  const counter = design(
    combatDoc,
    'ability',
    'Open counter',
    'Strike during recovery or back away. A missed parry costs one heart.',
    { Recovery: '420 ms', Input: 'J' },
  );
  const windUp = foe.object.properties[0],
    window = guard.object.properties[0],
    recovery = counter.object.properties[0];
  for (const field of [windUp, window, recovery]) field.id = uid();
  const start = {
    name: 'Opens at',
    id: uid(),
    value: '440 ms',
    formula: { expression: 'A - B', inputs: [windUp.id, window.id] },
  };
  guard.object.properties.push(start);
  const old = design(
    combatDoc,
    'mechanic',
    'Static snare',
    'Old experiment. Spend a violet coil to stun the guard instead of reading the cue.',
    { Coils: '3' },
  );
  const art = design(
    artDoc,
    'custom',
    'Lantern dusk',
    'Keep the background in indigo shadow. Reserve one amber rim for the attack cue. Use hard pixel clusters and a paper lantern silhouette. No glow over the hands.',
    { 'Key light': '#FFC56B', Shadows: '#283554', 'Read at': '64 px' },
  );
  art.media = [{ id: uid(), name: 'Hotaru · teahouse colour study', size: 'PNG', blob: keyArt }];
  const silhouette = design(
    artDoc,
    'character',
    'Traveller silhouette',
    'Keep the face readable against dark water. Preserve a gap between the hanging sleeve and the lantern.',
    { Pose: 'Three-quarter view' },
  );
  silhouette.media = [{ id: uid(), name: 'Hotaru · poses', size: 'PNG', blob: poses }];
  const lamp = {
    id: uid(),
    name: 'Guard lantern · prop',
    kind: 'image',
    brief: 'Draw a handheld warning lantern for the bridge guard. Show the handle and flame clearly.',
    sections: [art.id],
    scenes: [],
    versions: [],
    selected: null,
  };
  const ward = {
    ...lamp,
    id: uid(),
    kind: 'sprite',
    name: 'Guard · wind-up',
    brief:
      'One full figure, raising the left hand just above the shoulder. Leave negative space around the hand.',
    sections: [silhouette.id],
  };
  const model = {
    ...lamp,
    id: uid(),
    kind: 'model',
    name: 'Bridge post',
    brief: 'A weathered wooden post with a hanging light.',
    sections: [],
  };
  const audio = {
    ...lamp,
    id: uid(),
    kind: 'audio',
    name: 'Guard · parry',
    brief: 'A short wood knock followed by a bell tone.',
    sections: [],
  };
  p.assets = [lamp, ward, model, audio];
  const board = (title, kind, parent) => ({
    id: uid(),
    title,
    kind,
    ...(parent ? { parent: parent.id } : {}),
    cards: [],
    edges: [],
  });
  const system = board('Guard & counter', 'system'),
    flow = board('Try both responses', 'flowchart', system),
    timing = board('Attack timing', 'timeline', system),
    look = board('Art direction', 'moodboard');
  p.boards = [system, flow, timing, look];
  function pin(b, s, x, y, text = '') {
    const c = placeReference(p, b, s.id, uid(), { x, y });
    c.text = text;
    return c;
  }
  const edge = (b, x, y, label) => b.edges.push({ id: uid(), from: x.id, to: y.id, label, tone: 'human' });
  const idea = (b, title, text, x, y) => {
    const c = { id: uid(), title, text, x, y, width: 284, image: null, color: 'lilac', kind: 'idea_card' };
    b.cards.push(c);
    return c;
  };
  const threat = pin(system, foe, 0, 0),
    block = pin(system, guard, 376, 0),
    opening = pin(system, counter, 752, 0);
  system.sections = [guard.id, foe.id];
  look.sections = [art.id];
  edge(system, threat, block, 'read');
  edge(system, block, opening, 'deflect');
  pin(system, old, 0, 310, 'Park this alternative. Keep for human reference.');

  const pulse = pin(system, lamp, 376, 310, 'The hand and light are the warning.');
  edge(system, pulse, block, 'signal');
  const spare = idea(system, 'Crystal overload', 'Shelved. Flash a magenta crown after six hits.', 752, 310);
  spare.status = 'discuss';
  const wind = pin(flow, foe, 0, 155),
    parry = pin(flow, guard, 372, 155),
    win = pin(flow, counter, 755, 0);
  const miss = idea(
    flow,
    'Early guard',
    'Block the swing. The guard recovers safely. The next attempt starts at the lantern lift.',
    755,
    330,
  );
  edge(flow, wind, parry, 'Read cue');
  edge(flow, parry, win, 'Last beat');
  edge(flow, parry, miss, 'Too soon');
  timing.lanes = ['Pose', 'Input', 'Feedback'];
  for (const [s, x, y, lane, start, duration] of [
    [foe, 0, 0, 1, 0, 600],
    [guard, 372, 0, 2, 440, 160],
    [counter, 744, 0, 3, 600, 420],
  ]) {
    pin(timing, s, x, y).timing = { start, duration, lane };
  }
  timing.cards[0].bindings = { duration: windUp.id };
  timing.cards[1].bindings = { start: start.id, duration: window.id };
  timing.cards[2].bindings = { start: windUp.id, duration: recovery.id };
  const hero = pin(look, silhouette, 0, 20),
    core = pin(look, art, 394, 20, 'One amber signal against cool water.'),
    brief = pin(look, lamp, 788, 20, 'Prepare a prop concept.');
  const artOld = idea(look, 'Arcade bloom', 'Retired palette. Cyan lightning everywhere.', 0, 435);

  edge(look, hero, core, 'shape');
  edge(look, core, brief, 'light');
  p.humanOnly = [old.id, spare.id, artOld.id];
  p.artDirection = art.id;
  p.rules.push({
    id: uid(),
    when: 'The player taps guard in the last 160 ms before impact',
    whenBinding: { template: 'The player taps guard in the last {A} before impact', inputs: [window.id] },
    then: 'Deflect the swing, reveal the counter opening and play a bell once.',
  });
  p.intelligence = {
    capacity: 0,
    estimates: [],
    decisions: [],
    dependencies: [
      { subject: guard.id, depends: foe.id, reason: 'The guard pose communicates the timing.' },
      { subject: counter.id, depends: guard.id, reason: 'A deflection creates the opening.' },
      { subject: lamp.id, depends: art.id, reason: 'Preserve the amber signal against the dark water.' },
    ],
  };
  return { plan: planSchema.parse(resolveValues(p)), images };
}
