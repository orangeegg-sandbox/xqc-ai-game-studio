import { useState } from 'react';
import { FileText, RefreshCw, TriangleAlert } from 'lucide-react';
import { useText } from '../language';
import { CopyText } from './Markdown';
import { RevealProject } from './ProjectLocation';
import { Dialog } from './ui';
import { serviceText } from './serviceText';
import { isGuest } from './api';
import type { Workspace } from './workspace';

export function MarkdownFiles({
  w,
  alert = false,
  compact = false,
}: {
  w: Workspace;
  alert?: boolean;
  compact?: boolean;
}) {
  const ui = useText();
  const [open, show] = useState(false);
  const { files, fileError, checking, dirty, syncFiles } = w.editor;
  const conflicts = files?.conflicts ?? [];
  const problem = fileError || conflicts.length > 0 || files?.pending;
  const disabled = dirty || checking || w.agentBusy;
  if (isGuest || (alert && !open && !problem)) return null;
  return (
    <>
      {alert ? (
        <div className="workbench">
          <div role="status" className={'sf-line ' + (files?.pending ? 'sf-info' : 'sf-error')}>
            {files?.pending ? <FileText /> : <TriangleAlert />}
            {ui(
              files?.pending
                ? 'Markdown sync paused for this linked folder'
                : 'Markdown files need attention',
            )}
            <button type="button" onClick={() => show(true)}>
              {ui('Review files')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={compact ? 'dt-button' : 'sf-btn'}
          title={ui('Markdown files')}
          aria-label={ui('Markdown files')}
          onClick={() => show(true)}
        >
          <FileText />
          {!compact && ui('Markdown files')}
          {problem && <TriangleAlert />}
        </button>
      )}
      {open && (
        <Dialog title={ui('Markdown files')} close={() => show(false)} wide>
          <div className="sf-stack">
            <div className="sf-line wrap">
              <b>{ui('Game Bible and Canvas')}</b>
              <span className="push" />
              <button type="button" className="sf-btn" disabled={disabled} onClick={() => void syncFiles()}>
                <RefreshCw />
                {ui('Sync now')}
              </button>
              <RevealProject id={w.id} fail={w.notify} />
            </div>
            {files && (
              <div className="sf-line">
                <code title={files.directory}>.gamestudio / README.md</code>
                <CopyText text={files.directory} label={ui('Copy Markdown folder')} />
              </div>
            )}
            <p>
              {ui(
                files?.pending
                  ? 'Existing Markdown files are untouched. Choose Sync now to import safe edits, review conflicts and enable automatic sync.'
                  : 'Start at .gamestudio/README.md. Edit or add Markdown in game-bible/. Studio imports safe changes automatically. Canvas files are read-only references.',
              )}
            </p>
            {fileError && (
              <p role="alert" className="problem">
                {serviceText(fileError)}
              </p>
            )}
            {!!files?.imported.length && (
              <small>
                {ui('Last sync')} · {files.imported.join(', ')}
              </small>
            )}
            {files && !problem && (
              <div className="good">
                {ui('Up to date')} · {files.pages} {ui('pages')}
              </div>
            )}
            {conflicts.map((entry) => (
              <div key={entry.ticket} className="sp-destination sf-stack">
                <strong>{entry.path}</strong>
                <span className="danger">{serviceText(entry.reason)}</span>
                <div className="sf-fields">
                  {[
                    [ui('Studio version'), entry.studio],
                    [ui('Markdown version'), entry.file],
                  ].map(([name, text]) => (
                    <div key={name} style={{ minWidth: 0 }}>
                      <b>{name}</b>
                      <pre className="ct-prompt-source" style={{ maxHeight: 210, overflow: 'auto' }}>
                        {text ?? '—'}
                      </pre>
                    </div>
                  ))}
                </div>
                <small>
                  {ui(
                    'Preview around the first difference. Replaced external files are backed up in work/markdown-recovery.',
                  )}
                </small>
                <div className="sf-line wrap">
                  {entry.canRestore && (
                    <button
                      className="sf-btn"
                      disabled={disabled}
                      onClick={() => void syncFiles({ ticket: entry.ticket, choice: 'studio' })}
                    >
                      {ui('Keep Studio version')}
                    </button>
                  )}
                  {entry.canUse && (
                    <button
                      className="sf-btn primary"
                      disabled={disabled}
                      onClick={() => void syncFiles({ ticket: entry.ticket, choice: 'file' })}
                    >
                      {ui('Use Markdown version')}
                    </button>
                  )}
                  {!entry.canUse && !entry.canRestore && (
                    <small>{ui('Correct or move this file, then sync again.')}</small>
                  )}
                </div>
              </div>
            ))}
            <button className="sf-btn push" onClick={() => show(false)}>
              {ui('Done')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
