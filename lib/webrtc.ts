import type { QualityPreset } from '@/lib/compositor';

export function withBitrate(sdp: string, kbps: number): string {
  const lines = sdp.split('\r\n');
  const out: string[] = [];
  let inVideo = false;
  let placed = false;
  for (const line of lines) {
    if (line.startsWith('m=')) {
      inVideo = line.startsWith('m=video');
      placed = false;
    }
    if (inVideo && line.startsWith('b=')) continue;
    out.push(line);
    if (inVideo && !placed && line.startsWith('c=')) {
      out.push(`b=AS:${kbps}`);
      placed = true;
    }
  }
  return out.join('\r\n');
}

export function applyEncoding(pc: RTCPeerConnection, q: Pick<QualityPreset, 'kbps' | 'fps'>) {
  pc.getSenders().forEach((s) => {
    if (s.track?.kind !== 'video') return;
    const p = s.getParameters();
    if (!p.encodings || !p.encodings.length) p.encodings = [{}];
    p.encodings[0].maxBitrate = q.kbps * 1000;
    p.encodings[0].maxFramerate = q.fps;
    p.degradationPreference = 'maintain-resolution';
    s.setParameters(p).catch(() => {});
  });
}
