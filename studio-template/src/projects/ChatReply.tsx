import { memo, useState, useEffect } from 'react';
import { Check, ChevronRight, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useLanguage } from '../language';
import { serviceText } from './serviceText';
import { markdownTokens, renderMarkdown } from './Markdown';

export const ChatMarkdown = memo(function ChatMarkdown({ text }: { text: string }) {
  return <div className="ct-rich">{renderMarkdown(markdownTokens(text))}</div>;
});

type Activity = {
  status: string;
  created: number;
  updated: number;
  started?: number;
  workMs?: number;
  events?: { stage: string; label: string; time: number }[];
};
export function ChatActivity({ job, running }: { job: Activity; running: boolean }) {
  const { ui, language } = useLanguage();
  const [now, pulse] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => pulse(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  // Older transcripts can have a reply without a recorded activity log.
  const events = Array.isArray(job.events)
    ? job.events.filter((event) => typeof event?.label === 'string' && Number.isFinite(event.time))
    : [];
  const last = events.at(-1);
  if (!running && !last) return null;
  const elapsed = running
    ? (job.workMs ?? 0) + Math.max(0, now - (job.started ?? job.created))
    : (job.workMs ?? (job.updated ?? last?.time ?? job.created) - job.created);
  const seconds = Math.max(0, Math.floor(elapsed / 1000));
  const short =
    (seconds >= 60 ? Math.floor(seconds / 60) + (language === 'en' ? 'm ' : ' 分 ') : '') +
    (seconds % 60) +
    (language === 'en' ? 's' : ' 秒');
  const duration = seconds < 1 ? (language === 'en' ? '<1s' : '不到 1 秒') : short;
  return (
    <details className="chat-events ct-progress">
      <summary>
        {running ? (
          <LoaderCircle className="ct-spin" />
        ) : ['blocked', 'cancelled', 'interrupted'].includes(job.status) ? (
          <TriangleAlert />
        ) : (
          <Check />
        )}
        <span>{running ? (last ? serviceText(last.label, language) : ui('Working')) : ui('Worked for')}</span>
        {Number.isFinite(seconds) && <time>{duration}</time>}
        <ChevronRight />
      </summary>
      <ol>
        {events.map((ev, i) => (
          <li key={i}>
            <time>{new Date(ev.time).toLocaleTimeString(language, { hour12: false })}</time>
            <span>{serviceText(ev.label, language)}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
