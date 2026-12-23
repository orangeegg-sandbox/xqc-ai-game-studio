import type { Token } from 'marked';
import type { Section } from './api';
import { markdownTokens } from './Markdown';

// Legacy HTML stays in an inert template. Only text and known formatting
// become Markdown. Reading or switching modes never rewrites a project.
function fromVisual(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\u00a0/g, ' ');
    if (node.nodeName === 'BR') return '\n';
    if (['SCRIPT', 'STYLE', 'OBJECT', 'IFRAME'].includes(node.nodeName)) return '';
    const body = Array.from(node.childNodes, read).join('');
    if (node.nodeName === 'H3') return '\n\n### ' + body.trim() + '\n';
    if (['B', 'STRONG', 'I', 'EM', 'U'].includes(node.nodeName) && body.trim()) {
      const mark = ['B', 'STRONG'].includes(node.nodeName) ? '**' : '*';
      return body.replace(
        /^(\s*)([\s\S]*?)(\s*)$/,
        (_, before, text, after) => before + mark + text + mark + after,
      );
    }
    return body;
  }
  return read(template.content).replace(/^\n\n(?=### )/, '');
}

// Canvas pins show the same formatting as the source, including older
// HTML sections. Structured tables and bullets remain separate on disk.
export function pinnedText(section: Section | undefined, fallback: string) {
  if (!section) return fallback;
  const table = section.table;
  const row = (cells: string[]) => '| ' + cells.map((cell) => cell.replaceAll('|', '\\|')).join(' | ') + ' |';
  return [
    section.rich ? fromVisual(section.text) : section.text,
    (section.bullets ?? [])
      .map((item) => '- ' + (item.lead ? '**' + item.lead + '** ' : '') + item.text)
      .join('\n'),
    table &&
      [row(table.headers), row(table.headers.map(() => '---')), ...table.rows.map((r) => row(r.cells))].join(
        '\n',
      ),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export type MarkdownHeading = { id: string; title: string; depth: number; start: number };
export type BibleText = { source: string; tokens: Token[]; headings: MarkdownHeading[] };
export function bibleText(id: string, text: string, richHtml?: string): BibleText {
  const source = (richHtml === undefined ? text : fromVisual(richHtml)).replace(/\r\n?/g, '\n');
  const tokens = markdownTokens(source);
  const headings: MarkdownHeading[] = [];
  let cursor = 0;
  for (const token of tokens) {
    if (token.type !== 'heading') continue;
    const start = Math.max(0, source.indexOf(token.raw, cursor));
    cursor = start + token.raw.length;
    const title = (token.tokens ?? [])
      .map((t: Token) => ('text' in t ? t.text : t.raw))
      .join('')
      .trim();
    headings.push({ id: id + '-md-' + headings.length, title, depth: token.depth, start });
  }
  return { source, tokens, headings };
}
export type MarkdownCommand =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'
  | 'code'
  | 'table'
  | 'link'
  | 'wiki';

export function insertMarkdown(
  area: HTMLTextAreaElement,
  from: number,
  to: number,
  value: string,
  selectStart = value.length,
  selectEnd = selectStart,
) {
  if (area.value.length - to + from + value.length > area.maxLength) return;
  area.focus({ preventScroll: true });
  area.setSelectionRange(from, to);
  // Browser text insertion preserves native undo, including toolbar edits.
  if (!document.execCommand('insertText', false, value)) {
    area.setRangeText(value, from, to, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }
  area.setSelectionRange(from + selectStart, from + selectEnd);
}

function changeSource(value: string, a: number, b: number, cmd: MarkdownCommand, argument = '') {
  const replace = (from: number, to: number, text: string, start = text.length, end = start) => ({
    from,
    to,
    text,
    start,
    end,
  });
  const selected = value.slice(a, b);
  if (cmd === 'wiki') return replace(a, b, '[[' + argument + (selected ? '|' + selected : '') + ']]');
  if (cmd === 'table') {
    const prefix = b && !value.slice(0, b).endsWith('\n\n') ? '\n\n' : '';
    const table = prefix + argument + '\n\n';
    const firstCell = table.lastIndexOf('|  |  |') + 2;
    return replace(b, b, table, firstCell);
  }
  if (cmd === 'link') {
    const link = '[' + selected + '](https://)';
    return selected ? replace(a, b, link, selected.length + 3, link.length - 1) : replace(a, b, link, 1, 1);
  }
  if (cmd === 'bold' || cmd === 'italic' || cmd === 'code') {
    const mark = cmd === 'bold' ? '**' : cmd === 'italic' ? '*' : selected.includes('\n') ? '```\n' : '`';
    const endMark = mark.length > 1 && cmd === 'code' ? '\n```' : mark;
    if (value.slice(0, a).endsWith(mark) && value.slice(b).startsWith(endMark))
      return replace(a - mark.length, b + endMark.length, selected, 0, selected.length);
    if (
      selected.startsWith(mark) &&
      selected.endsWith(endMark) &&
      selected.length >= mark.length + endMark.length
    ) {
      const inner = selected.slice(mark.length, -endMark.length);
      return replace(a, b, inner, 0, inner.length);
    }
    return replace(a, b, mark + selected + endMark, mark.length, mark.length + selected.length);
  }
  const start = value.slice(0, a).lastIndexOf('\n') + 1;
  const newline = value.indexOf('\n', b);
  const end = selected.endsWith('\n') ? b - 1 : newline < 0 ? value.length : newline;
  const lines = value.slice(start, end).split('\n');
  const prefix = { heading: '## ', bullet: '- ', ordered: '1. ', task: '- [ ] ', quote: '> ' }[cmd];
  const strip = {
    heading: /^#{1,6}\s+/,
    bullet: /^[-+*]\s+/,
    ordered: /^\d+[.)]\s+/,
    task: /^[-+*]\s+\[[ xX]\]\s+/,
    quote: /^>\s?/,
  }[cmd];
  const remove = lines.every((line) => strip.test(line));
  const next = lines
    .map((line, i) =>
      remove
        ? line.replace(strip, '')
        : (cmd === 'ordered' ? i + 1 + '. ' : prefix) + line.replace(strip, ''),
    )
    .join('\n');
  return replace(start, end, next, selected ? 0 : next.length, next.length);
}

export function formatMarkdown(area: HTMLTextAreaElement, cmd: MarkdownCommand, argument?: string) {
  const c = changeSource(area.value, area.selectionStart, area.selectionEnd, cmd, argument);
  insertMarkdown(area, c.from, c.to, c.text, c.start, c.end);
}

export function continueList(area: HTMLTextAreaElement) {
  const { value, selectionStart: a, selectionEnd: b } = area;
  if (a !== b) return false;
  const start = value.slice(0, a).lastIndexOf('\n') + 1;
  const line = value.slice(start, a);
  const match = /^([ \t]*)(?:([-+*]) |(\d+)([.)]) )(?:\[([ xX])\] )?/.exec(line);
  if (!match) return false;
  if (line === match[0] && (!value[a] || value[a] === '\n')) insertMarkdown(area, start, a, '');
  else {
    const next = match[2] ?? Number(match[3]) + 1 + match[4];
    insertMarkdown(area, a, b, '\n' + match[1] + next + ' ' + (match[5] ? '[ ] ' : ''));
  }
  return true;
}
