'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataConnection, MediaConnection, Peer } from 'peerjs';
import type { ChatMessage, HostEvent, ViewerEvent } from '@/lib/types';
import { PREFIX } from '@/lib/utils';
import { createTicker } from '@/lib/ticker';
import { Compositor, QUALITIES, type QualityId, type SourceInfo, type SourceKind } from '@/lib/compositor';
import { applyEncoding, withBitrate } from '@/lib/webrtc';

const SURFACE_LABELS: Record<string, string> = {
  monitor: 'Screen',
  window: 'Window',
  browser: 'Tab',
};

export function useHost(name: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewers, setViewers] = useState(0);
  const [live, setLive] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [sources, setSources] = useState<SourceInfo[]>([]);
  const [mainId, setMainId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [taken, setTaken] = useState(false);
  const [quality, setQualityState] = useState<QualityId>('1080p30');
  const qualityRef = useRef<QualityId>('1080p30');

  const peerRef = useRef<Peer | null>(null);
  const connsRef = useRef(new Map<string, DataConnection>());
  const callsRef = useRef(new Map<string, MediaConnection>());
  const lastMsgRef = useRef(new Map<string, number>());
  const lastSeenRef = useRef(new Map<string, number>());
  const histRef = useRef<ChatMessage[]>([]);
  const compRef = useRef<Compositor | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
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
    const q = QUALITIES[qualityRef.current];
    const call = peer.call(conn.peer, s, { sdpTransform: (sdp: string) => withBitrate(sdp, q.kbps) });
    callsRef.current.set(conn.peer, call);
    call.on('close', () => callsRef.current.delete(conn.peer));
    const pc = call.peerConnection;
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'connected') applyEncoding(pc, QUALITIES[qualityRef.current]);
    });
  }, []);

  const stop = useCallback(() => {
    callsRef.current.forEach((c) => c.close());
    callsRef.current.clear();
    streamRef.current = null;
    if (liveRef.current) {
      relay({ t: 'end' });
      sys('Stream ended.');
    }
    liveRef.current = false;
    setLive(false);
  }, [relay, sys]);

  const ensureComp = useCallback(() => {
    if (!compRef.current) {
      const c = new Compositor(
        (list, main) => {
          setSources(list);
          setMainId(main);
        },
        QUALITIES[qualityRef.current],
      );
      compRef.current = c;
      setStream(c.stream);
    }
    return compRef.current;
  }, []);

  const addSource = useCallback(
    async (kind: SourceKind) => {
      setError('');
      try {
        const c = ensureComp();
        let s: MediaStream;
        let label: string;
        if (kind === 'screen') {
          s = await navigator.mediaDevices.getDisplayMedia({
            video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } },
            audio: true,
          });
          const surface = (s.getVideoTracks()[0]?.getSettings() as { displaySurface?: string }).displaySurface;
          label = SURFACE_LABELS[surface ?? ''] ?? 'Screen';
        } else if (kind === 'cam') {
          s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
          label = 'Camera';
        } else {
          s = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          label = 'Microphone';
        }
        await c.add(kind, s, label);
      } catch (e) {
        if (kind === 'screen' && e instanceof DOMException && e.name === 'NotAllowedError') return;
        setError('Could not add source: ' + (e instanceof Error ? e.message : String(e)));
      }
    },
    [ensureComp],
  );

  const setQuality = useCallback((id: QualityId) => {
    qualityRef.current = id;
    setQualityState(id);
    compRef.current?.setQuality(QUALITIES[id]);
    callsRef.current.forEach((call) => applyEncoding(call.peerConnection, QUALITIES[id]));
  }, []);

  const removeSource = useCallback((id: string) => compRef.current?.remove(id), []);
  const setMain = useCallback((id: string) => compRef.current?.setMain(id), []);
  const toggleMute = useCallback((id: string) => compRef.current?.toggleMute(id), []);

  const goLive = useCallback(() => {
    const c = compRef.current;
    if (!c || !c.list().length) {
      setError('Add at least one source first.');
      return;
    }
    setError('');
    streamRef.current = c.stream;
    liveRef.current = true;
    setLive(true);
    relay({ t: 'live' });
    connsRef.current.forEach((conn) => callViewer(conn));
    sys('You are live!');
  }, [callViewer, relay, sys]);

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

      peer.on('open', () => sys(`Channel "${name}" is ready. Add your sources, then go live.`));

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
          lastSeenRef.current.set(conn.peer, Date.now());
          const hello: HostEvent = { t: 'hist', msgs: histRef.current, live: liveRef.current };
          conn.send(hello);
          updateCount();
          if (liveRef.current) callViewer(conn);
        });

        conn.on('data', (raw) => {
          const d = raw as ViewerEvent;
          if (!d) return;
          const now = Date.now();
          lastSeenRef.current.set(conn.peer, now);
          if (d.t !== 'chat') return;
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
          lastSeenRef.current.delete(conn.peer);
          updateCount();
        };
        conn.on('close', drop);
        conn.on('error', drop);
        conn.on('iceStateChanged', (state) => {
          if (state === 'failed' || state === 'closed') drop();
        });
      });
    };

    init();

    const stopSweep = createTicker(5000, () => {
      const now = Date.now();
      let changed = false;
      [...conns.values()].forEach((c) => {
        const seen = lastSeenRef.current.get(c.peer) ?? now;
        if (now - seen > 45000) {
          c.close();
          conns.delete(c.peer);
          calls.get(c.peer)?.close();
          calls.delete(c.peer);
          lastSeenRef.current.delete(c.peer);
          changed = true;
        }
      });
      if (changed) updateCount();
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopSweep();
      stop();
      compRef.current?.dispose();
      compRef.current = null;
      setStream(null);
      setSources([]);
      setMainId(null);
      peerRef.current?.destroy();
      peerRef.current = null;
      conns.clear();
      calls.clear();
    };
  }, [name, sys, push, updateCount, callViewer, stop]);

  return {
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
  };
}
