import type { GameLayout, HudScreen } from './api';
import type { Label } from '../language';

export type Widget = keyof GameLayout['widgets'];
export type Field = keyof GameLayout['copy'];
export type Layer = GameLayout['widgets']['title'];
export type Caption = GameLayout['labels'][number];
export const widgetNames: Record<Widget, Label> = {
  title: 'Title & crest',
  start: 'Start button',
  tools: 'Game controls',
  objective: 'Quest tracker',
  action: 'Action prompt',
  dialogue: 'Dialogue box',
  pause: 'Pause menu',
  ending: 'Ending panel',
  hint: 'Key hints',
};
export const fields: Record<Field, Label> = {
  moveHint: 'Move label',
  useHint: 'Interact label',
  resetHint: 'Restart label',
  audioHint: 'Sound label',
  helpHint: 'Help label',
  captureHint: 'Camera label',
  title: 'Game name',
  subtitle: 'Subtitle',
  begin: 'Start label',
  arrival: 'Objective',
  crossing: 'Objective',
  shrine: 'Objective',
  complete: 'Completed objective',
  approach: 'Approach prompt',
  talk: 'Talk prompt',
  ignite: 'Light prompt',
  pray: 'Wish prompt',
  next: 'Continue label',
  keeperName: 'Speaker',
  keeperLine: 'Dialogue line',
  lightLine: 'Dialogue line',
  shrineName: 'Speaker',
  wishLine: 'Dialogue line',
  pauseTitle: 'Menu title',
  help: 'Instructions',
  resume: 'Resume label',
  endTitle: 'Ending title',
  endLine: 'Ending text',
  restart: 'Restart label',
  roam: 'Stay label',
};
export { screenInfo, screens } from '../../projects/hud-screens.mjs';
export const sizes = [
  'Top left',
  'Top centre',
  'Top right',
  'Middle left',
  'Centre',
  'Middle right',
  'Bottom left',
  'Bottom centre',
  'Bottom right',
] as const;
export function contentKeys(screen: HudScreen, id: string): Field[] {
  if (id === 'dialogue') {
    if (screen === 'keeper') return ['keeperName', 'keeperLine', 'next'];
    if (screen === 'wish') return ['shrineName', 'wishLine', 'next'];
    return ['title', 'lightLine', 'next'];
  }
  if (id === 'action')
    return ['approach', screen === 'arrival' ? 'talk' : screen === 'crossing' ? 'ignite' : 'pray'];
  if (id === 'objective')
    return screen === 'shrine'
      ? ['title', 'shrine', 'complete']
      : ['title', screen === 'crossing' ? 'crossing' : 'arrival'];
  return (
    (
      {
        title: ['title', 'subtitle'],
        start: ['begin'],
        objective: ['title'],
        tools: ['audioHint', 'helpHint', 'captureHint'],
        hint: ['moveHint', 'useHint', 'resetHint'],
        action: ['approach'],
        dialogue: ['next'],
        pause: ['pauseTitle', 'help', 'resume'],
        ending: ['endTitle', 'endLine', 'roam', 'restart'],
      } as Record<Widget, Field[]>
    )[id as Widget] ?? []
  );
}
export function positionOf(design: GameLayout, id: string, screen: HudScreen): Layer | undefined {
  const override = design.placements.find((p) => p.widget === id && p.screen === screen);
  if (override) return override;
  return Object.hasOwn(design.widgets, id)
    ? design.widgets[id as Widget]
    : design.labels.find((label) => label.id === id);
}
export function patchLayer(
  design: GameLayout,
  id: string,
  screen: HudScreen,
  changes: Partial<Layer> & { hidden?: boolean },
): GameLayout {
  if (!Object.hasOwn(design.widgets, id))
    return {
      ...design,
      labels: design.labels.map((label) => (label.id === id ? { ...label, ...changes } : label)),
    };
  const override = design.placements.find((p) => p.widget === id && p.screen === screen);
  if (override && changes.hidden === undefined)
    return {
      ...design,
      placements: design.placements.map((p) => (p === override ? { ...p, ...changes } : p)),
    };
  return { ...design, widgets: { ...design.widgets, [id]: { ...design.widgets[id as Widget], ...changes } } };
}
export function moveLayer(design: GameLayout, id: string, screen: HudScreen, x: number, y: number) {
  const clamp = (v: number) => Math.round(Math.max(0, Math.min(100, v)));
  return patchLayer(design, id, screen, { x: clamp(x), y: clamp(y) });
}
