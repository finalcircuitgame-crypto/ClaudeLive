'use client';

import { useEffect, useState } from 'react';
import Chat from '@/components/Chat';
import Player from '@/components/Player';
import { useViewer } from '@/hooks/useViewer';

const STORAGE_KEY = 'claudelive-name';

export default function WatchView({ channel }: { channel: string }) {
  const { messages, viewers, status, stream, send } = useViewer(channel);
  const [muted, setMuted] = useState(true);
  const [user, setUser] = useState('');

  useEffect(() => {
    let saved = '';
    try {
      saved = localStorage.getItem(STORAGE_KEY) ?? '';
    } catch {}
    setUser(saved || `viewer${Math.floor(Math.random() * 9000 + 1000)}`);
  }, []);

  const saveUser = () => {
    try {
      localStorage.setItem(STORAGE_KEY, user.trim().slice(0, 20));
    } catch {}
  };

  const live = status === 'live';

  const overlay =
    status === 'connecting'
      ? ['Connecting...', 'Looking for the channel']
      : status === 'offline'
        ? ['Channel not found', `Waiting for "${channel}" to go live. This page retries automatically.`]
        : status === 'connected'
          ? ['Streamer is offline', 'Waiting for the stream to start']
          : null;

  return (
    <div className="layout">
      <div className="stage">
        <Player stream={stream} muted={muted}>
          {overlay && (
            <div className="overlay">
              <h3>{overlay[0]}</h3>
              <p>{overlay[1]}</p>
            </div>
          )}
          {live && muted && (
            <div className="overlay corner">
              <button className="btn" onClick={() => setMuted(false)}>
                Click to unmute
              </button>
            </div>
          )}
        </Player>
        <div className="info">
          <span className={`badge${live ? ' live' : ''}`}>{live ? 'LIVE' : 'OFFLINE'}</span>
          <h2>{channel}</h2>
          <span className="spacer" />
          <span className="viewers">&#9679; {viewers} watching</span>
        </div>
      </div>
      <Chat
        messages={messages}
        placeholder="Send a message"
        onSend={(text) => send(user, text)}
        top={
          <div className="namerow">
            Chatting as
            <input
              type="text"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              onBlur={saveUser}
              maxLength={20}
            />
          </div>
        }
      />
    </div>
  );
}
