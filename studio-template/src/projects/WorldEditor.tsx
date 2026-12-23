import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Map,
  Grid2x2,
  Play,
  Flag,
  PanelLeft,
  TriangleAlert,
  MapPin,
  Route,
  ArrowUpRight,
  MousePointer2,
  X,
  ChevronRight,
  Search,
} from 'lucide-react';
import { useLanguage, useText } from '../language';
import { type Plan, type Feature, type Room, type Scene } from './api';
import { Dialog, Field } from './ui';
import {
  PlanningHeader,
  openInsights,
  type DesignProps,
  type Stage,
  type Tile,
  featureNames,
} from './Planning';
import {
  floorOf,
  makeFeature,
  setRoom,
  layoutOf,
  propKinds,
  tileIn,
  contains,
} from '../../projects/world.mjs';
import { worldBriefIds } from '../../projects/brief.mjs';
import { parseOutline } from '../../projects/outline.mjs';
import { projectContext } from '../../projects/project-context.mjs';
import { proposeProject } from '../../projects/project-tools.mjs';
import { RoomBoard, colors, symbols, biomes } from './RoomBoard';
import { WorldMap } from './WorldMap';
import { WorldWalk } from './WorldWalk';
import RoomInspector from './RoomInspector';
import { SceneProperties, types } from './SceneProperties';
import './world.css';

function Sketch({
  w,
  stage,
  outline,
  close,
}: {
  w: DesignProps['w'];
  stage?: Stage;
  outline: boolean;
  close: () => void;
}) {
  const { ui, language } = useLanguage();
  const [title, rename] = useState('');
  const [action, describe] = useState('');
  const [routes, list] = useState('');
  const [kind, choose] = useState<Scene['kind']>('explore');
  const [position, set] = useState(
    !stage ? 'first' : stage.scene.kind !== 'ending' && stage.exits.length ? 'branch' : 'after',
  );
  const [error, fail] = useState('');
  const example =
    language === 'zh-Hant'
      ? '茶屋 | 接過燈火 > 朱橋 | 點燃石燈 > 神殿 | 許願\n茶屋 > 竹林 | 跟隨螢火 > 神殿'
      : 'Teahouse | Take the flame > Bridge | Light the lantern > Temple | Make a wish\nTeahouse > Bamboo path | Follow the fireflies > Temple';
  const graph = useMemo(() => {
    try {
      return parseOutline(routes);
    } catch {
      return null;
    }
  }, [routes]);
  const transfer = position === 'after' && stage?.scene.kind === 'ending';
  const submit = () => {
    try {
      const plan = w.editor.latest.current.plan;
      const target = stage ? { kind: 'scene', id: stage.scene.id } : { kind: 'board', id: w.board };
      const scope = projectContext(plan, '', target);
      const op = outline
        ? { tool: 'outline', board: w.board, pitch: action, routes }
        : {
            tool: 'scene',
            board: null,
            title: title.trim(),
            kind: transfer ? 'ending' : kind,
            action,
            intent: '',
            outcome: '',
            transition: title.trim(),
            anchor: position === 'unlinked' ? null : (stage?.scene.id ?? null),
            position,
          };
      const next = proposeProject(plan, scope, [op]).plan;
      w.editor.change(next);
      w.selectScene(outline ? next.start : next.scenes.at(-1)!.id);
      w.selectPoint('');
      w.setRoomMode(outline ? 'map' : 'room');
      close();
    } catch (e) {
      fail(e instanceof Error ? e.message : ui('Choose a different scene name.'));
    }
  };
  return (
    <Dialog title={ui(outline ? 'Sketch routes' : 'New room')} close={close} wide={outline}>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {outline ? (
          <>
            <Field
              label={ui('Game concept')}
              value={action}
              update={describe}
              rows={2}
              max={2200}
              hint={w.plan.pitch}
            />
            <Field
              label={ui('One route per line')}
              value={routes}
              update={list}
              rows={5}
              max={4200}
              hint={ui('Room | Action > Next room')}
              focus
            />
            <div className="sf-line spread">
              <small>{ui('Use > between rooms. Repeat a name to join paths. Add | before an action.')}</small>
              {!routes && (
                <button className="chat-link" type="button" onClick={() => list(example)}>
                  {ui('Use example')}
                </button>
              )}
            </div>
            {routes && !graph && (
              <p role="alert" className="danger">
                {ui('Start every line with the same room. Use 2–36 rooms and one action per name.')}
              </p>
            )}
            {graph && (
              <div className="wm-outline">
                <b>
                  {graph.nodes.length} {ui('rooms')} · {graph.edges.length} {ui('routes')}
                </b>
                {graph.nodes.map((n: { key: string; title: string; out: number; action: string }) => (
                  <div className="sf-line" key={n.key}>
                    <b>{n.title}</b>
                    <small>{n.action}</small>
                    <small className="push">
                      {!n.out ? ui('Ending') : n.out > 1 ? ui('Choice') : ui('Explore')}
                    </small>
                  </div>
                ))}
              </div>
            )}
            <small>{ui('Creates linked rooms, story routes, Canvas cards and Game Bible sections.')}</small>
          </>
        ) : (
          <>
            <Field label={ui('Room name')} value={title} update={rename} focus max={130} />
            {stage && (
              <label className="sf-field">
                {ui('Connect to')} · {stage.scene.title}
                <select
                  aria-label={ui('Connection type')}
                  value={position}
                  onChange={(e) => set(e.target.value)}
                >
                  <option value="after">{ui('Continue after this scene')}</option>
                  <option value="before">{ui('Insert before this scene')}</option>
                  {stage.scene.kind !== 'ending' && (
                    <option value="branch">{ui('Add another branch')}</option>
                  )}
                  <option value="unlinked">{ui('No link')}</option>
                </select>
              </label>
            )}
            {transfer ? (
              <p>{ui('The new room becomes the ending.')}</p>
            ) : (
              <label className="sf-field">
                {ui('Type')}
                <select value={kind} onChange={(e) => choose(e.target.value as Scene['kind'])}>
                  {(Object.keys(types) as Scene['kind'][]).map((k) => (
                    <option value={k} key={k}>
                      {ui(types[k])}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Field label={ui('Player action')} value={action} update={describe} rows={3} max={2200} />
          </>
        )}
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <div className="sf-line">
          <button className="sf-btn" type="button" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary push" disabled={outline ? !graph : !title.trim()}>
            {ui(outline ? 'Create world' : 'Create room')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function WorldEditor(props: DesignProps) {
  const { w, chat } = props,
    p = w.plan,
    ui = useText();
  const stages = useMemo(() => layoutOf(p) as Stage[], [p.scenes, p.links, p.sections]);
  const stage =
    stages.find((r) => r.scene.id === w.scene) ?? stages.find((r) => r.scene.id === p.start) ?? stages[0];
  const [query, search] = useState('');
  const [panel, open] = useState<'create' | 'outline' | 'properties'>();
  const [running, play] = useState<{ plan: Plan; start: string }>();
  const [aside, show] = useState<boolean>();
  const [linking, link] = useState(false);
  const [tool, arm] = useState<Feature['kind']>();
  const editing = w.roomMode === 'room';
  const [message, tell] = useState('');
  const full = (stage?.room.features.length ?? 0) >= 128;
  useEffect(() => {
    arm(undefined);
    link(false);
    tell('');
  }, [stage?.scene.id, editing]);
  useEffect(() => {
    if (running && p !== running.plan) play(undefined);
  }, [p, running]);
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        arm(undefined);
        link(false);
        tell('');
      }
    }
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);
  const problems = useMemo(() => {
    if (!stage) return [];
    const floor = floorOf(stage.room);
    return [
      ...(!floor.walkable(stage.room.spawn) ? [ui('Player spawn')] : []),
      ...stage.room.features
        .filter((f) => !['wall', 'camera'].includes(f.kind) && !floor.reachable(f))
        .map((f) => f.title || f.kind),
      ...stage.exits.filter((e) => !floor.reachable(e)).map((e) => e.edge.label || ui('Exit')),
    ];
  }, [stage, ui]);
  function update(patch: Partial<Room>, batch?: string) {
    w.edit(
      (plan) => {
        const s = plan.scenes.find((a) => a.id === stage.scene.id);
        return s ? setRoom(plan, s.id, { ...(s.room ?? stage.room), ...patch }) : plan;
      },
      batch ? 'world:' + stage.scene.id + w.point + batch : undefined,
    );
  }
  function sceneEdit(patch: Partial<Scene>, batch?: string) {
    w.edit(
      (plan) => ({
        ...plan,
        scenes: plan.scenes.map((s) => (s.id === stage.scene.id ? { ...s, ...patch } : s)),
      }),
      batch ? 'scene:' + stage.scene.id + batch : undefined,
    );
  }
  function connect(to: string) {
    const from = stage.scene.id;
    if (to === from || stage.exits.some((e) => e.edge.to === to)) {
      tell(ui('Choose a different, unconnected room.'));
      return;
    }
    const destination = p.scenes.find((s) => s.id === to);
    if (!destination) return;
    try {
      // This is an explicit gesture between two visible rooms. There is no
      // provider involved, and only these endpoints are valid.
      const scope = {
        rows: [
          { kind: 'scene', id: from },
          { kind: 'scene', id: to },
        ],
        selected: [from],
      };
      const next = proposeProject(p, scope, [
        {
          tool: 'route',
          from,
          to,
          label: destination.title.trim().slice(0, 150) || ui('Exit'),
          requires: '',
        },
      ]).plan;
      w.editor.change(next);
      link(false);
      tell('');
    } catch {
      tell(ui('Choose a different, unconnected room.'));
    }
  }
  function move(id: string, t: Tile) {
    const { room, exits } = stage;
    const pos = { x: t.x, y: t.y };
    if (id === 'spawn') update({ spawn: pos });
    else if (exits.some((e) => e.edge.id === id))
      update({ doors: [...room.doors.filter((d) => d.link !== id), { link: id, ...pos }] });
    else update({ features: room.features.map((a) => (a.id === id ? { ...a, ...pos } : a)) });
  }
  function add(t: Tile) {
    if (!tool || full) {
      w.selectPoint('');
      return;
    }
    const { room } = stage;
    const fresh = makeFeature(tool, ui(featureNames[tool]), t.x, t.y) as Feature;
    const next = { ...fresh, ...tileIn(room, fresh) };
    if (
      !['camera', 'wall'].includes(tool) &&
      room.features.some((f) => f.kind === 'wall' && contains(f, next))
    ) {
      tell(ui('This tile is blocked.'));
      return;
    }
    update({ features: [...room.features, next] });
    w.selectPoint(next.id);
    arm(undefined);
    tell('');
  }
  function select(id: string) {
    w.selectPoint(id);
    arm(undefined);
    tell('');
  }
  if (running && p === running.plan)
    return (
      <WorldWalk
        w={w}
        stages={stages}
        start={running.start}
        stop={(key) => {
          play(undefined);
          w.selectScene(key);
          w.setRoomMode('room');
          select('');
        }}
      />
    );
  const create = () => open('create');
  const list = stages.filter(({ scene: s }) =>
    (s.title + ' ' + (s.chapter ?? '') + ' ' + s.action).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const expanded = aside ?? false;
  return (
    <div className="workbench pl-root wm-root">
      <PlanningHeader w={w}>
        {stage && (
          <button
            className="sf-btn"
            onClick={() =>
              w.openBrief({
                ids: worldBriefIds(p),
                goal: ui(
                  'Build a playable blockout of the selected rooms. Keep the routes and item gates. Coordinates start at the top left, with X to the right and Y down.',
                ),
                criteria: ui(
                  'Try every ending from the start. Verify locked exits, required interactions and collision boundaries.',
                ),
              })
            }
          >
            {ui('World brief')}
          </button>
        )}
        <button className="sf-btn" disabled={stages.length >= 500} onClick={create}>
          <Plus />
          {ui('New room')}
        </button>
        <button
          className="sf-btn primary"
          disabled={!p.start}
          onClick={() => p.start && play({ start: p.start, plan: p })}
        >
          <Play />
          {ui('Play world')}
        </button>
      </PlanningHeader>
      {!stage ? (
        <section className="wm-empty">
          <div>
            <div className="wm-motif" aria-hidden="true">
              <Map />
              <ChevronRight />
              <Route />
              <ChevronRight />
              <Flag />
            </div>
            <h2>{ui('Sketch your first route')}</h2>
            <p>
              {ui('Name the places a player will visit. Use the same starting room to sketch a second path.')}
            </p>
            <div className="pl-actions">
              <button className="sf-btn primary" onClick={() => open('outline')}>
                <Route />
                {ui('Sketch routes')}
              </button>
              <button className="sf-btn" onClick={create}>
                <Plus />
                {ui('Add one room')}
              </button>
              <button className="pl-link" onClick={chat}>
                {ui('Chat')}
                <ArrowUpRight />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="wm-main" data-side={expanded}>
          {expanded && (
            <aside className="wm-rooms">
              <div className="sf-line spread">
                <h3>
                  {ui('Rooms')} · {stages.length}
                </h3>
                <button className="ic" aria-label={ui('Hide rooms')} onClick={() => show(false)}>
                  <PanelLeft />
                </button>
              </div>
              <label className="sf-search">
                <Search />
                <input
                  type="search"
                  aria-label={ui('Search rooms')}
                  placeholder={ui('Search rooms')}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <div className="sf-scroll">
                {list.map(({ scene: s, room }) => (
                  <button
                    key={s.id}
                    className="pl-item"
                    aria-pressed={stage.scene.id === s.id}
                    onClick={() => {
                      w.selectScene(s.id);
                      select('');
                    }}
                    onDoubleClick={() => w.setRoomMode('room')}
                  >
                    <i
                      style={{ background: biomes[room.palette][1], borderColor: biomes[room.palette][2] }}
                    />
                    <span>
                      <b>{s.title || ui('Untitled')}</b>
                      <small>
                        {s.chapter || ui(types[s.kind])} · {room.width} × {room.height}
                      </small>
                    </span>
                    {s.id === p.start && <Flag className="push" />}
                  </button>
                ))}
                {!list.length && <small>{ui('No matching rooms')}</small>}
              </div>
            </aside>
          )}
          <div className="wm-center">
            <div className="pl-bar">
              {!expanded && (
                <button className="ic" aria-label={ui('Show rooms')} onClick={() => show(true)}>
                  <PanelLeft />
                </button>
              )}
              <div className="pl-segment">
                <button
                  aria-pressed={!editing}
                  onClick={() => {
                    w.setRoomMode('map');
                    show(undefined);
                    select('');
                  }}
                >
                  <Map />
                  {ui('World map')}
                </button>
                <button
                  aria-pressed={editing}
                  onClick={() => {
                    w.setRoomMode('room');
                    show(undefined);
                    select('');
                  }}
                >
                  <Grid2x2 />
                  {ui('Room')}
                </button>
              </div>
              <select
                className="wm-room-select"
                aria-label={ui('Current room')}
                value={stage.scene.id}
                onChange={(e) => {
                  w.selectScene(e.target.value);
                  select('');
                }}
              >
                {stages.map(({ scene: s }) => (
                  <option key={s.id} value={s.id}>
                    {s.title || ui('Untitled')}
                  </option>
                ))}
              </select>
              {editing && (
                <button className="sf-btn push" onClick={() => play({ start: stage.scene.id, plan: p })}>
                  <Play />
                  {ui('Test room')}
                </button>
              )}
            </div>
            {editing ? (
              <>
                <div className="wm-tray" role="toolbar" aria-label={ui('Place objects')}>
                  <button
                    title={ui('Select')}
                    aria-label={ui('Select')}
                    aria-pressed={!tool}
                    onClick={() => select('')}
                  >
                    <MousePointer2 />
                  </button>
                  {propKinds.map((kind) => {
                    const Icon = symbols[kind];
                    return (
                      <button
                        key={kind}
                        title={ui(featureNames[kind])}
                        aria-label={ui(featureNames[kind])}
                        aria-pressed={tool === kind}
                        disabled={full}
                        onClick={() => {
                          arm(tool === kind ? undefined : kind);
                          tell('');
                          w.selectPoint('');
                        }}
                      >
                        <Icon style={{ color: colors[kind] }} />
                        <span>{ui(featureNames[kind])}</span>
                      </button>
                    );
                  })}
                </div>
                <RoomBoard
                  key={stage.scene.id}
                  w={w}
                  stage={stage}
                  choose={select}
                  clickTile={add}
                  move={move}
                  placing={!!tool}
                  selected={w.point}
                />
                {tool ? (
                  <div className="wm-foot">
                    <MapPin />
                    <span>{message || ui('Choose a tile to place') + ' · ' + ui(featureNames[tool])}</span>
                    <button
                      className="sf-btn push"
                      onClick={() =>
                        add({ x: Math.floor(stage.room.width / 2), y: Math.floor(stage.room.height / 2) })
                      }
                    >
                      {ui('Place at centre')}
                    </button>
                    <button className="ic" aria-label={ui('Cancel')} onClick={() => select('')}>
                      <X />
                    </button>
                  </div>
                ) : (
                  <div className="wm-foot">
                    <select
                      value={w.point}
                      onChange={(e) => select(e.target.value)}
                      aria-label={ui('Room contents')}
                    >
                      <option value="">
                        {ui('Room contents')} · {stage.room.features.length + stage.exits.length + 1}
                      </option>
                      <option value="spawn">{ui('Player spawn')}</option>
                      {stage.exits.map((d, i) => (
                        <option value={d.edge.id} key={d.edge.id}>
                          {ui('Exit')} {i + 1} · {d.edge.label}
                        </option>
                      ))}
                      {stage.room.features.map((f) => (
                        <option key={f.id} value={f.id}>
                          {ui(featureNames[f.kind])} · {f.title}
                        </option>
                      ))}
                    </select>
                    {problems.length ? (
                      <button
                        className="pl-link danger push"
                        title={problems.join(', ')}
                        onClick={() => openInsights(w, 'checks', stage.scene.id)}
                      >
                        <TriangleAlert />
                        {ui('Blocked')} · {problems.length}
                      </button>
                    ) : (
                      <small className="push">{ui('Drag or use arrow keys to move')}</small>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <WorldMap
                  w={w}
                  selected={stage.scene.id}
                  connect={linking ? connect : undefined}
                  stages={stages}
                  move={(id, pos) =>
                    w.edit((plan) =>
                      setRoom(plan, id, { ...stages.find((s) => s.scene.id === id)!.room, ...pos }),
                    )
                  }
                />
                <div className="wm-foot">
                  {linking ? (
                    <>
                      <button
                        className="sf-btn"
                        onClick={() => {
                          link(false);
                          tell('');
                        }}
                      >
                        {ui('Cancel')}
                      </button>
                      <small role="status">{message || ui('Select a destination room')}</small>
                    </>
                  ) : (
                    <>
                      {stage.scene.kind !== 'ending' && stages.length > 1 && (
                        <button className="sf-btn" onClick={() => link(true)}>
                          <Route />
                          {ui('Connect rooms')}
                        </button>
                      )}
                      <small>{ui('Drag rooms to arrange them. Double-click to edit.')}</small>
                    </>
                  )}
                  <button className="pl-link push" onClick={() => openInsights(w, 'checks')}>
                    {ui('Check routes')}
                    <ArrowUpRight />
                  </button>
                </div>
              </>
            )}
          </div>
          <RoomInspector
            key={stage.scene.id + w.point}
            {...props}
            stage={stage}
            update={update}
            sceneEdit={sceneEdit}
            properties={() => open('properties')}
            move={move}
            add={create}
          />
        </div>
      )}
      {panel === 'properties' && stage && (
        <SceneProperties local={w} scene={stage.scene} close={() => open(undefined)} add={create} />
      )}
      {(panel === 'create' || panel === 'outline') && (
        <Sketch w={w} stage={stage} outline={panel === 'outline'} close={() => open(undefined)} />
      )}
    </div>
  );
}
