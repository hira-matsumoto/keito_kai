import { RACK_ART } from './art';
import { PANEL, UMM } from './catalog';
import { U, circNum, displayNames, hwU, numbers, order, rackItems, shelfLayout } from './model';
import type { RackDoc, RackEntry } from './types';

/*
 * ラック図の図面（A4 横、SVG の文字列）。正面図・側面図・丸数字の引き出し線・機器表・人。
 * 並べる画面の機材の絵も、ここの rackFront / boxFront で描く。
 */

export const PAGE = { w: 1123, h: 794 };
export const FONT = `Arial,'Helvetica Neue','Hiragino Sans','Hiragino Kaku Gothic ProN','Yu Gothic','Meiryo','Noto Sans JP',sans-serif`;

const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const f2 = (v: number): string => (+v).toFixed(2);
const n0 = (v: unknown, f = 0): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : f;
};
export const R = (x: number, y: number, w: number, h: number, a = ''): string => `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(Math.max(0, w))}" height="${f2(Math.max(0, h))}" ${a}/>`;
export const L = (x1: number, y1: number, x2: number, y2: number, a = ''): string => `<line x1="${f2(x1)}" y1="${f2(y1)}" x2="${f2(x2)}" y2="${f2(y2)}" ${a}/>`;
const C = (x: number, y: number, r: number, a = ''): string => `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r)}" ${a}/>`;
const T = (x: number, y: number, t: unknown, sz: number, anc = 'start', a = ''): string =>
  `<text x="${f2(x)}" y="${f2(y)}" font-size="${f2(sz)}" text-anchor="${anc}" dominant-baseline="central" stroke="none" fill="#000" ${a}>${esc(t)}</text>`;
const DOT = 'fill="#000" stroke="none"';

/** 正面図の絵は <symbol> を 1 回だけ置いて <use> で使い回す。prefix は同じページにある別の SVG と id がぶつからないように。 */
export class ArtSet {
  used = new Set<string>();
  constructor(readonly prefix: string) {}
  use(k: string, x: number, y: number, w: number, h: number): string {
    this.used.add(k);
    return `<use href="#${this.prefix}-${k}" x="${f2(x)}" y="${f2(y)}" width="${f2(Math.max(0.1, w))}" height="${f2(Math.max(0.1, h))}"/>`;
  }
  defs(): string {
    let o = '';
    for (const k of this.used) {
      const a = RACK_ART[k];
      if (!a) continue;
      const body = a.svg ? `<g fill="none" stroke="none">${a.svg}</g>` : `<image href="data:image/png;base64,${a.png}" width="${a.vw}" height="${a.vh}" preserveAspectRatio="none"/>`;
      o += `<symbol id="${this.prefix}-${k}" viewBox="0 0 ${a.vw} ${a.vh}" preserveAspectRatio="none" overflow="hidden">${body}</symbol>`;
    }
    return o;
  }
}

/** なべネジ（十字穴）。 */
export const SCR = (x: number, y: number, s: number): string => {
  const r = Math.max(1.35, 3.2 * s);
  const k = r * 0.62;
  return `<g stroke-width="0.35">${C(x, y, r, 'fill="#fff"')}${L(x - k, y, x + k, y)}${L(x, y - k, x, y + k)}</g>`;
};

/** ラックに付ける機材の正面（x, y は左上、w・h は px、s は mm→px）。 */
export function rackFront(art: ArtSet, it: RackEntry, x: number, y: number, w: number, h: number, s: number): string {
  if (it.art && RACK_ART[it.art]) return art.use(it.art, x, y, w, h);
  const e = 15.9 * s;
  const u1 = UMM * s;
  const o = [R(x, y, w, h), R(x, y, e, h), R(x + w - e, y, e, h)];
  for (let k = 0; k < it.h; k++) {
    const cy = y + (k * UMM + 22.2) * s;
    o.push(SCR(x + 8.75 * s, cy, s), SCR(x + w - 8.75 * s, cy, s));
  }
  const ix = x + e;
  const iw = w - 2 * e;
  const cy = y + Math.min(h / 2, u1 / 2);
  const lab = (tx: number, sz = Math.min(8, h * 0.45), anc = 'middle') => {
    if (it.label) o.push(T(tx, y + h / 2, it.label, sz, anc));
  };
  const t = it.type;
  if (t === 'amp') {
    o.push(R(ix + 2, y + 1, 7, h - 2, 'rx="3"'), R(x + w - e - 9, y + 1, 7, h - 2, 'rx="3"'), R(ix + iw * 0.45, y + h * 0.3, iw * 0.1, h * 0.4));
    if (it.h >= 2) {
      for (let k = 0; k < 10; k++) o.push(R(ix + iw * 0.15 + k * iw * 0.07, y + h * 0.22, iw * 0.04, h * 0.56));
      o.push(R(ix + iw * 0.4, y + h * 0.3, iw * 0.2, h * 0.4, 'fill="#fff"'));
    }
    lab(ix + iw * 0.25);
  } else if (t === 'power') {
    o.push(C(ix + 8, cy, Math.min(3, u1 * 0.25)), R(ix + 15, y + h * 0.3, iw * 0.12, h * 0.4));
    for (let k = 0; k < 6; k++) o.push(R(ix + iw * 0.45 + k * iw * 0.085, y + h * 0.28, iw * 0.055, h * 0.44, 'rx=".6"'));
    lab(ix + iw * 0.32);
  } else if (t === 'switch') {
    for (let k = 0; k < 8; k++) o.push(R(ix + iw * 0.62 + k * iw * 0.042, y + h * 0.3, iw * 0.03, h * 0.4));
    lab(ix + iw * 0.25);
  } else if (t === 'vent') {
    for (let k = 0; k < 16; k++) o.push(R(ix + iw * 0.06 + k * iw * 0.055, y + h * 0.25, iw * 0.035, h * 0.5, 'rx=".8"'));
  } else if (t === 'cable') {
    for (let k = 0; k < 5; k++) o.push(R(ix + iw * 0.08 + k * iw * 0.2, y + h * 0.15, iw * 0.08, h * 0.7, 'rx="2"'));
  } else if (t === 'panel') {
    if (it.h >= 3) {
      const bx = x + (w - 333 * s) / 2;
      const bw = 333 * s;
      o.push(R(bx, y + 2, bw, h - 4, 'rx="2"'));
      for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) o.push(C(bx + bw * 0.1 + k * bw * 0.085, y + h * (0.38 + r * 0.3), Math.min(3.2, u1 * 0.22)));
      if (it.label) o.push(T(bx + bw * 0.88, y + h * 0.5, it.label, 8, 'middle'));
    } else {
      o.push(R(ix + 6, y + h * 0.22, iw * 0.14, Math.min(h * 0.56, u1 * 0.56)));
      for (let k = 0; k < 6; k++) o.push(C(ix + iw * 0.28 + k * iw * 0.055, cy, Math.min(1.8, u1 * 0.14)));
      o.push(R(ix + iw * 0.65, y + h * 0.25, iw * 0.2, Math.min(h * 0.5, u1 * 0.5)));
      for (let k = 0; k < 3; k++) o.push(C(ix + iw * 0.9 + k * 4, cy, 1));
      lab(ix + iw * 0.45);
    }
  }
  return o.join('');
}

/** 置くだけの機材の正面（x, yb は左下、w・h は px）。 */
export function boxFront(art: ArtSet, it: RackEntry, x: number, yb: number, w: number, h: number): string {
  // 横倒し：元の向き（幅 h・高さ w）で描いて 90 度回す。
  if (it.rot) return `<g transform="translate(${f2(x + w)},${f2(yb - h)}) rotate(90)">${boxFront(art, { ...it, rot: undefined }, 0, w, h, w)}</g>`;
  if (it.art && RACK_ART[it.art]) return art.use(it.art, x, yb - h, w, h);
  const y = yb - h;
  const o: string[] = [];
  const t = it.type;
  const lab = (cx: number, cy: number, sz: number) => {
    if (it.label) o.push(T(cx, cy, it.label, Math.max(4, Math.min(sz, (w / Math.max(3, it.label.length)) * 1.6)), 'middle'));
  };
  if (t === 'laptop') {
    const bh = Math.max(2, h * 0.1);
    const sh = h - bh;
    const sw = w * 0.94;
    const sx = x + (w - sw) / 2;
    o.push(R(sx, y, sw, sh, 'rx="1.5"'), R(sx + 3, y + 3, sw - 6, sh - 6), R(x, y + sh, w, bh, 'rx="1"'), C(x + w / 2, y + 1.6, 0.5, DOT));
    lab(x + w / 2, y + sh / 2, 9);
  } else if (t === 'ups') {
    // もらった正面図をなぞった形（比率で配置）。
    const hf = (h * 12) / 225;
    const hb = h - hf;
    const P = (fx: number, fy: number): [number, number] => [x + w * fx, y + hb * fy];
    o.push(R(x, y, w, hb, 'rx="2"'), R(x + w * 0.025, y + hb * 0.02, w * 0.95, hb * 0.96, 'rx="1.5" stroke-width="0.4"'));
    const lx = x + w * 0.07;
    const top = y + hb * 0.05;
    const knee = y + hb * 0.63;
    const bot = y + hb * 0.97;
    const xr0 = x + w * 0.53;
    const n = Math.max(6, Math.round(hb / 3.2));
    for (let k = 1; k < n; k++) {
      const yy = top + ((bot - top) * k) / n;
      const xr = yy < knee ? xr0 : xr0 - ((yy - knee) / (bot - knee)) * (xr0 - lx);
      if (xr - lx > 1) o.push(L(lx, yy, xr, yy, 'stroke-width="0.35"'));
    }
    o.push(L(xr0, top, xr0, knee, 'stroke-width="0.45"'), L(xr0, knee, lx, bot, 'stroke-width="0.5"'));
    o.push(R(...P(0.53, 0.63), w * 0.4, hb * 0.34, 'stroke-width="0.45"'), R(...P(0.53, 0.05), w * 0.4, hb * 0.26, 'stroke-width="0.45"'));
    for (const fy of [0.1, 0.15, 0.2]) o.push(R(...P(0.585, fy), w * 0.035, hb * 0.012, DOT));
    o.push(R(...P(0.53, 0.31), w * 0.16, hb * 0.12, 'stroke-width="0.45"'), R(...P(0.555, 0.33), w * 0.1, hb * 0.08, 'rx="1" stroke-width="0.45"'));
    for (const [fx, fy] of [[0.69, 0.31], [0.81, 0.31], [0.69, 0.37], [0.81, 0.37]]) o.push(R(...P(fx, fy), w * 0.12, hb * 0.06, 'stroke-width="0.4"'));
    const fs = Math.max(2.5, hb * 0.035);
    o.push(T(...P(0.75, 0.34), '△', fs, 'middle'), T(...P(0.87, 0.34), 'ESC', fs * 0.7, 'middle'), T(...P(0.75, 0.4), '▽', fs, 'middle'), T(...P(0.87, 0.4), '⏎', fs, 'middle'));
    for (const fx of [0.1, 0.86]) {
      const [sx, sy] = P(fx, 0.45);
      const r = Math.max(1, w * 0.03);
      o.push(C(sx, sy, r, 'fill="#fff"'), L(sx - r * 0.6, sy, sx + r * 0.6, sy, 'stroke-width="0.4"'), L(sx, sy - r * 0.6, sx, sy + r * 0.6, 'stroke-width="0.4"'));
    }
    o.push(R(x + w * 0.06, y + hb, w * 0.14, hf, 'rx="1"'), R(x + w * 0.8, y + hb, w * 0.14, hf, 'rx="1"'), R(x + w * 0.46, y + hb, w * 0.08, hf * 0.45));
    lab(x + w * 0.73, y + hb * 0.8, 7);
  } else if (t === 'laptopc') {
    o.push(R(x, y, w, h, 'rx="1.2"'), L(x + 2, y + h * 0.42, x + w - 2, y + h * 0.42, 'stroke-width="0.4"'), R(x + w * 0.44, y + h - 1.2, w * 0.12, 1.2));
    lab(x + w / 2, y + h * 0.72, 6);
  } else if (t === 'router') {
    const bh = h * 0.32;
    const by = yb - bh;
    o.push(R(x, by, w, bh, 'rx="2"'));
    for (let k = 0; k < 8; k++) {
      const ax = x + w * (0.08 + k * 0.12);
      o.push(R(ax - 2, y, 4, by - y, 'rx="2"'));
    }
    lab(x + w / 2, by + bh / 2, 9);
  } else if (t === 'deck') {
    o.push(R(x, y, w, h, 'rx="1"'), R(x + w * 0.08, y + h * 0.2, w * 0.35, h * 0.6), C(x + w * 0.78, y + h / 2, Math.min(h, w) * 0.28));
    for (let k = 0; k < 3; k++) o.push(R(x + w * (0.48 + k * 0.07), y + h * 0.62, w * 0.05, h * 0.18));
  } else if (t === 'switchbox') {
    o.push(R(x, y, w, h, 'rx="1"'));
    const n = Math.max(4, Math.min(16, Math.floor(w / 14)));
    const pw = Math.min(8, (w / n) * 0.7);
    for (let k = 0; k < n; k++) o.push(R(x + w * 0.5 + k * ((w * 0.46) / n), y + h * 0.3, Math.min(pw * 0.8, ((w * 0.46) / n) * 0.8), h * 0.4));
    if (it.label) o.push(T(x + w * 0.21, y + h / 2, it.label, Math.max(3.5, Math.min(6, ((w * 0.38) / it.label.length) * 1.75)), 'middle'));
  } else if (t === 'mixer') {
    o.push(R(x, y, w, h, 'rx="1.5"'));
    for (let k = 0; k < 5; k++) o.push(C(x + w * (0.12 + k * 0.19), y + h * 0.45, Math.min(2.4, h * 0.18)));
    lab(x + w / 2, y + h * 0.8, 5);
  } else if (t === 'tower') {
    o.push(R(x, y, w, h, 'rx="1"'));
    for (let yy = y + 4; yy < y + h * 0.55; yy += 2.4) for (let xx = x + 3; xx < x + w * 0.5; xx += 2.4) o.push(C(xx, yy, 0.45, DOT));
    o.push(R(x + w * 0.58, y + 4, w * 0.32, h * 0.16), R(x + w * 0.58, y + h * 0.45, w * 0.32, h * 0.48));
    lab(x + w / 2, y + h * 0.75, 8);
  } else {
    o.push(R(x, y, w, h, 'rx="1"'));
    if (h > 4) o.push(C(x + Math.min(4, w * 0.15), y + h / 2, Math.min(0.9, h * 0.1), DOT));
    lab(x + w / 2, y + h / 2, Math.min(8, h * 0.55));
  }
  return o.join('');
}

/** 身長 170cm の人（正面）。足元の中心を基準に mm で作って縮尺をかける。 */
function personSVG(cx: number, yF: number, s: number): string {
  const half = [[35, 1480], [62, 1442], [178, 1415], [214, 1378], [236, 1100], [246, 820], [238, 720], [196, 716], [188, 830], [176, 1100], [163, 1250], [148, 950], [156, 840], [140, 62], [152, 0], [30, 0], [24, 62], [14, 782]];
  const pts = [...half, ...[...half].reverse().map(([x, y]) => [-x, y])];
  const d = 'M' + pts.map(([x, y]) => `${f2(cx + x * s)},${f2(yF - y * s)}`).join('L') + 'Z';
  return (
    `<g stroke="#555" stroke-width="0.7" fill="#ececec"><path d="${d}"/><ellipse cx="${f2(cx)}" cy="${f2(yF - 1590 * s)}" rx="${f2(95 * s)}" ry="${f2(110 * s)}"/></g>` +
    `<g stroke="#000" stroke-width="0.6" fill="none">${L(cx - 270 * s, yF, cx - 270 * s, yF - 1700 * s, 'marker-start="url(#rk-ar)" marker-end="url(#rk-ar)"')}${L(cx - 300 * s, yF - 1700 * s, cx - 100 * s, yF - 1700 * s, 'stroke-dasharray="2 1.5"')}</g>` +
    T(cx - 270 * s - 4, yF - 850 * s, '1700', 9, 'middle', `transform="rotate(-90 ${f2(cx - 270 * s - 4)} ${f2(yF - 850 * s)})"`) +
    T(cx, yF + 12, '人（身長170cm）', 8.5, 'middle')
  );
}

/** 図面に書く見出し：図面名・作成者など。 */
export interface DrawingMeta {
  title: string;
}

/** 図面（A4 横）を SVG の文字列で。 */
export function drawingSVG(r: RackDoc, meta: DrawingMeta, prefix = 'rd'): string {
  const art = new ArtSet(prefix);
  const PW = PAGE.w;
  const PH = PAGE.h;
  const n = U(r);
  const W = n0(r.frame.w, 600);
  const D = n0(r.frame.d, 600);
  const H = Math.max(n0(r.frame.h, 2000), n * UMM + 40);
  const RF = n0(r.frame.rf, 50);
  const tops = r.items.filter((i) => i.zone === 'top');
  const floors = r.items.filter((i) => i.zone === 'floor');
  const sides = r.items.filter((i) => i.zone === 'side');
  const topMax = tops.reduce((a, i) => Math.max(a, i.hh), 0);
  const sideOn = r.side !== false;
  const s = Math.min(650 / (H + topMax), 200 / W, 200 / D);
  const yF = 748;
  const yTop = yF - H * s;
  const frT = (H - n * UMM) * 0.4;
  const uY = (u: number) => yTop + (frT + (n - u) * UMM) * s;
  const personOn = r.person !== false;
  const personW = personOn ? 520 * s + 6 : 0;
  const x0 = 34 + personW + 18;
  const X = (m: number) => x0 + m * s;
  const pad = (W - PANEL) / 2;
  const cx = X(W) + 40;
  const rad = 8.2;
  const xs0 = cx + 40;
  const XS = (m: number) => xs0 + m * s;
  const tx = sideOn ? XS(D) + 30 : cx + 40;
  const nums = numbers(r);
  const o: string[] = [];
  const calls: { n: number; y: number; gy?: number; xf: number | null; xs: number | null }[] = [];
  o.push(`<rect width="${PW}" height="${PH}" fill="#fff"/>`);
  // ---- 正面図のラック ----
  o.push(`<g fill="#fff" stroke="#000" stroke-width="0.8">`);
  o.push(R(X(0), yTop, W * s, H * s, 'stroke-width="1.2"'), R(X(10), yTop + 10 * s, (W - 20) * s, (H - 20) * s, 'stroke-width="0.5"'));
  o.push(L(X(10), uY(n), X(W - 10), uY(n), 'stroke-width="0.5"'), L(X(10), uY(0), X(W - 10), uY(0), 'stroke-width="0.5"'));
  o.push(R(X(10), yTop + 10 * s, (pad - 14) * s, (H - 20) * s, 'stroke-width="0.5"'), R(X(W - pad + 4), yTop + 10 * s, (pad - 14) * s, (H - 20) * s, 'stroke-width="0.5"'));
  // 天板の通気スリット
  const slotY = yTop + 18 * s;
  const slotH = Math.max(1.5, uY(n) - yTop - 30 * s);
  for (let k = 0; k < 18; k++) o.push(R(X(70 + (k * (W - 140)) / 18), slotY, Math.max(1, 14 * s), slotH, 'rx="0.8" stroke-width="0.35"'));
  // 台座とアジャスター脚
  const baseY = uY(0) + Math.max(4, (yF - uY(0)) * 0.45);
  o.push(L(X(10), baseY, X(W - 10), baseY, 'stroke-width="0.5"'));
  for (const fxm of [30, W - 80]) o.push(R(X(fxm), yF - Math.max(3, (yF - baseY) * 0.55), 50 * s, Math.max(3, (yF - baseY) * 0.55), 'stroke-width="0.5"'));
  // マウントレール（EIA 19 インチ）と角穴：1U に 3 穴（下から 6.35 / 22.25 / 38.1mm）、左右の穴ピッチ 465.1mm
  for (const rx of [pad - 3, W - pad - 17]) o.push(R(X(rx), uY(n), 20 * s, n * UMM * s, 'stroke-width="0.45"'));
  const hs = Math.max(1.4, 9.5 * s);
  for (let u = 1; u <= n; u++)
    for (const pz of [6.35, 22.25, 38.1]) {
      const hy = uY(u - 1) - pz * s;
      for (const hx of [W / 2 - 232.55, W / 2 + 232.55]) o.push(R(X(hx) - hs / 2, hy - hs / 2, hs, hs, 'stroke-width="0.3"'));
    }
  for (let u = 0; u <= n; u++) o.push(L(X(pad) - 4, uY(u), X(pad) - 1, uY(u), 'stroke-width="0.4"'), L(X(W - pad) + 1, uY(u), X(W - pad) + 4, uY(u), 'stroke-width="0.4"'));
  o.push('</g><g font-weight="700">');
  for (let u = 1; u <= n; u++) o.push(T(X(0) - 5, (uY(u) + uY(u - 1)) / 2, u, Math.min(11, UMM * s * 0.92), 'end'));
  o.push('</g>');
  o.push(L(20, yF, sideOn ? XS(D) + 16 : X(W) + 16, yF, 'stroke="#000" stroke-width="0.8"'));
  // ---- 側面図のラック ----
  if (sideOn) {
    o.push(`<g fill="#fff" stroke="#000" stroke-width="0.8">${R(XS(0), yTop, D * s, H * s, 'stroke-width="1.2"')}${R(XS(10), yTop + 10 * s, (D - 20) * s, (H - 20) * s, 'stroke-width="0.5"')}`);
    o.push(L(XS(10), uY(n), XS(D - 10), uY(n), 'stroke-width="0.5"'), L(XS(10), uY(0), XS(D - 10), uY(0), 'stroke-width="0.5"'));
    o.push(R(XS(10), yTop + 10 * s, 24 * s, (H - 20) * s, 'stroke-width="0.5"'), R(XS(D - 34), yTop + 10 * s, 24 * s, (H - 20) * s, 'stroke-width="0.5"'));
    const bY = uY(0) + Math.max(4, (yF - uY(0)) * 0.45);
    o.push(L(XS(10), bY, XS(D - 10), bY, 'stroke-width="0.5"'));
    for (const fxm of [30, D - 80]) o.push(R(XS(fxm), yF - Math.max(3, (yF - bY) * 0.55), 50 * s, Math.max(3, (yF - bY) * 0.55), 'stroke-width="0.5"'));
    for (const rm of [RF, D - RF]) {
      o.push(R(XS(rm) - 1.2, uY(n), 2.4, n * UMM * s, 'stroke-width="0.45"'));
      for (let u = 0; u <= n; u++) o.push(L(XS(rm) - 3, uY(u), XS(rm) + 3, uY(u), 'stroke-width="0.35"'));
    }
    o.push('</g>');
  }
  // 寸法
  const dimY = yTop - topMax * s - 22;
  const dim = (xa: number, xb: number, v: number) =>
    `<g stroke="#000" stroke-width="0.6" fill="none">${L(xa, yTop - 3, xa, dimY - 6)}${L(xb, yTop - 3, xb, dimY - 6)}${L(xa, dimY, xb, dimY, 'marker-start="url(#rk-ar)" marker-end="url(#rk-ar)"')}</g>${T((xa + xb) / 2, dimY - 11, v, 15, 'middle', 'font-weight="700"')}`;
  o.push(dim(X(0), X(W), W));
  if (sideOn) o.push(dim(XS(0), XS(D), D));
  o.push(T((X(0) + X(W)) / 2, yF + 12, '正面図', 9, 'middle'));
  if (sideOn) o.push(T((XS(0) + XS(D)) / 2, yF + 12, '側面図（左が前）', 9, 'middle'));
  // ---- 機材 ----
  const sideRect = (it: RackEntry, xm: number, ybot: number, hpx: number) => (sideOn && it.d ? R(XS(xm), ybot - hpx, it.d * s, hpx, it.unk ? 'stroke-dasharray="2 1.5"' : '') : '');
  o.push(`<g fill="#fff" stroke="#000" stroke-width="0.6">`);
  const topW = tops.reduce((a, it) => a + it.w * s, 0) + 8 * Math.max(0, tops.length - 1);
  let tx0 = X(W / 2) - topW / 2;
  for (const it of tops) {
    const w = it.w * s;
    const h = it.hh * s;
    o.push(boxFront(art, it, tx0, yTop, w, h), sideRect(it, n0(it.fo), yTop, h));
    if (nums[it.id]) calls.push({ n: nums[it.id], y: yTop - h / 2, xf: tx0 + w, xs: sideOn ? XS(n0(it.fo)) : null });
    tx0 += w + 8;
  }
  for (const it of [...rackItems(r)].sort((a, b) => b.u + b.h - (a.u + a.h))) {
    const yt = uY(it.u + it.h - 1) + 0.5;
    const hh = it.h * UMM * s - 1;
    const yb = yt + hh;
    if (it.kind === 'rack') {
      o.push(rackFront(art, it, X(pad), yt, PANEL * s, hh, s), sideRect(it, RF, yb, hh));
      if (sideOn) o.push(R(XS(RF) - 2, yt, 2, hh));
      if (nums[it.id]) calls.push({ n: nums[it.id], y: yt + hh / 2, xf: X(W - pad) + 1, xs: sideOn ? XS(RF) - 2 : null });
    } else {
      const tr = it.direct ? 0 : Math.max(1.2, n0(it.tray, 2) * s);
      const by = yb - tr;
      const eh = hwU(it) * UMM * s - 1;
      if (!it.direct) {
        o.push(R(X(pad), by, PANEL * s, tr), R(X(pad), yb - eh, 15.9 * s, eh), R(X(W - pad) - 15.9 * s, yb - eh, 15.9 * s, eh));
        for (let k = 0; k < hwU(it); k++) {
          const sy = uY(it.u - 1 + k) - 22.25 * s;
          o.push(SCR(X(pad + 8.75), sy, s), SCR(X(W - pad - 8.75), sy, s));
        }
        if (sideOn) o.push(R(XS(RF), by, n0(it.sd, 350) * s, tr), R(XS(RF) - 2, yb - eh, 2, eh));
        if (it.slide) {
          // スライド棚：左右の耳の外側に取っ手、側面図にスライドレール（点線）。
          for (const ex of [X(pad) - 4 * s, X(W - pad) - 2 * s]) o.push(R(ex - 4 * s, yb - eh * 0.85, 6 * s, eh * 0.7, 'rx="1.2"'));
          if (sideOn) o.push(L(XS(RF), by - 1.5, XS(RF + n0(it.sd, 350)), by - 1.5, 'stroke-dasharray="3 2" stroke-width="0.5"'));
        }
      }
      if (it.numbered && nums[it.id]) calls.push({ n: nums[it.id], y: by, xf: X(W - pad) + 1, xs: sideOn ? XS(RF) : null });
      // 段の中身はまとめて 1 本の引き出し線：一番右の機材の右端を指す。
      let grp: (typeof calls)[number] | null = null;
      for (const { c, x: xm, z } of shelfLayout(it)) {
        const w = c.w * s;
        const h = c.hh * s;
        const yb2 = by - z * s;
        const cxp = X(pad + xm);
        o.push(boxFront(art, c, cxp, yb2, w, h), sideRect(c, RF + 4, yb2, h));
        if (nums[c.id] && !z) {
          const xr = cxp + w;
          const yy = yb2 - Math.min(h, 30 * s) / 2;
          if (!grp || xr > (grp.xf ?? 0)) grp = { n: nums[c.id], y: yy, gy: by, xf: xr, xs: sideOn ? XS(RF + 4) : null };
        }
      }
      if (grp) calls.push(grp);
    }
  }
  for (const it of sides) {
    const h = it.hh * s;
    const yb = yF - n0(it.z) * s;
    if (sideOn) o.push(boxFront(art, it, XS(n0(it.fo)), yb, it.w * s, h));
    if (nums[it.id]) calls.push({ n: nums[it.id], y: yb - h / 2, xf: null, xs: sideOn ? XS(n0(it.fo)) : null });
  }
  if (personOn) o.push(personSVG(30 + 290 * s, yF, s));
  // 床置き：ラックの足元に、左右の真ん中に並べて描く。側面図では前からの位置に置く。
  const fTot = floors.reduce((a, it) => a + it.w * s, 0) + 8 * Math.max(0, floors.length - 1);
  let fx = X(W / 2) - fTot / 2;
  for (const it of floors) {
    const w = it.w * s;
    const h = it.hh * s;
    o.push(boxFront(art, it, fx, yF, w, h), sideRect(it, n0(it.fo), yF, h));
    if (nums[it.id]) calls.push({ n: nums[it.id], y: yF - h / 2, xf: fx + w, xs: sideOn ? XS(n0(it.fo)) : null });
    fx += w + 8;
  }
  o.push('</g>');
  // ---- 引き出し線（真ん中の列に丸、左右へ線）----
  calls.sort((a, b) => (a.gy ?? a.y) - (b.gy ?? b.y) || (b.xf ?? 0) - (a.xf ?? 0));
  let prev = -1e9;
  o.push(`<g stroke="#000" stroke-width="0.6" fill="none">`);
  for (const c of calls) {
    const cy = Math.max(c.y, prev + 2 * rad + 1);
    prev = cy;
    if (c.xf != null) o.push(`<polyline points="${f2(cx - rad)},${f2(cy)} ${f2(X(W) + 12)},${f2(cy)} ${f2(c.xf + 1)},${f2(c.y)}" marker-end="url(#rk-ar)"/>`);
    if (c.xs != null) o.push(`<polyline points="${f2(cx + rad)},${f2(cy)} ${f2(xs0 - 8)},${f2(cy)} ${f2(c.xs - 1)},${f2(c.y)}" marker-end="url(#rk-ar)"/>`);
    o.push(C(cx, cy, rad, 'fill="#fff"'), T(cx, cy + 0.4, c.n, c.n > 9 ? 9.5 : 11, 'middle', 'font-weight="700"'));
  }
  o.push('</g>');
  if (r.cap !== false) {
    const cap = [r.frame.maker, r.frame.model, n + 'U', `W${r.frame.w || '-'}×D${r.frame.d || '-'}×H${r.frame.h || '-'}`].filter(Boolean).join('  ');
    o.push(T(X(0), yF + 26, cap, 9, 'start'));
  }
  // ---- 機器表 ----
  // 同じ番号（同じ段）の行は、名前の順（①②③ …）に並べる。
  const rows: (string | number)[][] = [];
  const dn = displayNames(r);
  const numbered = order(r).filter((e) => e.it.numbered).map((e) => e.it);
  const firstAt = new Map<number, number>();
  numbered.forEach((it, i) => firstAt.has(nums[it.id]) || firstAt.set(nums[it.id], i));
  const sorted = [...numbered].sort((a, b) => firstAt.get(nums[a.id])! - firstAt.get(nums[b.id])! || (a.kind === 'shelf' ? -1 : b.kind === 'shelf' ? 1 : 0) || circNum(dn[a.id] ?? a.name).localeCompare(circNum(dn[b.id] ?? b.name), 'ja', { numeric: true }));
  const shown = new Set<number>();
  for (const it of sorted) {
    const no = shown.has(nums[it.id]) ? '' : nums[it.id];
    shown.add(nums[it.id]);
    rows.push([no, dn[it.id] ?? it.name, it.model, it.kind === 'shelf' ? '' : `${Math.round(it.w)}×${Math.round(it.hh)}×${Math.round(it.d)}`, 1]);
  }
  // 表：型番も名前も省略せず全部出す。列の幅は中身の長さで配分し、入りきらない文字は行の中で折り返す（その行だけ高くなる）。
  const dimOn = !!r.dim;
  const tw = PW - 18 - tx;
  const HEAD = ['No', '機器名', '型番', '寸法 W×H×D', '数量'];
  /** 文字の幅の見積もり（文字の大きさ 1 あたり）：全角 1、英大文字・数字 0.66、ほか 0.56。 */
  const em = (t: unknown): number => {
    let w = 0;
    for (const ch of String(t ?? '')) w += ch.charCodeAt(0) > 255 ? 1 : /[A-Z0-9]/.test(ch) ? 0.66 : 0.56;
    return w;
  };
  const flexIdx = dimOn ? [1, 2, 3] : [1, 2];
  const flex = tw - 24 - 28;
  const need = flexIdx.map((i) => Math.max(em(HEAD[i]), ...rows.map((rw) => em(rw[i]))) + 0.8);
  const tot = need.reduce((a, b) => a + b, 0);
  const lo = dimOn ? 0.2 : 0.32;
  const hi = dimOn ? 0.5 : 0.68;
  let share = need.map((v) => Math.min(hi, Math.max(lo, v / tot)));
  const ssum = share.reduce((a, b) => a + b, 0);
  share = share.map((v) => v / ssum);
  const cols = [24, 0, 0, 0, 28];
  flexIdx.forEach((i, k) => (cols[i] = share[k] * flex));
  const ty = Math.max(70, yTop - 10);
  const avail = PH - 40 - ty - 14;
  /** 列の幅に収まるように折り返す（空白・／・中黒のあとで。長い語は文字の途中でも）。 */
  const wrap = (t: unknown, wpx: number, f: number): string[] => {
    const max = wpx / (f * 1.06);
    const lines: string[] = [];
    let cur = '';
    for (const w of String(t ?? '').split(/(?<=[\s/・])/)) {
      if (em(cur + w) <= max) {
        cur += w;
        continue;
      }
      if (cur.trim()) {
        lines.push(cur.trimEnd());
        cur = '';
      }
      if (em(w) <= max) {
        cur = w.trimStart();
        continue;
      }
      for (const ch of w) {
        if (em(cur + ch) > max && cur) {
          lines.push(cur);
          cur = '';
        }
        cur += ch;
      }
    }
    if (cur.trim() || !lines.length) lines.push(cur.trimEnd());
    return lines;
  };
  // 文字の大きさは、全部の行が用紙に収まる中でいちばん大きく（10〜6.5px）。
  let fs = 10;
  let lay: string[][][] = [];
  const layout = (cw: number[], f: number) => rows.map((rw) => rw.map((v, i) => (i === 0 || i === 4 || !cw[i] ? [String(v ?? '')] : wrap(v, cw[i] - 6, f))));
  const count = (l: string[][][]) => l.reduce((a, rw) => a + Math.max(...rw.map((c) => c.length)), 0);
  const prop = cols[1];
  for (; fs >= 6.5; fs -= 0.25) {
    // 列の分け方は、折り返しの行がいちばん少なくなるものを選ぶ（同じなら中身の長さの比に近いもの）。
    let best: { c: number; dev: number; cw: number[]; l: string[][][] } | null = null;
    for (let k = 0; k <= 12; k++) {
      const cw = [...cols];
      const rest = dimOn ? flex - cols[3] : flex;
      cw[1] = rest * (dimOn ? 0.3 + (k * 0.4) / 12 : 0.28 + (k * 0.44) / 12);
      cw[2] = rest - cw[1];
      const l = layout(cw, fs);
      const c = count(l);
      const dev = Math.abs(cw[1] - prop);
      if (!best || c < best.c || (c === best.c && dev < best.dev)) best = { c, dev, cw, l };
    }
    cols.splice(0, cols.length, ...best!.cw);
    lay = best!.l;
    if ((best!.c + 1) * fs * 1.3 <= avail) break;
  }
  fs = Math.max(6.5, fs);
  const lh = Math.min(14, fs * 1.3);
  const rhs = lay.map((rw) => Math.max(...rw.map((c) => c.length)) * lh);
  const tH = lh + rhs.reduce((a, b) => a + b, 0);
  const rowY: number[] = [];
  {
    let y = ty + lh;
    for (const h of rhs) {
      rowY.push(y);
      y += h;
    }
  }
  if (meta.title) o.push(T(tx, ty - 18, meta.title, 14, 'start', 'font-weight="700"'));
  o.push(`<g stroke="#000" stroke-width="0.8" fill="none">${R(tx, ty, tw, tH, 'stroke-width="1.1"')}${L(tx, ty + lh, tx + tw, ty + lh, 'stroke-width="0.9"')}`);
  // 同じ番号の行は No 欄の線を引かない
  for (let j = 1; j < rows.length; j++) o.push(L(rows[j][0] === '' ? tx + cols[0] : tx, rowY[j], tx + tw, rowY[j]));
  let ax = tx;
  cols.slice(0, -1).forEach((c) => {
    ax += c;
    if (c > 0) o.push(L(ax, ty, ax, ty + tH));
  });
  o.push('</g><g>');
  ax = tx;
  HEAD.forEach((h, i) => {
    if (cols[i] > 0) o.push(T(ax + 3, ty + lh / 2, h, fs, 'start', 'font-weight="700"'));
    ax += cols[i];
  });
  lay.forEach((rw, j) => {
    ax = tx;
    const n = Math.max(...rw.map((c) => c.length));
    rw.forEach((ls, i) => {
      if (cols[i] > 0) {
        const right = i === 0 || i === 4;
        const y0 = rowY[j] + ((n - ls.length) * lh) / 2 + lh / 2;
        ls.forEach((t, k) => o.push(T(right ? ax + cols[i] - 3 : ax + 3, y0 + k * lh, t, fs, right ? 'end' : 'start')));
      }
      ax += cols[i];
    });
  });
  o.push('</g>');
  const unk = [...new Set(order(r).filter((e) => e.it.numbered && e.it.unk).map((e) => nums[e.it.id]))];
  if (unk.length) o.push(T(tx, ty + tH + 12, `※ ${unk.join('・')} は寸法未確認（仮の値で作図）`, 8.5));
  if (r.tb) {
    const bw = 300;
    const bh = 54;
    const bx = PW - bw - 28;
    const by = PH - bh - 18;
    o.push(`<g stroke="#000" stroke-width="0.7" fill="#fff">${R(bx, by, bw, bh, 'stroke-width="1"')}${L(bx, by + 18, bx + bw, by + 18)}${L(bx, by + 36, bx + bw, by + 36)}${L(bx + 56, by, bx + 56, by + bh)}</g>`);
    o.push(
      T(bx + 6, by + 9, '図面名', 8.5) +
        T(bx + 62, by + 9, meta.title, 9.5, 'start', 'font-weight="700"') +
        T(bx + 6, by + 27, '作成', 8.5) +
        T(bx + 62, by + 27, [r.author, r.date].filter(Boolean).join('　'), 9) +
        T(bx + 6, by + 45, '備考', 8.5) +
        T(bx + 62, by + 45, r.note ?? '', 9),
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}" font-family="${FONT}" font-weight="600">
<defs>${art.defs()}<marker id="rk-ar" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,1.5 L10,5 L0,8.5z" fill="#000" stroke="none"/></marker></defs>
${o.join('\n')}</svg>`;
}
