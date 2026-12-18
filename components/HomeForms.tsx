'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { cleanName } from '@/lib/utils';

export default function HomeForms() {
  const router = useRouter();
  const [watchName, setWatchName] = useState('');
  const [hostName, setHostName] = useState('');
  const [err, setErr] = useState('');

  const watch = () => {
    const n = cleanName(watchName);
    if (n) router.push(`/watch/${n}`);
  };

  const host = () => {
    const n = cleanName(hostName);
    if (!n) {
      setErr('Enter a channel name (letters, numbers, dashes).');
      return;
    }
    setErr('');
    router.push(`/live/${n}`);
  };

  return (
    <div className="cards">
      <section className="card">
        <div className="card-icon" aria-hidden="true">↗</div>
        <h2>Watch a stream</h2>
        <p>Have a channel link? Enter its name and jump straight into the live room.</p>
        <input
          type="text"
          aria-label="Channel name to watch"
          value={watchName}
          onChange={(e) => setWatchName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && watch()}
          placeholder="Enter a channel name"
          maxLength={24}
        />
        <button className="btn" onClick={watch} disabled={!cleanName(watchName)}>
          Watch channel <span aria-hidden="true">→</span>
        </button>
      </section>
      <section className="card">
        <div className="card-icon" aria-hidden="true">◉</div>
        <h2>Start broadcasting</h2>
        <p>Create your channel, choose your screen or camera, and share your stream with friends.</p>
        <input
          type="text"
          aria-label="Your new channel name"
          value={hostName}
          onChange={(e) => {
            setHostName(e.target.value);
            if (err) setErr('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && host()}
          placeholder="Choose a channel name"
          maxLength={24}
        />
        <button className="btn" onClick={host}>
          Create live channel <span aria-hidden="true">→</span>
        </button>
        <div className="err" role="alert">{err}</div>
      </section>
    </div>
  );
}
