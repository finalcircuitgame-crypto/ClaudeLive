'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataConnection, MediaConnection, Peer } from 'peerjs';
import type { ChatMessage, HostEvent, ViewerEvent } from '@/lib/types';
import { PREFIX, mixAudio } from '@/lib/utils';

export type CaptureKind = 'screen' | 'cam';

export function useHost(name: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewers, setViewers] = useState(0);
  const [live, setLive] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [taken, setTaken] = useState(false);

  const peerRef = useRef<Peer | null>(null);
  const connsRef = useRef(new Map<string, DataConnection>());
  const callsRef = useRef(new Map<string, MediaConnection>());
  const lastMsgRef = useRef(new Map<string, number>());
  const histRef = useRef<ChatMessage[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const capturedRef = useRef<MediaStreamTrack[]>([]);
  const mixCloseRef = useRef<(() => void) | null>(null);
  const liveRef = useRef(false);

  const addLocal = useCallback((m: ChatMessage) => {
    setMessages((prev) => [...prev, m].slice(-200));
  }, []);

  const sys = useCallback((text: string) => addLocal({ user: '', text, sys: true }), [addLocal]);

  const relay = useCallback((e: HostEvent) => {
    connsRef.current.forEach((c) => {
      if (c.open) c.send(e);
    });
  }, []);

  const push = useCallback(
    (m: ChatMessage) => {
      histRef.current = [...histRef.current, m].slice(-50);
      addLocal(m);
      relay({ t: 'chat', m });
    },
    [addLocal, relay],
  );

  const updateCount = useCallback(() => {
    const n = connsRef.current.size;
    setViewers(n);
    relay({ t: 'count', n });
  }, [relay]);

  const callViewer = useCallback((conn: DataConnection) => {
    const peer = peerRef.current;
    const s = streamRef.current;
    if (!peer || !s) return;
    const call = peer.call(conn.peer, s);
    callsRef.current.set(conn.peer, call);
    call.on('close', () => callsRef.current.delete(conn.peer));
  }, []);

  const stop = useCallback(() => {
    capturedRef.current.forEach((t) => t.stop());
    capturedRef.current = [];
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mixCloseRef.current?.();
    mixCloseRef.current = null;
    callsRef.current.forEach((c) => c.close());
    callsRef.current.clear();
    setStream(null);
    if (liveRef.current) {
      relay({ t: 'end' });
      sys('Stream ended.');
    }
    liveRef.current = false;
    setLive(false);
  }, [relay, sys]);

  const start = useCallback(
    async (kind: CaptureKind, wantMic: boolean) => {
      setError('');
      try {
        const src =
          kind === 'screen'
            ? await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })
            : await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
        const captured: MediaStreamTrack[] = [...src.getTracks()];
        const audio: MediaStreamTrack[] = [...src.getAudioTracks()];
        if (wantMic) {
          try {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            captured.push(...mic.getTracks());
            audio.push(...mic.getAudioTracks());
          } catch {}
        }
        const s = new MediaStream(src.getVideoTracks());
        if (audio.length === 1) {
          s.addTrack(audio[0]);
        } else if (audio.length > 1) {
          const mixed = mixAudio(audio);
          mixCloseRef.current = mixed.close;
          s.addTrack(mixed.track);
        }
        capturedRef.current = captured;
        streamRef.current = s;
        liveRef.current = true;
        setStream(s);
        setLive(true);
        s.getVideoTracks()[0].addEventListener('ended', stop);
        relay({ t: 'live' });
        connsRef.current.forEach((c) => callViewer(c));
        sys('You are live!');
      } catch (e) {
        setError('Could not start: ' + (e instanceof Error ? e.message : String(e)));
      }
    },
    [callViewer, relay, stop, sys],
  );

  const sendChat = useCallback(
    (text: string) => {
      const t = text.trim().slice(0, 300);
      if (!t) return;
      push({ user: name, text: t, host: true });
    },
    [name, push],
  );

  useEffect(() => {
    let cancelled = false;
    let retries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const conns = connsRef.current;
    const calls = callsRef.current;

    setMessages([]);
    setViewers(0);
    setTaken(false);
    setError('');
    histRef.current = [];

    const init = async () => {
      const { Peer } = await import('peerjs');
      if (cancelled) return;
      const peer = new Peer(PREFIX + name);
      peerRef.current = peer;

      peer.on('open', () => sys(`Channel "${name}" is ready. Waiting for you to go live.`));

      peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
          peer.destroy();
          if (peerRef.current === peer) peerRef.current = null;
          if (cancelled) return;
          if (retries < 3) {
            retries += 1;
            timer = setTimeout(init, 1500);
          } else {
            setTaken(true);
          }
        } else if (err.type !== 'peer-unavailable') {
          setError(`Connection issue: ${err.type}`);
        }
      });

      peer.on('disconnected', () => {
        if (!peer.destroyed) peer.reconnect();
      });

      peer.on('connection', (conn) => {
        conn.on('open', () => {
          conns.set(conn.peer, conn);
          const hello: HostEvent = { t: 'hist', msgs: histRef.current, live: liveRef.current };
          conn.send(hello);
          updateCount();
          if (liveRef.current) callViewer(conn);
        });

        conn.on('data', (raw) => {
          const d = raw as ViewerEvent;
          if (!d || d.t !== 'chat') return;
          const now = Date.now();
          if (now - (lastMsgRef.current.get(conn.peer) ?? 0) < 700) return;
          lastMsgRef.current.set(conn.peer, now);
          const text = String(d.text ?? '').trim().slice(0, 300);
          if (!text) return;
          const user = String(d.user ?? 'viewer').trim().slice(0, 20) || 'viewer';
          push({ user, text });
        });

        const drop = () => {
          conns.delete(conn.peer);
          calls.get(conn.peer)?.close();
          calls.delete(conn.peer);
          lastMsgRef.current.delete(conn.peer);
          updateCount();
        };
        conn.on('close', drop);
        conn.on('error', drop);
      });
    };

    init();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stop();
      peerRef.current?.destroy();
      peerRef.current = null;
      conns.clear();
      calls.clear();
    };
  }, [name, sys, push, updateCount, callViewer, stop]);

  return { messages, viewers, live, stream, error, taken, start, stop, sendChat };
}
