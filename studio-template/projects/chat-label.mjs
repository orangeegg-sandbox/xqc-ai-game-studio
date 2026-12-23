import { Lexer } from 'marked';

// Generate a single-line label for the catalogue and open thread. The
// original Markdown stays in the work log and explicit titles are verbatim.
export function chatLabel(message, limit = 95) {
  const first = String(message ?? '')
    .trim()
    .split('\n', 1)[0]
    .trim();
  const content = first.slice(0, 300).replace(/^(?:#{1,6}|>|[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/, '');
  const plain = (tokens) => tokens.map((t) => (t.tokens ? plain(t.tokens) : (t.text ?? t.raw))).join('');
  return (plain(Lexer.lexInline(content)).trim() || first).replace(/\s+/g, ' ').slice(0, limit);
}
