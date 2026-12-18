'use server';

import { isAdmin } from '@/utils/admin';
import { createAdminClient } from '@/utils/supabase/admin';

const ALLOWED = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac'];

type PrepareResult = { error: string } | { path: string; token: string };
const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];

type SaveResult = { error: string } | { id: string };

// Step 1: get a one-time upload link for the private "audio" bucket.
export async function prepareUpload(fileName: string, fileType: string): Promise<PrepareResult> {
  if (!(await isAdmin())) return { error: 'Not allowed' };
  if (!ALLOWED.includes(fileType)) return { error: 'Use an MP3 or M4A file' };

  const ext = fileName.split('.').pop()?.toLowerCase() ?? 'mp3';
  const path = `${crypto.randomUUID()}.${ext}`;

  const db = createAdminClient();
  const { data, error } = await db.storage.from('audio').createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { path: data.path, token: data.token };
}

// Optional: a one-time upload link for album art in the public "covers" bucket.
export async function prepareCover(fileName: string, fileType: string): Promise<PrepareResult> {
  if (!(await isAdmin())) return { error: 'Not allowed' };
  if (!IMAGES.includes(fileType)) return { error: 'Use a JPG, PNG or WebP image for the art' };

  const ext = fileName.split('.').pop()?.toLowerCase() ?? 'jpg';
  const path = `${crypto.randomUUID()}.${ext}`;

  const db = createAdminClient();
  const { data, error } = await db.storage.from('covers').createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { path: data.path, token: data.token };
}

// Step 2: after the file is uploaded, save the content row.
export async function saveContent(input: {
  title: string;
  description: string;
  isFree: boolean;
  isSample: boolean;
  publish: boolean;
  path: string;
  coverPath: string | null;
}): Promise<SaveResult> {
  if (!(await isAdmin())) return { error: 'Not allowed' };
  if (!input.title.trim()) return { error: 'Title is required' };

  const db = createAdminClient();
  const { data, error } = await db
    .from('content')
    .insert({
      title: input.title.trim(),
      description: input.description.trim(),
      media_type: 'audio',
      // A sample plays without login, so it is always free.
      is_free: input.isFree || input.isSample,
      is_sample: input.isSample,
      published: input.publish,
      storage_path: input.path,
      cover_path: input.coverPath,
    })
    .select('id')
    .single();
  if (error) return { error: error.message };
  return { id: String(data.id) };
}