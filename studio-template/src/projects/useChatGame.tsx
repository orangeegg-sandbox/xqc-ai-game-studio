import { lazy, Suspense, useEffect, useState } from 'react';
import { CodeXml, Play, RotateCcw, X } from 'lucide-react';
import { api, isGuest, message, projectPath, request } from './api';
import { useText } from '../language';
import type { Job } from './Chat';
import type { GameGrant } from './ChatGameFiles';
import type { Mode } from './ChatControls';
import type { Agent } from './ProviderState';
import type { Game } from './EngineBridge';
import type { Workspace } from './workspace';

const GameFileScope = lazy(() => import('./ChatGameFiles').then((m) => ({ default: m.GameFileScope })));
const GameDiff = lazy(() => import('./ChatGameFiles').then((m) => ({ default: m.GameDiff })));
type Dialog = { pick: Mode; intent?: boolean } | { job: Job; restore: boolean };
type Status = { receipt?: string; pending?: string };
type Options = {
  editor: Workspace['editor'];
  engine: Workspace['engine'];
  thread: string;
  mode: Mode;
  provider: Agent;
  privateChat: boolean;
  jobs: Job[];
  activity: string;
  fail: (error: string) => void;
};

// This hint only offers the file picker. It never authorizes a change or sends a prompt.
export function gameRequest(text: string) {
  if (
    /\b(?:plan|outline|roadmap|document|task list|artwork|concept art|describe|explain|how (?:do|can|would)|what (?:is|are)|(?:do not|don['’]t|not yet|before (?:we|you)) (?:build|write|implement|make))\b|企劃|規劃|計劃|計畫|任務清單|概念圖|如何|不要|先別/iu.test(
      text,
    )
  )
    return false;
  return /\b(?:build|make|create|implement|code|develop|write|start coding)\b[^.!?\n]{0,46}\b(?:playable|prototype|app(?:lication)?|game(?: code| itself)?|index\.html)\b(?!\s+(?:design|bible|plan|art|assets?|document|story|ui|idea|concept|tasks?|rules?|outline|brief|mechanic|world|description|map|loop)\b)|(?:製作|寫|建立|做|開發|實作|實現|制作|开发|实现|编写).{0,16}(?:原型|可玩|遊戲程式|遊戲代碼|游戏代码|遊戲本體|游戏本体)/iu.test(
    text,
  );
}

// File authority lives in server memory. This hook keeps the matching handles
// in the open workspace only, separate from recoverable drafts and history.
export function useChatGame({
  editor,
  engine,
  thread,
  mode,
  provider,
  privateChat,
  jobs,
  activity,
  fail,
}: Options) {
  const ui = useText();
  const base = projectPath(editor.project.id);
  const canCode = !isGuest && privateChat;
  const token = engine.existing?.token;
  const [grants, set] = useState(new Map<string, GameGrant>());
  const stored = grants.get(thread);
  const grant = canCode && stored?.provider === provider && stored.token === token ? stored : undefined;
  const [dialog, show] = useState<Dialog>();
  const [status, update] = useState<Status & { key: string }>();
  const key = thread + ':' + token;
  const current = key === status?.key ? status : undefined;
  const codeTurn = [...jobs]
    .reverse()
    .find((j) => !!j.code && ['waiting', 'implemented', 'restored'].includes(j.status));
  const close = () => show(undefined);
  const save = (next?: GameGrant) => {
    set((old) => {
      const result = new Map(old);
      if (next) result.set(thread, next);
      else result.delete(thread);
      return result;
    });
  };
  function revoke() {
    if (!stored) return;
    save();
    if (stored.token === token)
      void api(base + '/code', { action: 'revoke-chat', token, thread, scope: stored.scope }).catch((e) =>
        fail(message(e)),
      );
  }
  useEffect(() => {
    close();
  }, [thread, provider, canCode]);
  useEffect(() => {
    if (stored && (stored.token !== token || (canCode && stored.provider !== provider))) revoke();
  }, [thread, token, provider, canCode]);

  // The latest restore point belongs to the connected game, not necessarily
  // this conversation. Do not expose an old receipt as an available undo.
  useEffect(() => {
    if (!token || !canCode || !codeTurn) return;
    const ctrl = new AbortController();
    void request(base + '/code', { action: 'chat-status', thread, token }, ctrl.signal)
      .then((r) => r.json())
      .then((s: Status) => {
        if (!ctrl.signal.aborted) update({ ...s, key });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e));
      });
    return () => ctrl.abort();
  }, [key, base, codeTurn?.id, codeTurn?.status, canCode, activity, grant?.scope]);

  useEffect(() => {
    const changes = codeTurn?.code?.changes;
    if (
      !token ||
      !canCode ||
      engine.existing?.kind !== 'three' ||
      !codeTurn ||
      !Array.isArray(changes) ||
      !changes.some((c) => c?.path === 'index.html' && c.created)
    )
      return;
    const written = codeTurn.status === 'implemented';
    if ((!written && codeTurn.status !== 'restored') || !!engine.existing.emptyWeb !== written) return;
    const ctrl = new AbortController();
    void request(base + '/engine/refresh', { token }, ctrl.signal)
      .then((r) => r.json())
      .then((game: Game) => {
        if (!ctrl.signal.aborted) engine.linkExisting((old) => (old?.token === token ? game : old));
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e));
      });
    return () => ctrl.abort();
  }, [token, codeTurn?.id, codeTurn?.status, canCode, base]);

  function pick(target = mode, intent = false) {
    if (canCode && provider !== 'local') show({ pick: target, intent });
  }
  function modal(allowed: (mode: Mode) => void, sendDesign: () => void) {
    if (!canCode || !dialog) return null;
    return (
      <Suspense fallback={null}>
        {'job' in dialog ? (
          <GameDiff
            editor={editor}
            engine={engine}
            job={dialog.job}
            restore={dialog.restore}
            close={close}
            finished={() => {
              if (dialog.restore) save();
              close();
            }}
          />
        ) : (
          provider !== 'local' && (
            <GameFileScope
              editor={editor}
              engine={engine}
              close={close}
              provider={provider}
              thread={thread}
              mode={dialog.pick}
              prior={grant}
              allow={(g) => {
                save(g);
                allowed(dialog.pick);
                close();
              }}
              designOnly={
                dialog.intent
                  ? () => {
                      close();
                      sendDesign();
                    }
                  : undefined
              }
            />
          )
        )}
      </Suspense>
    );
  }
  function badge(disabled: boolean) {
    if (!grant) return null;
    return (
      <div className="sf-line ct-game-badge">
        <button
          type="button"
          onClick={() => pick()}
          disabled={disabled}
          aria-label={ui('Change game files')}
          title={[grant.root, ...grant.files].join('\n')}
        >
          <CodeXml />
          <b>{grant.root.split(/[\\/]/).at(-1)}</b>
          <span>
            {ui('Game files')} · {grant.files.length} · {mode === 'Auto' ? 'Auto' : ui('Review')}
          </span>
        </button>
        <button
          type="button"
          className="ic"
          onClick={revoke}
          aria-label={ui('Turn off game editing')}
          title={ui('Turn off game editing')}
        >
          <X />
        </button>
      </div>
    );
  }
  function result(job: Job, disabled: boolean, cancel: () => void) {
    if (!job.code || !canCode || !Array.isArray(job.code.changes) || !job.code.changes.length) return null;
    const waiting = job.status === 'waiting';
    const reviewing = waiting && current?.pending === job.id && grant?.provider === job.agent;
    const latest = job.status === 'implemented' && !!current?.receipt && current.receipt === job.code.receipt;
    return (
      <div className="ct-game-result">
        <div className="sf-line wrap">
          {job.code.changes.map(
            (c, i) =>
              typeof c?.path === 'string' && (
                <code key={i} dir="ltr">
                  {c.created ? '+ ' : ''}
                  {c.path}
                </code>
              ),
          )}
        </div>
        {waiting && (
          <>
            {!reviewing && (!grant || current) && (
              <small>{ui('This game proposal expired. Cancel it and review your files again.')}</small>
            )}
            <div className="sf-line wrap">
              {reviewing && (
                <button
                  className="sf-btn primary"
                  disabled={disabled}
                  onClick={() => show({ job, restore: false })}
                >
                  {ui('Review game changes')}
                </button>
              )}
              <button className="sf-btn" disabled={disabled} onClick={cancel}>
                {ui('Cancel plan')}
              </button>
            </div>
          </>
        )}
        {latest && (
          <div className="sf-line wrap">
            {engine.canPlay && (
              <button
                className="sf-btn"
                disabled={disabled}
                onClick={() => {
                  window.focus();
                  engine.openExisting({
                    run: true,
                    section: job.target?.kind === 'section' ? job.target.id : undefined,
                  });
                }}
              >
                <Play />
                {ui('Test in game')}
              </button>
            )}
            <button className="sf-btn" disabled={disabled} onClick={() => show({ job, restore: true })}>
              <RotateCcw />
              {ui('Restore original files')}
            </button>
          </div>
        )}
      </div>
    );
  }
  const pending = !!grant && jobs.some((job) => job.status === 'waiting' && current?.pending === job.id);
  return { canCode, grant, pick, revoke, modal, badge, result, pending };
}
