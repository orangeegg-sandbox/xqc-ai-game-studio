import { useState } from 'react';
import { enabled } from '../../projects/connectors.mjs';
import { Settings2 } from 'lucide-react';
import { useText } from '../language';
import { type Plan, upload } from './api';
import { imageChoice, useProviders, type ImageProvider, type Catalog } from './ProviderState';
import { ImageInput } from './ui';

export type ImageRequest = { provider: ImageProvider; ticket?: string };
type Ticket = { ticket: string; folder: string };
export type ImageResult = Partial<Ticket> & { blob?: string; art?: string; encoded?: string; media?: string };
export async function normaliseImage(project: string, result: ImageResult, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!result.encoded) return result;
  const bytes = Uint8Array.from(atob(result.encoded), (c) => c.charCodeAt(0));
  const { blob } = await upload(project, new File([bytes], 'generated', { type: result.media }));
  signal.throwIfAborted();
  return { blob };
}

export function ImageSelect({
  value,
  onChange,
  tools,
  disabled,
}: {
  value: ImageProvider;
  onChange: (next: ImageProvider) => void;
  tools?: Partial<Catalog['tools']>;
  disabled?: boolean;
}) {
  const ui = useText(),
    p = useProviders();
  return (
    <div className="sf-field">
      {ui('Provider')}
      <span className="sf-line">
        <select
          aria-label={ui('Provider')}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as ImageProvider)}
        >
          <option value="manual">{ui('Copy or use web chat')}</option>
          <option value="codex">Codex Image</option>
          <option value="agy">AGY · Gemini / Nano Banana</option>
          <option value="gemini">Gemini API · {tools?.gemini ?? 'Nano Banana'}</option>
        </select>
        <button
          type="button"
          className="ic"
          aria-label={ui('Providers')}
          title={ui('Providers')}
          onClick={() => p.show(true)}
        >
          <Settings2 />
        </button>
      </span>
    </div>
  );
}

// A pending interactive job remains tied to the source that opened it. The
// next click collects a local file, never starts a second model request.
export function useImageSource(project: string, plan: Plan, scope: string, accept: (blob: string) => void) {
  const p = useProviders(),
    ui = useText();
  const [override, select] = useState<ImageProvider>();
  const [work, set] = useState<Ticket & { scope: string }>();
  const pending = work?.scope === scope ? work : undefined;
  const tools = p.catalog?.tools;
  const provider = pending ? 'agy' : (override ?? imageChoice(p.prefs.image, tools, plan));
  const manual = provider === 'manual';
  const disabled = !manual && (!tools?.[provider] || !enabled(plan, provider, 'image'));
  const action = pending
    ? ui('Collect PNG')
    : provider === 'agy'
      ? ui('Open in AGY')
      : provider === 'gemini'
        ? ui('Generate with Gemini')
        : ui('Generate with Codex');
  function receive(result?: ImageResult) {
    if (result?.folder && result.ticket) {
      set({ folder: result.folder, ticket: result.ticket, scope });
      return;
    }
    const blob = result?.art ?? result?.blob;
    if (blob) {
      set(undefined);
      accept(blob);
    }
  }
  const control = (
    <>
      <ImageSelect value={provider} onChange={select} tools={tools} disabled={!!pending} />
      {manual && <ImageInput id={project} label={ui('Import result')} done={(blob) => accept(blob)} />}
      {disabled && (
        <small className="problem">
          {ui('Provider unavailable. Check Providers or choose manual import.')}
        </small>
      )}
      {pending && (
        <div className="pc-pending">
          <small>{ui('Save candidate.png in the AGY folder, then collect it here.')}</small>
          <code>{pending.folder}</code>
          <button className="chat-link" type="button" onClick={() => set(undefined)}>
            {ui('Dismiss handoff')}
          </button>
        </div>
      )}
    </>
  );
  return {
    provider,
    disabled,
    control,
    manual,
    action,
    receive,
    request: { provider, ticket: pending?.ticket },
    pending,
  };
}
