/**
 * The hero's mesh gradient without WebGL: Paper's mesh-gradient fragment
 * shader ported to JS and run on the CPU. The picture is all soft blobs, so
 * it's computed at thumbnail size and the browser smooths it up to full size.
 */
type Options = { colors: string[]; distortion: number; swirl: number; speed: number };

const LONGEST_SIDE = 96;
const FPS = 30;
// Same head start the shader uses, so both versions open on the same frame.
const FIRST_FRAME_OFFSET = 41.5;

const fract = (n: number) => n - Math.floor(n);
const smoothstep = (n: number) => {
  const x = Math.min(1, Math.max(0, n));
  return x * x * (3 - 2 * x);
};

function parseHex(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function draw(image: ImageData, colors: number[][], { distortion, swirl }: Options, seconds: number) {
  const { width, height, data } = image;
  const shortest = Math.min(width, height);
  const t = 0.5 * (seconds + FIRST_FRAME_OFFSET);

  const spots = colors.map((rgb, i) => {
    const angle = i * 0.37;
    return {
      rgb,
      x: 0.5 + 0.5 * Math.sin(t * (0.6 + fract(i / 3) * 0.9) + angle),
      y: 0.5 + 0.5 * Math.cos(t * (0.8 + fract((i + 1) / 4)) + angle * 1.5),
    };
  });

  let offset = 0;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      // Centred square coordinates with y pointing up, as in the shader.
      let x = (col + 0.5 - width / 2) / shortest + 0.5;
      let y = (height / 2 - row - 0.5) / shortest + 0.5;

      const radius = smoothstep(Math.sqrt((x - 0.5) ** 2 + (y - 0.5) ** 2));
      const pull = distortion * (1 - radius);
      for (let i = 1; i <= 2; i++) {
        const sy = smoothstep(y);
        x += (pull / i) * Math.sin(t + i * 0.4 * sy) * Math.cos(0.2 * t + i * 2.4 * sy);
        y += (pull / i) * Math.cos(t + i * 2 * smoothstep(x));
      }

      const angle = -3 * swirl * radius;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const px = cos * (x - 0.5) - sin * (y - 0.5) + 0.5;
      const py = sin * (x - 0.5) + cos * (y - 0.5) + 0.5;

      let r = 0;
      let g = 0;
      let b = 0;
      let total = 0;
      for (const spot of spots) {
        // distance^3.5, written as (distance²)^1.75 to skip a square root.
        const weight = 1 / (((px - spot.x) ** 2 + (py - spot.y) ** 2) ** 1.75 + 1e-3);
        r += spot.rgb[0] * weight;
        g += spot.rgb[1] * weight;
        b += spot.rgb[2] * weight;
        total += weight;
      }
      data[offset++] = r / total;
      data[offset++] = g / total;
      data[offset++] = b / total;
      data[offset++] = 255;
    }
  }
}

/** Animate the gradient on `canvas`. Returns a function that stops it. */
export function startMeshGradient(canvas: HTMLCanvasElement, options: Options) {
  const context = canvas.getContext('2d');
  if (!context) return () => {};

  const colors = options.colors.map(parseHex);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let image: ImageData | null = null;
  let frame = 0;
  let last = 0;
  let seconds = 0;
  let onScreen = true;

  const paint = () => {
    if (!image) return;
    draw(image, colors, options, seconds);
    context.putImageData(image, 0, 0);
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    // The 2ms slack stops timer jitter from dropping every other due frame.
    if (elapsed < 1000 / FPS - 2) return;
    last = now;
    // Capped so coming back from a background tab doesn't make it jump.
    seconds += (Math.min(elapsed, 100) / 1000) * options.speed;
    paint();
  };

  const update = () => {
    cancelAnimationFrame(frame);
    if (!onScreen || reducedMotion.matches) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const resizeObserver = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const scale = LONGEST_SIDE / Math.max(clientWidth, clientHeight);
    const width = Math.max(1, Math.round(clientWidth * scale));
    const height = Math.max(1, Math.round(clientHeight * scale));
    if (image?.width === width && image.height === height) return;
    canvas.width = width;
    canvas.height = height;
    image = context.createImageData(width, height);
    paint();
  });
  // No point burning CPU once the hero is scrolled away.
  const visibility = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  });

  resizeObserver.observe(canvas);
  visibility.observe(canvas);
  reducedMotion.addEventListener('change', update);
  update();

  return () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    visibility.disconnect();
    reducedMotion.removeEventListener('change', update);
  };
}
