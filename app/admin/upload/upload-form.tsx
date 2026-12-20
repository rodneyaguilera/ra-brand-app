'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { prepareCover, prepareUpload, saveContent } from './actions';
import { readEmbeddedArt } from './embedded-art';

const MAX_MB = 50;
const MAX_ART_MB = 5;

type Item = {
  key: string;
  file: File;
  title: string;
  status: 'ready' | 'uploading' | 'saved' | 'error';
  note?: string;
  id?: string;
  // Cover art found inside the audio file, if any.
  art?: File | null;
  artUrl?: string;
  artChecked?: boolean;
};

// "01 - My_Song (Remix).mp3" -> "My Song (Remix)"
function titleFromFileName(name: string) {
  return name
    .replace(/\.[^.]+$/, '') // drop the extension
    .replace(/^\d{1,3}[\s._-]+/, '') // drop a leading track number
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function UploadForm() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [manualArtUrl, setManualArtUrl] = useState<string | null>(null);

  // Preview links made with URL.createObjectURL, freed when no longer shown.
  const previewUrls = useRef<string[]>([]);
  function preview(file: Blob) {
    const url = URL.createObjectURL(file);
    previewUrls.current.push(url);
    return url;
  }
  function freePreviews() {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current = [];
  }
  useEffect(() => freePreviews, []);

  function update(key: string, changes: Partial<Item>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...changes } : it)));
  }

  function onPickFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    setMessage('');
    setItems((prev) => {
      prev.forEach((it) => it.artUrl && URL.revokeObjectURL(it.artUrl));
      return [];
    });
    const next: Item[] = files.map((file, i) => ({
      key: `${Date.now()}-${i}-${file.name}-${file.size}`,
      file,
      title: titleFromFileName(file.name),
      status: file.size > MAX_MB * 1024 * 1024 ? 'error' : 'ready',
      note: file.size > MAX_MB * 1024 * 1024 ? `Over ${MAX_MB} MB, will be skipped` : undefined,
    }));
    setItems(next);

    // Look for art embedded in each file, in the browser.
    for (const it of next) {
      readEmbeddedArt(it.file).then((art) => {
        const usable = art && art.size <= MAX_ART_MB * 1024 * 1024 ? art : null;
        update(it.key, { art: usable, artUrl: usable ? URL.createObjectURL(usable) : undefined, artChecked: true });
      });
    }
  }

  function onPickArt(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (manualArtUrl) URL.revokeObjectURL(manualArtUrl);
    setManualArtUrl(file && file.size > 0 ? preview(file) : null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const todo = items.filter((it) => it.status === 'ready');
    if (todo.length === 0) return setMessage('Choose at least one audio file');
    if (todo.some((it) => !it.title.trim())) return setMessage('Every track needs a title');

    const art = fd.get('cover') as File | null;
    const hasArt = !!art && art.size > 0;
    if (hasArt && art.size > MAX_ART_MB * 1024 * 1024) return setMessage(`Art is over ${MAX_ART_MB} MB`);

    const settings = {
      description: String(fd.get('description') ?? ''),
      isFree: fd.get('is_free') === 'on',
      isSample: fd.get('is_sample') === 'on',
      publish: fd.get('publish') === 'on',
    };

    setBusy(true);
    setMessage('');
    const supabase = createClient();
    let done = 0;

    // One file at a time, so a slow connection is not overloaded.
    for (const it of todo) {
      update(it.key, { status: 'uploading', note: 'Uploading…' });

      const prep = await prepareUpload(it.file.name, it.file.type);
      if ('error' in prep) {
        update(it.key, { status: 'error', note: prep.error });
        continue;
      }
      const { error: upErr } = await supabase.storage
        .from('audio')
        .uploadToSignedUrl(prep.path, prep.token, it.file, { contentType: it.file.type });
      if (upErr) {
        update(it.key, { status: 'error', note: upErr.message });
        continue;
      }

      // Picked art wins; otherwise use the art embedded in the file.
      // Each track gets its own copy of the art, so editing one track's art
      // later never removes the art from the others.
      const cover = hasArt ? art : (it.art ?? null);
      let coverPath: string | null = null;
      if (cover) {
        const prepArt = await prepareCover(cover.name, cover.type);
        if (!('error' in prepArt)) {
          const { error: artErr } = await supabase.storage
            .from('covers')
            .uploadToSignedUrl(prepArt.path, prepArt.token, cover, { contentType: cover.type });
          if (!artErr) coverPath = prepArt.path;
        }
      }

      const saved = await saveContent({ ...settings, title: it.title, path: prep.path, coverPath });
      if ('error' in saved) {
        update(it.key, { status: 'error', note: saved.error });
        continue;
      }
      done++;
      update(it.key, {
        status: 'saved',
        id: saved.id,
        note: cover && !coverPath ? 'Saved, but the art failed. Add it on the edit page.' : 'Saved',
      });
    }

    setBusy(false);
    setMessage(`${done} of ${todo.length} uploaded.`);
  }

  function startOver() {
    setItems((prev) => {
      prev.forEach((it) => it.artUrl && URL.revokeObjectURL(it.artUrl));
      return [];
    });
    freePreviews();
    setManualArtUrl(null);
    setMessage('');
    (document.getElementById('upload-form') as HTMLFormElement | null)?.reset();
  }

  const allDone = items.length > 0 && !busy && items.every((it) => it.status !== 'ready');

  return (
    <form id="upload-form" onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
      <label htmlFor="files">Audio files (MP3 or M4A, pick one or many)</label>
      <input
        id="files"
        type="file"
        multiple
        accept=".mp3,.m4a,audio/mpeg,audio/mp4"
        onChange={onPickFiles}
        disabled={busy}
      />

      {items.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <p className="muted">
            Titles come from the file names, and art comes from the art inside each file. Change any title before
            uploading. Art you pick below replaces the file&apos;s art.
          </p>
          {items.map((it) => {
            const thumb = manualArtUrl ?? it.artUrl;
            return (
            <div key={it.key} style={{ display: 'grid', gridTemplateColumns: '48px 1fr', gap: 8, alignItems: 'center' }}>
              <div
                style={{ width: 48, height: 48, borderRadius: 4, overflow: 'hidden', background: 'rgba(255,255,255,0.08)' }}
                title={manualArtUrl ? 'Picked art' : it.artUrl ? 'Art from the file' : 'No art'}
              >
                {thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                )}
              </div>
              <div style={{ display: 'grid', gap: 4 }}>
              <input
                value={it.title}
                onChange={(e) => update(it.key, { title: e.target.value })}
                disabled={busy || it.status !== 'ready'}
                aria-label={`Title for ${it.file.name}`}
              />
              <small className="muted">
                {it.file.name}
                {!manualArtUrl && it.artChecked && !it.art ? ' · No art in file' : ''}
                {it.note ? ` · ${it.note}` : ''}
                {it.id && (
                  <>
                    {' · '}
                    <Link href={`/listen/${it.id}`}>Open</Link>
                  </>
                )}
              </small>
              </div>
            </div>
            );
          })}
        </div>
      )}

      <textarea name="description" placeholder="Description (optional, used for every track)" rows={3} />
      <label htmlFor="cover">
        Album art (optional, replaces the art inside the files and is used for every track, square JPG, PNG or WebP)
      </label>
      <input id="cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPickArt} />
      <label>
        <input type="checkbox" name="is_free" /> Free (anyone with an account)
      </label>
      <label>
        <input type="checkbox" name="is_sample" /> Sample (plays on the home page, no login needed)
      </label>
      <label>
        <input type="checkbox" name="publish" defaultChecked /> Publish now
      </label>

      {allDone ? (
        <button type="button" onClick={startOver}>Upload more</button>
      ) : (
        <button type="submit" disabled={busy}>
          {busy ? 'Uploading…' : items.length > 1 ? `Upload ${items.filter((i) => i.status === 'ready').length} tracks` : 'Upload'}
        </button>
      )}
      {message && <p>{message}</p>}
    </form>
  );
}
