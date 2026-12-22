import { useMemo, useState, useEffect, useRef } from 'react';
import { ArrowLeft, RotateCcw, Check, DoorOpen, KeyRound, LockKeyhole, Square, Flag } from 'lucide-react';
import { floorOf, interactable, near, stepInto, crossExit, routeState } from '../../projects/world.mjs';
import { useText } from '../language';
import { RoomBoard, stepBy, symbols, colors } from './RoomBoard';
import type { Workspace } from './workspace';
import { type Tile, type Stage } from './Planning';
type Step = Tile & { scene: string; done: string[] };
type Props = {
  w: Pick<Workspace, 'id' | 'plan'>;
  stages: Stage[];
  start: string;
  stop: (scene: string) => void;
};
export function WorldWalk({ w, stages, start, stop }: Props) {
  const ui = useText();
  const map = useMemo(() => new Map(stages.map((r) => [r.scene.id, r])), [stages]);
  const [steps, update] = useState<Step[]>(() => [stepInto(map.get(start))]);
  const [path, route] = useState<Tile[]>([]);
  const [hint, inform] = useState('');
  const [focus, prioritize] = useState('');
  const state = routeState(steps, map);
  const { items, remaining, last, done, ending } = state as {
    items: Set<string>;
    remaining: Stage['room']['features'];
    last: Step;
    done: Set<string>;
    ending: boolean;
  };
  const stage = map.get(last.scene)!;
  const { room, scene } = stage,
    terminal = scene.kind === 'ending';
  const floor = useMemo(() => floorOf(room), [room]);
  const people = room.features.filter((f) => interactable(f.kind));
  const exits = terminal ? [] : stage.exits;
  const targets = [
    ...people.map((f) => ({ id: f.id, x: f.x, y: f.y, label: f.title })),
    ...exits.map((e) => ({
      id: e.edge.id,
      x: e.x,
      y: e.y,
      label: e.edge.label || map.get(e.edge.to)!.scene.title,
    })),
  ];
  const closest = targets
    .filter((p) => near(last, p))
    .sort((a, b) => {
      const score = (p: typeof a) =>
        focus === p.id ? 0 : done.has(p.id) ? 4 : last.x === p.x && last.y === p.y ? 1 : 2;
      return score(a) - score(b);
    })[0];
  const area = useRef<HTMLElement>(null);
  function reset(next: Step[]) {
    route([]);
    inform('');
    prioritize('');
    update(next);
  }
  function position(tile: Tile) {
    update((old) => [...old.slice(0, -1), { ...old.at(-1)!, x: tile.x, y: tile.y }]);
  }
  useEffect(() => {
    if (!path.length) return;
    const id = window.setTimeout(() => {
      position(path[0]);
      route(path.slice(1));
    }, 76);
    return () => window.clearTimeout(id);
  }, [path]);
  function act(key?: string) {
    if (!key || !floor.walkable(last)) {
      inform(ui('Move next to an object or exit.'));
      return;
    }
    const f = people.find((p) => p.id === key);
    if (f && floor.walkable(f) && near(last, f)) {
      if (!done.has(key)) update([...steps.slice(0, -1), { ...last, done: [...last.done, key] }]);
      const rule = w.plan.rules.find((r) => r.id === f.rule);
      inform([f.title, f.note, rule?.then].filter(Boolean).join(' · '));
      prioritize('');
      return;
    }
    const exit = exits.find((p) => p.edge.id === key);
    if (exit && near(last, exit)) {
      const next = crossExit(steps, map, key);
      if (next !== steps) {
        reset(next);
        return;
      }
      const need = exit.edge.requires.trim();
      inform(
        remaining.length
          ? ui('Complete the required objectives first.')
          : need && !items.has(need)
            ? ui('Requires') + ' · ' + need
            : ui('This route is blocked.'),
      );
      return;
    }
    inform(ui('This tile is blocked.'));
  }
  function visit(tile: Tile, id?: string) {
    area.current?.focus({ preventScroll: true });
    route([]);
    prioritize(id ?? '');
    inform('');
    if (id && near(tile, last) && targets.some((t) => t.id === id)) {
      act(id);
      return;
    }
    if (tile.x === last.x && tile.y === last.y) return;
    const path = floor.path(last, tile);
    if (!path.length) {
      inform(ui('This tile is blocked.'));
      return;
    }
    route(path);
  }
  function back() {
    if (steps.length > 1) reset(steps.slice(0, -1));
  }
  function restart() {
    reset([stepInto(map.get(start))]);
  }
  useEffect(() => {
    area.current?.focus();
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.defaultPrevented ||
        (document.querySelector('dialog[open]') && !area.current?.closest('dialog[open]')) ||
        (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
      )
        return;
      if (!area.current?.contains(e.target as Node) && e.target !== document.body) return;
      const k = e.key.toLowerCase(),
        dir = stepBy(
          ({ w: 'ArrowUp', s: 'ArrowDown', a: 'ArrowLeft', d: 'ArrowRight' } as Record<string, string>)[k] ??
            e.key,
        );
      if (dir) {
        const p = { x: last.x + dir[0], y: last.y + dir[1] };
        route([]);
        prioritize('');
        inform('');
        if (floor.walkable(p) && floor.walkable(last)) position(p);
      } else if (k === 'e' && !e.repeat) {
        route([]);
        act(closest?.id);
      } else if (k === 'backspace' && !e.repeat) back();
      else if (k === 'r' && !e.repeat) restart();
      else if (k === 'escape') stop(last.scene);
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  return (
    <section
      ref={area}
      tabIndex={-1}
      aria-label={ui('World playtest')}
      data-current-room={scene.id}
      className="workbench pl-root wm-run"
    >
      <div className="pl-head">
        <span className="wm-live">
          <i />
          {ui('Playtesting')}
        </span>
        <b>{scene.title}</b>
        <div className="sf-line push">
          <button className="sf-btn" disabled={steps.length < 2} onClick={back}>
            <ArrowLeft />
            {ui('Back')}
          </button>
          <button className="sf-btn" onClick={restart}>
            <RotateCcw />
            {ui('Restart')}
          </button>
          <button className="sf-btn primary" onClick={() => stop(last.scene)}>
            <Square />
            {ui('Stop test')}
          </button>
        </div>
      </div>
      <div className="wm-main">
        <div className="wm-center">
          <RoomBoard
            w={w}
            stage={stage}
            player={last}
            completed={done}
            inventory={items}
            path={path}
            clickTile={visit}
          />
          <footer className="wm-foot">
            <span>{ui('Click to walk or use WASD / arrows')}</span>
            <button
              disabled={!closest || !!path.length}
              className="sf-btn primary push"
              onClick={() => act(closest?.id)}
            >
              <kbd>E</kbd>
              {closest?.label || ui('Interact')}
            </button>
          </footer>
        </div>
        <aside className="wm-inspector pl-stack">
          <small className="kicker">{scene.chapter || ui('Room')}</small>
          <h2>{scene.title}</h2>
          <p>{scene.action}</p>
          {!floor.walkable(last) && <p className="danger">{ui('The player spawn is blocked.')}</p>}
          {ending && (
            <div className="wm-win">
              <b className="sf-line">
                <Flag />
                {ui('Ending reached')}
              </b>
              {scene.outcome && <p>{scene.outcome}</p>}
            </div>
          )}
          {hint && (
            <p role="status" className="wm-message">
              {hint}
            </p>
          )}
          {people.length > 0 && (
            <div className="pl-rule">
              <h3>{ui('Interactions')}</h3>
              {people.map((f) => {
                const Icon = done.has(f.id) ? Check : symbols[f.kind];
                return (
                  <button
                    key={f.id}
                    className="pl-item"
                    aria-pressed={focus === f.id}
                    onClick={() => visit(f, f.id)}
                  >
                    <Icon color={done.has(f.id) ? 'var(--green)' : colors[f.kind]} />
                    <span>
                      <b>{f.title}</b>
                      <small>
                        {done.has(f.id) ? ui('Completed') : f.required ? ui('Required') : ui('Optional')}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {!terminal && (
            <div className="pl-rule">
              <h3>{ui('Exits')}</h3>
              {exits.map((e) => {
                const gate = e.edge.requires.trim(),
                  locked = gate && !items.has(gate);
                return (
                  <button
                    key={e.edge.id}
                    className="pl-item"
                    aria-pressed={focus === e.edge.id}
                    onClick={() => visit(e, e.edge.id)}
                  >
                    {locked || remaining.length ? <LockKeyhole /> : <DoorOpen />}
                    <span>
                      <b>{e.edge.label || map.get(e.edge.to)!.scene.title}</b>
                      <small>
                        {locked
                          ? ui('Requires') + ' · ' + gate
                          : remaining.length
                            ? ui('Objectives left') + ' · ' + remaining.length
                            : '→ ' + map.get(e.edge.to)!.scene.title}
                      </small>
                    </span>
                  </button>
                );
              })}
              {!exits.length && <p>{ui('No exits yet')}</p>}
            </div>
          )}
          <div className="pl-rule pl-stack">
            <h3>{ui('Inventory')}</h3>
            <div className="pl-actions">
              {items.size ? (
                [...items].map((k) => (
                  <span className="pl-chip active" key={k}>
                    <KeyRound />
                    {k}
                  </span>
                ))
              ) : (
                <small>{ui('Empty')}</small>
              )}
            </div>
          </div>
          <div className="pl-rule pl-stack">
            <h3>{ui('Route taken')}</h3>
            <small>
              {steps
                .slice(-20)
                .map((r) => map.get(r.scene)!.scene.title)
                .join(' → ')}
            </small>
          </div>
        </aside>
      </div>
    </section>
  );
}
