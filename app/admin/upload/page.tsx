import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/utils/admin';
import UploadForm from './upload-form';

export default function UploadPage() {
  return (
    <main className="container admin">
      <p><Link href="/admin/tracks" className="muted">← All tracks</Link></p>
      <h1>Upload a track</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <AdminOnly />
      </Suspense>
    </main>
  );
}

async function AdminOnly() {
  if (!(await isAdmin())) redirect('/');
  return <UploadForm />;
}
