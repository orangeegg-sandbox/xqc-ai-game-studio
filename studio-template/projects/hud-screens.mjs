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
