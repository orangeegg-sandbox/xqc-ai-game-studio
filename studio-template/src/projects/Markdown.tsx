import { Fragment, useState, useEffect, type ReactNode } from 'react';
import { marked, type MarkedToken, type Token } from 'marked';
import { Check, Copy, TriangleAlert } from 'lucide-react';
import { useText } from '../language';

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
// Some pasted outlines put each list number on a separate line.
// Join a bare marker only when there is an actual item below it, never in code.
export function normalizeListMarkers(source: string) {
  if (!/^ {0,3}\d{1,9}[.)][ \t]*$/m.test(source)) return source;
  const lines = source.split('\n');
  let fence = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const code = /^ {0,3}(~{3,}|`{3,})/.exec(line)?.[1];
    if (code) {
      if (!fence) fence = code;
      else if (code.startsWith(fence) && line.trim() === code) fence = '';
      continue;
    }
    if (fence || !/^ {0,3}\d{1,9}[.)][ \t]*$/.test(line)) continue;
    const next = lines[i + 1]?.trim() ? i + 1 : i + 2;
    const text = lines[next]?.trim();
    if (!text || /^(?:\d{1,9}[.)](?:\s|$)|[-*+#>]\s|```|~~~|\|)/.test(text)) continue;
    lines.splice(i, next - i + 1, line.trimEnd() + ' ' + text);
  }
  return lines.join('\n');
}
export function safeLink(href: string) {
  try {
    const url = new URL(href);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return undefined;
}
export function markdownTokens(source: string): Token[] {
  try {
    return marked.lexer(normalizeListMarkers(source), { gfm: true, breaks: true });
  } catch {
    return [{ type: 'text', raw: source, text: source }];
  }
}

export type InlineText = (text: string) => ReactNode;
export function renderMarkdown(tokens: Token[], inline?: InlineText, image?: InlineText, depth = 0): ReactNode {
  if (depth > 24) return tokens.map((t) => t.raw).join('');
  const render = (list: Token[]) => renderMarkdown(list, inline, image, depth + 1);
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
        return (
          <H key={i} data-md-level={t.depth}>
            {render(t.tokens)}
          </H>
        );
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
        const children = t.items.map((item, j) => (
          <li key={j} data-checked={item.task ? String(item.checked) : undefined}>
            {render(item.tokens)}
          </li>
        ));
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
                    <th key={c} style={{ textAlign: t.align[c] ?? undefined }}>
                      {render(cell.tokens)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, n) => (
                  <tr key={n}>
                    {row.map((cell, c) => (
                      <td key={c} style={{ textAlign: t.align[c] ?? undefined }}>
                        {render(cell.tokens)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'link': {
        const content = renderMarkdown(t.tokens, undefined, image, depth + 1);
        const href = safeLink(t.href);
        if (!href) return <Fragment key={i}>{content}</Fragment>;
        return (
          <a key={i} href={href} rel="noopener noreferrer" target="_blank" title={href}>
            {content}
          </a>
        );
      }
      case 'image':
        return <Fragment key={i}>{image?.(t.raw) ?? t.text}</Fragment>;
      case 'text': {
        const text = t.text.replace(
          /&(amp|lt|gt|quot|#39|nbsp);/g,
          (_, code: string) =>
            (({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }) as Record<string, string>)[
              code
            ],
        );
        return <Fragment key={i}>{t.tokens ? render(t.tokens) : inline ? inline(text) : text}</Fragment>;
      }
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
