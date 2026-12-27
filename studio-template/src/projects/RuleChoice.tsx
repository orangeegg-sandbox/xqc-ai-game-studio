import { useEffect, useState } from 'react';
import { followRules } from '../../projects/standards.mjs';
import { useText } from '../language';
import type { artRules } from '../../projects/art-direction.mjs';

// A choice is scoped to one exact draft, revision and destination. It never
// lives in project data, a provider preference, a saved batch or local storage.
export function useRuleChoice(
  conflicts: ReturnType<typeof artRules>['conflicts'],
  text: string,
  scope: string,
) {
  const [once, allow] = useState('');
  const key = JSON.stringify([scope, text, conflicts]);
  const exception = !!conflicts.length && once === key;
  useEffect(() => allow(''), [key]);
  const reset = () => allow('');
  const ui = useText();
  const replacement = conflicts.length ? followRules(text, conflicts) : undefined;
  return {
    blocked: !!conflicts.length && !exception,
    exception,
    reset,
    control: (change: (v: string) => void) =>
      conflicts.length ? (
        <div className="ct-rule-item da-rule-choice" role="group" aria-label={ui('Check project rule')}>
          <b>{ui('Check project rule')}</b>
          {conflicts.map((c) => (
            <span key={c.rule.id + c.start}>
              {c.rule.key} · {c.rule.value} → {c.requested}
            </span>
          ))}
          <div className="sf-line wrap">
            <button
              type="button"
              className="sf-btn"
              disabled={!replacement}
              onClick={() => replacement && change(replacement)}
            >
              {ui('Follow rule')}
            </button>
            <button
              type="button"
              className="sf-btn"
              aria-pressed={exception}
              onClick={() => allow(exception ? '' : key)}
            >
              {ui(exception ? 'Exception for this request' : 'Allow once')}
            </button>
          </div>
        </div>
      ) : null,
  };
}
