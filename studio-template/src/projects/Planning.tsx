import { useState, type ReactNode } from 'react';
import { Undo2, Redo2, Map, Activity } from 'lucide-react';
import type { StudioTab } from '../components/TopBar';
import { useText } from '../language';
import type { Workspace } from './workspace';
import type { Scene, Room, Link } from './api';
import './planning.css';

export type DesignProps = {
  w: Workspace;
  navigate: (tab: StudioTab, target?: string) => void;
  chat: () => void;
};
export type Tile = { x: number; y: number };
export type Exit = Tile & { edge: Link };
export type Stage = { scene: Scene; room: Room; exits: Exit[] };
export const featureNames = {
  character: 'Character',
  encounter: 'Encounter',
  objective: 'Objective',
  prop: 'Prop',
  camera: 'Camera',
  wall: 'Wall',
} as const;
export const paletteNames = {
  grove: 'Grove',
  river: 'River',
  clay: 'Clay',
  slate: 'Stone',
  night: 'Night',
} as const;
export function openWorld(w: Workspace, scene: string, point = '') {
  w.selectScene(scene);
  w.selectPoint(point);
  w.setRoomMode('room');
  w.setStoryMode('world');
}
export function openInsights(w: Workspace, tab: Workspace['insight'], subject = '') {
  w.inspect(tab);
  w.selectSubject(subject);
  w.setStoryMode('intelligence');
}
export function PlanningHeader({ w, children }: { w: Workspace; children?: ReactNode }) {
  const ui = useText();
  const modes = {
    story: 'Story & Events',
    mechanics: 'Mechanics & Hit-Juice',
    world: 'World Editor',
    intelligence: 'Project Intelligence',
  } as const;
  return (
    <div className="pl-head">
      <div className="pl-segment">
        {(Object.keys(modes) as (keyof typeof modes)[]).map((k) => (
          <button key={k} aria-pressed={w.storyMode === k} onClick={() => w.setStoryMode(k)}>
            {k === 'world' ? <Map /> : k === 'intelligence' ? <Activity /> : null}
            {ui(modes[k])}
          </button>
        ))}
      </div>
      <div className="sf-line push">
        <button
          className="ic"
          title={ui('Undo')}
          aria-label={ui('Undo')}
          disabled={!w.editor.canUndo}
          onClick={() => w.editor.step(true)}
        >
          <Undo2 />
        </button>
        <button
          className="ic"
          title={ui('Redo')}
          aria-label={ui('Redo')}
          disabled={!w.editor.canRedo}
          onClick={() => w.editor.step(false)}
        >
          <Redo2 />
        </button>
        {children}
      </div>
    </div>
  );
}

export function NumberField({
  label,
  value,
  min = 0,
  max = 10000,
  update,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  update: (n: number) => void;
}) {
  const [draft, write] = useState<string>();
  return (
    <label className="sf-field">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(e) => write(e.target.value)}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isInteger(n) && n >= min && n <= max && n !== value) update(n);
          write(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            write(undefined);
            e.preventDefault();
          }
        }}
      />
    </label>
  );
}
