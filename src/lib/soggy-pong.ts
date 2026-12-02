/*
 * Soggy Pong: the + - + - + easter egg.
 *
 * Soggy cat pops up, challenges you, and then it's 3D table tennis: Salma is
 * your paddle (near side), soggy cat is the bot (far side). Rendered with CSS
 * 3D transforms (no WebGL), lazy-loaded only when the egg fires.
 *
 * World coordinates (px):
 *   x: across the table, 0 = centre
 *   d: along the table, + = your side, - = soggy cat's side
 *   h: height above the table surface
 * The table plane is CSS's x/y plane, tilted back with rotateX; h is CSS z.
 */

const SOGGY = '/easter-egg/soggycat.webp';
const SALMA = '/easter-egg/salma.webp';

const TABLE_W = 380;
const TABLE_L = 640;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;
const PADDLE = 86;
const BALL = 16;
const TILT = 58; // deg
const GRAVITY = 1500;
const WIN_SCORE = 7;
// Highest a ball can arrive at a paddle is ~157px (simulated over every
// launch); the hit window (PADDLE * 2.2 = 189px) must stay above that.
const PLAYER_D = HALF_L + 26;
const BOT_D = -HALF_L - 26;

const CSS = `
.sp-overlay {
  position: fixed; inset: 0; z-index: 2147483647;
  display: grid; place-items: center;
  background: radial-gradient(ellipse at 50% 40%, rgba(40,30,70,.82), rgba(5,5,12,.94));
  backdrop-filter: blur(4px);
  font-family: var(--font-mono, ui-monospace, monospace);
  color: #fff; overflow: hidden; touch-action: none;
  animation: sp-fade .25s ease-out;
}
@keyframes sp-fade { from { opacity: 0 } }
.sp-close {
  position: absolute; top: 14px; right: 14px; z-index: 5;
  width: 42px; height: 42px; border-radius: 10px;
  border: 1px solid rgba(255,255,255,.25); background: rgba(0,0,0,.35);
  color: #fff; font-size: 22px; line-height: 1; cursor: pointer;
}
.sp-close:hover { background: rgba(255,255,255,.15); }
.sp-close:focus-visible, .sp-btn:focus-visible { outline: 2px solid #c25ea5; outline-offset: 2px; }

.sp-intro { display: grid; justify-items: center; gap: 14px; text-align: center; padding: 16px; }
.sp-intro img {
  width: min(260px, 60vw); aspect-ratio: 3/4; object-fit: cover; border-radius: 18px;
  box-shadow: 0 20px 60px rgba(0,0,0,.6), 0 0 0 4px rgba(255,255,255,.1);
  animation: sp-pop .6s cubic-bezier(.2,1.6,.4,1) both;
}
@keyframes sp-pop { from { transform: scale(.2) rotate(-14deg); opacity: 0 } }
.sp-intro h2 { margin: 0; font-size: clamp(1.1rem, 4vw, 1.5rem); }
.sp-intro p { margin: 0; opacity: .75; font-size: .85rem; max-width: 34ch; }
.sp-btn {
  padding: 10px 18px; border-radius: 10px; border: 0; cursor: pointer;
  background: #c25ea5; color: #fff; font: inherit; font-weight: 600;
}
.sp-btn:hover { filter: brightness(1.1); }
.sp-btn.ghost { background: transparent; border: 1px solid rgba(255,255,255,.3); }

.sp-hud {
  position: absolute; top: 14px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 12px; z-index: 4;
  background: rgba(0,0,0,.4); border: 1px solid rgba(255,255,255,.15);
  padding: 6px 12px; border-radius: 999px; font-size: 1.1rem; white-space: nowrap;
}
.sp-hud img { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; }
.sp-hud b { font-variant-numeric: tabular-nums; min-width: 1.2ch; text-align: center; }
.sp-msg {
  position: absolute; top: 64px; left: 50%; transform: translateX(-50%); z-index: 4;
  font-size: .85rem; opacity: 0; transition: opacity .25s; white-space: nowrap;
  text-shadow: 0 2px 8px rgba(0,0,0,.8);
}
.sp-msg.show { opacity: 1; }
.sp-help { position: absolute; bottom: 12px; left: 0; right: 0; text-align: center; font-size: .72rem; opacity: .55; }

.sp-stage { position: absolute; inset: 0; perspective: 1000px; perspective-origin: 50% 30%; }
.sp-world {
  position: absolute; left: 50%; top: 45%; width: 0; height: 0;
  transform-style: preserve-3d;
}
.sp-world * { transform-style: preserve-3d; }
.sp-table {
  position: absolute; left: ${-HALF_W}px; top: ${-HALF_L}px; width: ${TABLE_W}px; height: ${TABLE_L}px;
  background: linear-gradient(#1f5fa8, #174a86);
  border: 3px solid #fff; box-sizing: border-box; border-radius: 4px;
  box-shadow: 0 0 0 10px rgba(0,0,0,.25);
}
.sp-table::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; background: rgba(255,255,255,.7); transform: translateX(-1px); }
.sp-table-side { position: absolute; left: ${-HALF_W}px; top: ${HALF_L}px; width: ${TABLE_W}px; height: 26px; background: #0f2f57; transform-origin: top; transform: rotateX(-90deg); }
.sp-net {
  position: absolute; left: ${-HALF_W - 14}px; top: -1px; width: ${TABLE_W + 28}px; height: 24px;
  transform-origin: top; transform: rotateX(-90deg);
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,.35) 0 1px, transparent 1px 6px),
    repeating-linear-gradient(0deg, rgba(255,255,255,.35) 0 1px, transparent 1px 6px);
  border-top: 3px solid #fff;
}
.sp-shadow {
  position: absolute; width: ${BALL}px; height: ${BALL}px; margin: ${-BALL / 2}px 0 0 ${-BALL / 2}px;
  border-radius: 50%; background: rgba(0,0,0,.45); filter: blur(1px);
}
.sp-ball {
  position: absolute; width: ${BALL}px; height: ${BALL}px; margin: ${-BALL / 2}px 0 0 ${-BALL / 2}px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fff, #ffe9c7 45%, #f0a64a);
  box-shadow: 0 0 10px rgba(255,200,120,.6);
}
.sp-paddle {
  position: absolute; width: ${PADDLE}px; height: ${PADDLE}px; margin: ${-PADDLE}px 0 0 ${-PADDLE / 2}px;
  transform-origin: 50% 100%;
}
.sp-paddle .face {
  position: absolute; inset: 0; border-radius: 50%; overflow: hidden;
  border: 5px solid #d33; box-shadow: 0 6px 18px rgba(0,0,0,.5);
  background: #222 center/cover no-repeat;
}
.sp-paddle.bot .face { border-color: #2a2a2a; }
.sp-paddle .handle {
  position: absolute; left: 50%; bottom: -26px; width: 14px; height: 30px; margin-left: -7px;
  background: linear-gradient(90deg, #8a5a2b, #c48a4f, #8a5a2b); border-radius: 4px;
}
.sp-paddle.hit .face { animation: sp-hit .18s ease-out; }
@keyframes sp-hit { 50% { transform: scale(1.12); } }

.sp-end { position: absolute; inset: 0; display: grid; place-items: center; z-index: 6; background: rgba(0,0,0,.55); }
.sp-end > div { display: grid; justify-items: center; gap: 12px; text-align: center; padding: 16px; }
.sp-end img { width: 120px; height: 120px; object-fit: cover; border-radius: 50%; border: 4px solid #fff; }
.sp-end h2 { margin: 0; }
.sp-row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

@media (prefers-reduced-motion: reduce) {
  .sp-overlay, .sp-intro img, .sp-paddle.hit .face { animation: none; }
}
`;

const TAUNTS_BOT_SCORES = ['blub.', 'soggy diff', 'skill issue (wet)', 'get drenched', '*shakes water on you*'];
const TAUNTS_YOU_SCORE = ['salma W', 'soggy cat is now soggier', 'nice one', 'meow >:3', 'cooked him'];

type Side = 'player' | 'bot';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

let open = false;

export function openSoggyPong() {
  if (open) return;
  open = true;

  if (!document.getElementById('sp-style')) {
    const style = el('style');
    style.id = 'sp-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const prevFocus = document.activeElement as HTMLElement | null;
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  const overlay = el('div', 'sp-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Soggy cat ping pong');
  const closeBtn = el('button', 'sp-close', '&times;');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close');
  overlay.appendChild(closeBtn);
  // Outside <body> so a ClientRouter navigation can't orphan it mid-game.
  document.documentElement.appendChild(overlay);

  let stopGame: (() => void) | null = null;

  const close = () => {
    if (!open) return;
    open = false;
    stopGame?.();
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('astro:before-swap', close);
    overlay.remove();
    document.documentElement.style.overflow = prevOverflow;
    prevFocus?.focus?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      // Tiny focus trap: cycle between the overlay's buttons.
      const btns = Array.from(overlay.querySelectorAll<HTMLButtonElement>('button'));
      const i = btns.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length]?.focus();
    }
  };
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('astro:before-swap', close);

  // ---- Intro: soggy cat pops up ----
  const intro = el('div', 'sp-intro');
  intro.innerHTML = `
    <img src="${SOGGY}" alt="a very soggy cat staring at you" />
    <h2>soggy cat challenges you</h2>
    <p>first to ${WIN_SCORE}. you're salma. move your mouse / finger (or ← → / A D) to play.</p>
  `;
  const row = el('div', 'sp-row');
  const play = el('button', 'sp-btn', 'play ping pong');
  play.type = 'button';
  const nah = el('button', 'sp-btn ghost', 'nah');
  nah.type = 'button';
  row.append(play, nah);
  intro.appendChild(row);
  overlay.appendChild(intro);
  play.focus();
  nah.addEventListener('click', close);
  play.addEventListener('click', () => {
    intro.remove();
    stopGame = startGame(overlay, close);
    // The focused button just vanished; keep focus inside the dialog.
    closeBtn.focus();
  });
}

function startGame(overlay: HTMLElement, close: () => void): () => void {
  // ---- DOM ----
  const hud = el('div', 'sp-hud');
  hud.innerHTML = `<img src="${SALMA}" alt="salma" /><b class="ps">0</b><span>:</span><b class="bs">0</b><img src="${SOGGY}" alt="soggy cat" />`;
  const msg = el('div', 'sp-msg');
  msg.setAttribute('aria-live', 'polite');
  const help = el('div', 'sp-help', 'esc to quit');
  const stage = el('div', 'sp-stage');
  const world = el('div', 'sp-world');
  const table = el('div', 'sp-table');
  const side = el('div', 'sp-table-side');
  const net = el('div', 'sp-net');
  const shadow = el('div', 'sp-shadow');
  const ball = el('div', 'sp-ball');
  const mkPaddle = (img: string, cls: string) => {
    const p = el('div', `sp-paddle ${cls}`, `<div class="face"></div><div class="handle"></div>`);
    (p.querySelector('.face') as HTMLElement).style.backgroundImage = `url(${img})`;
    return p;
  };
  const botPaddle = mkPaddle(SOGGY, 'bot');
  const playerPaddle = mkPaddle(SALMA, 'player');
  world.append(table, side, net, botPaddle, shadow, ball, playerPaddle);
  stage.appendChild(world);
  overlay.append(stage, hud, msg, help);
  const psEl = hud.querySelector('.ps')!;
  const bsEl = hud.querySelector('.bs')!;

  // ---- Fit to screen ----
  const fit = () => {
    const s = Math.min(window.innerWidth / (TABLE_W + 140), window.innerHeight / (TABLE_L * 0.9), 1.35);
    world.style.transform = `scale(${s}) rotateX(${TILT}deg)`;
  };
  fit();
  window.addEventListener('resize', fit);

  // ---- State ----
  const s = {
    x: 0, d: 0, h: 40,
    vx: 0, vd: 0, vh: 0,
    lastHit: 'bot' as Side,
    bounced: false, // bounced on the receiver's side since the last hit
    live: false,
    px: 0, pxTarget: 0, pvx: 0,
    bx: 0, bvx: 0,
    pScore: 0, bScore: 0,
    server: 'player' as Side,
    rally: 0,
    over: false,
  };

  let msgTimer = 0;
  const say = (text: string, ms = 1100) => {
    msg.textContent = text;
    msg.classList.add('show');
    window.clearTimeout(msgTimer);
    msgTimer = window.setTimeout(() => msg.classList.remove('show'), ms);
  };

  // Launch so the ball bounces once on the far half and arrives at paddle height.
  const launch = (from: Side, speed: number, aimX: number) => {
    const dir = from === 'player' ? -1 : 1;
    s.vd = dir * speed;
    const bounceD = dir * (HALF_L * (0.45 + Math.random() * 0.3));
    const t = Math.abs((bounceD - s.d) / s.vd);
    s.vh = (0.5 * GRAVITY * t * t - s.h) / t;
    s.vx = (aimX - s.x) / (Math.abs((dir * HALF_L * 1.08 - s.d) / s.vd));
    s.lastHit = from;
    s.bounced = false;
  };

  const serve = () => {
    s.live = false;
    const who = s.server;
    window.setTimeout(() => {
      if (s.over) return;
      s.x = who === 'player' ? s.px : s.bx;
      s.d = who === 'player' ? PLAYER_D - 10 : BOT_D + 10;
      s.h = 55;
      s.rally = 0;
      s.live = true;
      const aim = (Math.random() - 0.5) * TABLE_W * 0.6;
      launch(who, 520, aim);
    }, 900);
  };

  const point = (winner: Side) => {
    if (!s.live) return;
    s.live = false;
    if (winner === 'player') s.pScore++;
    else s.bScore++;
    psEl.textContent = String(s.pScore);
    bsEl.textContent = String(s.bScore);
    const pool = winner === 'player' ? TAUNTS_YOU_SCORE : TAUNTS_BOT_SCORES;
    say(pool[Math.floor(Math.random() * pool.length)]);
    if (s.pScore >= WIN_SCORE || s.bScore >= WIN_SCORE) {
      s.over = true;
      window.setTimeout(() => showEnd(s.pScore > s.bScore), 900);
      return;
    }
    // Serve alternates every 2 points, like real table tennis.
    if ((s.pScore + s.bScore) % 2 === 0) s.server = s.server === 'player' ? 'bot' : 'player';
    serve();
  };

  const showEnd = (won: boolean) => {
    const end = el('div', 'sp-end');
    end.innerHTML = `<div>
      <img src="${won ? SALMA : SOGGY}" alt="" />
      <h2>${won ? 'salma wins!! soggy cat is in shambles' : 'soggy cat wins. blub.'}</h2>
      <p>${s.pScore} - ${s.bScore}</p>
    </div>`;
    const r = el('div', 'sp-row');
    const again = el('button', 'sp-btn', 'run it back');
    again.type = 'button';
    const quit = el('button', 'sp-btn ghost', 'close');
    quit.type = 'button';
    r.append(again, quit);
    end.firstElementChild!.appendChild(r);
    overlay.appendChild(end);
    again.focus();
    quit.addEventListener('click', close);
    again.addEventListener('click', () => {
      end.remove();
      overlay.querySelector<HTMLButtonElement>('.sp-close')?.focus();
      s.pScore = s.bScore = 0;
      psEl.textContent = bsEl.textContent = '0';
      s.over = false;
      s.server = 'player';
      serve();
    });
  };

  const flash = (p: HTMLElement) => {
    p.classList.remove('hit');
    void p.offsetWidth;
    p.classList.add('hit');
  };

  // ---- Input ----
  const limit = HALF_W + 50;
  const onPointer = (e: PointerEvent) => {
    const rel = (e.clientX - window.innerWidth / 2) / (window.innerWidth / 2);
    s.pxTarget = Math.max(-limit, Math.min(limit, rel * limit * 1.25));
  };
  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) {
      keys.add(k);
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  // A key released in another window never sends keyup here; drop held keys.
  const onBlur = () => keys.clear();
  window.addEventListener('blur', onBlur);
  overlay.addEventListener('pointermove', onPointer);
  overlay.addEventListener('pointerdown', onPointer);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  // ---- Loop ----
  let raf = 0;
  let last = performance.now();

  const step = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;

    // Player paddle (eased toward the pointer / keyboard).
    const kdir = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
    if (kdir) s.pxTarget = Math.max(-limit, Math.min(limit, s.pxTarget + kdir * 560 * dt));
    const prevPx = s.px;
    s.px += (s.pxTarget - s.px) * Math.min(1, dt * 18);
    s.pvx = (s.px - prevPx) / dt;

    // Bot: tracks where the ball will cross its plane, capped speed + a
    // little sloppiness so it's beatable. Gets sweatier as the score climbs.
    const sweat = 1 + (s.pScore + s.bScore) * 0.03;
    let target = 0;
    if (s.live && s.vd < 0) {
      const t = (BOT_D - s.d) / s.vd;
      target = s.x + s.vx * t;
      target += Math.sin(now / 420) * 22;
    }
    const maxBot = 300 * sweat;
    const delta = Math.max(-maxBot * dt, Math.min(maxBot * dt, target - s.bx));
    s.bvx = delta / dt;
    s.bx += delta;

    if (s.live) {
      const prevD = s.d;
      s.x += s.vx * dt;
      s.d += s.vd * dt;
      s.vh -= GRAVITY * dt;
      s.h += s.vh * dt;

      // Table bounce.
      if (s.h <= 0 && s.vh < 0) {
        const onTable = Math.abs(s.x) <= HALF_W && Math.abs(s.d) <= HALF_L;
        if (onTable) {
          const receiverSide = s.lastHit === 'player' ? s.d < 0 : s.d > 0;
          if (!receiverSide) {
            // Hit your own side (or the net zone): fault.
            point(s.lastHit === 'player' ? 'bot' : 'player');
          } else if (s.bounced) {
            // Double bounce: receiver failed to return.
            point(s.lastHit);
          } else {
            s.bounced = true;
            s.h = 0;
            s.vh = Math.abs(s.vh) * 0.88;
          }
        } else if (s.h < -140) {
          // Fell off the table.
          point(s.bounced ? s.lastHit : s.lastHit === 'player' ? 'bot' : 'player');
        }
      }

      // Paddle planes.
      const hitter: Side | null =
        s.vd > 0 && prevD < PLAYER_D && s.d >= PLAYER_D ? 'player' :
        s.vd < 0 && prevD > BOT_D && s.d <= BOT_D ? 'bot' : null;
      if (hitter && s.live) {
        const px = hitter === 'player' ? s.px : s.bx;
        const pv = hitter === 'player' ? s.pvx : s.bvx;
        const reach = PADDLE / 2 + BALL / 2 + 6;
        if (s.bounced && Math.abs(s.x - px) <= reach && s.h < PADDLE * 2.2) {
          s.rally++;
          const speed = Math.min(1150, 560 + s.rally * 28) * (hitter === 'bot' ? 0.97 : 1);
          // Off-centre hits angle the ball, paddle motion adds english.
          const aim = Math.max(-HALF_W * 0.9, Math.min(HALF_W * 0.9,
            (s.x - px) * 4.2 + pv * 0.22 + (hitter === 'bot' ? (Math.random() - 0.5) * 120 : 0)));
          s.d = hitter === 'player' ? PLAYER_D - 1 : BOT_D + 1;
          s.h = Math.max(s.h, 30);
          launch(hitter, speed, aim);
          flash(hitter === 'player' ? playerPaddle : botPaddle);
          if (s.rally === 12) say('rally goes crazy');
        } else if (!s.bounced) {
          // Ball reached the paddle without bouncing on the receiver's side: hitter's fault.
          point(hitter);
        }
      }

      // Missed entirely and flew past.
      if (s.live && (s.d > PLAYER_D + 140 || s.d < BOT_D - 140)) {
        point(s.d > 0 ? 'bot' : 'player');
      }
    }

    // ---- Render ----
    const hh = Math.max(0, s.h);
    ball.style.transform = `translate3d(${s.x}px, ${s.d}px, ${hh + BALL / 2}px) rotateX(${-TILT}deg)`;
    ball.style.opacity = s.h < -100 ? '0' : '1';
    const onTable = Math.abs(s.x) <= HALF_W && Math.abs(s.d) <= HALF_L;
    shadow.style.transform = `translate3d(${s.x}px, ${s.d}px, 1px) scale(${Math.max(0.4, 1 - hh / 300)})`;
    shadow.style.opacity = onTable && s.h > -10 ? String(Math.max(0.15, 0.7 - hh / 400)) : '0';
    playerPaddle.style.transform = `translate3d(${s.px}px, ${PLAYER_D}px, 0) rotateX(${-TILT}deg)`;
    botPaddle.style.transform = `translate3d(${s.bx}px, ${BOT_D}px, 0) rotateX(${-TILT}deg)`;

    raf = requestAnimationFrame(step);
  };

  serve();
  raf = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(msgTimer);
    window.removeEventListener('resize', fit);
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}
