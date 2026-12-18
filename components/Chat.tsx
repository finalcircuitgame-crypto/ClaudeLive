'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@/lib/types';
import { colorFor } from '@/lib/utils';

type Props = {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  placeholder: string;
  top?: React.ReactNode;
};

export default function Chat({ messages, onSend, placeholder, top }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  return (
    <aside className="chat">
      <header>STREAM CHAT</header>
      <div className="msgs" ref={listRef} aria-live="polite" aria-label="Stream messages">
        {messages.length === 0 && (
          <div className="chat-empty">
            <span className="chat-empty-icon" aria-hidden="true">✳</span>
            <strong>It's quiet in here</strong>
            <span>Messages will show up here when the conversation starts.</span>
          </div>
        )}
        {messages.map((m, i) =>
          m.sys ? (
            <div className="msg sys" key={i}>
              {m.text}
            </div>
          ) : (
            <div className="msg" key={i}>
              <span className="u" style={{ color: m.host ? '#ff8395' : colorFor(m.user) }}>
                {m.host ? '\u2605 ' : ''}
                {m.user}
              </span>
              <span>: {m.text}</span>
            </div>
          ),
        )}
      </div>
      <div className="chatform">
        {top}
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onSend(text);
            setText('');
          }}
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            maxLength={300}
            autoComplete="off"
            aria-label="Chat message"
          />
          <button className="btn" type="submit" disabled={!text.trim()}>
            Send
          </button>
        </form>
      </div>
    </aside>
  );
}
