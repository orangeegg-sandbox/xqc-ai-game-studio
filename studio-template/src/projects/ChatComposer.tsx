import { lazy, Suspense, useRef, useState, type Ref } from 'react';
import { CodeXml, Text } from 'lucide-react';
import { useText } from '../language';
import { sourceKeys } from './markdownEditing';

const RichEditor = lazy(() => import('./RichEditor'));

type Props = {
  ref: Ref<HTMLDivElement>;
  lastSent: string;
  value: string;
  change: (value: string) => void;
  send: () => void;
  disabled: boolean;
  placeholder: string;
  brief: boolean;
};

export function ChatComposer({ ref, lastSent, value, change, send, disabled, placeholder, brief }: Props) {
  const ui = useText();
  // An exported brief starts in source mode so the exact handoff is visible.
  const [source, setSource] = useState(brief);
  const switched = useRef(false);
  const label = ui('Chat message');
  const toggle = source ? ui('Edit formatted message') : ui('Edit message as Markdown');
  const help = ui(
    'Enter to send, Shift+Enter for a new line, Tab to indent, Shift+Tab to outdent, Esc to leave the editor.',
  );
  return (
    <div key={lastSent} ref={ref} className="ct-draft">
      {source ? (
        <textarea
          aria-label={label}
          aria-description={help}
          disabled={disabled}
          autoFocus={switched.current}
          onFocus={(e) => {
            if (switched.current) e.currentTarget.setSelectionRange(value.length, value.length);
            switched.current = false;
          }}
          onKeyDown={(e) => sourceKeys(e, send)}
          rows={2}
          maxLength={5000}
          placeholder={placeholder}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        <div className="ct-rich">
          <Suspense fallback={<span className="ct-loading">{placeholder}</span>}>
            <RichEditor
              label={label}
              placeholder={placeholder}
              value={value}
              change={change}
              limit={5000}
              autoFocus={switched.current}
              chat={{ send, disabled }}
            />
          </Suspense>
        </div>
      )}
      <button
        type="button"
        className="ic ct-source-toggle"
        disabled={disabled}
        aria-label={toggle}
        title={toggle + '\n' + help}
        onClick={() => {
          switched.current = true;
          setSource(!source);
        }}
      >
        {source ? <Text /> : <CodeXml />}
      </button>
    </div>
  );
}
