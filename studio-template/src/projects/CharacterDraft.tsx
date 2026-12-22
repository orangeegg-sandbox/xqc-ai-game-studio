import { useState } from 'react';
import { ArrowRight, Check, FileImage, LoaderCircle, Sparkles, WandSparkles } from 'lucide-react';
import { type Plan } from './api';
import { TraceCharacter } from './TraceCharacter';
import { Field, ImageInput, Picture, useImage } from './ui';

export type Character = NonNullable<Plan['sprites']>['characters'][number];
export type Version = Character['versions'][number];
export type Slot = Character['slot'];
export type Tools = { available: boolean; version?: string; ai: boolean };
export const names = { traveler: '旅人', keeper: '村民' };
export const defaults = { traveler: '燈旅人 · Akari', keeper: '燈婆婆' };
export const concept = 'a87b43c8ae8739194f96c01558f216438d6afeabf87bab889b779bcaa6b28069';
type Inputs = {
  slot: Slot;
  name: string;
  character?: string;
  accent: string | null;
  cloth: string | null;
  art?: string;
  reference?: string;
};
type Props = {
  id: string;
  plan: Plan;
  tools?: Tools;
  character?: Character;
  base?: Version;
  initial: Slot;
  reference?: string;
  busy: string;
  build: (values: Inputs) => void;
  generate: (slot: Slot, prompt: string, reference?: string) => Promise<string | undefined>;
};

const swatches = ['c51b2c', 'da7528', '027974', '345cbb', '9f396d'];
function ColorChoice({
  label,
  value,
  pick,
}: {
  label: string;
  value: string | null;
  pick: (s: string | null) => void;
}) {
  return (
    <div className="sc-choices">
      <span>{label}</span>
      <button type="button" className="sc-original" onClick={() => pick(null)} aria-pressed={!value}>
        原色
      </button>
      {swatches.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={label + ' #' + hex}
          className="sc-dot"
          style={{ backgroundColor: '#' + hex }}
          onClick={() => pick(hex)}
          aria-pressed={value === hex}
        >
          {value === hex && <Check />}
        </button>
      ))}
      <label className="sc-other" title="自訂顏色">
        <input
          type="color"
          aria-label={label + '自訂顏色'}
          value={'#' + (value ?? 'a64d46')}
          onChange={(e) => pick(e.target.value.slice(1))}
        />
      </label>
    </div>
  );
}
function draftHint(slot: Slot, photo?: string) {
  if (photo !== concept) return '';
  return slot === 'traveler'
    ? '以橋左側的藍色高馬尾旅人為主角，保留紅圍巾、短披風、金色包扣和棕色長靴。'
    : '茶屋門邊的銀髮婆婆。保留紅髮簪、米色和服、交疊的雙手及梅花裙襬。';
}
export function CharacterDraft({
  id,
  plan,
  tools,
  character,
  base,
  initial,
  reference,
  busy,
  build,
  generate,
}: Props) {
  const [slot, setSlot] = useState(initial);
  const [name, rename] = useState(character?.name ?? defaults[initial]);
  const options = plan.reviews
    .flatMap((r) => r.versions.filter((v) => v.side === 'A').map((v) => ({ key: v.blob, name: v.label })))
    .concat(
      plan.boards.flatMap((b) =>
        b.cards.flatMap((c) => (c.image ? [{ key: c.image, name: c.title || b.title }] : [])),
      ),
    )
    .filter((v, i, a) => a.findIndex((k) => k.key === v.key) === i);
  const ref = reference ?? base?.reference ?? options[0]?.key;
  const [photo, choose] = useState<string | undefined>(ref);
  const [mode, setMode] = useState<'hotaru' | 'custom' | 'trace' | 'ai'>(
    base?.layout === 'custom' ? 'custom' : reference && reference !== concept ? 'trace' : 'hotaru',
  );
  const [traced, cutout] = useState<{ blob: string; reference?: string }>();
  const [custom, store] = useState(base?.layout === 'custom' ? base.art : undefined);
  const [result, generated] = useState<string>();
  const resultUrl = useImage(id, result);
  const [prompt, describe] = useState(base?.prompt ?? draftHint(initial, ref));
  const [accent, dye] = useState<string | null>(base?.accent ?? null);
  const [cloth, paint] = useState<string | null>(base?.cloth ?? null);
  const art =
    mode === 'custom' ? custom : mode === 'ai' ? result : mode === 'trace' ? traced?.blob : undefined;
  const tracing = mode === 'trace' && !traced;
  const ai = mode === 'ai' && !result;
  const instruction =
    slot === 'traveler' ? '橫排三個等寬格，依次為右側、正面、背面。' : '一個站立的全身角色。';
  return (
    <fieldset className="sf-stack" disabled={!!busy}>
      <div className="sc-ident">
        <fieldset disabled={!!character}>
          <Field label="角色名稱" value={name} update={rename} max={64} />
        </fieldset>
        <label className="sf-field">
          動畫類型
          <select
            value={slot}
            disabled={!!character}
            onChange={(e) => {
              const next = e.target.value as Slot;
              if (name === defaults[slot]) rename(defaults[next]);
              if (prompt === draftHint(slot, photo)) describe(draftHint(next, photo));
              setSlot(next);
              store(undefined);
              generated(undefined);
              cutout(undefined);
              dye(null);
              paint(null);
            }}
          >
            <option value="traveler">旅人 · 四向行走</option>
            <option value="keeper">村民 · 待機</option>
          </select>
        </label>
      </div>
      {base?.origin === 'aseprite' && (
        <small>重新生成會從立繪開始，手繪修改仍保留在原版本。要繼續手繪，請用「在 Aseprite 編輯」。</small>
      )}
      <div className="sc-tabs" aria-label="選擇原稿來源">
        {(
          [
            ['hotaru', '螢火橋原稿'],
            ['trace', '概念取樣'],
            ['custom', '匯入立繪'],
            ['ai', 'AI 生成原稿'],
          ] as const
        ).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>
            {label}
          </button>
        ))}
      </div>
      {tracing ? (
        <TraceCharacter
          key={slot}
          id={id}
          choices={options}
          initial={photo}
          slot={slot}
          finish={(blob, reference) => cutout({ blob, reference })}
        />
      ) : ai ? (
        <div className="sc-draft-art">
          <div className="sc-ai-ref">
            <div className="sc-keyart">
              {photo ? <Picture id={id} blob={photo} alt="AI 角色參考" /> : <FileImage />}
            </div>
            <label className="sf-field">
              參考圖
              <select
                value={photo ?? ''}
                onChange={(e) => {
                  if (prompt === draftHint(slot, photo)) describe(draftHint(slot, e.target.value));
                  choose(e.target.value || undefined);
                }}
              >
                <option value="">只用文字</option>
                {photo && !options.some((o) => o.key === photo) && (
                  <option value={photo}>上載的參考圖</option>
                )}
                {options.map((v) => (
                  <option value={v.key} key={v.key}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <ImageInput
              id={id}
              label="選取其他概念圖"
              done={(v) => {
                if (prompt === draftHint(slot, photo)) describe('');
                choose(v);
              }}
            />
          </div>
          <div className="sf-stack">
            <Field
              label="角色描述"
              rows={5}
              value={prompt}
              hint="要畫誰？保留哪些髮型、輪廓、衣飾或配色？"
              update={describe}
              max={1800}
            />
            <small>輸出透明背景。{instruction}</small>
            <p className="sf-info">
              {!tools
                ? '正在檢查本機工具…'
                : tools.ai
                  ? '實驗功能。只送出描述和選定的參考圖，使用現有 Codex 額度。部分會話未能交回 PNG，沒有自動重試。'
                  : '這部電腦沒有可用的 Codex 圖像接駁，可先匯入立繪。'}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="sc-keyart">
            {mode === 'hotaru' ? (
              <img className={'sc-built-in ' + slot} src="/hotaru-poses.png" alt="螢火橋角色原稿" />
            ) : art ? (
              <Picture id={id} blob={art} alt="角色原稿" />
            ) : (
              <FileImage />
            )}
          </div>
          {mode === 'trace' && traced && (
            <button className="sc-text" type="button" onClick={() => cutout(undefined)}>
              重新取樣
            </button>
          )}
          {mode === 'custom' && (
            <div className="sf-line">
              <ImageInput id={id} label="上載立繪" done={(v) => store(v)} />
              <small>{instruction}請使用透明或單色背景，角色之間保留空白。</small>
            </div>
          )}
          {result && mode === 'ai' && (
            <div className="sf-line">
              {resultUrl && (
                <a className="sf-btn" href={resultUrl} download="character-art.png">
                  下載原稿
                </a>
              )}
              <button type="button" className="sc-text" onClick={() => generated(undefined)}>
                返回描述
              </button>
            </div>
          )}
          <ColorChoice
            label={mode === 'hotaru' ? (slot === 'traveler' ? '圍巾' : '腰帶') : '紅色部分'}
            value={accent}
            pick={dye}
          />
          {slot === 'traveler' && (
            <ColorChoice label={mode === 'hotaru' ? '外衣' : '深藍部分'} value={cloth} pick={paint} />
          )}
        </>
      )}
      {tools && !tools.available && !ai && (
        <p role="alert" className="problem">
          找不到 Aseprite 1.3 或以上版本。請查看 Aseprite 連接設定。
        </p>
      )}
      {!tracing && (
        <div className="sf-line spread sc-generate">
          <small>
            {ai
              ? 'Codex · 單張原稿'
              : 'Aseprite · 64 × 64 · ' + (slot === 'traveler' ? '128' : '8') + ' 格 · 本機生成'}
          </small>
          {ai ? (
            <button
              type="button"
              className="sf-btn primary"
              disabled={!tools?.ai || !prompt.trim()}
              onClick={async () => {
                const output = await generate(slot, prompt, photo);
                if (output) generated(output);
              }}
            >
              <Sparkles />用 Codex 生成原稿
            </button>
          ) : (
            <button
              type="button"
              className="sf-btn primary"
              onClick={() =>
                build({
                  name: name.trim(),
                  slot,
                  character: character?.id,
                  art,
                  accent,
                  cloth,
                  reference:
                    mode === 'trace'
                      ? traced?.reference
                      : mode === 'custom' && art === base?.art
                        ? base?.reference
                        : undefined,
                })
              }
              disabled={!tools?.available || !name.trim() || (mode !== 'hotaru' && !art)}
            >
              {busy ? <LoaderCircle className="animate-spin" /> : <WandSparkles />}生成動畫
              <ArrowRight />
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
