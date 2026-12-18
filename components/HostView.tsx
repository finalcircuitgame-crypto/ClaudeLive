'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Chat from '@/components/Chat';
import Player from '@/components/Player';
import { useHost } from '@/hooks/useHost';
import { QUALITIES, type QualityId } from '@/lib/compositor';

const KIND_LABELS = { screen: 'DISPLAY', cam: 'CAMERA', mic: 'MIC' } as const;

export default function HostView({ channel }: { channel: string }) {
  const {
    messages,
    viewers,
    live,
    stream,
    sources,
    mainId,
    error,
    taken,
    quality,
    setQuality,
    addSource,
    removeSource,
    setMain,
    toggleMute,
    goLive,
    stop,
    sendChat,
  } = useHost(channel);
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

  const hasMic = sources.some((s) => s.kind === 'mic');

  return (
    <div className="layout">
      <div className="stage">
        <Player stream={stream} muted>
          {!stream && (
            <div className="overlay">
              <h3>You&apos;re not live yet</h3>
              <p>Add your game and Discord below, then hit Go live</p>
            </div>
          )}
        </Player>
        <div className="info">
          <span className={`badge${live ? ' live' : ''}`}>{live ? 'LIVE' : 'OFFLINE'}</span>
          <h2>{channel}</h2>
          <span className="spacer" />
          <span className="viewers">&#9679; {viewers} watching</span>
        </div>

        <div className="sources">
          <div className="sources-head">
            <strong>Sources</strong>
            <span className="hint">The main source fills the stream, the rest become tiles in the corner.</span>
          </div>
          {sources.length === 0 && (
            <p className="hint">
              Add your game screen first, then your Discord window. Tick &quot;Share system audio&quot; in the picker on
              one of them.
            </p>
          )}
          {sources.map((s) => (
            <div className="source" key={s.id}>
              <span className="chip">{KIND_LABELS[s.kind]}</span>
              <span className="sname">{s.label}</span>
              <span className="spacer" />
              {s.video && (
                <button className={`mini${mainId === s.id ? ' on' : ''}`} onClick={() => setMain(s.id)}>
                  {mainId === s.id ? 'Main' : 'Make main'}
                </button>
              )}
              {s.audio && (
                <button className="mini" onClick={() => toggleMute(s.id)}>
                  {s.muted ? 'Unmute' : 'Mute'}
                </button>
              )}
              <button className="mini danger" onClick={() => removeSource(s.id)}>
                Remove
              </button>
            </div>
          ))}
          <div className="addrow">
            <button className="btn ghost" onClick={() => addSource('screen')}>
              + Screen / window
            </button>
            <button className="btn ghost" onClick={() => addSource('cam')}>
              + Camera
            </button>
            <button className="btn ghost" disabled={hasMic} onClick={() => addSource('mic')}>
              + Microphone
            </button>
          </div>
        </div>

        <div className="controls">
          <button className="btn" disabled={live || sources.length === 0} onClick={goLive}>
            Go live
          </button>
          <button className="btn danger" disabled={!live} onClick={stop}>
            End stream
          </button>
          <select
            className="select"
            value={quality}
            onChange={(e) => setQuality(e.target.value as QualityId)}
            aria-label="Stream quality"
          >
            {(Object.keys(QUALITIES) as QualityId[]).map((id) => (
              <option key={id} value={id}>
                {QUALITIES[id].label}
              </option>
            ))}
          </select>
        </div>
        <p className="hint" style={{ padding: '0 18px' }}>
          Each viewer pulls this bitrate from your upload, so drop to 720p if your internet can&apos;t keep up.
        </p>
        <div className="sharebox">
          <input type="text" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <button className="btn ghost" onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <div className="err" style={{ padding: '0 18px 12px' }}>
          {error}
        </div>
      </div>
      <Chat messages={messages} placeholder="Chat as streamer" onSend={sendChat} />
    </div>
  );
}
