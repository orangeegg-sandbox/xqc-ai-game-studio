import * as T from './vendor/three.module.min.js';

async function fetchAsset(path) {
  const result = await fetch('./sprites/' + path, { cache: 'no-store' });
  if (!result.ok) throw Error('Missing sprite file: ' + path);
  return result;
}

async function atlas(slot) {
  const [sheet, meta] = await Promise.all([
    fetchAsset(slot + '.png')
      .then((r) => r.blob())
      .then((blob) => createImageBitmap(blob, { imageOrientation: 'flipY' })),
    fetchAsset(slot + '.json').then((r) => r.json()),
  ]);
  const rows = slot === 'traveler' ? 16 : 1;
  if (
    sheet.width !== 512 ||
    sheet.height !== 64 * rows ||
    meta.meta.slot !== slot ||
    meta.frames.length !== rows * 8
  )
    throw Error('Wrong sheet: ' + slot);
  const texture = new T.Texture(sheet);
  texture.colorSpace = T.SRGBColorSpace;
  texture.magFilter = texture.minFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  texture.repeat.set(1 / 8, 1 / rows);
  texture.needsUpdate = true;
  const tags = new Map();
  for (const tag of meta.meta.frameTags) {
    const frames = meta.frames.slice(tag.from, tag.to + 1);
    if (frames.length !== 8 || frames.some((f) => f.duration < 40 || f.duration > 2000))
      throw Error('Invalid tag: ' + tag.name);
    tags.set(tag.name, { start: tag.from, frames, duration: frames.reduce((ms, f) => ms + f.duration, 0) });
  }
  const pose = { slot, tag: '', frame: -1 };
  function show(tag, ms, still) {
    if (still?.slot === slot) tag = meta.meta.frameTags[still.row].name;
    const clip = tags.get(tag);
    if (!clip) throw Error('Missing pose: ' + tag);
    let remainder = ms % clip.duration;
    let k = 0;
    while (k < 7 && remainder >= clip.frames[k].duration) remainder -= clip.frames[k++].duration;
    if (still?.slot === slot) k = still.frame;
    if (pose.tag === tag && pose.frame === k) return;
    pose.tag = tag;
    pose.frame = k;
    const rect = clip.frames[k].frame;
    texture.offset.set(rect.x / sheet.width, 1 - (rect.y + 64) / sheet.height);
  }
  return { texture, show, pose };
}

// Each animation keeps its own tag and timings. The artboard pivot (32,62)
// sits on the walkable surface. Camera foreshortening is accounted for in
// the width, keeping texels square in the orthographic view.
export async function makeActors(scene, pitch) {
  const [courier, keeper] = await Promise.all([atlas('traveler'), atlas('keeper')]);
  function actor(name, source, height) {
    const body = new T.Mesh(
      new T.PlaneGeometry(height * Math.cos(pitch), height).translate(0, height * (62 / 64 - 0.5), 0),
      new T.MeshLambertMaterial({
        map: source.texture,
        emissiveMap: source.texture,
        alphaTest: 0.5,
        emissive: 0xffffff,
        emissiveIntensity: 0.38,
        side: T.DoubleSide,
      }),
    );
    body.name = name;
    body.castShadow = true;
    body.receiveShadow = true;
    const contact = new T.Mesh(
      new T.CircleGeometry(0.4, 20),
      new T.MeshBasicMaterial({ color: 0x190d24, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.scale.y = 0.55;
    scene.add(body, contact);
    return (x, y, z, tag, ms, still) => {
      source.show(tag, ms, still);
      body.position.set(x, y + 0.014, z);
      contact.position.set(x, y + 0.018, z);
    };
  }
  const person = actor('Akari', courier, 2.43),
    host = actor('Keeper', keeper, 2.16);
  const poses = () => [courier.pose, keeper.pose].map((p) => ({ ...p }));
  function update(p, time, level, y) {
    const tag = (p.stage === 1 ? 'carry-' : '') + (p.walking ? 'walk-' : 'idle-') + p.dir;
    const clock = p.walking ? p.distance / 3.55 : time;
    person(p.x, y, p.z, tag, clock * 1000, p.still);
    host(level.keeper[0], 0.23, level.keeper[1], 'idle', (time + 0.38) * 1000, p.still);
    return courier.pose.tag + ':' + courier.pose.frame + ':' + keeper.pose.frame;
  }
  return { update, poses };
}
