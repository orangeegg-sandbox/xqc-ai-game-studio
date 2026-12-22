// A self-contained planning example. Its optional art pack is produced from
// the isolated Temple study, never by reading the current user's workspace.
import { emptyPlan, planSchema } from './model.mjs';
import { proposeProject } from './project-tools.mjs';
import { defaultEngine, emptyIntelligence } from './design.mjs';
import { makeFeature } from './world.mjs';

export function lanternPaths(assets = []) {
  const uid = () => crypto.randomUUID();
  const start = emptyPlan('Hotaru · Lantern paths');
  start.audience = 'Players who enjoy short exploration games and quiet choices.';
  start.question = 'Can a first-time player identify which offering opens each ending without a tutorial?';
  start.platform = 'Desktop · keyboard and mouse';
  start.core = 'Choose a route, meet its guardian and carry the offering to the gate.';
  start.scope = 'One junction, two endings. No inventory crafting or combat system.';
  start.pitch =
    'Carry a wish through an autumn village. Return a borrowed light to the shrine or follow a bell to the marsh.';
  start.budget = 'One weekend · 18 person-hours';
  start.boards[0].title = 'Lantern paths · Storyboard';
  const routes = [
    'Teahouse | Ask the keeper for a letter. Choose the bridge or the grove. > Red bridge | Carry the flame past the stone lantern. > Shrine gate | Offer the flame or ring the bell. > Sanctuary | Read the letter beside the altar.',
    'Teahouse > Bamboo path | Follow the sound and meet the forest guardian. > Shrine gate > Marsh lights | Ring the bell at the water’s edge.',
  ].join('\n');
  const { plan: p } = proposeProject(start, { rows: [], selected: [] }, [
    { tool: 'outline', pitch: start.pitch, board: null, routes },
  ]);
  const [tea, bridge, gate, temple, bamboo, marsh] = p.scenes;
  const chapter = 'Autumn pilgrimage';
  const art = (i, scene) => {
    if (!assets[i]) return null;
    const copy = structuredClone(assets[i]);
    copy.scenes = [scene.id];
    copy.sections = [p.storyboard.find((s) => s.scene === scene.id).section];
    (p.assets ??= []).push(copy);
    return copy.id;
  };
  const opening = art(0, tea),
    lamp = art(1, bridge),
    torii = art(2, gate),
    altar = art(3, temple);
  const rule = (when, then) => {
    const id = uid();
    p.rules.push({ id, when, then, chapter });
    return id;
  };
  const offering = rule('The traveller reaches the gate', 'The carried offering reveals the matching path.');
  const talking = rule('The keeper hands over the letter', 'The player may leave the teahouse.');
  const quiet = rule('A player approaches an altar', 'Show the letter in the lantern light.');
  const optional = rule('The player listens for echoes', 'A second sound could reveal a hidden path.');
  const rows = [
    [tea, 0, 10, 'clay', 'Letter', 'Anticipation', 'A folded letter rests inside your sleeve.'],
    [bridge, 27, 0, 'river', 'Flame', 'A warm point of light against cold water', 'The lantern glows.'],
    [bamboo, 27, 20, 'grove', 'Bell', 'Curiosity about a distant sound', 'The guardian gives you a bell.'],
    [gate, 54, 10, 'slate', '', 'A moment of recognition', 'An offering opens one path.'],
    [
      temple,
      81,
      0,
      'night',
      '',
      'Warmth and closure',
      'The candle burns down to a soft glow. The letter has found its home.',
    ],
    [
      marsh,
      81,
      20,
      'river',
      '',
      'A lingering mystery',
      'Hundreds of lights answer the bell. Your wish travels downstream.',
    ],
  ];
  for (const [s, x, y, palette, grants, intent, outcome] of rows) {
    Object.assign(s, { chapter, grants, intent, outcome });
    Object.assign(s.room, { x, y, palette });
    const link = p.storyboard.find((e) => e.scene === s.id);
    const section = p.sections.find((a) => a.id === link.section);
    section.text = [s.action, intent, outcome].join('\n');
    if (s === tea && opening) {
      const img = assets[0].versions.find((v) => v.id === assets[0].selected).blob;
      s.image = img;
      const card = p.boards[0].cards.find((c) => c.id === link.card);
      Object.assign(card, { kind: 'image_ref', image: img });
    }
  }
  gate.kind = 'choice';
  const connect = (from, to, label, requires, x, y) => {
    const edge = p.links.find((l) => l.from === from.id && l.to === to.id);
    Object.assign(edge, { label, requires });
    from.room.doors.push({ link: edge.id, x, y });
    const a = p.storyboard.find((r) => r.scene === from.id).card,
      b = p.storyboard.find((r) => r.scene === to.id).card;
    p.boards[0].edges.find((e) => e.from === a && e.to === b).label = label;
  };
  connect(tea, bridge, 'Cross the bridge', 'Letter', 19, 3);
  connect(tea, bamboo, 'Follow the bells', 'Letter', 19, 9);
  connect(bridge, gate, 'Climb the steps', '', 19, 6);
  connect(bamboo, gate, 'Pass the pines', '', 19, 6);
  connect(gate, temple, 'Offer the flame', 'Flame', 19, 3);
  connect(gate, marsh, 'Ring the bell', 'Bell', 19, 9);
  function add(s, kind, name, x, y, more = {}) {
    const f = { ...makeFeature(kind, name, x, y), ...more };
    s.room.features.push(f);
    return f.id;
  }
  const wall = (s, x, y, w, h) => add(s, 'wall', 'Boundary', x, y, { w, h });
  const camera = (s, x, y, w = 8, h = 5) => add(s, 'camera', 'Arrival framing', x, y, { w, h });
  camera(tea, 1, 4);
  wall(tea, 0, 0, 7, 2);
  wall(tea, 0, 9, 7, 3);
  wall(tea, 11, 4, 2, 4);
  wall(tea, 4, 3, 4, 1);
  const keeper = add(tea, 'character', 'Lantern keeper', 6, 5, {
    required: true,
    rule: talking,
    note: 'The upper path carries fire. Below the trees, listen for the bell.',
  });
  add(tea, 'prop', 'Tea counter', 5, 7);
  add(tea, 'prop', 'Autumn village', 15, 6, { asset: opening });
  wall(bridge, 5, 0, 10, 4);
  wall(bridge, 5, 8, 10, 4);
  camera(bridge, 6, 3, 9, 6);
  add(bridge, 'prop', 'Stone lantern', 10, 4, { asset: lamp });
  add(bridge, 'objective', 'Light the lantern', 11, 6, { note: 'A flame bends toward the shrine.' });
  wall(bamboo, 3, 0, 2, 4);
  wall(bamboo, 8, 3, 2, 6);
  wall(bamboo, 14, 8, 2, 4);
  wall(bamboo, 12, 0, 5, 2);
  add(bamboo, 'encounter', 'Forest guardian', 12, 5, {
    required: true,
    note: 'The guardian nods. A bright chime follows you.',
  });
  add(bamboo, 'prop', 'Wind chime', 17, 4);
  camera(gate, 6, 3, 9, 6);
  wall(gate, 8, 0, 2, 4);
  wall(gate, 8, 8, 2, 4);
  wall(gate, 14, 5, 3, 2);
  add(gate, 'prop', 'Vermilion gate', 9, 5, { asset: torii });
  const read = add(gate, 'objective', 'Read both inscriptions', 10, 6, {
    rule: offering,
    note: 'Flame above. Bell below.',
  });
  add(gate, 'character', 'Shrine attendant', 6, 8, { note: 'The light will tell you where to go.' });
  wall(temple, 6, 0, 2, 5);
  wall(temple, 6, 8, 2, 4);
  wall(temple, 15, 1, 3, 9);
  camera(temple, 8, 3);
  add(temple, 'prop', 'Altar', 13, 5, { asset: altar });
  add(temple, 'objective', 'Read the letter', 12, 6, { rule: quiet, note: 'The paper turns warm.' });
  wall(marsh, 4, 5, 2, 6);
  wall(marsh, 10, 1, 3, 6);
  wall(marsh, 16, 7, 4, 3);
  add(marsh, 'objective', 'Call the fireflies', 15, 5, { note: 'Listen for the last note.' });
  camera(marsh, 12, 2);
  const source = {
    id: uid(),
    title: 'Rituals at the gate',
    text: 'No hacking or technology at the shrine gate. Guide the player using fire, sound and inscriptions.',
  };
  p.sections.push(source);
  p.boards[0].sections.push(source.id);
  const makeDecision = (title, reason, policy, scene, section, rule, terms, basis) => ({
    id: uid(),
    revisions: [
      { title, reason, policy, terms, rule, scene: scene.id, section, active: true, date: Date.now(), basis },
    ],
  });
  const meta = (p.intelligence = emptyIntelligence());
  meta.decisions.push(
    makeDecision(
      'Keep the gate free from technology',
      'Make the two offerings readable through the setting.',
      'avoid',
      gate,
      source.id,
      null,
      'hacking, technology, scanner',
      source.text,
    ),
  );
  meta.decisions.push(
    makeDecision(
      'Read the offering before choosing',
      'Players need to understand the two outcomes.',
      'require',
      gate,
      null,
      offering,
      '',
    ),
  );
  const task = (title, note, criteria, kind, id) => ({
    id: uid(),
    title,
    note,
    criteria,
    status: 'queued',
    target: { kind, id },
  });
  p.tasks = [
    task(
      'Try both endings',
      'Start at the teahouse each time.',
      'One offering, one available door per route.',
      'feature',
      read,
    ),
    task(
      'Check the keeper’s hint',
      'Read the hint before walking to either exit.',
      'A new player can predict the next item.',
      'feature',
      keeper,
    ),
    task(
      'Review the optional echo mechanic',
      'Decide if the extra clue improves the grove.',
      'Either connect it to an encounter or remove it from the plan.',
      'rule',
      optional,
    ),
  ];
  meta.dependencies = [
    { subject: read, depends: source.id, reason: 'Use the ritual wording.' },
    { subject: p.tasks[0].id, depends: offering, reason: 'Repeat if the gate rule changes.' },
  ];
  meta.capacity = 18;
  meta.estimates = [
    ...p.scenes.map((s, i) => ({ subject: s.id, hours: [2, 2.5, 3, 2, 2.5, 2][i] })),
    { subject: p.tasks[0].id, hours: 1.5 },
    { subject: p.tasks[1].id, hours: 0.5 },
  ];
  p.delivery = defaultEngine('godot');
  return planSchema.parse(p);
}
