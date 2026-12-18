import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import TrackCard from './components/track-card';
import { coverUrl } from './components/cover-url';
import { site } from './site-config';

export default function Home() {
  return (
    <main>
      <section className="hero">
        <div className="container">
          <h1>{site.tagline}</h1>
          <p className="muted">{site.description}</p>
          <div className="hero-actions">
            <Link href="#samples" className="btn btn-lg">Start listening</Link>
            <Link href="/subscribe" className="btn btn-secondary btn-lg">Subscribe</Link>
          </div>
          <small>
            Already a member? <Link href="/login">Log in</Link>
          </small>
        </div>
      </section>

      <section id="samples" className="section">
        <div className="container">
          <div className="section-head">
            <h2>Samples</h2>
            <span className="muted">No account needed</span>
          </div>
          <Suspense fallback={<p className="muted">Loading samples…</p>}>
            <Samples />
          </Suspense>
        </div>
      </section>

      <section id="tracks" className="section">
        <div className="container">
          <div className="section-head">
            <h2>Latest tracks</h2>
          </div>
          <Suspense fallback={<p className="muted">Loading tracks…</p>}>
            <LatestTracks />
          </Suspense>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Membership</h2>
          </div>
          <div className="plans">
            <div className="plan">
              <h3>Free</h3>
              <div className="price">$0</div>
              <ul>
                <li>Free songs and remixes</li>
                <li>New free drops</li>
              </ul>
              <Link href="/login" className="btn btn-secondary">Create free account</Link>
            </div>
            <div className="plan featured">
              <h3>Member</h3>
              <div className="price">Coming soon</div>
              <ul>
                <li>Every track, including exclusives</li>
                <li>Early access to new releases</li>
                <li>Members-only edits and videos</li>
              </ul>
              <Link href="/subscribe" className="btn">Subscribe</Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

type Row = {
  id: string | number;
  title: string;
  is_free: boolean;
  is_sample: boolean;
  cover_path: string | null;
};

function toCard(r: Row) {
  return {
    id: String(r.id),
    title: r.title,
    is_free: r.is_free,
    is_sample: r.is_sample,
    cover_url: coverUrl(r.cover_path),
  };
}

async function LatestTracks() {
  await connection();
  const supabase = await createClient();
  // RLS returns only what this visitor may play: free tracks for everyone,
  // paid tracks too for active subscribers.
  const { data: tracks } = await supabase
    .from('content')
    .select('id, title, is_free, is_sample, cover_path')
    .eq('media_type', 'audio')
    .eq('published', true)
    .eq('is_sample', false)
    .order('created_at', { ascending: false })
    .limit(12);

  if (!tracks?.length) {
    return <div className="empty">New music is on the way.</div>;
  }

  return (
    <div className="track-grid">
      {(tracks as Row[]).map((t) => (
        <TrackCard key={t.id} track={toCard(t)} />
      ))}
    </div>
  );
}

// Samples play right on the home page, so visitors can hear the music
// before they sign up. Mark a track as a sample on the upload page.
async function Samples() {
  await connection();
  const supabase = await createClient();
  const { data: samples } = await supabase
    .from('content')
    .select('id, title, is_free, is_sample, cover_path')
    .eq('media_type', 'audio')
    .eq('published', true)
    .eq('is_free', true)
    .eq('is_sample', true)
    .order('created_at', { ascending: false })
    .limit(6);

  if (!samples?.length) {
    return <div className="empty">Samples are coming soon.</div>;
  }

  return (
    <div className="track-grid">
      {(samples as Row[]).map((t) => (
        <TrackCard key={t.id} track={toCard(t)} />
      ))}
    </div>
  );
}
