const radius = 0.17;
const distance = (p, [x, z]) => Math.hypot(p.x - x, p.z - z);
export const home = (level) => ({
  x: level.spawn[0],
  z: level.spawn[1],
  stage: 0,
  dir: 'east',
  walking: false,
  distance: 0,
  dialogue: null,
});
export function canStand(p, level) {
  const [cx, cz] = level.stream;
  if (p.x < -8.64 || p.x > 9.03 || p.z > 3.29) return false;
  if (Math.abs(p.x - cx) < level.bridge[0] + radius && Math.abs(p.z - cz) > level.bridge[1] - radius * 1.55)
    return false;
  if (p.x < cx && p.z < 0.1) return false;
  if (p.x > cx && p.z < -0.13 && (p.x < 5.42 || p.x > 8.01 || p.z < -3.86)) return false;
  if (distance(p, level.lantern) < 0.66 || distance(p, level.keeper) < 0.71) return false;
  return true;
}
export function walk(p, level, dx, dz, dt) {
  if (p.dialogue || !(dx || dz)) {
    p.walking = false;
    return;
  }
  const length = Math.hypot(dx, dz);
  const step = (Math.min(dt, 0.085) * 3.55) / length;
  const x = p.x,
    z = p.z;
  p.dir = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north';
  if (canStand({ x: x + dx * step, z }, level)) p.x = x + dx * step;
  if (canStand({ x: p.x, z: z + dz * step }, level)) p.z = z + dz * step;
  const moved = Math.hypot(p.x - x, p.z - z);
  p.walking = moved > 0.00001;
  p.distance += moved;
}
export const destination = (p, level) =>
  p.stage === 0 ? level.keeper : p.stage === 1 ? level.lantern : [6.73, -2.48];
export function nearby(p, level) {
  if (distance(p, level.keeper) < 1.94) return '交談';
  if (distance(p, level.lantern) < 1.78) return p.stage === 1 ? '點亮石燈' : '查看石燈';
  if (distance(p, [6.73, -2.48]) < 1.51) return p.stage === 2 ? '許願' : '參拜';
}
export function interact(p, level) {
  p.walking = false;
  if (p.dialogue) {
    if (p.dialogue[2] !== undefined) p.stage = p.dialogue[2];
    p.dialogue = null;
    return 'close';
  }
  const action = nearby(p, level);
  if (!action) return;
  if (action === '交談') {
    p.dir = 'north';
    p.dialogue =
      p.stage === 0
        ? ['keeperName', 'keeperLine', 1]
        : [
            'keeperName',
            p.stage === 1
              ? '石燈在橋的另一端。慢慢走，別讓風把火吹熄了。'
              : '你看，整座山都在回應那盞小小的燈呢。',
          ];
  } else if (action === '點亮石燈') {
    p.stage = 2;
    p.dialogue = ['title', 'lightLine'];
    return 'light';
  } else if (action === '查看石燈') {
    p.dialogue = [
      '石燈',
      p.stage === 0 ? '燈芯冰涼。也許對岸的茶屋還留着一點燈火。' : '掌心的暖意留在了這裏。',
    ];
  } else if (action === '許願') {
    p.stage = 3;
    p.dir = 'north';
    p.dialogue = ['shrineName', 'wishLine'];
    return 'wish';
  } else p.dialogue = ['shrineName', p.stage === 3 ? '風鈴輕響。願你一路平安。' : '先讓橋邊的石燈亮起吧。'];
  return 'talk';
}

// The preview and auto-walk share the interaction positions. The keeper
// must remain visible to the left of the traveler when dialogue opens.
export function interactionPoint(stage, level) {
  if (stage === 0) return [level.keeper[0] + 1.19, 0.88];
  if (stage === 1) return [4.78, level.stream[1]];
  return [6.74, -2.27];
}

// The bridge and the lantern divide the walkable surface into three strips.
// Use a clear waypoint on the same bank before crossing to another strip.
export function routeToTarget(p, level) {
  const [cx, cz] = level.stream,
    path = [];
  const west = -3.83,
    east = interactionPoint(1, level)[0],
    high = 0.42,
    low = 2.47;
  const onBridge = Math.abs(p.x - cx) < level.bridge[0] + radius;
  const south = p.z >= level.lantern[1];
  if (onBridge) {
    path.push([p.x, cz], [p.stage === 0 ? west : east, cz]);
  } else if (p.x < cx) {
    if (p.stage > 0) path.push([p.x, cz], [west, cz], [east, cz]);
  } else {
    const clearZ = south ? low : high;
    path.push([p.x, clearZ], [east, clearZ]);
    if (p.stage === 0) path.push([east, cz], [west, cz]);
  }
  if (p.stage >= 2) path.push([east, low], [7.12, low], [7.12, -0.7]);
  path.push(interactionPoint(p.stage, level));
  return path;
}
