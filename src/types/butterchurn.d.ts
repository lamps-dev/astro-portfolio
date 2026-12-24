// Neither package ships types; this covers the bits src/lib/milkdrop.ts uses.
declare module 'butterchurn' {
  export type Preset = object;
  export interface Visualizer {
    connectAudio(node: AudioNode): void;
    loadPreset(preset: Preset, blendSeconds?: number): void;
    setRendererSize(width: number, height: number): void;
    render(): void;
  }
  const butterchurn: {
    createVisualizer(
      context: AudioContext,
      canvas: HTMLCanvasElement,
      options: { width: number; height: number; pixelRatio?: number; textureRatio?: number },
    ): Visualizer;
  };
  export default butterchurn;
}

declare module 'butterchurn-presets/lib/butterchurnPresetsMinimal.min.js' {
  import type { Preset } from 'butterchurn';
  const pack: { getPresets(): Record<string, Preset> };
  export default pack;
}
