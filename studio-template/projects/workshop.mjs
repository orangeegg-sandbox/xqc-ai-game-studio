import { randomUUID as uid } from 'node:crypto';
import { guardSpec } from './connectors.mjs';
import { lanternGuard } from './lantern-guard.mjs';
import { planSchema } from './model.mjs';
import { createObject, placeReference, sectionText } from './objects.mjs';
import { resolveValues } from './values.mjs';

// One small design used in three ways. The original game, the saved Guard
// example and anyone's custom sections are independent of a new workshop.
export function workshop() {
  const { plan: p, images } = lanternGuard();
  p.name = 'Hotaru · Linked workshop';
  p.question = 'Can the player read the guard, afford a lantern and stay inside the scene budget?';
  p.sections[0].text =
    'Try Perfect guard on the system board, Cedar blank at the market and Lantern run in the art budget. Changes in the calculator preview are local until you save. Use the local planner to ask what would change.';
  const [battle, , , art] = p.boards;
  const [foe, guard, counter] = battle.cards
    .slice(0, 3)
    .map((c) => p.sections.find((s) => s.id === c.reference));
  const direction = p.sections.find((s) => s.id === p.artDirection);
  const field = (s, name, value, formula, range = {}) => {
    const f = { id: uid(), name, value, ...range, ...(formula ? { formula } : {}) };
    s.object.properties.push(f);
    return f;
  };
  const calc = (s, n, expression, refs, range) =>
    field(s, n, '', { expression, inputs: refs.map((f) => f.id) }, range);
  const attack = field(foe, 'Strike', '80 HP');
  const reduction = field(guard, 'Armour', '25%');
  const damage = calc(counter, 'Damage taken', 'A * (1 - B)', [attack, reduction], { minimum: 0 });
  const written = {
    id: uid(),
    title: 'First playtest note',
    document: guard.document,
    text: 'Watch a new player during the 160 ms guard window. Ask which change in the lantern signalled the opening.',
  };
  p.sections.push(written);
  const doc = { id: uid(), title: 'Workshop economy', slug: 'workshop-economy' };
  p.documents.push(doc);
  function record(document, kind, title, body) {
    const s = createObject(p, { kind, title, body, properties: [], asset: null });
    s.document = document;
    return s;
  }
  const stock = record(
    doc.id,
    'item',
    'Cedar blank',
    'A stack of cedar offcuts from the sawmill. The first sale should pay for the next batch.',
  );
  const unit = field(stock, 'Unit price', '12 coins'),
    per = field(stock, 'Per lantern', '3'),
    count = field(stock, 'In stock', '14');
  const resin = record(doc.id, 'item', 'Pine resin', 'A single dose of resin seals each lantern.');
  const glue = field(resin, 'Price', '5 coins');
  const make = record(
    doc.id,
    'mechanic',
    'Craft lantern',
    'Pay for the wood and one dose of resin. Count only complete lanterns.',
  );
  const cost = calc(make, 'Unit cost', 'A * B + C', [unit, per, glue]);
  const yieldCount = calc(make, 'Batch size', 'floor(A / B)', [count, per]);
  const vendor = record(
    doc.id,
    'mechanic',
    'Lantern stall',
    'Keep a margin on every sale. Try raising the price of cedar to 20 coins.',
  );
  const retail = field(vendor, 'Sale price', '55 coins');
  const margin = calc(vendor, 'Margin', 'A - B', [retail, cost], { minimum: 0 });
  calc(vendor, 'Batch profit', 'A * B', [margin, yieldCount], { minimum: 0 });
  const addBoard = (title, kind, parent) => {
    const b = { id: uid(), title, kind, ...(parent ? { parent: parent.id } : {}), cards: [], edges: [] };
    p.boards.push(b);
    return b;
  };
  const pin = (b, r, x, y) => placeReference(p, b, r.id, uid(), { x, y });
  const connect = (b, a, c, label) => b.edges.push({ id: uid(), from: a.id, to: c.id, label, tone: 'human' });
  const shop = addBoard('Lantern market', 'system');
  const wood = pin(shop, stock, 0, 0),
    oil = pin(shop, resin, 0, 270),
    craft = pin(shop, make, 395, 132),
    sales = pin(shop, vendor, 790, 120);
  connect(shop, wood, craft, 'wood');
  connect(shop, oil, craft, 'seal');
  connect(shop, craft, sales, 'cost');
  const light = direction.object.properties[0];
  light.id = uid();
  const shadow = direction.object.properties[1];
  shadow.id = uid();
  const material = record(
    direction.document,
    'custom',
    'Bridge finish',
    'Follow the approved light and shadow palette. Keep edges crisp at the player camera.',
  );
  calc(material, 'Warm rim', 'A', [light]);
  calc(material, 'Water', 'A', [shadow]);
  const mesh = record(
    direction.document,
    'item',
    'Lantern mesh',
    'Per-instance estimate before culling. Measure the finished scene in the target engine.',
  );
  const shape = field(mesh, 'Per lantern', '3200 tris'),
    copies = field(mesh, 'Instances', '5');
  const total = calc(mesh, 'Drawn triangles', 'A * B', [shape, copies]);
  const budget = record(
    direction.document,
    'custom',
    'Lantern run',
    'Reserve a total triangle budget for the visible lanterns. Change Instances to 6 to trigger a warning.',
  );
  const cap = field(budget, 'Budget', '18000 tris');
  calc(budget, 'Remaining', 'A - B', [cap, total], { minimum: 0 });
  const render = addBoard('Palette & budget', 'system', art);
  const style = pin(render, direction, 0, 0),
    paint = pin(render, material, 408, 54);
  connect(render, style, paint, 'palette');
  const model = pin(render, mesh, 0, 390),
    limit = pin(render, budget, 408, 390);
  connect(render, model, limit, 'cost');
  const note = (s, title, reason) => ({
    id: uid(),
    revisions: [
      {
        title,
        reason,
        policy: 'note',
        terms: '',
        scene: null,
        section: s.id,
        rule: null,
        active: true,
        remember: true,
        date: Date.now(),
        basis: sectionText(s).trim().slice(0, 1200),
      },
    ],
  });
  p.intelligence.decisions = [
    note(foe, 'Keep the impact fixed', 'Keep impact at 600 ms. Widen the guard window by moving its start.'),
    note(
      stock,
      'Keep crafting affordable',
      'The first sale must cover the wood and resin for one more lantern.',
    ),
    note(
      direction,
      'Preserve the signal',
      'Only the moving lantern gets the amber highlight. Keep the water cool.',
    ),
  ];
  p.intelligence.dependencies.push({
    subject: written.id,
    depends: guard.id,
    reason: 'Recheck the written playtest instructions if the window changes.',
  });
  p.rules.push({
    id: uid(),
    when: 'A lantern sells',
    then: '',
    thenBinding: { template: 'Collect {A} and keep {B} after materials.', inputs: [retail.id, margin.id] },
  });
  const [wind] = foe.object.properties,
    [window, , opens] = guard.object.properties,
    [recovery] = counter.object.properties;
  p.connectors = [
    {
      manifest: guardSpec,
      enabled: true,
      checks: [],
      links: {
        windup_ms: wind.id,
        window_ms: window.id,
        opens_ms: opens.id,
        recovery_ms: recovery.id,
        damage: damage.id,
        key_light: light.id,
        shadows: shadow.id,
      },
    },
  ];
  return { plan: planSchema.parse(resolveValues(p)), images };
}
