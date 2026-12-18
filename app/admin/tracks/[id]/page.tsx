import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isAdmin } from '@/utils/admin';
import { createAdminClient } from '@/utils/supabase/admin';
import { coverUrl } from '@/app/components/cover-url';
import EditForm from './edit-form';

export const metadata = { title: 'Edit track' };

export default function EditTrackPage({ params }: PageProps<'/admin/tracks/[id]'>) {
  return (
    <main className="container admin">
      <p><Link href="/admin/tracks" className="muted">← All tracks</Link></p>
      <h1>Edit track</h1>
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <Editor params={params} />
      </Suspense>
    </main>
  );
}

async function Editor({ params }: { params: PageProps<'/admin/tracks/[id]'>['params'] }) {
  await connection();
  if (!(await isAdmin())) redirect('/');
  const { id } = await params;

  const db = createAdminClient();
  const { data: t } = await db
    .from('content')
    .select('id, title, description, is_free, is_sample, published, cover_path')
    .eq('id', id)
    .maybeSingle();
  if (!t) notFound();

  return (
    <EditForm
      track={{
        id: String(t.id),
        title: t.title ?? '',
        description: t.description ?? '',
        isFree: !!t.is_free,
        isSample: !!t.is_sample,
        published: !!t.published,
        coverUrl: coverUrl(t.cover_path),
      }}
    />
  );
}
