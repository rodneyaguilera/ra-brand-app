import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { coverUrl } from '@/app/components/cover-url';

export default function ListenPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main style={{ maxWidth: 640, margin: '40px auto', padding: 16 }}>
      <Suspense fallback={<p>Loading…</p>}>
        <Track params={params} />
      </Suspense>
    </main>
  );
}

async function Track({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // RLS decides what this listener may see: free + published for everyone,
  // paid + published only with an active subscription.
  const supabase = await createClient();
  const { data: item } = await supabase
    .from('content')
    .select('title, description, storage_path, cover_path')
    .eq('id', id)
    .eq('media_type', 'audio')
    .maybeSingle();

  if (!item?.storage_path) notFound();

  // The bucket is private, so make a link that works for 2 hours.
  const db = createAdminClient();
  const { data: signed } = await db.storage
    .from('audio')
    .createSignedUrl(item.storage_path, 60 * 60 * 2);
  if (!signed) notFound();

  return (
    <>
      {item.cover_path && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={coverUrl(item.cover_path)!}
          alt=""
          style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 14, marginBottom: 20 }}
        />
      )}
      <h1>{item.title}</h1>
      <audio controls preload="none" src={signed.signedUrl} style={{ width: '100%' }} />
      {item.description && <p>{item.description}</p>}
    </>
  );
}
