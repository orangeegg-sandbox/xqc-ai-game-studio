import { marked } from 'marked';

// The Markdown in a Game Bible section owns each picture and its layout.
// Only Studio's exact relative path can identify media. Never resolve a URL or
// a user-supplied file path. Ordinary Markdown readers can ignore the title.
const localImage = /!\[((?:\\.|[^\]\\\n])*)\]\(\.\.\/\.\.\/media\/([a-f0-9]{64})\.png(?: "([^"\n]*)")?\)/g;
export const maxImageDimension = 4096;

/** @param {string} raw */
export function readBibleImage(raw) {
  const match = raw.matchAll(localImage).next().value;
  if (!match || match[0] !== raw) return;
  const [, label, blob, title = ''] = match;
  const size = (key) => {
    const n = Number(title.match(new RegExp('(?:^| )' + key + '=(\\d{1,4})(?: |$)'))?.[1]);
    return n >= 1 && n <= maxImageDimension ? n : undefined;
  };
  return {
    blob,
    name: label.replace(/\\([\\[\]|])/g, '$1'),
    width: size('width'),
    height: size('height'),
    align: title.match(/(?:^| )align=(left|center|right)(?: |$)/)?.[1] ?? 'left',
  };
}

export function writeBibleImage({ blob, name, width, height, align = 'left' }) {
  if (!/^[a-f0-9]{64}$/.test(blob)) throw Error('Invalid image.');
  const label = name.replace(/[\r\n]+/g, ' ').replace(/([\\[\]|])/g, '\\$1');
  const options = [];
  for (const [key, n] of Object.entries({ width, height })) {
    if (Number.isInteger(n) && n >= 1 && n <= maxImageDimension) options.push(key + '=' + n);
  }
  if (align === 'center' || align === 'right') options.push('align=' + align);
  const title = options.length ? ' "' + options.join(' ') + '"' : '';
  return '![' + label + '](../../media/' + blob + '.png' + title + ')';
}

// Only actual image tokens count towards backups and image selection,
// never examples inside code blocks.
export function imageTokens(tokens) {
  const inline = [];
  marked.walkTokens(tokens, (token) => {
    if (token.type !== 'image') return;
    const image = readBibleImage(token.raw);
    if (image) inline.push(image);
  });
  return inline;
}

function inlineImages(section) {
  const source = section?.text;
  if (section?.rich || !source?.includes('../../media/') || !source.includes('![')) return [];
  return imageTokens(marked.lexer(source, { gfm: true, breaks: true }));
}

/** @returns {{blob: string, name: string}[]} */
export function sectionImages(section) {
  return (section?.media ?? []).concat(inlineImages(section));
}

// Untrusted text edits can reuse reviewed images. They cannot introduce
// arbitrary hashes, including files that only exist in private history.
export function addedBibleImages(previous, next) {
  const prior = new Map(previous.sections.map((s) => [s.id, s]));
  const added = new Set();
  for (const section of next.sections) {
    const before = prior.get(section.id);
    if (before?.text === section.text && before?.rich === section.rich) continue;
    const images = inlineImages(section);
    if (!images.length) continue;
    const kept = new Set(inlineImages(before).map((m) => m.blob));
    for (const image of images) if (!kept.has(image.blob)) added.add(image.blob);
  }
  return added;
}

// The same PNG can appear in a public section and a Human only item.
// Remove its entire caption and path from the outward-facing copy.
export function visibleImageText(text, protectedMedia) {
  if (!protectedMedia.size || !text?.includes('../../media/')) return text;
  return text
    .replace(localImage, (raw, _, blob) => (protectedMedia.has(blob) ? '[Private image]' : raw))
    .replace(/[a-f0-9]{64}/g, (blob) => (protectedMedia.has(blob) ? '[Private image]' : blob));
}
