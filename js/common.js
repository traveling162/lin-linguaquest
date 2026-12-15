// LinguaQuest 共用介面工具
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nl2br = (s) => esc(s).replace(/\n/g, '<br>');

export const AVATARS = ['🐱', '🐼', '🐶', '🐰', '🦊', '🐻', '🐯', '🐨', '🐸', '🐵', '🦁', '🐧', '🦉', '🐢', '🐙', '🦄', '🐳', '🦋', '🐞', '🐲'];

export function qs(name) { return new URLSearchParams(location.search).get(name); }

// ── 提示訊息
export function toast(msg, kind = '') {
  let box = $('#lq-toasts');
  if (!box) { box = document.createElement('div'); box.id = 'lq-toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'lq-toast ' + kind;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

// ── 音效（WebAudio 合成，不需音檔）
let actx = null;
export const sound = {
  get muted() { try { return localStorage.getItem('lq-muted') === '1'; } catch { return false; } },
  set muted(v) { try { localStorage.setItem('lq-muted', v ? '1' : '0'); } catch {} },
  play(kind) {
    if (this.muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const seq = {
        tick: [[880, 0.05, 0.06]],
        tock: [[660, 0.05, 0.08]],
        submit: [[523, 0.08, 0.12], [784, 0.12, 0.12]],
        coin: [[988, 0.06, 0.1], [1319, 0.18, 0.1]],
        level: [[523, 0.1, 0.1], [659, 0.1, 0.1], [784, 0.1, 0.1], [1047, 0.3, 0.12]],
        fanfare: [[523, 0.15, 0.12], [523, 0.1, 0.12], [523, 0.1, 0.12], [698, 0.45, 0.14], [880, 0.2, 0.12], [698, 0.2, 0.12], [1047, 0.6, 0.15]],
        join: [[660, 0.08, 0.08], [990, 0.12, 0.08]],
        alarm: [[440, 0.15, 0.12], [330, 0.25, 0.12]]
      }[kind] || [[600, 0.1, 0.1]];
      let t = actx.currentTime;
      for (const [f, d, v] of seq) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = kind === 'alarm' ? 'sawtooth' : 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(actx.destination);
        o.start(t); o.stop(t + d + 0.02);
        t += d * 0.85;
      }
    } catch {}
  }
};
export function muteButton(el) {
  const render = () => { el.textContent = sound.muted ? '🔇' : '🔊'; el.title = sound.muted ? '開啟音效' : '關閉音效'; el.setAttribute('aria-label', el.title); };
  el.addEventListener('click', () => { sound.muted = !sound.muted; render(); if (!sound.muted) sound.play('tick'); });
  render();
}

// ── 彩帶
export function confetti(duration = 4000) {
  const cv = document.createElement('canvas');
  cv.className = 'lq-confetti';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const resize = () => { cv.width = innerWidth; cv.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  const colors = ['#C5A263', '#F1E6CD', '#D2584C', '#3C7FD1', '#3E9E6A', '#D9A93A', '#8A5CC4'];
  const P = Array.from({ length: 180 }, () => ({
    x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.6,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 10, c: colors[(Math.random() * colors.length) | 0],
    vy: 2 + Math.random() * 3.5, vx: -1.5 + Math.random() * 3, r: Math.random() * 6, vr: -0.2 + Math.random() * 0.4
  }));
  const start = performance.now();
  (function frame(now) {
    ctx.clearRect(0, 0, cv.width, cv.height);
    const fade = Math.max(0, 1 - Math.max(0, now - start - duration + 800) / 800);
    ctx.globalAlpha = fade;
    for (const p of P) {
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      if (p.y > cv.height + 20 && now - start < duration - 800) { p.y = -20; p.x = Math.random() * cv.width; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
    if (now - start < duration) requestAnimationFrame(frame); else { cv.remove(); removeEventListener('resize', resize); }
  })(start);
}

// ── QR Code（內建 qrcode-generator，離線可用）
export function qrSvg(text, cell = 6) {
  if (!window.qrcode) return '';
  const q = window.qrcode(0, 'M');
  q.addData(text, 'Byte');
  q.make();
  return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
}

export function joinUrl(code) {
  const u = new URL('play.html', location.href);
  u.search = '';
  u.searchParams.set('room', code);
  if (new URLSearchParams(location.search).get('demo') === '1') u.searchParams.set('demo', '1');
  return u.toString();
}

// ── 倒數
export function remainingMs(timer, now, extraSec = 0) {
  if (!timer) return null;
  const base = timer.running ? timer.endsAt - now : (timer.remaining ?? 0);
  return Math.max(0, base + (extraSec || 0) * 1000);
}
export function fmt(ms) {
  if (ms == null) return '--:--';
  const s = Math.ceil(ms / 1000);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

// ── 冒險地圖
const ROUTE = [[120, 430], [250, 360], [330, 250], [470, 300], [560, 190], [690, 240], [760, 360], [880, 300]];
function pointAt(f) {
  const segs = [];
  let total = 0;
  for (let i = 1; i < ROUTE.length; i++) { const d = Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]); segs.push(d); total += d; }
  let target = f * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i]) { const k = target / segs[i]; return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k]; }
    target -= segs[i];
  }
  return ROUTE[ROUTE.length - 1];
}
// status: 'done' | 'current' | 'locked'
export function mapSvg(levels, currentIdx, { finished = false, compact = false } = {}) {
  const n = levels.length;
  const nodes = levels.map((l, i) => {
    const [x, y] = pointAt(n === 1 ? 0.5 : 0.08 + (0.84 * i) / (n - 1));
    const st = finished || i < currentIdx ? 'done' : i === currentIdx ? 'current' : 'locked';
    return { x, y, st, title: l.title, i };
  });
  const path = 'M' + ROUTE.map((p) => p.join(',')).join(' L');
  const labelY = (y) => (y > 330 ? y + 56 : y - 40);
  return `
<svg class="lq-map ${compact ? 'compact' : ''}" viewBox="0 0 1000 560" role="img" aria-label="冒險地圖">
  <defs>
    <radialGradient id="sea" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#1f4560"/><stop offset="1" stop-color="#0d1c2a"/></radialGradient>
    <linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f5a47"/><stop offset="1" stop-color="#1a3a2f"/></linearGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <pattern id="waves" width="60" height="24" patternUnits="userSpaceOnUse"><path d="M0 12 q15 -8 30 0 t30 0" fill="none" stroke="#ffffff" stroke-opacity=".05" stroke-width="2"/></pattern>
  </defs>
  <rect width="1000" height="560" fill="url(#sea)"/>
  <rect width="1000" height="560" fill="url(#waves)"/>
  <path d="M70 420 C40 330 120 250 210 220 C260 120 380 110 450 170 C520 100 640 110 700 160 C800 150 900 200 930 290 C960 380 880 470 760 470 C650 520 520 500 430 480 C330 510 180 510 70 420 Z" fill="url(#land)" stroke="#C5A263" stroke-opacity=".45" stroke-width="3"/>
  <path d="M70 420 C40 330 120 250 210 220 C260 120 380 110 450 170 C520 100 640 110 700 160 C800 150 900 200 930 290 C960 380 880 470 760 470 C650 520 520 500 430 480 C330 510 180 510 70 420 Z" fill="none" stroke="#F1E6CD" stroke-opacity=".08" stroke-width="18"/>
  <g opacity=".35" fill="#0f2a22">
    <circle cx="300" cy="420" r="26"/><circle cx="330" cy="430" r="20"/><circle cx="620" cy="420" r="24"/><circle cx="650" cy="410" r="18"/><circle cx="420" cy="220" r="22"/><circle cx="820" cy="250" r="20"/>
  </g>
  <path d="${path}" fill="none" stroke="#C5A263" stroke-width="4" stroke-dasharray="2 14" stroke-linecap="round" opacity=".85"/>
  <text x="70" y="505" font-size="34">🏝️</text>
  <text x="900" y="250" font-size="40">⛵</text>
  ${nodes.map((nd) => `
    <g class="node ${nd.st}" transform="translate(${nd.x},${nd.y})">
      ${nd.st === 'current' ? '<circle r="40" class="pulse" fill="#C5A263" opacity=".35" filter="url(#glow)"/>' : ''}
      <circle r="28" class="disc"/>
      <text class="num" y="9" text-anchor="middle">${nd.st === 'done' ? '✓' : nd.st === 'locked' ? '🔒' : nd.i + 1}</text>
      ${compact ? '' : `<text class="lbl" y="${labelY(nd.y) - nd.y}" text-anchor="middle">${esc(nd.i + 1 + '. ' + nd.title)}</text>`}
    </g>`).join('')}
</svg>`;
}

// ── 數字滾動
export function countTo(el, to, ms = 700) {
  const from = Number(el.dataset.v || el.textContent) || 0;
  el.dataset.v = to;
  if (from === to) { el.textContent = to; return; }
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms);
    el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}

export function hearts(n, max = 3) {
  let s = '';
  for (let i = 0; i < Math.max(max, n); i++) s += `<span class="heart ${i < n ? '' : 'empty'}">♥</span>`;
  return s;
}

export function demoBanner(store) {
  if (!store.demo) return;
  const b = document.createElement('div');
  b.className = 'demo-banner';
  b.innerHTML = '示範模式：資料只存在這台電腦的瀏覽器，可開多個分頁模擬多位學生。設定 Firebase 後即可正式多人連線。';
  document.body.prepend(b);
}

export const TYPE_LABEL = { choice: '物品選擇', condition: '條件判斷', secret: '秘密資訊卡', role: '角色互動', strategy: '策略決策' };
