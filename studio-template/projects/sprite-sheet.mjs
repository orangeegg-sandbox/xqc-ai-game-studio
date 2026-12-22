// Shared between the Aseprite bridge, the inspector and the game snapshot.
// Each row is a named 8-frame animation. A frame never changes the foot pivot.
export const directions = ['east', 'south', 'west', 'north'];
export const motions = ['idle', 'walk', 'carry-idle', 'carry-walk'];
export function tagNames(slot) {
  return slot === 'keeper' ? ['idle'] : motions.flatMap((m) => directions.map((d) => m + '-' + d));
}
export function sheetMeta(slot, durations, layers = []) {
  const tags = tagNames(slot);
  return {
    frames: durations.map((duration, i) => ({
      filename: tags[Math.floor(i / 8)] + '-' + (i % 8),
      duration,
      frame: { x: (i % 8) * 64, y: Math.floor(i / 8) * 64, w: 64, h: 64 },
    })),
    meta: {
      app: 'Studio Characters',
      format: 'RGBA8888',
      image: slot + '.png',
      size: { w: 512, h: tags.length * 64 },
      scale: '1',
      slot,
      pivot: { x: 32, y: 62 },
      frameTags: tags.map((name, i) => ({ name, from: i * 8, to: i * 8 + 7, direction: 'forward' })),
      layers: layers.map((name) => ({ name })),
    },
  };
}
export function findVersion(plan, version) {
  for (const character of plan.sprites?.characters ?? []) {
    const item = character.versions.find((v) => v.id === version);
    if (item) return { character, version: item };
  }
}
