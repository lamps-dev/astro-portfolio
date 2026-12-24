/**
 * Milkdrop visualizer for the music player, via butterchurn (the WebGL port of
 * Milkdrop) and its bundled community presets.
 *
 * There is exactly one canvas. It gets moved between the thumbnail and the
 * popup, so both show the same running visual and only one WebGL context
 * exists. Import this file dynamically: it pulls in ~400 KB of JS.
 */
import butterchurn, { type Visualizer } from 'butterchurn';
import presetPack from 'butterchurn-presets/lib/butterchurnPresetsMinimal.min.js';

const PRESET_SECONDS = 25;
const BLEND_SECONDS = 2.7;
// A 30px thumbnail doesn't need 60fps, or a buffer the size of the popup.
const THUMB_FPS = 30;
const MIN_SIZE = 128;
const MAX_SIZE = 1280;

type Callbacks = {
  onPreset: (name: string) => void;
  /** The WebGL context died. Audio keeps working; the picture is gone. */
  onLost: () => void;
};

export class Milkdrop {
  private readonly context = new AudioContext();
  private readonly canvas = document.createElement('canvas');
  // media source -> tap -> volume -> speakers. The visualizer listens at the
  // tap, ahead of the volume, so turning the music down doesn't flatten it.
  private readonly tap = this.context.createGain();
  private readonly output = this.context.createGain();
  private readonly visualizer: Visualizer;
  private readonly presets = presetPack.getPresets();
  private readonly resizeObserver = new ResizeObserver(() => this.resize());

  private media: HTMLMediaElement | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private volume = 0;
  private host: HTMLElement | null = null;
  private frame = 0;
  private lastFrame = 0;
  private presetAge = 0;
  private presetName = '';
  private queue: string[] = [];

  /** Throws when WebGL2 is unavailable. */
  constructor(private readonly callbacks: Callbacks) {
    try {
      this.canvas.width = MIN_SIZE;
      this.canvas.height = MIN_SIZE;
      this.visualizer = butterchurn.createVisualizer(this.context, this.canvas, {
        width: MIN_SIZE,
        height: MIN_SIZE,
      });
      this.nextPreset(0);
    } catch (error) {
      void this.context.close();
      throw error;
    }
    this.tap.connect(this.output).connect(this.context.destination);
    this.visualizer.connectAudio(this.tap);
    this.canvas.addEventListener('webglcontextlost', this.handleLost);
    this.context.addEventListener('statechange', this.route);
    // Browsers may hold the context suspended until a gesture (and iOS can
    // interrupt it later), so any click or key press nudges it awake.
    document.addEventListener('click', this.wake);
    document.addEventListener('keydown', this.wake);
    this.wake();
  }

  /** Point the visualizer at whichever element is carrying the music. */
  attach(media: HTMLMediaElement) {
    if (media !== this.media) {
      this.source?.disconnect();
      this.source = null;
      this.media = media;
    }
    this.route();
  }

  setVolume(volume: number) {
    this.volume = volume;
    this.applyVolume();
  }

  /** Move the picture into `host`, or take it off the page with null. */
  mount(host: HTMLElement | null) {
    if (host === this.host) return;
    this.resizeObserver.disconnect();
    this.host = host;
    if (!host) {
      this.canvas.remove();
      return;
    }
    host.appendChild(this.canvas);
    this.resizeObserver.observe(host);
    this.resize();
  }

  setRunning(running: boolean) {
    cancelAnimationFrame(this.frame);
    this.wake();
    if (!running) return;
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Random preset, going through the whole pack before repeating any. */
  nextPreset(blendSeconds = BLEND_SECONDS) {
    if (this.queue.length === 0) {
      this.queue = Object.keys(this.presets).filter((name) => name !== this.presetName);
    }
    const [name] = this.queue.splice(Math.floor(Math.random() * this.queue.length), 1);
    this.presetName = name;
    this.presetAge = 0;
    this.visualizer.loadPreset(this.presets[name], blendSeconds);
    this.callbacks.onPreset(name);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    document.removeEventListener('click', this.wake);
    document.removeEventListener('keydown', this.wake);
    this.context.removeEventListener('statechange', this.route);
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.canvas.remove();
    this.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    void this.context.close();
  }

  private wake = () => {
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
  };

  // Routing an element through a suspended context silences it, so it keeps
  // playing on its own until the context is really running.
  private route = () => {
    if (!this.media || this.source || this.context.state !== 'running') return;
    this.source = this.context.createMediaElementSource(this.media);
    this.source.connect(this.tap);
    this.applyVolume();
  };

  private applyVolume() {
    if (!this.media) return;
    this.output.gain.value = this.volume;
    this.media.volume = this.source ? 1 : this.volume;
  }

  private resize() {
    if (!this.host) return;
    const { clientWidth, clientHeight } = this.host;
    if (!clientWidth || !clientHeight) return;
    const longest = Math.max(clientWidth, clientHeight);
    const target = Math.min(MAX_SIZE, Math.max(MIN_SIZE, longest * window.devicePixelRatio));
    const width = Math.round((clientWidth * target) / longest);
    const height = Math.round((clientHeight * target) / longest);
    if (width === this.canvas.width && height === this.canvas.height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.visualizer.setRendererSize(width, height);
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = now - this.lastFrame;
    const isThumb = this.canvas.width <= MIN_SIZE;
    // The 2ms slack stops timer jitter from dropping every other due frame.
    if (isThumb && elapsed < 1000 / THUMB_FPS - 2) return;
    this.lastFrame = now;
    // Capped so a long stint in a background tab doesn't count as watching.
    this.presetAge += Math.min(elapsed, 1000) / 1000;
    if (this.presetAge > PRESET_SECONDS) this.nextPreset();
    this.visualizer.render();
  };

  private handleLost = () => {
    cancelAnimationFrame(this.frame);
    this.callbacks.onLost();
  };
}
