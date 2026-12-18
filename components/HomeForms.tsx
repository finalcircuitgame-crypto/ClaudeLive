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
      <div className="card">
        <h2>Watch a channel</h2>
        <p>Enter the channel name the streamer gave you.</p>
        <input
          type="text"
          value={watchName}
          onChange={(e) => setWatchName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && watch()}
          placeholder="channel name"
          maxLength={24}
        />
        <button className="btn" onClick={watch}>
          Watch
        </button>
      </div>
      <div className="card">
        <h2>Go live</h2>
        <p>Pick a channel name, then share your screen or camera.</p>
        <input
          type="text"
          value={hostName}
          onChange={(e) => setHostName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && host()}
          placeholder="my-channel"
          maxLength={24}
        />
        <button className="btn" onClick={host}>
          Start channel
        </button>
        <div className="err">{err}</div>
      </div>
    </div>
  );
}
