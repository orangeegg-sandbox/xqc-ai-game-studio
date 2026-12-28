import { useState } from 'react';
import { Archive, ArrowRight, Check, Download, History, MessagesSquare } from 'lucide-react';
import { useLanguage } from '../language';
import { api, download, isGuest, projectPath, request } from './api';
import { archiveError, ArchiveSummary, type ArchiveReview } from './ArchiveSummary';
import type { Workspace } from './workspace';
import { Dialog } from './ui';

export default function ProjectArchive({ w }: { w: Workspace }) {
  const { ui, language } = useLanguage();
  const zh = language === 'zh-Hant';
  const [versions, includeVersions] = useState(true);
  const [chats, includeChats] = useState(false);
  const [review, inspect] = useState<ArchiveReview>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  if (isGuest) return null;
  const endpoint = projectPath(w.id) + '/archive';
  const close = () => {
    if (!busy) w.showArchive(false);
  };
  async function act() {
    if (busy) return;
    fail('');
    wait(true);
    try {
      const { revision } = await w.editor.flush();
      if (!review) {
        inspect(await api<ArchiveReview>(endpoint, { action: 'review', revision, versions, chats }));
      } else {
        const res = await request(endpoint, { action: 'download', ticket: review.ticket });
        download(review.name + '.studio.zip', await res.blob());
        w.showArchive(false);
      }
    } catch (e) {
      inspect(undefined);
      fail(archiveError(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog title={zh ? '專案封存檔' : 'Project archive'} close={close}>
      <div className="sf-stack sa-archive">
        {review ? (
          <ArchiveSummary summary={review} />
        ) : (
          <>
            <div className="sa-heading">
              <strong dir="auto">{w.plan.name}</strong>
              <small>{zh ? '本機 ZIP · 最多 384 MiB' : 'Local ZIP · Up to 384 MiB'}</small>
            </div>
            <div className="sa-file">
              <div className="sa-choice">
                <Archive />
                <span>
                  <b>{zh ? '目前設計與媒體' : 'Current design and media'}</b>
                  <small>
                    {zh
                      ? '包含已儲存的素材、技能、規則和僅供人員參考的資料。'
                      : 'Includes saved assets, skills, rules and Human only material.'}
                  </small>
                </span>
                <Check />
              </div>
              <label className="sa-choice">
                <History />
                <span>
                  <b>{zh ? '版本紀錄' : 'Version history'}</b>
                  <small>
                    {zh
                      ? '保留已命名的版本、還原前的版本及相關素材。'
                      : 'Includes named versions, snapshots before restores and their media.'}
                  </small>
                </span>
                <input
                  aria-label={zh ? '版本紀錄' : 'Version history'}
                  disabled={busy}
                  type="checkbox"
                  checked={versions}
                  onChange={(e) => includeVersions(e.target.checked)}
                />
              </label>
              <label className="sa-choice">
                <MessagesSquare />
                <span>
                  <b>{zh ? '對話與附件' : 'Chats and attachments'}</b>
                  <small>
                    {zh
                      ? '包含私人和共用對話。還原後只供閱讀。'
                      : 'Includes private and shared conversations. Restored messages are read-only.'}
                  </small>
                </span>
                <input
                  aria-label={zh ? '對話與附件' : 'Chats and attachments'}
                  disabled={busy}
                  type="checkbox"
                  checked={chats}
                  onChange={(e) => includeChats(e.target.checked)}
                />
              </label>
            </div>
            <p>
              {zh
                ? '封存檔未經加密。只包含 Studio 已儲存的資料。'
                : 'Archives are unencrypted and contain saved Studio data only.'}
            </p>
          </>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="sf-line wrap">
          <button
            type="button"
            className="sf-btn"
            disabled={busy}
            onClick={() => (review ? inspect(undefined) : close())}
          >
            {ui(review ? 'Back' : 'Cancel')}
          </button>
          <button type="button" className="sf-btn primary push" disabled={busy} onClick={() => void act()}>
            {busy ? (
              <span role="status">{ui('Preparing…')}</span>
            ) : review ? (
              <>
                <Download />
                {zh ? '下載封存檔' : 'Download archive'}
              </>
            ) : (
              <>
                {zh ? '檢閱封存檔' : 'Review archive'}
                <ArrowRight />
              </>
            )}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
