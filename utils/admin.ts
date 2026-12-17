import { createClient } from '@/utils/supabase/server';

export async function isAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = process.env.ADMIN_EMAIL?.toLowerCase();
  return !!user?.email && !!admin && user.email.toLowerCase() === admin;
}