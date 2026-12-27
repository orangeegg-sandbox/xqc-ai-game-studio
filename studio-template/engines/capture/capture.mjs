// Browser or Node 22+. Supply values read from your running game. No fetch,
// disk access, native bindings or Studio session are needed by this helper.
export async function createReport(request, scene, png, values = {}, source = 'runtime') {
  if (
    request?.format !== 'studio-scene-kit-1' ||
    request.engine !== 'custom' ||
    !/^[a-f0-9]{64}$/.test(request.id) ||
    typeof scene !== 'string' ||
    !scene ||
    scene !== request.scene ||
    !Array.isArray(request.fields) ||
    request.fields.length > 32 ||
    !['editor', 'runtime'].includes(source)
  )
    throw Error('Open the requested custom game scene and check request.json.');
  const bytes = png instanceof Uint8Array ? png : new Uint8Array(png);
  if (
    bytes.length < 57 ||
    bytes.length > 8 * 1024 * 1024 ||
    ![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)
  )
    throw Error('Export the game view as a PNG up to 8 MiB.');
  const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const observed = request.fields.map(({ key, type }) => {
    if (!/^[a-z][a-z0-9_]{0,47}$/.test(key) || !Object.hasOwn(values, key))
      throw Error('Missing a requested value: ' + key);
    const v = values[key];
    if (
      !(['number', 'ms'].includes(type)
        ? Number.isFinite(v)
        : typeof v === 'string' && v.trim().length && v.length <= 500)
    )
      throw Error('Unexpected value for ' + key);
    return { key, value: String(v) };
  });
  return {
    format: 'studio-scene-report-1',
    request: request.id,
    engine: 'custom',
    scene,
    source,
    sha256: Array.from(sha, (b) => b.toString(16).padStart(2, '0')).join(''),
    values: observed,
  };
}
