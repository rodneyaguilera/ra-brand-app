import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isAdmin } from '@/utils/admin';
import { createAdminClient } from '@/utils/supabase/admin';
import { coverUrl } from '@/app/components/cover-url';

export const metadata = { title: 'Your tracks' };

export default function TracksPage() {
  return (
    <main className="container admin">
      <div className="section-head">
        <h1>Your tracks</h1>
        <Link href="/admin/upload" className="btn">Upload a track</Link>
      </div>
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <TrackList />
      </Suspense>
    </main>
  );
}

type Row = {
  id: string | number;
  title: string;
  is_free: boolean;
  is_sample: boolean;
  published: boolean;
  cover_path: string | null;
  created_at: string;
};

async function TrackList() {
  await connection();
  if (!(await isAdmin())) redirect('/');

  // The admin client sees everything, including drafts and paid tracks.
  const db = createAdminClient();
  const { data, error } = await db
    .from('content')
    .select('id, title, is_free, is_sample, published, cover_path, created_at')
    .eq('media_type', 'audio')
    .order('created_at', { ascending: false });

  if (error) return <p className="notice error">{error.message}</p>;
  const rows = (data ?? []) as Row[];
  if (!rows.length) return <div className="empty">No tracks yet.</div>;

  return (
    <ul className="admin-list">
      {rows.map((t) => {
        const art = coverUrl(t.cover_path);
        return (
          <li key={t.id}>
            <Link href={`/admin/tracks/${t.id}`} className="admin-row">
              <span className="thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {art ? <img src={art} alt="" /> : '♪'}
              </span>
              <span className="admin-title">{t.title}</span>
              <span className="admin-tags">
                {!t.published && <span className="tag">Draft</span>}
                {t.is_sample && <span className="tag">Sample</span>}
                <span className={t.is_free ? 'tag' : 'badge'}>{t.is_free ? 'Free' : 'Members'}</span>
              </span>
              <span className="muted">Edit</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
