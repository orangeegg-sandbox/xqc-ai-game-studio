// A game with repeatable laps, tuning data and feedback, without story rooms.
// The included drawings are original Studio diagrams. No game folder required.
import { readFileSync } from 'node:fs';
import { randomUUID as uid } from 'node:crypto';
import { digest } from './files.mjs';
import { emptyPlan, planSchema } from './model.mjs';
import { createObject, placeReference } from './objects.mjs';
import { emptyIntelligence } from './design.mjs';

export function harbourSprint() {
  const p = emptyPlan('Harbour Sprint');
  p.pitch = 'A one-minute hydrofoil time trial. Link six turns without losing the boost.';
  p.audience = 'Arcade racing players who enjoy chasing a personal best.';
  p.core = 'Read the next buoy, cut the turn, release boost on the straight and repeat.';
  p.question = 'Can a new driver tell when to release boost without reading a meter?';
  p.platform = 'Desktop · keyboard or controller';
  p.scope = 'One course, one boat and a ghost replay. No campaign.';
  p.checks = { progression: 'none', rooms: 'off' };
  const images = new Map();
  const art = (name, brief, keys) => {
    const versions = keys.map((k) => {
      const file = readFileSync(new URL('./harbour/' + k + '.png', import.meta.url));
      const blob = digest(file);
      images.set(blob, file);
      return {
        id: uid(),
        blob,
        source: 'local',
        format: 'png',
        created: Date.now(),
        name: k + '.png',
        credit: 'Harbour Sprint · Original Studio diagram',
        prompt: '',
      };
    });
    const record = {
      id: uid(),
      name,
      brief,
      kind: 'image',
      selected: versions[0].id,
      versions,
      scenes: [],
      sections: [],
    };
    (p.assets ??= []).push(record);
    return record;
  };
  const foil = art('Kite · Hull study', 'Check the silhouette and livery at speed.', ['foil', 'foil-blue']);
  const map = art('Six buoys', 'Split the lap into linked turns.', ['course']);
  const signal = art('Boost cue', 'Read the amber chevrons against dark blue water.', ['signal']);
  const design = (kind, title, body, properties, asset) => {
    const s = createObject(p, {
      kind,
      title,
      body,
      properties: Object.entries(properties).map(([name, value]) => ({ name, value })),
      asset: asset?.id ?? null,
    });
    return s;
  };
  const boat = design(
    'vehicle',
    'Kite 07',
    'Light hull. Lose grip if boost starts before the bow straightens.',
    { 'Top speed': '84 km/h', Grip: '72', Mass: '310 kg' },
    foil,
  );
  const course = design(
    'location',
    'East breakwater',
    'Six turns and two long straights. Finish a clean lap under a minute.',
    { Length: '1.2 km', 'Best time': '00:58' },
    map,
  );
  const boost = design(
    'mechanic',
    'Wake boost',
    'Bank charge through a clean turn. Release on the next straight.',
    { Duration: '1.4 s', Gain: '+18%' },
    signal,
  );
  const wake = design('ability', 'Clean exit', 'Point the bow at the next marker to earn charge.', {
    Angle: '≤ 12°',
    Window: '240 ms',
  });
  const mistake = design('mechanic', 'Wide turn', 'Lose the current chain, then recover at the next buoy.', {
    Penalty: '0.6 s',
  });
  const task = {
    id: uid(),
    title: 'Verify the exit cue',
    note: 'Compare the two hull colours on the course.',
    status: 'queued',
    criteria: 'A new player releases boost on the first straight.',
    target: { kind: 'section', id: boost.id },
  };
  p.tasks = [task];
  const rule = {
    id: uid(),
    when: 'Release on the straight',
    then: 'Show the amber chevrons. Increase speed for 1.4 seconds.',
  };
  p.rules.push(rule);
  const board = (kind, title, lanes) => {
    const b = { id: uid(), kind, title, lanes, cards: [], edges: [] };
    p.boards.push(b);
    return b;
  };
  p.boards = [];
  function pin(b, rec, x, y, note = '') {
    const c = placeReference(p, b, rec.id, uid(), { x, y });
    c.text = note;
    return c;
  }
  const connect = (b, a, c, label = '') =>
    b.edges.push({ id: uid(), from: a.id, to: c.id, label, tone: 'human' });
  const note = (b, title, text, x, y, sticky = false) => {
    const c = {
      id: uid(),
      title,
      text,
      x,
      y,
      width: 280,
      kind: sticky ? 'sticky_note' : 'idea_card',
      color: sticky ? 'rose' : 'lilac',
      image: null,
    };
    b.cards.push(c);
    return c;
  };
  const tuning = board('system', 'Boat & handling');
  tuning.sections = [boat.id, boost.id, course.id];
  const a = pin(tuning, boat, 0, 20, 'Tune the boat here');
  const b = pin(tuning, wake, 377, 76);
  const c = pin(tuning, boost, 754, 20, 'Cue linked to the timeline');
  const d = pin(tuning, course, 370, 362);
  const tip = note(
    tuning,
    'Test question',
    'Does the player notice the wake before looking at the HUD?',
    0,
    408,
    true,
  );
  connect(tuning, a, b, 'steer');
  connect(tuning, b, c, 'charge');
  connect(tuning, d, b);
  connect(tuning, tip, d);
  const lap = board('flowchart', 'Lap loop');
  const approach = note(lap, 'Approach', 'Find the next buoy. Turn when it crosses the bow.', 0, 170);
  const turn = pin(lap, wake, 365, 164);
  const clean = pin(lap, boost, 750, 0);
  const fail = pin(lap, mistake, 750, 378);
  const straight = pin(lap, rule, 1130, 176);
  connect(lap, approach, turn);
  connect(lap, turn, clean, 'Clean turn');
  connect(lap, turn, fail, 'Late turn');
  connect(lap, clean, straight);
  connect(lap, fail, approach, 'Recover');
  connect(lap, straight, approach, 'Next buoy');
  const look = board('moodboard', 'Visual references');
  pin(look, boat, 0, 0, 'Compare orange and blue hulls');
  pin(look, map, 395, 0);
  pin(look, signal, 790, 0);
  const timing = board('timeline', 'Boost sequence', ['Picture', 'Input', 'Sound']);
  for (const [rec, x, y, start, duration, lane] of [
    [wake, 0, 0, 0, 240, 2],
    [boost, 370, 0, 240, 1400, 1],
    [boat, 740, 0, 550, 1090, 2],
  ]) {
    pin(timing, rec, x, y).timing = { start, duration, lane };
  }
  note(timing, 'Engine swell', 'Rise a fifth as the foil lifts.', 370, 370).timing = {
    start: 260,
    duration: 850,
    lane: 3,
  };
  const track = board('spatial', 'Course notes');
  pin(track, course, 315, 168);
  note(track, 'Turns 1–2', 'Keep the gates wide enough to learn.', -68, 28, true);
  note(track, 'Last buoy', 'Test a late release here.', 700, 242, true);
  const ideas = board('freeform', 'Next playtest');
  note(ideas, 'Ghost boat', 'Should a faster ghost show a lighter wake?', 0, 0);
  const custom = board('custom', 'Experiments', ['Hypothesis', 'Evidence', 'Decision']);
  note(custom, 'Early release', 'Does blue camouflage the boat?', 0, 0);
  pin(custom, boat, 380, 0);
  const meta = (p.intelligence = emptyIntelligence());
  meta.capacity = 14;
  meta.estimates = [
    { subject: boat.id, hours: 3 },
    { subject: course.id, hours: 4 },
    { subject: boost.id, hours: 3 },
    { subject: task.id, hours: 1 },
  ];
  meta.dependencies = [
    { subject: wake.id, depends: boat.id, reason: 'The turn angle uses hull grip.' },
    { subject: boost.id, depends: wake.id, reason: 'Only a clean exit grants charge.' },
    { subject: boost.id, depends: rule.id, reason: 'Defines the release event.' },
  ];
  return { plan: planSchema.parse(p), images };
}
