'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Chat from '@/components/Chat';
import Player from '@/components/Player';
import { useHost } from '@/hooks/useHost';

export default function HostView({ channel }: { channel: string }) {
  const { messages, viewers, live, stream, error, taken, start, stop, sendChat } = useHost(channel);
  const [mic, setMic] = useState(true);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLink(`${location.origin}/watch/${channel}`);
  }, [channel]);

  const copy = () => {
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  if (taken) {
    return (
      <div className="notice">
        <h2>That channel name is already live</h2>
        <p>Somebody is broadcasting on &quot;{channel}&quot; right now. Pick another name.</p>
        <Link href="/" className="btn">
          Back home
        </Link>
      </div>
    );
  }

  return (
    <div className="layout">
      <div className="stage">
        <Player stream={stream} muted>
          {!live && (
            <div className="overlay">
              <h3>You&apos;re not live yet</h3>
              <p>Pick a source below to start broadcasting</p>
            </div>
          )}
        </Player>
        <div className="info">
          <span className={`badge${live ? ' live' : ''}`}>{live ? 'LIVE' : 'OFFLINE'}</span>
          <h2>{channel}</h2>
          <span className="spacer" />
          <span className="viewers">&#9679; {viewers} watching</span>
        </div>
        <div className="controls">
          <button className="btn" disabled={live} onClick={() => start('screen', mic)}>
            Share screen
          </button>
          <button className="btn ghost" disabled={live} onClick={() => start('cam', mic)}>
            Use camera
          </button>
          <button className="btn danger" disabled={!live} onClick={stop}>
            End stream
          </button>
          <label>
            <input type="checkbox" checked={mic} onChange={(e) => setMic(e.target.checked)} /> Microphone
          </label>
        </div>
        <div className="sharebox">
          <input type="text" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <button className="btn ghost" onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <div className="err" style={{ padding: '0 18px' }}>
          {error}
        </div>
      </div>
      <Chat messages={messages} placeholder="Chat as streamer" onSend={sendChat} />
    </div>
  );
}
