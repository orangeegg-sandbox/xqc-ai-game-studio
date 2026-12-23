import { z } from 'zod';

export const maxChatFiles = 8;
export const maxChatImages = 4;
export const maxChatImageBytes = 24 * 1024 * 1024;
export const maxChatTextBytes = 96 * 1024;
export const chatImageTypes = ['png', 'jpeg', 'jpg', 'webp'];
export const chatTextTypes = [
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'jsonl',
  'toml',
  'yaml',
  'yml',
  'xml',
  'gd',
  'gdshader',
  'glsl',
  'wgsl',
  'shader',
  'lua',
  'js',
  'mjs',
  'jsx',
  'ts',
  'tsx',
  'cs',
  'c',
  'cpp',
  'h',
  'hpp',
  'py',
  'css',
  'tscn',
  'tres',
  'ini',
];
export const acceptChatFiles = [...chatImageTypes, ...chatTextTypes].map((ext) => '.' + ext).join(',');
export function fileKind(name) {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 160 ||
    name.startsWith('.') ||
    /[\\/:*?"<>|\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(name)
  )
    return;
  if (/^(?:credentials|secrets?|auth|service-account|private[-_]?key)(?:[-_.]|$)/i.test(name)) return;
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (!name.includes('.')) return;
  if (chatImageTypes.includes(ext)) return 'image';
  if (chatTextTypes.includes(ext)) return 'text';
}
export const chatUploads = z
  .array(
    z.strictObject({
      name: z.string().min(1).max(160),
      kind: z.enum(['image', 'text']),
      data: z.string().min(1).max(11200000),
    }),
  )
  .max(maxChatFiles);
export function fileMeta(file) {
  return { name: file.name, kind: file.kind, blob: file.blob, size: file.size };
}
export function safeDocument(text) {
  return !!text.trim() && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text);
}
