export type SourceKind = 'screen' | 'cam' | 'mic';

export type SourceInfo = {
  id: string;
  label: string;
  kind: SourceKind;
  video: boolean;
  audio: boolean;
  muted: boolean;
};

export type QualityId = '720p30' | '1080p30' | '1080p60';

export type QualityPreset = {
  label: string;
  w: number;
  h: number;
  fps: number;
  kbps: number;
};

export const QUALITIES: Record<QualityId, QualityPreset> = {
  '720p30': { label: '720p 30fps (3 Mbps)', w: 1280, h: 720, fps: 30, kbps: 3000 },
  '1080p30': { label: '1080p 30fps (6 Mbps)', w: 1920, h: 1080, fps: 30, kbps: 6000 },
  '1080p60': { label: '1080p 60fps (9 Mbps)', w: 1920, h: 1080, fps: 60, kbps: 9000 },
};

type Internal = SourceInfo & {
  stream: MediaStream;
  el: HTMLVideoElement | null;
  node: MediaStreamAudioSourceNode | null;
  gain: GainNode | null;
};

type Listener = (sources: SourceInfo[], mainId: string | null) => void;

const WORKER_SRC =
  'let t;onmessage=e=>{clearInterval(t);t=setInterval(()=>postMessage(0),e.data)}';

export class Compositor {
  readonly stream: MediaStream;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private audioCtx = new AudioContext();
  private dest: MediaStreamAudioDestinationNode;
  private sources = new Map<string, Internal>();
  private mainId: string | null = null;
  private worker: Worker;
  private workerUrl: string;
  private seq = 0;
  private disposed = false;
  private W: number;
  private H: number;

  constructor(
    private onChange: Listener,
    quality: QualityPreset,
  ) {
    this.W = quality.w;
    this.H = quality.h;
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    const g = this.canvas.getContext('2d');
    if (!g) throw new Error('Canvas is not supported in this browser');
    this.g = g;
    this.dest = this.audioCtx.createMediaStreamDestination();
    const video = this.canvas.captureStream().getVideoTracks();
    video.forEach((t) => {
      (t as MediaStreamTrack & { contentHint?: string }).contentHint = 'motion';
    });
    this.stream = new MediaStream([...video, ...this.dest.stream.getAudioTracks()]);
    this.workerUrl = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    this.worker = new Worker(this.workerUrl);
    this.worker.onmessage = () => this.draw();
    this.worker.postMessage(Math.round(1000 / quality.fps));
    this.draw();
  }

  setQuality(q: QualityPreset) {
    this.W = q.w;
    this.H = q.h;
    this.canvas.width = q.w;
    this.canvas.height = q.h;
    this.worker.postMessage(Math.round(1000 / q.fps));
  }

  list(): SourceInfo[] {
    return [...this.sources.values()].map(({ id, label, kind, video, audio, muted }) => ({
      id,
      label,
      kind,
      video,
      audio,
      muted,
    }));
  }

  private emit() {
    this.onChange(this.list(), this.mainId);
  }

  async add(kind: SourceKind, stream: MediaStream, baseLabel: string): Promise<string> {
    await this.audioCtx.resume().catch(() => {});
    const id = `s${++this.seq}`;
    const same = [...this.sources.values()].filter((s) => s.label.startsWith(baseLabel)).length;
    const label = same ? `${baseLabel} ${same + 1}` : baseLabel;
    const vt = stream.getVideoTracks();
    const at = stream.getAudioTracks();

    let el: HTMLVideoElement | null = null;
    if (vt.length) {
      el = document.createElement('video');
      el.muted = true;
      el.playsInline = true;
      el.srcObject = new MediaStream(vt);
      await el.play().catch(() => {});
    }

    let node: MediaStreamAudioSourceNode | null = null;
    let gain: GainNode | null = null;
    let muted = false;
    if (at.length) {
      muted =
        kind === 'screen' &&
        [...this.sources.values()].some((s) => s.kind === 'screen' && s.audio && !s.muted);
      node = this.audioCtx.createMediaStreamSource(new MediaStream(at));
      gain = this.audioCtx.createGain();
      gain.gain.value = muted ? 0 : 1;
      node.connect(gain);
      gain.connect(this.dest);
    }

    this.sources.set(id, { id, label, kind, video: vt.length > 0, audio: at.length > 0, muted, stream, el, node, gain });
    if (vt.length && (!this.mainId || !this.sources.get(this.mainId)?.video)) this.mainId = id;

    stream.getTracks().forEach((t) =>
      t.addEventListener('ended', () => {
        if (stream.getTracks().every((x) => x.readyState === 'ended')) this.remove(id);
      }),
    );

    this.emit();
    return id;
  }

  remove(id: string) {
    const s = this.sources.get(id);
    if (!s) return;
    s.stream.getTracks().forEach((t) => t.stop());
    s.node?.disconnect();
    s.gain?.disconnect();
    if (s.el) s.el.srcObject = null;
    this.sources.delete(id);
    if (this.mainId === id) {
      this.mainId = [...this.sources.values()].find((v) => v.video)?.id ?? null;
    }
    this.emit();
  }

  setMain(id: string) {
    if (this.sources.get(id)?.video) {
      this.mainId = id;
      this.emit();
    }
  }

  toggleMute(id: string) {
    const s = this.sources.get(id);
    if (!s?.gain) return;
    s.muted = !s.muted;
    s.gain.gain.value = s.muted ? 0 : 1;
    this.emit();
  }

  dispose() {
    this.disposed = true;
    this.worker.terminate();
    URL.revokeObjectURL(this.workerUrl);
    [...this.sources.keys()].forEach((id) => this.remove(id));
    this.stream.getTracks().forEach((t) => t.stop());
    this.audioCtx.close().catch(() => {});
  }

  private contain(el: HTMLVideoElement, x: number, y: number, w: number, h: number) {
    const vw = el.videoWidth;
    const vh = el.videoHeight;
    if (!vw || !vh) return;
    const scale = Math.min(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    this.g.imageSmoothingEnabled = true;
    this.g.imageSmoothingQuality = 'high';
    this.g.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  private draw() {
    if (this.disposed) return;
    const g = this.g;
    const W = this.W;
    const H = this.H;
    const k = H / 720;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);

    const vids = [...this.sources.values()].filter((s) => s.video && s.el);
    if (!vids.length) {
      g.fillStyle = '#adadb8';
      g.font = `${Math.round(28 * k)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText('Add a source to start', W / 2, H / 2);
      return;
    }

    const main = vids.find((s) => s.id === this.mainId) ?? vids[0];
    this.contain(main.el as HTMLVideoElement, 0, 0, W, H);

    const tw = Math.round(288 * k);
    const th = Math.round(162 * k);
    const gap = Math.round(12 * k);
    const others = vids.filter((s) => s !== main).slice(0, 3);
    others.forEach((s, i) => {
      const x = W - tw - gap;
      const y = H - gap - (i + 1) * th - i * gap;
      g.save();
      g.beginPath();
      g.roundRect(x, y, tw, th, 10 * k);
      g.clip();
      g.fillStyle = '#18181b';
      g.fillRect(x, y, tw, th);
      this.contain(s.el as HTMLVideoElement, x, y, tw, th);
      g.restore();
      g.beginPath();
      g.roundRect(x, y, tw, th, 10 * k);
      g.lineWidth = 3 * k;
      g.strokeStyle = '#9147ff';
      g.stroke();
    });
  }
}
