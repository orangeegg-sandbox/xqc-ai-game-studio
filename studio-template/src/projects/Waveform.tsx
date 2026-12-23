import { useMemo } from 'react';
import './waveform.css';

export function Waveform({ pcm }: { pcm?: Float32Array | Int16Array }) {
  const values = useMemo(() => {
    if (!pcm) return [];
    const bars = Array.from({ length: 48 }, (_, i) => {
      let sum = 0;
      const start = Math.floor((i * pcm.length) / 48),
        end = Math.floor(((i + 1) * pcm.length) / 48);
      for (let j = start; j < end; j++) sum += pcm[j] * pcm[j];
      return Math.sqrt(sum / Math.max(1, end - start));
    });
    const peak = Math.max(...bars, 0.0001);
    return bars.map((n) => Math.round(4 + 92 * (n / peak) ** 0.62));
  }, [pcm]);
  return (
    <div className="so-wave" aria-hidden="true">
      {values.map((h, i) => (
        <i key={i} style={{ height: h + '%' }} />
      ))}
    </div>
  );
}
