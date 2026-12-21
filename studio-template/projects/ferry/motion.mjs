export const radius = 0.22;
export const speed = 3.5;
export function walkable(level, x, z) {
  return (
    x >= -7.3 &&
    x <= 7.3 &&
    z >= -3.38 &&
    z <= 4.1 &&
    !level.colliders.some(
      (c) => Math.abs(x - c.x) < c.width / 2 + radius && Math.abs(z - c.z) < c.depth / 2 + radius,
    )
  );
}
export function move(level, p, dx, dz, dt) {
  if (p.won || (!dx && !dz)) return;
  const len = Math.hypot(dx, dz);
  const scale = (speed * dt) / len;
  const x = p.x + dx * scale,
    z = p.z + dz * scale;
  if (walkable(level, x, p.z)) p.x = x;
  if (walkable(level, p.x, z)) p.z = z;
  p.won = Math.abs(p.x - level.gate[0]) < 0.67 && Math.abs(p.z - level.gate[1]) < 0.48;
}
