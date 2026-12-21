'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { prepareCover } from '../../upload/actions';
import { deleteContent, updateContent } from '../actions';

const MAX_ART_MB = 5;

type Track = {
  id: string;
  title: string;
  description: string;
  isFree: boolean;
  isSample: boolean;
  published: boolean;
  coverUrl: string | null;
};

export default function EditForm({ track }: { track: Track }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<string | null>(track.coverUrl);

  function onArtChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPreview(file ? URL.createObjectURL(file) : track.coverUrl);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const art = fd.get('cover') as File | null;
    const hasArt = !!art && art.size > 0;
    if (hasArt && art.size > MAX_ART_MB * 1024 * 1024) return setMessage(`Art is over ${MAX_ART_MB} MB`);

    setBusy(true);
    let coverPath: string | null = null;
    if (hasArt) {
      setMessage('Uploading art…');
      const prep = await prepareCover(art.name, art.type);
      if ('error' in prep) {
        setBusy(false);
        return setMessage(prep.error);
      }
      const { error } = await createClient()
        .storage.from('covers')
        .uploadToSignedUrl(prep.path, prep.token, art, { contentType: art.type });
      if (error) {
        setBusy(false);
        return setMessage(error.message);
      }
      coverPath = prep.path;
    }

    setMessage('Saving…');
    const res = await updateContent({
      id: track.id,
      title: String(fd.get('title') ?? ''),
      description: String(fd.get('description') ?? ''),
      isFree: fd.get('is_free') === 'on',
      isSample: fd.get('is_sample') === 'on',
      publish: fd.get('publish') === 'on',
      coverPath,
      removeCover: fd.get('remove_cover') === 'on',
    });
    setBusy(false);
    if ('error' in res) return setMessage(res.error);
    setMessage('Saved.');
    router.refresh();
  }

  async function onDelete() {
    const ok = window.confirm(
      `Delete "${track.title}" for good? This removes the track, its audio file and its art. It can't be undone.`,
    );
    if (!ok) return;
    setBusy(true);
    setMessage('Deleting…');
    const res = await deleteContent(track.id);
    if ('error' in res) {
      setBusy(false);
      return setMessage(res.error);
    }
    router.push('/admin/tracks');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="edit-form">
      <div className="edit-art">
        <div className="track-art" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="" /> : <span className="art-fallback">♪</span>}
        </div>
        <label htmlFor="cover">Album art (square JPG, PNG or WebP, up to 5 MB)</label>
        <input id="cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={onArtChange} />
        {track.coverUrl && (
          <label className="check">
            <input type="checkbox" name="remove_cover" /> Remove current art
          </label>
        )}
      </div>

      <label htmlFor="title">Title</label>
      <input id="title" name="title" defaultValue={track.title} required />
      <label htmlFor="description">Description</label>
      <textarea id="description" name="description" rows={3} defaultValue={track.description} />

      <label className="check">
        <input type="checkbox" name="is_free" defaultChecked={track.isFree} /> Free (anyone with an account)
      </label>
      <label className="check">
        <input type="checkbox" name="is_sample" defaultChecked={track.isSample} /> Sample (plays on the home page, no login needed)
      </label>
      <label className="check">
        <input type="checkbox" name="publish" defaultChecked={track.published} /> Published
      </label>

      <button type="submit" disabled={busy}>{busy ? 'Working…' : 'Save changes'}</button>
      {message && <p className="notice">{message}</p>}
      <Link href={`/listen/${track.id}`} className="muted">Open the track page</Link>

      <div className="danger-zone">
        <p className="muted">Deleting removes this track and its files for good.</p>
        <button type="button" className="danger" onClick={onDelete} disabled={busy}>Delete track</button>
      </div>
    </form>
  );
}
