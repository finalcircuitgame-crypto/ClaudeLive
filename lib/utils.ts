export const PREFIX = 'claudelive-';

export function cleanName(n: string | null | undefined): string {
  return String(n ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
}

export function colorFor(s: string): string {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 80% 68%)`;
}

export function mixAudio(tracks: MediaStreamTrack[]): { track: MediaStreamTrack; close: () => void } {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  tracks.forEach((t) => ctx.createMediaStreamSource(new MediaStream([t])).connect(dest));
  return {
    track: dest.stream.getAudioTracks()[0],
    close: () => {
      ctx.close().catch(() => {});
    },
  };
}
