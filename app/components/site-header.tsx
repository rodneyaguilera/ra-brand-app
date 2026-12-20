import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { isAdmin } from '@/utils/admin';
import { site } from '../site-config';
import SocialLinks from './social-links';

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="logo">
          {site.name}<span>.</span>
        </Link>
        <nav className="nav">
          <SocialLinks />
          <Link href="/#tracks" className="nav-link hide-sm">Music</Link>
          {/* The logged-in part reads cookies, so it loads separately. */}
          <Suspense fallback={null}>
            <AccountLinks />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}

async function AccountLinks() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Logged out: a quiet "Log in" link and a bright "Subscribe" button.
  if (!user) {
    return (
      <>
        <Link href="/login" className="nav-link">Log in</Link>
        <Link href="/subscribe" className="btn">Subscribe</Link>
      </>
    );
  }

  const [{ data: sub }, admin] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('status')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle(),
    isAdmin(),
  ]);

  return (
    <>
      {admin && <Link href="/admin/tracks" className="nav-link">Manage</Link>}
      {sub ? (
        <span className="badge">Member</span>
      ) : (
        <Link href="/subscribe" className="btn">Subscribe</Link>
      )}
      <form action="/auth/signout" method="post">
        <button className="nav-link">Log out</button>
      </form>
    </>
  );
}
