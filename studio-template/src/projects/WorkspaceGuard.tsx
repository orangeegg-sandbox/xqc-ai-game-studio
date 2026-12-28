import { Component, useState, type ReactNode } from 'react';
import { RefreshCw, Download } from 'lucide-react';
import { useText } from '../language';
import { isGuest, message } from './api';
import { finishDrafts } from './deviceDrafts';
import type { Workspace } from './workspace';

type Props = { w?: Workspace; view: string; children: ReactNode; close?: () => void };
type Recovery = Omit<Props, 'children'> & { retry: () => void };

// Keep project state, the save queue and the other panel alive when a view
// fails to render. Never replay a job or reload over an unresolved conflict.
export class WorkspaceGuard extends Component<Props> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.view !== this.props.view) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const { w, view, close } = this.props;
    return <RecoveryPanel w={w} view={view} close={close} retry={() => this.setState({ failed: false })} />;
  }
}

function RecoveryPanel({ w, view, retry, close }: Recovery) {
  const ui = useText();
  const [error, fail] = useState('');
  const [saving, wait] = useState(false);
  async function recover(exportOnly: boolean) {
    if (saving) return;
    fail('');
    wait(true);
    try {
      if (exportOnly) await w?.editor.exportDraft();
      else {
        await Promise.all([finishDrafts(), w?.editor.flush()]);
        location.reload();
      }
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className={'workbench sf-guard' + (view === 'panel' ? ' full' : '')} role="alert">
      <section className="sf-stack">
        <h2>{ui(close ? 'Chat could not open' : 'This view could not open')}</h2>
        <p>
          {ui(
            'Try opening it again or switch to another workspace. Reopening Studio will save pending design changes first.',
          )}
        </p>
        {error && <p className="problem">{error}</p>}
        <div className="sf-line wrap">
          <button className="sf-btn primary" disabled={saving} onClick={retry}>
            <RefreshCw />
            {ui('Retry')}
          </button>
          {close && (
            <button className="sf-btn" onClick={close}>
              {ui('Close chat')}
            </button>
          )}
          {w && !isGuest && (
            <button className="sf-btn" disabled={saving} onClick={() => void recover(true)}>
              <Download />
              {ui('Export draft')}
            </button>
          )}
          {w && (
            <button className="sf-btn" disabled={saving} onClick={() => void recover(false)}>
              {ui('Save and reopen')}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
