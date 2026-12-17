import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/utils/admin';
import UploadForm from './upload-form';

export default function UploadPage() {
  return (
    <main style={{ maxWidth: 640, margin: '40px auto', padding: 16 }}>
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
