import { Archive, LockKeyhole } from 'lucide-react';
import { portableLimit } from '../../projects/archive-limits.mjs';
import { useLanguage } from '../language';
import { api, message } from './api';
import './project-archive.css';

export type ArchiveReview = {
  ticket: string;
  name: string;
  bytes: number;
  documents: number;
  boards: number;
  media: number;
  versions: number;
  chats: number;
  messages: number;
  attachments: number;
  hidden: boolean;
};
export type IncomingArchive = { data: Blob; summary: ArchiveReview };

const messages: Record<string, string> = {
  'Choose a .studio.zip file.': '請選擇 .studio.zip 檔案。',
  'Choose a project archive up to 384 MiB.': '請選擇最多 384 MiB 的專案封存檔。',
  'The project or archive changed. Review it again.': '企劃或封存檔已變更，請重新檢閱。',
  'Sync this linked project before creating an archive.': '請先同步這個已連結的企劃，再建立封存檔。',
  'This Studio archive is incomplete, damaged or unsupported.': '此 Studio 封存檔不完整、已損壞或不獲支援。',
  'The archive exceeds 384 MiB or 16,000 files. Export less history.':
    '封存檔超過 384 MiB 或 16,000 個檔案，請減少匯出的歷史紀錄。',
  'Check the project files and try the archive again.': '請檢查企劃檔案，然後再試。',
  'The archive transfer was interrupted.': '封存檔傳輸已中斷。',
  'Another archive is in progress. Try again when it finishes.': '另一個封存工作正在進行，請稍後再試。',
  'Not enough disk space to restore this project.': '磁碟空間不足，無法還原企劃。',
  'Choose a local project without links.': '請選擇沒有符號連結的本機企劃。',
};
export function archiveError(e: unknown) {
  const msg = message(e);
  return document.documentElement.lang === 'zh-Hant' && Object.hasOwn(messages, msg) ? messages[msg] : msg;
}
export async function inspectArchive(file: File): Promise<IncomingArchive> {
  try {
    if (file.size > portableLimit) throw Error('Choose a project archive up to 384 MiB.');
    const data = file.slice(0, file.size, 'application/zip');
    return { data, summary: await api<ArchiveReview>('archive/review', data) };
  } catch (e) {
    throw Error(archiveError(e));
  }
}
export async function restoreArchive({ data, summary }: IncomingArchive) {
  try {
    return await api<{ id: string }>('archive/import/' + summary.ticket, data);
  } catch (e) {
    throw Error(archiveError(e));
  }
}
export function ArchiveSummary({
  summary: s,
  restoring = false,
}: {
  summary: ArchiveReview;
  restoring?: boolean;
}) {
  const zh = useLanguage().language === 'zh-Hant';
  const size =
    s.bytes < 1024 * 1024
      ? Math.ceil(s.bytes / 1024) + ' KiB'
      : (s.bytes / (1024 * 1024)).toFixed(1) + ' MiB';
  const fields = [
    [zh ? '文件' : 'Documents', s.documents],
    [zh ? '白板' : 'Boards', s.boards],
    [zh ? '媒體檔案' : 'Media files', s.media],
    [zh ? '設計版本' : 'Design versions', s.versions],
    [zh ? '對話' : 'Chats', s.chats],
    [zh ? '訊息回合' : 'Turns', s.messages],
    [zh ? '對話附件' : 'Chat attachments', s.attachments],
  ] as const;
  return (
    <div className="sf-stack sa-summary">
      <div className="sa-file">
        <div className="sf-line">
          <Archive />
          <strong dir="auto">{s.name}</strong>
          <small className="push">{size}</small>
        </div>
        <dl>
          {fields.map(([label, n]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
      </div>
      {(s.hidden || !!s.chats) && (
        <p className="sa-warning">
          <LockKeyhole />
          <span>
            {s.hidden && (zh ? '含有僅供人員參考的內容。' : 'Includes Human only material. ')}
            {!!s.chats &&
              (zh
                ? '對話及附件可能包含私人資料。'
                : 'Messages and attachments can contain private information. ')}
            {zh ? '封存檔未經加密。' : 'The archive is unencrypted.'}
          </span>
        </p>
      )}
      <p>
        {restoring
          ? zh
            ? '在 Studio 儲存區建立獨立副本，保留原有專案。匯入的對話只供閱讀，原生技能和外部遊戲需自行重新連接。'
            : 'Creates a separate copy in Studio storage. Existing projects stay unchanged. Imported chats are read-only. Reconnect games and install native skills separately.'
          : zh
            ? '不包括遊戲資料夾、原生技能副本、未送出草稿、登入設定、操作授權及外部檔案修改。'
            : 'Excludes game folders, installed skill files, unsent drafts, sign-ins, approvals and unsynced external edits.'}
      </p>
    </div>
  );
}
