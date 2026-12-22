// Logical game states. One list drives the inspector, snapshot validation
// and review titles. A layer can only override placement where it exists.
export const screenInfo = /** @type {const} */ ({
  title: {
    name: 'Title screen',
    area: 'Opening',
    layers: ['title', 'start', 'tools'],
  },
  arrival: {
    name: 'At the teahouse',
    area: 'In-game HUD',
    layers: ['objective', 'tools', 'hint', 'action'],
  },
  crossing: {
    name: 'Crossing the bridge',
    area: 'In-game HUD',
    layers: ['objective', 'tools', 'action'],
  },
  shrine: {
    name: 'Shrine path',
    area: 'In-game HUD',
    layers: ['objective', 'tools', 'action'],
  },
  keeper: {
    name: 'Keeper dialogue',
    area: 'Dialogue',
    layers: ['dialogue', 'tools'],
  },
  lit: {
    name: 'Lantern lit',
    area: 'Dialogue',
    layers: ['dialogue', 'tools'],
  },
  wish: {
    name: 'The wish',
    area: 'Dialogue',
    layers: ['dialogue', 'tools'],
  },
  pause: {
    name: 'Pause & controls',
    area: 'Menus',
    layers: ['pause'],
  },
  ending: {
    name: 'Journey complete',
    area: 'Menus',
    layers: ['ending'],
  },
});
export const screens = /** @type {(keyof typeof screenInfo)[]} */ (Object.keys(screenInfo));

export const widgetNames = /** @type {const} */ ({
  title: 'Title & crest',
  start: 'Start button',
  tools: 'Game controls',
  objective: 'Quest tracker',
  action: 'Action prompt',
  dialogue: 'Dialogue box',
  pause: 'Pause menu',
  ending: 'Ending panel',
  hint: 'Key hints',
});

export function contentKeys(screen, id) {
  if (id === 'dialogue') {
    if (screen === 'keeper') return ['keeperName', 'keeperLine', 'next'];
    if (screen === 'wish') return ['shrineName', 'wishLine', 'next'];
    return ['title', 'lightLine', 'next'];
  }
  if (id === 'action')
    return ['approach', screen === 'arrival' ? 'talk' : screen === 'crossing' ? 'ignite' : 'pray'];
  if (id === 'objective')
    return screen === 'shrine'
      ? ['title', 'shrine', 'complete']
      : ['title', screen === 'crossing' ? 'crossing' : 'arrival'];
  return (
    {
      title: ['title', 'subtitle'],
      start: ['begin'],
      objective: ['title'],
      tools: ['audioHint', 'helpHint', 'captureHint'],
      hint: ['moveHint', 'useHint', 'resetHint'],
      action: ['approach'],
      dialogue: ['next'],
      pause: ['pauseTitle', 'help', 'resume'],
      ending: ['endTitle', 'endLine', 'roam', 'restart'],
    }[id] ?? []
  );
}

export function layerIds(design, screen) {
  return [...screenInfo[screen].layers, ...design.labels.filter((l) => l.screen === screen).map((l) => l.id)];
}
export function layerName(design, id) {
  if (Object.hasOwn(widgetNames, id)) return widgetNames[id];
  const row = design.labels.find((l) => l.id === id);
  return row?.name || row?.text || 'Text label';
}
export function hudReview(screen, width) {
  return {
    id: crypto.randomUUID(),
    name: 'Game UI · ' + screenInfo[screen].name,
    hudScreen: screen,
    hudWidth: width,
    route: 'arrival',
    sections: [],
    scenes: [],
    versions: [],
    target: null,
    active: null,
    approved: null,
    notes: [],
  };
}
export function referenceOf(review) {
  const target = review?.versions.find((v) => v.id === review.target);
  return target?.source === 'reference' ? target : undefined;
}
