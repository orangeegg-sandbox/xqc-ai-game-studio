// Adapters convert provider responses to a small, account-free display model.
// Never forward CLI diagnostics, session IDs, history, billing URLs or prompts.
const number = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const decimal = (s) => typeof s === 'string' && /^-?\d{1,15}(?:\.\d{1,12})?$/.test(s);
const groupName = (s) => (typeof s === 'string' && /^[\p{L}\d][\p{L}\d ._()&+,:/-]{0,59}$/u.test(s) ? s : '');
function timestamp(raw) {
  const at = typeof raw === 'number' ? raw * 1000 : typeof raw === 'string' ? Date.parse(raw) : NaN;
  return Number.isFinite(at) && at > 0 && at < 8.64e15 ? at : null;
}
const array = (v) => (Array.isArray(v) ? v : []);
function report() {
  return { windows: [], balances: [], limited: false };
}
function windowRow(out, minutes, remaining, reset, group = '', count) {
  if (!number(remaining) && !number(count)) return;
  const duration = Number.isSafeInteger(minutes) && minutes > 0 ? minutes : null;
  const percent = number(remaining) ? Math.min(100, remaining) : null;
  const row = { minutes: duration, remaining: percent, resetsAt: timestamp(reset), group };
  if (number(count)) row.count = count;
  if (!out.windows.some((r) => r.group === group && r.minutes === duration && r.resetsAt === row.resetsAt))
    out.windows.push(row);
}
function usedWindow(out, minutes, used, reset, group) {
  if (number(used)) windowRow(out, minutes, Math.max(0, 100 - used), reset, group);
}

export function codexUsage(data) {
  const out = report();
  const buckets = data?.rateLimitsByLimitId;
  const base = buckets?.codex ?? data?.rateLimits;
  out.limited =
    data?.ordinaryUsageAllowed === false ||
    !!base?.rateLimitReachedType ||
    base?.spendControlReached === true;
  function add(bucket, group) {
    for (const w of [bucket?.primary, bucket?.secondary])
      if (w) usedWindow(out, w.windowDurationMins, w.usedPercent, w.resetsAt, group);
  }
  add(base, '');
  for (const [key, bucket] of Object.entries(buckets ?? {}).slice(0, 24)) {
    if (key === 'codex' || key === base?.limitId || bucket === base) continue;
    const label = groupName(bucket?.limitName) || groupName(bucket?.normalModelSlug) || groupName(key);
    if (label) add(bucket, label);
  }
  const credit = base?.credits;
  if (credit && !credit.unlimited && decimal(credit.balance))
    out.balances.push({ unit: 'credits', amount: credit.balance });
  return out;
}

export function claudeUsage(data) {
  const out = report();
  const limits = data?.rate_limits;
  if (!limits || data.rate_limits_available === false) return out;
  function add(row, minutes, group = '') {
    if (!row) return;
    const used =
      row.utilization >= 100
        ? row.utilization
        : number(row.utilization_precise)
          ? row.utilization_precise
          : row.utilization;
    usedWindow(out, minutes, used, row.resets_at, group);
  }
  add(limits.five_hour, 300);
  add(limits.seven_day, 10080);
  add(limits.seven_day_opus, 10080, 'Opus');
  add(limits.seven_day_sonnet, 10080, 'Sonnet');
  add(limits.seven_day_oauth_apps, 10080, 'OAuth apps');
  for (const row of array(limits.model_scoped).slice(0, 20)) {
    const label = groupName(row?.display_name);
    if (label) add(row, 10080, label);
  }
  return out;
}

export function deepSeekUsage(data) {
  const out = report();
  out.limited = data?.is_available === false;
  for (const info of array(data?.balance_infos).slice(0, 16)) {
    if (
      ['CNY', 'USD'].includes(info?.currency) &&
      decimal(info.total_balance) &&
      !out.balances.some((b) => b.unit === info.currency)
    )
      out.balances.push({ unit: info.currency, amount: info.total_balance });
  }
  return out;
}

export function agyUsage(data) {
  const out = report();
  // AGY wraps the command in a conversation envelope. Ignore the transcript,
  // status text and token totals. Different model families have separate pools.
  for (const family of array(data?.command?.data?.groups).slice(0, 12)) {
    for (const row of array(family?.buckets).slice(0, 8)) {
      if (!row || row.disabled) continue;
      const id = typeof row.id === 'string' ? row.id : '';
      const group = id.startsWith('gemini-')
        ? 'Gemini'
        : id.startsWith('3p-')
          ? 'Claude / GPT'
          : groupName(family.name);
      if (!group) continue;
      const minutes = row.window === '5h' ? 300 : row.window === 'weekly' ? 10080 : null;
      const fraction = row.remaining_fraction;
      const remaining = number(fraction) && fraction <= 1 ? 100 * fraction : null;
      windowRow(out, minutes, remaining, row.reset_time, group, row.remaining_amount);
    }
  }
  return out;
}

// Keep results in the browser session that owns the provider key. Concurrent
// opens share one read. A manual check can refresh before the normal expiry.
export async function readUsage(session, provider, force = false) {
  const cache = (session.usage ??= new Map());
  const prior = cache.get(provider.id);
  if (prior?.pending) return prior.pending;
  if (prior && !force && Date.now() < prior.until) return prior.result;
  const entry = {};
  cache.set(provider.id, entry);
  entry.pending = Promise.resolve()
    .then(() => provider.usage?.())
    .catch(() => undefined)
    .then((value) => {
      const windows = array(value?.windows);
      const balances = array(value?.balances);
      const limited = value?.limited === true;
      const ready = windows.length || balances.length || limited;
      const checkedAt = Date.now();
      const result = { windows, balances, limited, checkedAt, status: ready ? 'ready' : 'unavailable' };
      const resets = result.windows.map((w) => w.resetsAt).filter((at) => at > checkedAt);
      if (cache.get(provider.id) === entry) {
        entry.result = result;
        entry.until = Math.min(checkedAt + (ready ? 120000 : 60000), ...resets);
        delete entry.pending;
      }
      return result;
    });
  return entry.pending;
}
