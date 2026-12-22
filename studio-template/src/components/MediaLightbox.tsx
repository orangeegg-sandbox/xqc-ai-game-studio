import { useText } from '../language';
import React, { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut, Volume2, FileText } from 'lucide-react';

export interface MediaLightboxPayload {
  src?: string;
  title: string;
  subtitle?: string;
  kind?: 'image' | 'audio' | 'file';
}

const LIGHTBOX_EVENT = 'studio:open-lightbox';

export function openMediaLightbox(payload: MediaLightboxPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<MediaLightboxPayload>(LIGHTBOX_EVENT, { detail: payload }));
}

export const MediaLightbox: React.FC = () => {
  const ui = useText();
  const [payload, setPayload] = useState<MediaLightboxPayload | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const ce = e as CustomEvent<MediaLightboxPayload>;
      if (ce.detail) {
        setPayload(ce.detail);
        setZoomed(false);
      }
    };
    window.addEventListener(LIGHTBOX_EVENT, onOpen);
    return () => window.removeEventListener(LIGHTBOX_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setPayload(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [payload]);

  if (!payload) return null;

  const isAudio =
    payload.kind === 'audio' ||
    Boolean(payload.src && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(payload.src));
  const isImage = !isAudio && Boolean(payload.src);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${payload.title}`}
      className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6"
      onClick={() => setPayload(null)}
    >
      <div
        className="relative max-w-[92vw] max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-slate-800 bg-slate-900/95">
          <div className="min-w-0">
            <div className="text-[13px] font-bold truncate">{payload.title}</div>
            {payload.subtitle && (
              <div className="text-[11px] text-slate-400 truncate">{payload.subtitle}</div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isImage && (
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11.5px] font-medium text-slate-200 cursor-pointer"
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span>{zoomed ? ui('Fit') : ui('Zoom')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPayload(null)}
              aria-label={ui('Close preview')}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto flex items-center justify-center p-4 bg-slate-950/70 min-w-[360px] min-h-[220px]">
          {isImage && payload.src ? (
            <img
              src={payload.src}
              alt={payload.title}
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-xl shadow-lg transition-transform cursor-zoom-in ${
                zoomed ? 'max-w-none scale-125 cursor-zoom-out' : 'max-w-[86vw] max-h-[76vh] object-contain'
              }`}
            />
          ) : isAudio && payload.src ? (
            <div className="flex flex-col items-center gap-4 p-6">
              <div className="w-14 h-14 rounded-2xl bg-slate-800 flex items-center justify-center text-rose-400">
                <Volume2 className="w-7 h-7" />
              </div>
              <audio src={payload.src} controls autoPlay className="w-[340px]" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 p-6 text-center max-w-md">
              <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
                <FileText className="w-6 h-6" />
              </div>
              <p className="text-[13px] font-semibold">{payload.title}</p>
              <p className="text-[12px] text-slate-400">
                {payload.subtitle || ui('Attached reference file ready to send with your Review Queue.')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
