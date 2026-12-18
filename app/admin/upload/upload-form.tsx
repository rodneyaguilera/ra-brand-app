'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { prepareCover, prepareUpload, saveContent } from './actions';

const MAX_MB = 50;
const MAX_ART_MB = 5;

export default function UploadForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [savedId, setSavedId] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get('file') as File | null;
    if (!file || file.size === 0) return setMessage('Choose a file');
    if (file.size > MAX_MB * 1024 * 1024) return setMessage(`File is over ${MAX_MB} MB`);
    const art = fd.get('cover') as File | null;
    const hasArt = !!art && art.size > 0;
    if (hasArt && art.size > MAX_ART_MB * 1024 * 1024) return setMessage(`Art is over ${MAX_ART_MB} MB`);

    setBusy(true);
    setSavedId(null);
    setMessage('Getting upload link…');
    const prep = await prepareUpload(file.name, file.type);
    if ('error' in prep) {
      setBusy(false);
      return setMessage(prep.error);
    }

    setMessage('Uploading…');
    const supabase = createClient();
    const { error: upErr } = await supabase.storage
      .from('audio')
      .uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type });
    if (upErr) {
      setBusy(false);
      return setMessage(upErr.message);
    }

    let coverPath: string | null = null;
    if (hasArt) {
      setMessage('Uploading art…');
      const prepArt = await prepareCover(art.name, art.type);
      if ('error' in prepArt) {
        setBusy(false);
        return setMessage(prepArt.error);
      }
      const { error: artErr } = await supabase.storage
        .from('covers')
        .uploadToSignedUrl(prepArt.path, prepArt.token, art, { contentType: art.type });
      if (artErr) {
        setBusy(false);
        return setMessage(artErr.message);
      }
      coverPath = prepArt.path;
    }

    setMessage('Saving…');
    const saved = await saveContent({
      title: String(fd.get('title') ?? ''),
      description: String(fd.get('description') ?? ''),
      isFree: fd.get('is_free') === 'on',
      isSample: fd.get('is_sample') === 'on',
      publish: fd.get('publish') === 'on',
      path: prep.path,
      coverPath,
    });
    setBusy(false);
    if ('error' in saved) return setMessage(saved.error);

    form.reset();
    setSavedId(saved.id);
    setMessage('Saved.');
  }

  return (
    <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
      <input name="title" placeholder="Title" required />
      <textarea name="description" placeholder="Description" rows={3} />
      <label htmlFor="file">Audio (MP3 or M4A)</label>
      <input id="file" name="file" type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4" required />
      <label htmlFor="cover">Album art (optional, square JPG, PNG or WebP)</label>
      <input id="cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" />
      <label>
        <input type="checkbox" name="is_free" /> Free (anyone with an account)
      </label>
      <label>
        <input type="checkbox" name="is_sample" /> Sample (plays on the home page, no login needed)
      </label>
      <label>
        <input type="checkbox" name="publish" defaultChecked /> Publish now
      </label>
      <button type="submit" disabled={busy}>{busy ? 'Working…' : 'Upload'}</button>
      {message && <p>{message}</p>}
      {savedId && <Link href={`/listen/${savedId}`}>Open the track</Link>}
    </form>
  );
}