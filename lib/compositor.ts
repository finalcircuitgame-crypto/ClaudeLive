export type SourceKind = 'screen' | 'cam' | 'mic';

export type SourceInfo = {
  id: string;
  label: string;
  kind: SourceKind;
  video: boolean;
  audio: boolean;
  muted: boolean;
};

type Internal = SourceInfo & {
  stream: MediaStream;
  el: HTMLVideoElement | null;
  node: MediaStreamAudioSourceNode | null;
  gain: GainNode | null;
};

type Listener = (sources: SourceInfo[], mainId: string | null) => void;

const W = 1280;
const H = 720;
const FPS = 30;
const TILE_W = 288;
const TILE_H = 162;
const GAP = 12;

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

  constructor(private onChange: Listener) {
    this.canvas.width = W;
    this.canvas.height = H;
    const g = this.canvas.getContext('2d');
    if (!g) throw new Error('Canvas is not supported in this browser');
    this.g = g;
    this.dest = this.audioCtx.createMediaStreamDestination();
    const video = this.canvas.captureStream(FPS).getVideoTracks();
    this.stream = new MediaStream([...video, ...this.dest.stream.getAudioTracks()]);
    this.workerUrl = URL.createObjectURL(
      new Blob([`setInterval(()=>postMessage(0),${Math.round(1000 / FPS)})`], { type: 'text/javascript' }),
    );
    this.worker = new Worker(this.workerUrl);
    this.worker.onmessage = () => this.draw();
    this.draw();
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
    this.g.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  private draw() {
    if (this.disposed) return;
    const g = this.g;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);

    const vids = [...this.sources.values()].filter((s) => s.video && s.el);
    if (!vids.length) {
      g.fillStyle = '#adadb8';
      g.font = '28px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('Add a source to start', W / 2, H / 2);
      return;
    }

    const main = vids.find((s) => s.id === this.mainId) ?? vids[0];
    this.contain(main.el as HTMLVideoElement, 0, 0, W, H);

    const others = vids.filter((s) => s !== main).slice(0, 3);
    others.forEach((s, i) => {
      const x = W - TILE_W - GAP;
      const y = H - GAP - (i + 1) * TILE_H - i * GAP;
      g.save();
      g.beginPath();
      g.roundRect(x, y, TILE_W, TILE_H, 10);
      g.clip();
      g.fillStyle = '#18181b';
      g.fillRect(x, y, TILE_W, TILE_H);
      this.contain(s.el as HTMLVideoElement, x, y, TILE_W, TILE_H);
      g.restore();
      g.beginPath();
      g.roundRect(x, y, TILE_W, TILE_H, 10);
      g.lineWidth = 3;
      g.strokeStyle = '#9147ff';
      g.stroke();
    });
  }
}
