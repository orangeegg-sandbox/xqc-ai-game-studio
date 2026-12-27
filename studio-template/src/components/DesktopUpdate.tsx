import { useEffect, useState } from 'react';
import { Download, Monitor, RefreshCw } from 'lucide-react';
import { useLanguage } from '../language';
import { desktop, desktopVersion } from '../projects/desktopBridge';

type Progress = {
  type: 'studio-update';
  state: 'idle' | 'checking' | 'available' | 'current' | 'downloading' | 'ready' | 'opened' | 'error';
  version?: string;
  percent: number;
};

export function DesktopUpdate() {
  const { language, ui } = useLanguage();
  const [progress, set] = useState<Progress>();
  const send = (command: string) => desktop?.postMessage('studio:update:' + command + ':' + language);
  useEffect(() => {
    if (!desktop) return;
    const update = (e: Event) => {
      const item = (e as MessageEvent).data;
      if (item?.type === 'studio-update') set(item);
    };
    desktop.addEventListener('message', update);
    send('state');
    return () => desktop?.removeEventListener('message', update);
  }, [language]);
  if (!desktop) return null;
  const state = progress?.state ?? 'idle';
  const busy = state === 'checking' || state === 'downloading';
  return (
    <section className="sf-stack" data-desktop-update={state}>
      <div className="sf-line spread">
        <strong className="sf-line">
          <Monitor />
          {ui('Desktop app')} · {desktopVersion}
        </strong>
        {state === 'available' ? (
          <button className="sf-btn primary" onClick={() => send('download')}>
            <Download />
            {ui('Download update')} · {progress?.version}
          </button>
        ) : state === 'ready' ? (
          <button className="sf-btn primary" onClick={() => send('open')}>
            {ui('Open setup')} · {progress?.version}
          </button>
        ) : (
          <button className="sf-btn" disabled={busy} onClick={() => send('check')}>
            <RefreshCw />
            {state === 'checking'
              ? ui('Checking…')
              : state === 'downloading'
                ? ui('Downloading…') + ' ' + progress?.percent + '%'
                : ui('Check for updates')}
          </button>
        )}
      </div>
      <small role="status" className={state === 'error' ? 'problem' : ''}>
        {state === 'current'
          ? ui('No newer Windows release is available.')
          : state === 'ready'
            ? ui('The installer matches the published SHA-256 digest.')
            : state === 'error'
              ? ui('Could not obtain a verified release. Your current app is unchanged.')
              : state === 'opened'
                ? ui('Close Studio before starting the new version.')
                : ui('Update checks contact GitHub without sending any project data.')}
      </small>
    </section>
  );
}
