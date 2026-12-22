import { Copy, Eye, EyeOff, RotateCcw, Trash2 } from 'lucide-react';
import { copyLimits } from '../../projects/hud.mjs';
import { uid, type GameLayout, type HudScreen } from './api';
import { useText } from '../language';
import { LabelIcon } from './HudCatalogs';
import { Field as TextField } from './ui';
import {
  contentKeys,
  fields,
  moveLayer,
  patchLayer,
  positionOf,
  sizes,
  type Caption,
  type Widget,
} from './hud-layout';

export const themes = ['indigo', 'cedar', 'paper'] as const;
const accents = ['amber', 'mint', 'rose', 'sky'] as const;
const themeNames = { indigo: 'Indigo', cedar: 'Cedar', paper: 'Rice paper' } as const;
const accentNames = { amber: 'Amber', mint: 'Mint', rose: 'Rose', sky: 'Sky' } as const;
const styles = { plain: 'Plain', plate: 'Framed', seal: 'Stamp' } as const;
type Props = {
  design: GameLayout;
  assets: boolean;
  local: import('./workspace').Workspace;
  defaults: GameLayout;
  screen: HudScreen;
  selected: string;
  change: (d: GameLayout, key?: string) => void;
  select: (id: string) => void;
};

function Slider({
  label,
  value,
  min,
  max,
  update,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  update: (value: number) => void;
}) {
  return (
    <label className="gu-slider">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={5}
        value={value}
        aria-label={label}
        aria-valuetext={value + '%'}
        onChange={(e) => update(Number(e.target.value))}
      />
      <output>{value}%</output>
    </label>
  );
}

export function HudInspector({
  design,
  defaults,
  screen,
  selected: id,
  change,
  select,
  assets,
  local,
}: Props) {
  const ui = useText();
  const p = positionOf(design, id, screen)!;
  const label = design.labels.find((c) => c.id === id);
  const shared = id === 'objective' || id === 'action' || id === 'tools' || id === 'dialogue';
  const override = design.placements.find((p) => p.widget === id && p.screen === screen);
  function localPosition(checked: boolean) {
    if (!shared) return;
    const { x, y, scale } = p;
    change({
      ...design,
      placements: checked
        ? [...design.placements, { screen, widget: id, x, y, scale }]
        : design.placements.filter((item) => item !== override),
    });
  }
  const toggle = id === 'hint' || id === 'objective' || (label && assets);
  const hidden = id === 'hint' || id === 'objective' ? design.widgets[id].hidden : label?.hidden;
  const keys = contentKeys(screen, id);
  const updateLabel = (props: Partial<Caption>, batch?: string) =>
    change({ ...design, labels: design.labels.map((v) => (v.id === id ? { ...v, ...props } : v)) }, batch);
  function reset() {
    const original = defaults.widgets[id as Widget];
    if (override) localPosition(false);
    else if (label) updateLabel({ x: 50, y: 50, scale: 100 });
    else change({ ...design, widgets: { ...design.widgets, [id]: original } });
  }
  function duplicate() {
    if (!label || design.labels.length >= 24) return;
    const next = { ...label, id: uid(), y: label.y < 84 ? label.y + 12 : label.y - 12 };
    change({ ...design, labels: [...design.labels, next] });
    select(next.id);
  }
  return (
    <>
      <div className="gu-pane-title">
        <small>{shared && !override ? ui('Shared across screens') : ui('This screen')}</small>
        <div className="sf-line">
          {toggle && (
            <button
              className="ic"
              aria-label={ui('Show layer')}
              title={ui('Show layer')}
              aria-pressed={!hidden}
              onClick={() => change(patchLayer(design, id, screen, { hidden: !hidden }))}
            >
              {hidden ? <EyeOff /> : <Eye />}
            </button>
          )}
          {label && (
            <>
              <button
                className="ic"
                title={ui('Duplicate label')}
                aria-label={ui('Duplicate label')}
                onClick={duplicate}
                disabled={design.labels.length >= 24}
              >
                <Copy />
              </button>
              <button
                className="ic danger"
                aria-label={ui('Delete label')}
                title={ui('Delete label')}
                onClick={() => change({ ...design, labels: design.labels.filter((c) => c.id !== id) })}
              >
                <Trash2 />
              </button>
            </>
          )}
          <button className="ic" aria-label={ui('Reset layer')} title={ui('Reset layer')} onClick={reset}>
            <RotateCcw />
          </button>
        </div>
      </div>
      {(keys.length > 0 || label) && (
        <div className="gu-properties">
          {keys.map((key) => (
            <TextField
              key={key}
              label={ui(fields[key])}
              value={design.copy[key]}
              max={copyLimits[key]}
              rows={copyLimits[key] > 70 ? 3 : 0}
              update={(value) => change({ ...design, copy: { ...design.copy, [key]: value } }, 'copy:' + key)}
            />
          ))}
          {label && (
            <>
              <TextField
                label={ui('Layer name')}
                max={60}
                value={label.name ?? ''}
                hint={ui('Optional')}
                update={(name) => updateLabel({ name }, 'name:' + id)}
              />
              {assets && <LabelIcon key={label.id} local={local} art={label} change={updateLabel} />}
              <TextField
                label={label.iconOnly ? ui('Alt text') : ui('Text')}
                value={label.text}
                update={(text) => updateLabel({ text }, 'label:' + id)}
                max={72}
                rows={2}
              />
              <div className="gu-segments" role="group" aria-label={ui('Label style')}>
                {(['plate', 'plain', 'seal'] as const).map((style) => (
                  <button
                    key={style}
                    aria-pressed={label.style === style}
                    onClick={() => updateLabel({ style })}
                  >
                    {ui(styles[style])}
                  </button>
                ))}
              </div>
            </>
          )}
          {id === 'title' && (
            <label className="sf-line">
              <input
                type="checkbox"
                checked={design.showTitle}
                onChange={(e) => change({ ...design, showTitle: e.target.checked })}
              />
              {ui('Show title on launch')}
            </label>
          )}
          {id === 'objective' && (
            <label className="sf-line">
              <input
                type="checkbox"
                checked={design.waypoints}
                onChange={(e) => change({ ...design, waypoints: e.target.checked })}
              />
              {ui('Show objective marker')}
            </label>
          )}
        </div>
      )}
      <div className="gu-properties">
        <div className="sf-line spread">
          <h4>{ui('Position')}</h4>
          {shared && (
            <label className="sf-line">
              <input type="checkbox" checked={!!override} onChange={(e) => localPosition(e.target.checked)} />
              {ui('This screen only')}
            </label>
          )}
        </div>
        <div className="gu-transform">
          <div className="gu-anchor" role="group" aria-label={ui('Alignment')}>
            {sizes.map((where, k) => {
              const x = (k % 3) * 50,
                y = Math.floor(k / 3) * 50;
              return (
                <button
                  type="button"
                  key={where}
                  title={ui(where)}
                  aria-label={ui(where)}
                  aria-pressed={p.x === x && p.y === y}
                  onClick={() => change(moveLayer(design, id, screen, x, y))}
                >
                  <i />
                </button>
              );
            })}
          </div>
          <div className="gu-numbers">
            {(['x', 'y'] as const).map((axis) => (
              <label key={axis}>
                {axis.toUpperCase()}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  aria-label={axis === 'x' ? ui('Position X') : ui('Position Y')}
                  value={p[axis]}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    change(
                      moveLayer(design, id, screen, axis === 'x' ? v : p.x, axis === 'y' ? v : p.y),
                      'axis:' + id + axis,
                    );
                  }}
                />
                %
              </label>
            ))}
          </div>
        </div>
        <Slider
          label={ui('Layer size')}
          min={80}
          max={140}
          value={p.scale}
          update={(scale) => change(patchLayer(design, id, screen, { scale }), 'size:' + id)}
        />
      </div>
      <div className="gu-properties gu-theme">
        <h4>{ui('Shared style')}</h4>
        <div className="gu-theme-list" role="group" aria-label={ui('UI theme')}>
          {themes.map((theme) => (
            <button
              key={theme}
              type="button"
              aria-pressed={theme === design.theme}
              onClick={() => change({ ...design, theme })}
            >
              <i data-tone={theme} aria-hidden="true">
                <span>Aa</span>
              </i>
              {ui(themeNames[theme])}
            </button>
          ))}
        </div>
        <div className="sf-line spread">
          <span>{ui('Accent')}</span>
          <div className="gu-swatches" role="group" aria-label={ui('Accent')}>
            {accents.map((accent) => (
              <button
                key={accent}
                type="button"
                data-tone={accent}
                title={ui(accentNames[accent])}
                aria-label={ui(accentNames[accent])}
                aria-pressed={accent === design.accent}
                onClick={() => change({ ...design, accent })}
              />
            ))}
          </div>
        </div>
        <Slider
          label={ui('Text size')}
          min={90}
          max={135}
          value={design.textScale}
          update={(textScale) => change({ ...design, textScale }, 'textScale')}
        />
      </div>
    </>
  );
}
