import {
  fileKind,
  maxChatFiles,
  maxChatImageBytes,
  maxChatImages,
  maxChatTextBytes,
} from '../../projects/chat-files.mjs';
import type { Upload } from './ChatFiles';

// Drafts are private to one browser profile and origin. Keep the message
// separate from the large payload so each keystroke writes only a small row.
export type DraftInfo = {
  key: string;
  project: string;
  thread: string;
  version: string;
  privacy: string;
  text: string;
  count: number;
  updated: number;
};
export type Draft = DraftInfo & { files: Upload[] };
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('studio-private-drafts', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('messages', { keyPath: 'key' }).createIndex('project', 'project');
      db.createObjectStore('files');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      db.onclose = () => {
        connection = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage busy'));
  }));
}
function result<T>(op: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    op.onsuccess = () => resolve(op.result);
    op.onerror = () => reject(op.error);
  });
}
const stores = ['messages', 'files'];
const pending = new Set<Promise<unknown>>();
export async function finishDrafts() {
  while (pending.size) await Promise.all([...pending]);
}
function write(action: (messages: IDBObjectStore, files: IDBObjectStore) => void) {
  const work = database().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        try {
          action(tx.objectStore('messages'), tx.objectStore('files'));
        } catch (e) {
          tx.abort();
          reject(e);
        }
      }),
  );
  pending.add(work);
  const forget = () => pending.delete(work);
  work.then(forget, forget);
  return work;
}

export async function readDraft(key: string): Promise<Draft | undefined> {
  const tx = (await database()).transaction(stores);
  const [info, files] = await Promise.all([
    result<DraftInfo | undefined>(tx.objectStore('messages').get(key)),
    result<Upload[] | undefined>(tx.objectStore('files').get(key)),
  ]);
  if (!info) return;
  const attachments = files ?? [];
  if (
    typeof info.text !== 'string' ||
    info.text.length > 5000 ||
    !Array.isArray(attachments) ||
    attachments.length !== info.count ||
    attachments.length > maxChatFiles ||
    attachments.some(
      (f) =>
        !f ||
        fileKind(f.name) !== f.kind ||
        !Number.isSafeInteger(f.size) ||
        f.size <= 0 ||
        typeof f.data !== 'string' ||
        f.data.length !== 4 * Math.ceil(f.size / 3) ||
        !/^[a-f0-9]{64}$/.test(f.blob),
    ) ||
    attachments.filter((f) => f.kind === 'image').length > maxChatImages ||
    attachments.reduce((n, f) => (f.kind === 'image' ? n + f.size : n), 0) > maxChatImageBytes ||
    attachments.reduce((n, f) => (f.kind === 'text' ? n + f.size : n), 0) > maxChatTextBytes
  )
    throw Error('Invalid draft');
  return { ...info, files: attachments };
}

export async function draftList(project: string): Promise<DraftInfo[]> {
  await finishDrafts();
  const store = (await database()).transaction('messages').objectStore('messages');
  const rows = await result<DraftInfo[]>(store.index('project').getAll(project));
  return rows.sort((a, b) => b.updated - a.updated);
}

// Compare versions inside a single transaction. A second editor that started
// from an older revision leaves the other window's draft in the recovery list.
export async function persistDraft(next: Draft, prior?: Draft) {
  const { files: data, ...info } = next;
  const remove = !next.text && !data.length;
  let forked = false;
  await write((messages, files) => {
    const op = messages.get(info.key);
    op.onsuccess = () => {
      const current: DraftInfo | undefined = op.result;
      const diverged = current?.version !== prior?.version;
      if (remove) {
        if (!diverged) {
          messages.delete(info.key);
          files.delete(info.key);
        }
        return;
      }
      if (diverged && current) {
        forked = true;
        const key = current.key + '/' + current.version;
        messages.put({ ...current, key });
        if (current.count) {
          const read = files.get(info.key);
          read.onsuccess = () => files.put(read.result, key);
        }
      }
      messages.put(info);
      if (diverged || data !== prior?.files) {
        if (data.length) files.put(data, info.key);
        else files.delete(info.key);
      }
    };
  });
  return forked;
}

type Change = { project: string; key?: string; version?: string };
const channelName = 'studio:clear-drafts';
export function onDiscard(handler: (data: Change) => void) {
  const here = (e: Event) => handler((e as CustomEvent<Change>).detail);
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(channelName) : undefined;
  if (channel) channel.onmessage = (e) => handler(e.data);
  window.addEventListener(channelName, here);
  return () => {
    channel?.close();
    window.removeEventListener(channelName, here);
  };
}

export async function discardDrafts(project: string, one?: DraftInfo) {
  const change: Change = { project, key: one?.key, version: one?.version };
  await write((messages, files) => {
    const op = messages.index('project').openCursor(project);
    op.onsuccess = () => {
      const cursor = op.result;
      if (!cursor) return;
      const record: DraftInfo = cursor.value;
      if (!one || (one.key === record.key && one.version === record.version)) {
        files.delete(record.key);
        cursor.delete();
      }
      cursor.continue();
    };
  });
  window.dispatchEvent(new CustomEvent(channelName, { detail: change }));
  if (typeof BroadcastChannel === 'function') {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(change);
    channel.close();
  }
}
