'use server';

import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

export type PlayResult =
  | { url: string }
  | { needs: 'login' | 'subscribe' | 'missing' };

// Called when someone presses play on a track card.
// Samples play for everyone; other tracks need an account,
// and paid tracks need an active subscription (RLS decides).
export async function getPlayUrl(id: string): Promise<PlayResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: item } = await supabase
    .from('content')
    .select('storage_path, is_sample')
    .eq('id', id)
    .eq('media_type', 'audio')
    .eq('published', true)
    .maybeSingle();

  if (!item) return { needs: user ? 'subscribe' : 'login' };
  if (!user && !item.is_sample) return { needs: 'login' };
  if (!item.storage_path) return { needs: 'missing' };

  // The bucket is private, so make a link that works for 2 hours.
  const db = createAdminClient();
  const { data: signed } = await db.storage
    .from('audio')
    .createSignedUrl(item.storage_path, 60 * 60 * 2);
  if (!signed) return { needs: 'missing' };
  return { url: signed.signedUrl };
}
