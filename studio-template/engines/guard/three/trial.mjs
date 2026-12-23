// Sample one clock at the input event itself. A late render cannot turn a
// valid guard into a miss. Impact hold pauses the counter clock only.
export function trial(v) {
  const hold = 48;
  const { windup_ms: hit, opens_ms: opens, recovery_ms: recovery } = v;
  if (
    ![hit, opens, recovery, v.window_ms].every(Number.isSafeInteger) ||
    opens < 0 ||
    v.window_ms < 1 ||
    opens + v.window_ms !== hit ||
    hit > 10000 ||
    hit < 120 ||
    recovery < 50 ||
    recovery > 10000
  )
    throw Error('Invalid guard timing');
  const round = { start: null, rate: 1, input: null, strike: null, end: null };
  function start(at, rate = 1) {
    Object.assign(round, { start: at + 550, rate, input: null, strike: null, end: null });
  }
  function reset() {
    round.start = null;
    round.input = null;
    round.strike = null;
    round.end = null;
  }
  function state(at) {
    const t = round.start === null ? -Infinity : (at - round.start) * round.rate;
    const guard = round.input;
    let phase = 'ready';
    const success = guard !== null && guard >= opens && guard < hit;
    const counter = t - hit - hold;
    if (round.start !== null) {
      phase =
        t < 0
          ? 'prepare'
          : t < hit
            ? guard === null
              ? t >= opens
                ? 'window'
                : 'windup'
              : success
                ? 'set'
                : 'early'
            : !success
              ? guard === null
                ? 'miss'
                : 'block'
              : round.strike !== null
                ? 'won'
                : counter < 0
                  ? 'impact'
                  : counter < recovery
                    ? 'counter'
                    : 'deflect';
    }
    return { phase, t, success, guard, counter, ended: ['miss', 'block', 'deflect', 'won'].includes(phase) };
  }
  function press(key, at, rate = 1) {
    const current = state(at);
    if (key === 'reset') {
      reset();
      return;
    }
    if (key === 'guard') {
      if (round.start === null || (current.ended && at - (round.end ?? at) > 320)) {
        start(at, rate);
        return;
      }
      if (round.start !== null && current.t >= 0 && current.t < hit && round.input === null)
        round.input = current.t;
      return;
    }
    if (
      key === 'counter' &&
      current.success &&
      current.counter >= -hold &&
      current.counter < recovery &&
      round.strike === null
    )
      round.strike = Math.max(0, current.counter);
  }
  return { round, state, press, reset };
}
