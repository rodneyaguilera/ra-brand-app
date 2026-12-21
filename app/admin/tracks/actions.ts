'use server';

import { revalidatePath } from 'next/cache';
import { isAdmin } from '@/utils/admin';
import { createAdminClient } from '@/utils/supabase/admin';

type Result = { error: string } | { ok: true };

// Saves changes from the edit page.
// coverPath: a new art file that was just uploaded, or null to keep the current art.
export async function updateContent(input: {
  id: string;
  title: string;
  description: string;
  isFree: boolean;
  isSample: boolean;
  publish: boolean;
  coverPath: string | null;
  removeCover: boolean;
}): Promise<Result> {
  if (!(await isAdmin())) return { error: 'Not allowed' };
  if (!input.title.trim()) return { error: 'Title is required' };

  const db = createAdminClient();
  const { data: before, error: readErr } = await db
    .from('content')
    .select('cover_path')
    .eq('id', input.id)
    .single();
  if (readErr) return { error: readErr.message };

  const changes: Record<string, unknown> = {
    title: input.title.trim(),
    description: input.description.trim(),
    // A sample plays without login, so it is always free.
    is_free: input.isFree || input.isSample,
    is_sample: input.isSample,
    published: input.publish,
  };
  if (input.coverPath) changes.cover_path = input.coverPath;
  else if (input.removeCover) changes.cover_path = null;

  const { error } = await db.from('content').update(changes).eq('id', input.id);
  if (error) return { error: error.message };

  // Tidy up the old art file once it is no longer used.
  const old = before?.cover_path as string | null;
  if (old && 'cover_path' in changes && changes.cover_path !== old) {
    await db.storage.from('covers').remove([old]);
  }

  revalidatePath('/');
  return { ok: true };
}

// Deletes a track for good: its row, its audio file and its art file.
export async function deleteContent(id: string): Promise<Result> {
  if (!(await isAdmin())) return { error: 'Not allowed' };

  const db = createAdminClient();
  const { data: track, error: readErr } = await db
    .from('content')
    .select('storage_path, cover_path')
    .eq('id', id)
    .single();
  if (readErr) return { error: readErr.message };

  // Remove the row first, so a file is never left pointed to by a live track.
  const { error } = await db.from('content').delete().eq('id', id);
  if (error) return { error: error.message };

  const audio = track?.storage_path as string | null;
  const cover = track?.cover_path as string | null;
  if (audio) await db.storage.from('audio').remove([audio]);
  if (cover) await db.storage.from('covers').remove([cover]);

  revalidatePath('/');
  revalidatePath('/admin/tracks');
  return { ok: true };
}
