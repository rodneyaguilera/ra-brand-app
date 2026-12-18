'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getPlayUrl } from './play-actions';

export type CardTrack = {
  id: string;
  title: string;
  is_free: boolean;
  is_sample?: boolean;
  cover_url: string | null;
};

// Only one track plays at a time across the page.
let current: HTMLAudioElement | null = null;

export default function TrackCard({ track }: { track: CardTrack }) {
  const router = useRouter();
  const audio = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');

  useEffect(() => {
    const el = audio.current;
    return () => {
      if (el && current === el) current = null;
    };
  }, []);

  async function toggle() {
    const el = audio.current;
    if (!el) return;

    if (state === 'playing') {
      el.pause();
      return;
    }

    if (!el.src) {
      setState('loading');
      setNote('');
      const res = await getPlayUrl(track.id);
      if ('needs' in res) {
        setState('idle');
        if (res.needs === 'login') return router.push('/login');
        if (res.needs === 'subscribe') return router.push('/subscribe');
        return setNote("This track can't be played right now.");
      }
      el.src = res.url;
    }

    if (current && current !== el) current.pause();
    current = el;
    try {
      await el.play();
    } catch {
      setState('idle');
      setNote("This track can't be played right now.");
    }
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const el = audio.current;
    if (!el || !el.duration) return;
    const box = e.currentTarget.getBoundingClientRect();
    el.currentTime = ((e.clientX - box.left) / box.width) * el.duration;
  }

  const active = state === 'playing' || state === 'paused';

  return (
    <div className={`track-card${state === 'playing' ? ' is-playing' : ''}`}>
      <button
        type="button"
        className="track-art"
        onClick={toggle}
        aria-label={state === 'playing' ? `Pause ${track.title}` : `Play ${track.title}`}
      >
        {track.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={track.cover_url} alt="" loading="lazy" />
        ) : (
          <span className="art-fallback" aria-hidden>♪</span>
        )}
        <span className="play-btn" aria-hidden>
          {state === 'loading' ? '…' : state === 'playing' ? '❚❚' : '▶'}
        </span>
      </button>
      <div>
        <div className="track-title">{track.title}</div>
        <div className="track-meta">
          {track.is_sample ? 'Sample' : track.is_free ? 'Free' : <span className="badge">Members</span>}
        </div>
        {active && (
          <div className="progress" onClick={seek} role="presentation">
            <div style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        {note && <div className="track-meta">{note}</div>}
      </div>
      <audio
        ref={audio}
        preload="none"
        onPlay={() => setState('playing')}
        onPause={() => setState('paused')}
        onEnded={() => { setState('idle'); setProgress(0); }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration) setProgress(el.currentTime / el.duration);
        }}
      />
    </div>
  );
}
