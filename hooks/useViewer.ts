'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataConnection, Peer } from 'peerjs';
import type { ChatMessage, HostEvent, ViewerEvent, ViewerStatus } from '@/lib/types';
import { PREFIX } from '@/lib/utils';
import { createTicker } from '@/lib/ticker';

export function useViewer(name: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewers, setViewers] = useState(0);
  const [status, setStatus] = useState<ViewerStatus>('connecting');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const connRef = useRef<DataConnection | null>(null);

  const addLocal = useCallback((m: ChatMessage) => {
    setMessages((prev) => [...prev, m].slice(-200));
  }, []);

  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let peer: Peer | null = null;

    setMessages([]);
    setViewers(0);
    setStream(null);
    setStatus('connecting');

    const init = async () => {
      const { Peer } = await import('peerjs');
      if (closed) return;
      const p = new Peer();
      peer = p;

      const schedule = () => {
        if (closed) return;
        clearTimeout(timer);
        timer = setTimeout(connect, 4000);
      };

      function connect() {
        if (closed || p.destroyed || !p.open) return;
        if (connRef.current?.open) return;
        connRef.current?.close();
        const conn = p.connect(PREFIX + name, { reliable: true });
        connRef.current = conn;

        conn.on('open', () => setStatus((s) => (s === 'live' ? s : 'connected')));

        conn.on('data', (raw) => {
          const d = raw as HostEvent;
          if (!d) return;
          if (d.t === 'hist') {
            setMessages(d.msgs);
            if (!d.live) {
              setStream(null);
              setStatus('connected');
            }
          } else if (d.t === 'chat') {
            addLocal(d.m);
          } else if (d.t === 'count') {
            setViewers(d.n);
          } else if (d.t === 'end') {
            setStream(null);
            setStatus('connected');
            addLocal({ user: '', text: 'Stream ended.', sys: true });
          }
        });

        conn.on('close', () => {
          setViewers(0);
          setStream(null);
          setStatus('offline');
          schedule();
        });

        conn.on('error', schedule);
      }

      p.on('open', connect);

      p.on('call', (call) => {
        call.answer();
        call.on('stream', (s) => {
          setStream(s);
          setStatus('live');
        });
        call.on('close', () => {
          setStream(null);
          setStatus(connRef.current?.open ? 'connected' : 'offline');
        });
      });

      p.on('error', (err) => {
        if (err.type === 'peer-unavailable') {
          setStatus('offline');
          schedule();
        }
      });

      p.on('disconnected', () => {
        if (!p.destroyed) p.reconnect();
      });
    };

    init();

    const stopPing = createTicker(5000, () => {
      const c = connRef.current;
      if (c?.open) {
        const e: ViewerEvent = { t: 'ping' };
        c.send(e);
      }
    });

    const bye = () => {
      connRef.current?.close();
      peer?.destroy();
    };
    window.addEventListener('pagehide', bye);

    return () => {
      closed = true;
      clearTimeout(timer);
      stopPing();
      window.removeEventListener('pagehide', bye);
      peer?.destroy();
      connRef.current = null;
    };
  }, [name, addLocal]);

  const send = useCallback((user: string, text: string) => {
    const conn = connRef.current;
    const t = text.trim().slice(0, 300);
    if (!conn?.open || !t) return;
    const e: ViewerEvent = { t: 'chat', user: user.trim().slice(0, 20) || 'viewer', text: t };
    conn.send(e);
  }, []);

  return { messages, viewers, status, stream, send };
}
