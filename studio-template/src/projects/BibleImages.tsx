import { useState, type CSSProperties } from 'react';
import { AlignCenter, AlignLeft, AlignRight, SlidersHorizontal, Trash2 } from 'lucide-react';
import { textNow, useText } from '../language';
import { message, upload } from './api';
import { Dialog, Field } from './ui';
import { inCodeFence, insertMarkdown } from './markdownEditing';
import { maxImageDimension, readBibleImage, writeBibleImage } from '../../projects/markdown-images.mjs';

export type BibleImage = NonNullable<ReturnType<typeof readBibleImage>>;
export type ImageAccess = { id: string; notify: (error: string) => void };
export type BibleImages = ImageAccess & { urls: Record<string, string> };

export function clipboardImages(data: DataTransfer | null) {
  if (!data) return [];
  // Screenshots often come with HTML and a text URL as well as the bitmap.
  // Read the file representation exactly once, while the paste event is live.
  const files = data.files.length ? Array.from(data.files) : Array.from(data.items, (i) => i.getAsFile());
  return files.filter((file): file is File => !!file?.type.startsWith('image/'));
}

export async function insertImages(
  access: ImageAccess,
  files: File[],
  insert: (images: BibleImage[]) => void,
) {
  try {
    const images: BibleImage[] = [];
    for (const file of files) {
      const { blob } = await upload(access.id, file);
      const name = file.name
        .replace(/\.(?:png|jpe?g|webp)$/i, '')
        .trim()
        .slice(0, 160);
      images.push({
        blob,
        name: name && !/^image$/i.test(name) ? name : textNow('Pasted image'),
        width: undefined,
        height: undefined,
        align: 'left',
      });
    }
    insert(images);
  } catch (error) {
    access.notify(error instanceof DOMException ? textNow('Cannot read image') : message(error));
  }
}

export function insertSourceImages(access: ImageAccess, input: HTMLTextAreaElement, files: File[]) {
  const { value, selectionStart, selectionEnd } = input;
  if (inCodeFence(value.slice(0, selectionStart)))
    return access.notify(textNow('Paste the image outside the code block.'));
  const focused = document.activeElement === input;
  void insertImages(access, files, (images) => {
    if (!input.isConnected || input.value !== value || (focused && document.activeElement !== input))
      return access.notify(textNow('The section changed. Paste the image again.'));
    const text = images.map(writeBibleImage).join('\n\n');
    if (value.length - (selectionEnd - selectionStart) + text.length > input.maxLength)
      return access.notify(textNow('A section can contain up to 65,536 characters.'));
    insertMarkdown(input, selectionStart, selectionEnd, text);
  });
}

type PictureProps = { url?: string; image: BibleImage };
export function BiblePicture({ url, image, edit }: PictureProps & { edit?: () => void }) {
  const ui = useText();
  const [ratio, setRatio] = useState(0);
  const { name, width, height, align } = image;
  // A single dimension keeps the original proportions. With both set, keep
  // the author's chosen aspect ratio even when the dock gets narrower.
  const size = width ?? (height && ratio ? height * ratio : undefined);
  const shape = width && height ? width / height : ratio;
  const picture = url ? (
    <img
      src={url}
      alt={name}
      draggable={false}
      style={{ aspectRatio: width && height ? width + ' / ' + height : undefined }}
      onLoad={({ currentTarget: img }) => setRatio(img.naturalWidth / img.naturalHeight)}
    />
  ) : (
    <span className="sf-missing">{url === '' ? ui('Cannot read image') : ui('Loading…')}</span>
  );
  return (
    <span
      className="bm-image"
      data-align={align}
      style={{ width: size, '--image-ratio': shape || 1 } as CSSProperties}
    >
      {edit ? (
        <button
          type="button"
          aria-label={ui('Image settings') + (name ? ' · ' + name : '')}
          title={ui('Image settings')}
          onClick={edit}
        >
          {picture}
          <span className="bm-image-action">
            <SlidersHorizontal />
          </span>
        </button>
      ) : (
        picture
      )}
    </span>
  );
}

export function BibleImageSettings({
  url,
  image,
  close,
  save,
}: PictureProps & { close: () => void; save: (next?: BibleImage) => void }) {
  const ui = useText();
  const [name, rename] = useState(image.name);
  const [width, setWidth] = useState(image.width?.toString() ?? '');
  const [height, setHeight] = useState(image.height?.toString() ?? '');
  const [align, position] = useState(image.align);
  const next = {
    ...image,
    name,
    width: width ? Number(width) : undefined,
    height: height ? Number(height) : undefined,
    align,
  };
  const positions = [
    ['left', AlignLeft, ui('Align left')],
    ['center', AlignCenter, ui('Align center')],
    ['right', AlignRight, ui('Align right')],
  ] as const;
  return (
    <Dialog title={ui('Image settings')} close={close}>
      <form
        className="sf-stack bm-image-settings"
        onSubmit={(e) => {
          e.preventDefault();
          save(next);
        }}
      >
        <div className="bm-image-sample">
          <BiblePicture url={url} image={next} />
        </div>
        <Field label={ui('Alternative text')} value={name} update={rename} max={160} />
        <div className="bm-size">
          {(
            [
              [ui('Width'), width, setWidth],
              [ui('Height'), height, setHeight],
            ] as const
          ).map(([label, value, set]) => (
            <label className="sf-field" key={label}>
              {label} (px)
              <input
                type="number"
                min={1}
                max={maxImageDimension}
                step={1}
                placeholder={ui('Automatic')}
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          ))}
        </div>
        <div className="sf-line spread">
          <div className="bm-align" role="group" aria-label={ui('Alignment')}>
            {positions.map(([key, Icon, label]) => (
              <button
                type="button"
                key={key}
                aria-label={label}
                title={label}
                aria-pressed={align === key}
                onClick={() => position(key)}
              >
                <Icon />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="sf-btn"
            disabled={!width && !height}
            onClick={() => {
              setWidth('');
              setHeight('');
            }}
          >
            {ui('Reset size')}
          </button>
        </div>
        <div className="sf-line">
          <button type="button" className="sf-btn danger" onClick={() => save()}>
            <Trash2 />
            {ui('Remove image')}
          </button>
          <button type="button" className="sf-btn push" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary">{ui('Save')}</button>
        </div>
      </form>
    </Dialog>
  );
}
