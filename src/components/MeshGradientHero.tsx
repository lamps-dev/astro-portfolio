import { useEffect, useRef, useState } from 'react';
import { MeshGradient } from '@paper-design/shaders-react';
import { startMeshGradient } from '../lib/mesh-gradient-2d';

const GRADIENT = {
  colors: ['#EB4679', '#051681', '#7961D3', '#C25EA5'],
  distortion: 0.8,
  swirl: 0.1,
  speed: 0.3,
};
const FILL = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const;

// How long the shader gets to start before we give up on it.
const SHADER_TIMEOUT_MS = 1000;

function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function MeshGradientFallback() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => (ref.current ? startMeshGradient(ref.current, GRADIENT) : undefined), []);
  return <canvas ref={ref} style={FILL} aria-hidden="true" />;
}

export default function MeshGradientHero() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  // null until we've checked, so the shader never mounts just to throw.
  const [webgl, setWebgl] = useState<boolean | null>(null);

  useEffect(() => setWebgl(hasWebGL2()), []);

  // WebGL2 existing doesn't mean the shader runs: it can fail to compile, or
  // the GPU context can die later. Its errors are thrown asynchronously, out
  // of reach of an error boundary, so look for the attribute it sets once up.
  useEffect(() => {
    const root = rootRef.current;
    if (!webgl || !root) return;
    const giveUp = () => setWebgl(false);
    const timer = setTimeout(() => {
      if (!root.querySelector('[data-paper-shader]')) giveUp();
    }, SHADER_TIMEOUT_MS);
    // This event doesn't bubble, but it can still be captured on the way down.
    root.addEventListener('webglcontextlost', giveUp, true);
    return () => {
      clearTimeout(timer);
      root.removeEventListener('webglcontextlost', giveUp, true);
    };
  }, [webgl]);

  return (
    <div ref={rootRef} style={FILL}>
      {webgl === true && <MeshGradient style={FILL} {...GRADIENT} />}
      {webgl === false && <MeshGradientFallback />}
    </div>
  );
}
