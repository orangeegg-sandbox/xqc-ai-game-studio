import { Fragment, memo, useState, useEffect, type ReactNode } from 'react';
import { marked, type MarkedToken, type Token } from 'marked';
import { Check, ChevronRight, Copy, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useLanguage, useText } from '../language';
import { serviceText } from './serviceText';

export function CopyText({ text, label }: { text: string; label: string }) {
  const ui = useText();
  const [state, set] = useState<'copied' | 'failed'>();
  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => set(undefined), 2000);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button
      type="button"
      className="ic"
      aria-label={label}
      title={state === 'copied' ? ui('Copied') : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set('copied');
        } catch {
          set('failed');
        }
      }}
    >
      {state === 'copied' ? <Check /> : state === 'failed' ? <TriangleAlert /> : <Copy />}
      {state && (
        <span className="sr-only" role="status">
          {state === 'copied' ? ui('Copied') : ui('Copy failed')}
        </span>
      )}
    </button>
  );
}

// The lexer supplies structure only. React escapes all text. Neither HTML
// from a reply nor remote image URLs are ever inserted into the document.
function richText(tokens: Token[], depth = 0): ReactNode {
  if (depth > 24) return tokens.map((t) => t.raw).join('');
  const render = (list: Token[]) => richText(list, depth + 1);
  return tokens.map((value, i) => {
    const t = value as MarkedToken;
    switch (t.type) {
      case 'space':
      case 'def':
        return null;
      case 'br':
        return <br key={i} />;
      case 'hr':
        return <hr key={i} />;
      case 'heading': {
        const H = t.depth === 1 ? 'h3' : t.depth === 2 ? 'h4' : 'h5';
        return <H key={i}>{render(t.tokens)}</H>;
      }
      case 'paragraph':
        return <p key={i}>{render(t.tokens)}</p>;
      case 'blockquote':
        return <blockquote key={i}>{render(t.tokens)}</blockquote>;
      case 'codespan':
        return <code key={i}>{t.text}</code>;
      case 'code':
        return <CodeBlock key={i} text={t.text} lang={t.lang} />;
      case 'em':
        return <em key={i}>{render(t.tokens)}</em>;
      case 'strong':
        return <strong key={i}>{render(t.tokens)}</strong>;
      case 'del':
        return <del key={i}>{render(t.tokens)}</del>;
      case 'list': {
        const children = t.items.map((item, j) => <li key={j}>{render(item.tokens)}</li>);
        return t.ordered ? (
          <ol key={i} start={Number(t.start) || 1}>
            {children}
          </ol>
        ) : (
          <ul key={i}>{children}</ul>
        );
      }
      case 'checkbox':
        return t.checked ? '☑ ' : '☐ ';
      case 'table':
        return (
          <div className="ct-table" key={i}>
            <table>
              <thead>
                <tr>
                  {t.header.map((cell, c) => (
                    <th key={c}>{render(cell.tokens)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, n) => (
                  <tr key={n}>
                    {row.map((cell, c) => (
                      <td key={c}>{render(cell.tokens)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'link': {
        const content = render(t.tokens);
        let url: URL | undefined;
        try {
          url = new URL(t.href);
        } catch {}
        if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password)
          return <Fragment key={i}>{content}</Fragment>;
        return (
          <a key={i} href={url.href} rel="noopener noreferrer" target="_blank" title={url.href}>
            {content}
          </a>
        );
      }
      case 'image':
        return t.text || '';
      case 'text':
        return t.tokens ? <Fragment key={i}>{render(t.tokens)}</Fragment> : t.text;
      case 'html':
      case 'escape':
        return t.text;
      default:
        return value.raw;
    }
  });
}
function CodeBlock({ lang, text }: { lang?: string; text: string }) {
  const ui = useText();
  return (
    <div className="ct-code">
      <div>
        <span>{lang?.slice(0, 40) || ui('Code')}</span>
        <CopyText label={ui('Copy code')} text={text} />
      </div>
      <pre>
        <code>{text}</code>
      </pre>
    </div>
  );
}
export const ChatReply = memo(function ChatReply({ text }: { text: string }) {
  let content: ReactNode;
  try {
    content = richText(marked.lexer(text, { gfm: true, breaks: true }));
  } catch {
    content = <p className="ct-literal">{text}</p>;
  }
  return <div className="ct-rich">{content}</div>;
});

type Activity = {
  status: string;
  created: number;
  updated: number;
  started?: number;
  workMs?: number;
  events: { stage: string; label: string; time: number }[];
};
export function ChatActivity({ job, running }: { job: Activity; running: boolean }) {
  const { ui, language } = useLanguage();
  const [now, pulse] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => pulse(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const elapsed = running
    ? (job.workMs ?? 0) + Math.max(0, now - (job.started ?? job.created))
    : (job.workMs ?? job.updated - job.created);
  const seconds = Math.max(0, Math.floor(elapsed / 1000));
  const short =
    (seconds >= 60 ? Math.floor(seconds / 60) + (language === 'en' ? 'm ' : ' 分 ') : '') +
    (seconds % 60) +
    (language === 'en' ? 's' : ' 秒');
  const duration = seconds < 1 ? (language === 'en' ? '<1s' : '不到 1 秒') : short;
  const last = job.events.at(-1);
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
        <time>{duration}</time>
        <ChevronRight />
      </summary>
      <ol>
        {job.events.map((ev, i) => (
          <li key={i}>
            <time>{new Date(ev.time).toLocaleTimeString(language, { hour12: false })}</time>
            <span>{serviceText(ev.label, language)}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
