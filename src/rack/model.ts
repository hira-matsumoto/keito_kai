import { unitsOf } from '../model/lists';
import type { DeviceNode, Doc } from '../model/types';
import { ACCESSORIES, type Accessory, DEFAULT_FRAME, INNER, PANEL, UMM, dimsFor, dimsOf, modelKey } from './catalog';
import type { RackDoc, RackEntry, RackZone } from './types';

/*
 * ラック図の決まりごと（UI に依らない）。機材の置き方・番号・収まりチェック、系統図の機材との対応。
 * 置く・動かす操作は、渡した RackDoc をその場で書き換える（呼ぶ側で複製してから渡す）。
 * うまくいかないときは、その理由を文字で返す（書き換えずに）。
 */

const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';

export const ZONES: Record<Exclude<RackZone, 'rack'>, string> = { top: '天板の上', side: 'ラック側面', floor: '床置き（ラックの足元）' };

export const emptyRack = (): RackDoc => ({ frame: { ...DEFAULT_FRAME }, items: [] });

/** ボードのラック図（古い・壊れた形でも使える形にして）。 */
export function rackOf(doc: Pick<Doc, 'rack'>): RackDoc {
  const r = doc.rack;
  if (!r || typeof r !== 'object' || !Array.isArray(r.items)) return emptyRack();
  return { ...r, frame: { ...DEFAULT_FRAME, ...r.frame } };
}

let seq = Date.now() % 1000000;
export const newId = (): string => 'r' + (seq++).toString(36);

const n0 = (v: unknown, f = 0): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : f;
};

export const U = (r: RackDoc): number => Math.max(1, Math.round(n0(r.frame.u, 42)));
export const rackItems = (r: RackDoc): RackEntry[] => r.items.filter((i) => i.zone === 'rack');
export const shelves = (r: RackDoc): RackEntry[] => rackItems(r).filter((i) => i.kind === 'shelf');
export const allEntries = (r: RackDoc): RackEntry[] => r.items.flatMap((it) => [it, ...(it.contents ?? [])]);

/** 床置き：ラックの底に置いた機材は、高さぶん下の U を埋める（床から U1 の下端までは約 80mm）。 */
export const floorGap = (r: RackDoc): number => Math.max(0, 0.6 * (n0(r.frame.h, 2000) - U(r) * UMM));
export function floorU(r: RackDoc): number {
  const fl = r.items.filter((i) => i.zone === 'floor');
  if (!fl.length) return 0;
  return Math.max(0, ...fl.map((i) => Math.ceil((n0(i.hh) - floorGap(r) - 0.5) / UMM)));
}
export function fits(r: RackDoc, u: number, h: number, skipId?: string): boolean {
  if (u < 1 || u + h - 1 > U(r) || u <= floorU(r)) return false;
  return !rackItems(r).some((it) => it.id !== skipId && u <= it.u + it.h - 1 && it.u <= u + h - 1);
}
export function firstFree(r: RackDoc, h: number): number {
  for (let u = U(r) - h + 1; u >= 1; u--) if (fits(r, u, h)) return u;
  return 0;
}
export function findEntry(r: RackDoc, id: string): { it: RackEntry; parent: RackEntry | null } | null {
  for (const it of r.items) {
    if (it.id === id) return { it, parent: null };
    for (const c of it.contents ?? []) if (c.id === id) return { it: c, parent: it };
  }
  return null;
}

/** 棚板の金具の高さ（U）。h は上の空きも含めた使う高さ。 */
export const hwU = (s: RackEntry): number => Math.max(1, Math.min(s.h, Math.round(n0(s.hw, s.h))));
/** 棚に入る高さ（mm）。スライド棚は、上に足した 1U（引き出す分のゆとり）には機材を入れない。 */
export const shelfClear = (s: RackEntry): number => (s.slide ? hwU(s) : s.h) * UMM - n0(s.tray, 2);
export const shelfName = (s: RackEntry): string => (s.direct ? '直置き' : s.slide ? `${hwU(s)}Uスライド棚（＋上${s.h - hwU(s)}U）` : hwU(s) < s.h ? `${hwU(s)}U棚＋上${s.h - hwU(s)}U空け` : `${s.h}U棚`);
export const baseOf = (s: RackEntry): RackEntry[] => {
  const ids = new Set((s.contents ?? []).map((c) => c.id));
  return (s.contents ?? []).filter((c) => !c.on || !ids.has(c.on));
};
export const usedW = (s: RackEntry): number => baseOf(s).reduce((a, c) => a + c.w + 4, 0) + 4;
/** 棚の上の機材は、正面図で左右の真ん中に寄せる（横幅オーバーのときは左から）。 */
export const shelfStart = (s: RackEntry): number => {
  const tw = usedW(s) - 8;
  return tw > INNER ? 15.9 + 4 : (PANEL - tw) / 2;
};
/** 棚の上の並び：下の段は真ん中寄せ、重ねた機材は土台の機材の上に真ん中寄せ。x・z は mm（パネル左端・棚板の上から）。 */
export function shelfLayout(sh: RackEntry): { c: RackEntry; x: number; z: number; base?: RackEntry }[] {
  const base = baseOf(sh);
  const out: { c: RackEntry; x: number; z: number; base?: RackEntry }[] = [];
  const pos: Record<string, { x: number; w: number }> = {};
  let x = shelfStart(sh);
  for (const c of base) {
    pos[c.id] = { x, w: c.w };
    out.push({ c, x, z: 0 });
    x += c.w + 4;
  }
  for (const b of base) {
    const kids = (sh.contents ?? []).filter((c) => c.on === b.id);
    if (!kids.length) continue;
    const tw = kids.reduce((a, c) => a + c.w + 4, 0) - 4;
    let kx = pos[b.id].x + (pos[b.id].w - tw) / 2;
    for (const c of kids) {
      out.push({ c, x: kx, z: b.hh, base: b });
      kx += c.w + 4;
    }
  }
  return out;
}
/** 何 U 分か：棚板の厚み（tray、ふつうは 2mm）を足して 1U（44.45mm）ごとに切り上げ。板のない棚（Teranex Mini 棚）や直置きは 0。 */
export const needU = (hh: number, tray = 2): number => Math.max(1, Math.ceil((hh + tray - 0.001) / UMM));

/** 番号の順：天板 → ラック（上から。棚は中身を、図の丸と同じ順に）→ 側面 → 床。 */
export function order(r: RackDoc): { it: RackEntry; parent: RackEntry | null }[] {
  const out: { it: RackEntry; parent: RackEntry | null }[] = [];
  for (const it of r.items.filter((i) => i.zone === 'top')) out.push({ it, parent: null });
  for (const it of [...rackItems(r)].sort((a, b) => b.u + b.h - (a.u + a.h))) {
    out.push({ it, parent: null });
    // 棚の中は、上に重ねた物 → 右の物から（丸が順番どおり並んで、引き出し線が交差しない）。
    const lay = it.contents?.length ? shelfLayout(it) : [];
    const key = (c: RackEntry): [number, number] => {
      const e = lay.find((l) => l.c.id === c.id);
      return e ? [-e.z, -(e.x + c.w)] : [0, 0];
    };
    for (const c of [...(it.contents ?? [])].sort((p, q) => {
      const a = key(p);
      const b = key(q);
      return a[0] - b[0] || a[1] - b[1];
    }))
      out.push({ it: c, parent: it });
  }
  for (const z of ['side', 'floor'] as const) for (const it of r.items.filter((i) => i.zone === z)) out.push({ it, parent: null });
  return out;
}
/** 番号：同じ段（棚）に載っている機材は、まとめて 1 つの番号。 */
export function numbers(r: RackDoc): Record<string, number> {
  const m: Record<string, number> = {};
  const g: Record<string, number> = {};
  let n = 0;
  for (const e of order(r)) if (e.it.numbered) m[e.it.id] = e.parent ? (g[e.parent.id] ??= ++n) : ++n;
  return m;
}
/** 番号ごとに最初の機材だけ（番号の札を出す用）。 */
export function firstOfNumber(r: RackDoc, nums: Record<string, number>): Set<string> {
  const seen = new Set<number>();
  const f = new Set<string>();
  for (const e of order(r)) {
    const k = nums[e.it.id];
    if (k && !seen.has(k)) {
      seen.add(k);
      f.add(e.it.id);
    }
  }
  return f;
}

/** ①〜⑳ を数字にして並べ替えに使う（⑩ が ⑦ より前に来ないように）。 */
export const circNum = (t: string): string => t.replace(/[①-⑳]/g, (c) => String(CIRC.indexOf(c) + 1).padStart(2, '0'));

/** 表に出す名前：同じ機材（名前も型番も同じ）が 2 台以上あれば、表の順に（①）（②）… を付けて区別する（名前そのものは変えない）。 */
export function displayNames(r: RackDoc): Record<string, string> {
  const list = order(r)
    .filter((e) => e.it.numbered)
    .map((e) => e.it);
  const key = (it: RackEntry) => `${it.name}|${it.model}`;
  const cnt: Record<string, number> = {};
  const idx: Record<string, number> = {};
  const m: Record<string, string> = {};
  for (const it of list) cnt[key(it)] = (cnt[key(it)] ?? 0) + 1;
  for (const it of list) {
    const k = key(it);
    if (cnt[k] > 1 && !/[①-⑳]）?$/.test(it.name)) {
      idx[k] = (idx[k] ?? -1) + 1;
      m[it.id] = `${it.name}（${CIRC[idx[k]] ?? idx[k] + 1}）`;
    } else m[it.id] = it.name;
  }
  return m;
}

/**
 * 棚に載る高さ：棚の高さを超えても、すぐ上の U が空いていれば問題なし（はみ出す分だけ上を使う）。
 * スライド棚の上の 1U は引き出し用、直置きは土台の機材がすぐ下にあるので、はみ出しは不可。
 */
export function roomAbove(r: RackDoc, sh: RackEntry, need: number): boolean {
  const over = need - shelfClear(sh);
  if (over <= 0) return true;
  if (sh.slide || sh.direct) return false;
  const extra = Math.ceil(over / UMM);
  const u0 = sh.u + sh.h;
  return u0 + extra - 1 <= U(r) && fits(r, u0, extra, sh.id);
}

/** 収まりチェック：[機材の id（全体のことなら null）, 言葉]。 */
export function issues(r: RackDoc): [string | null, string][] {
  const out: [string | null, string][] = [];
  const D = n0(r.frame.d, 600);
  const RF = n0(r.frame.rf, 50);
  const W = n0(r.frame.w, 600);
  for (const it of rackItems(r)) {
    if (it.kind === 'shelf') {
      if (usedW(it) > INNER) out.push([it.id, `${it.u}Uの棚：横幅が足りへん（${Math.round(usedW(it))}mm／使えるのは約${INNER}mm）`]);
      for (const { c, z, base } of shelfLayout(it)) {
        if (!roomAbove(r, it, z + c.hh))
          out.push([
            c.id,
            (base ? `${c.name}：${base.name}の上に重ねると高さ${Math.round(z + c.hh)}mmで、${shelfName(it)}（約${Math.floor(shelfClear(it))}mm）に入らへん` : `${c.name}：高さ${c.hh}mmが${shelfName(it)}（約${Math.floor(shelfClear(it))}mm）に入らへん`) +
              (it.slide ? '（スライド棚の上の1Uは引き出し用やから、はみ出しはあかん）' : `。すぐ上の${Math.ceil((z + c.hh - shelfClear(it)) / UMM)}Uが空いてたら、はみ出してもOKにしてるで`),
          ]);
        if (!it.direct && c.d > n0(it.sd, 350)) out.push([c.id, `${c.name}：奥行${c.d}mmが棚の奥行${it.sd}mmからはみ出す`]);
      }
      if (!it.direct && RF + n0(it.sd, 350) > D) out.push([it.id, `${it.u}Uの棚：棚の奥行がラックの奥行を超えてる`]);
    } else if (RF + it.d > D) out.push([it.id, `${it.name}：奥行${it.d}mmがラックに収まらへん（前レールから使えるのは${D - RF}mm）`]);
  }
  const fu = floorU(r);
  if (fu) {
    const fl = r.items.filter((i) => i.zone === 'floor').sort((a, b) => b.hh - a.hh)[0];
    for (const it of rackItems(r)) if (it.u <= fu) out.push([it.id, `${it.name}（${it.u}U）：床置きの${fl.name}（高さ${fl.hh}mm）とぶつかってる。床置きがあると下から${fu}Uぶんは使われへん`]);
  }
  const tw = r.items.filter((i) => i.zone === 'top').reduce((a, i) => a + i.w + 10, 0);
  if (tw > W) out.push([null, `天板の上：横に並べると${Math.round(tw)}mmで、ラック幅${W}mmを超えてる`]);
  for (const it of r.items.filter((i) => i.zone === 'top')) if (n0(it.fo) + it.d > D) out.push([it.id, `${it.name}：天板の奥からはみ出してる`]);
  return out;
}

/* ---------- 系統図の機材 ---------- */


/** 系統図の機材 1 台。key で置いた機材（RackEntry.dev）とつながる。 */
export interface RackUnit {
  key: string;
  /** 同じ物の行にまとめる鍵（名前・メーカー・型番）。 */
  group: string;
  name: string;
  maker: string;
  model: string;
  category: string;
  /** どのボードの機材か。 */
  board: string;
}

/**
 * 案件のシステム図にある機材を 1 台ずつ。会場の物（venue）は持ち込まないので入れない。
 * ほかのボードとつながった同じ機材（shared）は 1 つに数える。数量 2 以上の機材は ①② … と分ける。
 */
export function rackUnits(boards: Doc[]): RackUnit[] {
  const out: RackUnit[] = [];
  const seen = new Set<string>();
  for (const b of boards) {
    if ((b.kind ?? 'system') !== 'system') continue;
    for (const n of b.nodes) {
      if (n.type !== 'device') continue;
      const d = n as DeviceNode;
      if (d.venue || d.runsOn) continue;
      const base = d.shared ? `s:${d.shared}` : `${b.id}/${d.id}`;
      if (seen.has(base)) continue;
      seen.add(base);
      const q = unitsOf(d);
      for (let i = 0; i < q.count; i++) {
        const name = q.count > 1 ? `${q.name}（${CIRC[i] ?? i + 1}）` : q.name;
        out.push({ key: `${base}#${i}`, group: `${q.name}|${d.maker}|${d.model}`, name, maker: d.maker, model: d.model, category: d.category, board: b.meta.title });
      }
    }
  }
  return out;
}

/** 入れる機材の行（同じ物はまとめて、あと何台かを数える）。 */
export interface RackNeed {
  group: string;
  name: string;
  maker: string;
  model: string;
  category: string;
  units: RackUnit[];
  /** まだ置いていない台。 */
  left: RackUnit[];
}
export function rackNeeds(r: RackDoc, units: RackUnit[]): RackNeed[] {
  const placed = new Set(allEntries(r).map((e) => e.dev).filter(Boolean));
  const rows = new Map<string, RackNeed>();
  for (const u of units) {
    const row = rows.get(u.group) ?? { group: u.group, name: u.group.split('|')[0], maker: u.maker, model: u.model, category: u.category, units: [], left: [] };
    row.units.push(u);
    if (!placed.has(u.key)) row.left.push(u);
    rows.set(u.group, row);
  }
  return [...rows.values()];
}
/** 置いたのに系統図から消えた機材。 */
export function orphans(r: RackDoc, units: RackUnit[]): RackEntry[] {
  const keys = new Set(units.map((u) => u.key));
  return allEntries(r).filter((e) => e.dev && !keys.has(e.dev));
}

/* ---------- 置く・動かす ---------- */

/** 置く物の元：系統図の 1 台か、ライブラリの部品。 */
export type RackSource = { unit: RackUnit } | { acc: Accessory };

/** 元から、新しく置く機材を作る（まだどこにも入れない）。 */
export function entryFrom(r: RackDoc, src: RackSource): RackEntry {
  const base = { id: newId(), zone: 'rack' as RackZone, u: 0, fo: 0, z: 800, label: '', unk: false };
  if ('unit' in src) {
    const u = src.unit;
    const dm = dimsFor(u.model, u.name, r.models, u.category);
    const model = [u.maker, u.model].filter(Boolean).join(' ').trim() || u.model;
    return {
      ...base,
      kind: dm.kind,
      name: u.name,
      model,
      label: dm.label ?? '',
      type: dm.type,
      numbered: true,
      unk: !!dm.unk,
      art: dm.art,
      dev: u.key,
      h: dm.kind === 'rack' ? (dm.h ?? 1) : 0,
      w: dm.kind === 'rack' ? PANEL : dm.w,
      hh: dm.kind === 'rack' ? (dm.h ?? 1) * UMM : dm.hh,
      d: dm.d,
    };
  }
  const a = src.acc;
  if (a.kind === 'shelf')
    return { ...base, kind: 'shelf', name: a.name, model: a.model ?? '', type: 'shelf', numbered: false, h: a.h ?? 1, w: PANEL, hh: (a.h ?? 1) * UMM, d: a.sd ?? 350, sd: a.sd ?? 350, tray: a.tray ?? 2, ...(a.hw ? { hw: a.hw } : {}), ...(a.slide ? { slide: true } : {}), contents: [] };
  if (a.kind === 'rack') return { ...base, kind: 'rack', name: a.name, model: a.model ?? '', type: a.type, numbered: !a.off, h: a.h ?? 1, w: PANEL, hh: (a.h ?? 1) * UMM, d: a.d ?? 300 };
  return { ...base, kind: 'box', name: a.name, model: a.model ?? '', type: a.type, numbered: !a.off, unk: true, h: 0, w: a.w ?? 200, hh: a.hh ?? 50, d: a.d ?? 200 };
}

const acc = (k: string): Accessory => ACCESSORIES.find((a) => a.k === k)!;
function newShelf(r: RackDoc, k: string, u: number, h?: number): RackEntry {
  const s = entryFrom(r, { acc: acc(k) });
  s.u = u;
  if (h && h !== s.h) {
    s.h = h;
    s.hh = h * UMM;
    s.name = `${h}U 棚板`;
  }
  return s;
}

/** ラックに付けた機材の上に直接置く：その機材のすぐ上の U に、板なしの「直置き」を作る。 */
function directOn(r: RackDoc, dev: RackEntry, it: RackEntry): RackEntry | null {
  const h = needU(it.hh, 0);
  const u = dev.u + dev.h;
  if (!fits(r, u, h)) return null;
  const s = newShelf(r, 'sh1', u, h);
  Object.assign(s, { tray: 0, hw: 0, direct: dev.id, name: `${dev.name}の上に直置き` });
  s.contents = [it];
  return s;
}

/** どこに落としたか。 */
export type DropTarget = { zone: Exclude<RackZone, 'rack'> } | { u: number } | { shelf: string } | { on: string } | { dev: string } | null;

/** ライブラリの棚板を、置いてある棚に落としたとき：棚板だけ取り替える。 */
function swapTo(r: RackDoc, shelfId: string, it: RackEntry): { sel: string } | { error: string } {
  const k = ACCESSORIES.find((a) => a.kind === 'shelf' && a.name === it.name)?.k ?? '';
  const err = swapShelf(r, shelfId, k);
  return err ? { error: err } : { sel: shelfId };
}

/** 新しく置く。置けたら選ぶ id、置けなければ理由。 */
export function placeNew(r: RackDoc, it: RackEntry, target: DropTarget, shelfKey?: string): { sel: string } | { error: string } {
  if (target && 'zone' in target) {
    if (it.kind === 'shelf') return { error: '棚板はラックの中にしか付けられへんで' };
    it.zone = target.zone;
    r.items.push(it);
    return { sel: it.id };
  }
  if (target && 'dev' in target) {
    const dev = r.items.find((x) => x.id === target.dev);
    if (!dev) return { error: '置き先が見つからへん' };
    if (it.kind !== 'box') return { error: '上に置けるのは「置くだけ」の機材やで' };
    const sh = directOn(r, dev, it);
    if (!sh) return { error: `${dev.name}のすぐ上に${needU(it.hh, 0)}U分の空きがないで` };
    r.items.push(sh);
    return { sel: it.id };
  }
  if (target && 'on' in target) {
    const f = findEntry(r, target.on);
    if (!f || !f.parent) return { error: '重ねる先が見つからへん' };
    if (it.kind === 'shelf') return swapTo(r, f.parent.id, it);
    if (it.kind !== 'box') return { error: '重ねて置けるのは「置くだけ」の機材やで' };
    it.on = f.it.on || f.it.id;
    f.parent.contents!.push(it);
    return { sel: it.id };
  }
  if (target && 'shelf' in target) {
    const s = r.items.find((x) => x.id === target.shelf);
    if (!s) return { error: '棚が見つからへん' };
    if (it.kind === 'shelf') return swapTo(r, s.id, it);
    if (it.kind !== 'box') return { error: '棚の上に置けるのは「置くだけ」の機材やで' };
    s.contents!.push(it);
    return { sel: it.id };
  }
  if (it.kind === 'box' && !(target && 'u' in target)) {
    // ＋で入れたとき：同じ型番が載っている棚 → 空きのある棚 → 新しい棚、の順で詰める（パズル）。
    const roomy = (sh: RackEntry) => usedW(sh) + it.w + 4 <= INNER && it.hh <= shelfClear(sh);
    const same = shelves(r).find((sh) => roomy(sh) && sh.contents!.some((c) => c.model === it.model && !!it.model));
    if (same) {
      const last = [...same.contents!].reverse().find((c) => c.model === it.model)!;
      same.contents!.splice(same.contents!.indexOf(last) + 1, 0, it);
      return { sel: it.id };
    }
    const any = [...shelves(r)].sort((a, b) => b.u + b.h - (a.u + a.h)).find((sh) => !sh.direct && roomy(sh) && sh.contents!.length && shelfClear(sh) - it.hh < UMM);
    if (any) {
      any.contents!.push(it);
      return { sel: it.id };
    }
  }
  if (it.kind === 'box') {
    const tx = shelfKey === 'shtx' && needU(it.hh, 0) === 1;
    const h = tx ? 1 : needU(it.hh);
    let u = target && 'u' in target ? target.u - h + 1 : firstFree(r, h);
    if (target && 'u' in target) u = Math.max(1, Math.min(U(r) - h + 1, u));
    if (!u || !fits(r, u, h)) return { error: `${h}U分の空きがないで` };
    const s = tx ? newShelf(r, 'shtx', u) : newShelf(r, 'sh1', u, h);
    s.contents = [it];
    r.items.push(s);
    return { sel: it.id };
  }
  const u = target && 'u' in target ? Math.max(1, Math.min(U(r) - it.h + 1, target.u - it.h + 1)) : firstFree(r, it.h);
  if (!u || !fits(r, u, it.h)) return { error: target ? 'そこは埋まってるで' : `${it.h}U分の空きがないで` };
  it.u = u;
  it.zone = 'rack';
  r.items.push(it);
  return { sel: it.id };
}

/** 取り外す（棚の中身も）。重ねていた機材は棚の上に下ろす。 */
function detach(r: RackDoc, it: RackEntry, parent: RackEntry | null): void {
  if (parent) {
    parent.contents = parent.contents!.filter((c) => c !== it);
    for (const c of parent.contents) if (c.on === it.id) delete c.on;
    if (parent.direct && !parent.contents.length) r.items = r.items.filter((x) => x !== parent);
  } else r.items = r.items.filter((x) => x !== it);
  delete it.on;
}
export function removeEntry(r: RackDoc, id: string): void {
  const f = findEntry(r, id);
  if (f) detach(r, f.it, f.parent);
  // 直置きの土台を外したら、その上の直置きは棚板の扱いになる（板を足す）。
  for (const s of r.items) if (s.direct === id) Object.assign(s, { direct: undefined, tray: 2, hw: s.h, name: `${s.h}U 棚板` });
}

/** 置き場所を変える：'zone:top' | 'shelf:<id>' | 'on:<id>' | 'dev:<id>' | 'rack'。 */
export function moveEntry(r: RackDoc, id: string, place: string, atU?: number): { sel: string } | { error: string } | null {
  const f = findEntry(r, id);
  if (!f) return null;
  const { it, parent } = f;
  if (place === `shelf:${parent?.id}` && !it.on) return null;
  if ((place.startsWith('shelf:') || place.startsWith('on:') || place.startsWith('dev:')) && it.kind !== 'box') return { error: '棚の上に置けるのは「置くだけ」の機材やで' };
  if (place.startsWith('zone:') && it.kind === 'shelf') return { error: '棚板はラックの中にしか付けられへんで' };
  if (place.startsWith('dev:')) {
    const dev = r.items.find((x) => x.id === place.slice(4));
    if (!dev || dev === it) return null;
    detach(r, it, parent);
    const sh = directOn(r, dev, it);
    if (!sh) return { error: `${dev.name}のすぐ上に空きがないで` };
    r.items.push(sh);
  } else if (place.startsWith('on:')) {
    const g = findEntry(r, place.slice(3));
    if (!g || !g.parent || g.it === it) return null;
    const baseId = g.it.on || g.it.id;
    if (baseId === it.id) return null;
    detach(r, it, parent);
    it.on = baseId;
    g.parent.contents!.push(it);
  } else if (place.startsWith('zone:')) {
    detach(r, it, parent);
    it.zone = place.slice(5) as RackZone;
    r.items.push(it);
  } else if (place.startsWith('shelf:')) {
    const s = r.items.find((x) => x.id === place.slice(6));
    if (!s) return null;
    detach(r, it, parent);
    s.contents!.push(it);
  } else if (place === 'rack') {
    if (it.kind === 'box') {
      const h = needU(it.hh);
      const u = atU ? Math.max(1, Math.min(U(r) - h + 1, atU - h + 1)) : firstFree(r, h);
      if (!u || !fits(r, u, h)) return { error: `${h}U分の空きがないで` };
      detach(r, it, parent);
      const s = newShelf(r, 'sh1', u, h);
      s.contents = [it];
      r.items.push(s);
    } else {
      if (it.zone === 'rack' && !parent) return null;
      const u = atU ? Math.max(1, Math.min(U(r) - it.h + 1, atU - it.h + 1)) : firstFree(r, it.h);
      if (!u || !fits(r, u, it.h)) return { error: `${it.h}U分の空きがないで` };
      detach(r, it, parent);
      it.zone = 'rack';
      it.u = u;
      r.items.push(it);
    }
  }
  r.items = r.items.filter((x) => !(x.direct && !(x.contents ?? []).length));
  return { sel: id };
}

/** 1U ずつ上下に（埋まっているところは飛ばす）。 */
export function nudge(r: RackDoc, id: string, d: 1 | -1): string | null {
  const it = r.items.find((x) => x.id === id);
  if (!it || it.zone !== 'rack') return null;
  let u = it.u + d;
  while (u >= 1 && u + it.h - 1 <= U(r) && !fits(r, u, it.h, it.id)) u += d;
  if (u >= 1 && u + it.h - 1 <= U(r)) {
    it.u = u;
    return null;
  }
  return 'これ以上は動かれへんで';
}

/** 棚板の種類（ライブラリの棚板）。 */
export const SHELF_KEYS = ['sh1', 'sh2', 'sh3', 'shs1', 'shs2', 'shtx'];
/** 今の棚板がどの種類か（金具の上を空けた棚など、どれにも当たらなければ空）。 */
export function shelfKeyOf(sh: RackEntry): string {
  const tx = sh.model === acc('shtx').model;
  return (
    SHELF_KEYS.find((k) => {
      const p = acc(k);
      return p.slide ? !!sh.slide && hwU(sh) === p.hw && sh.h === p.h : !sh.slide && sh.h === p.h && hwU(sh) === p.h && (k === 'shtx') === tx;
    }) ?? ''
  );
}
/**
 * 棚板だけ取り替える：載っている機材はそのまま、棚板の種類（高さ・スライド式・奥行・厚み）だけ変える。
 * 下の U はそのまま。上に伸びる分が埋まっていれば、今の場所にかかる範囲で下にずらして探す。
 */
export function swapShelf(r: RackDoc, id: string, k: string): string | null {
  const sh = r.items.find((x) => x.id === id);
  const p = ACCESSORIES.find((a) => a.k === k && a.kind === 'shelf');
  if (!sh || sh.kind !== 'shelf' || sh.direct || !p) return null;
  const h = p.h ?? 1;
  let u = sh.u;
  if (!fits(r, u, h, sh.id)) {
    u = 0;
    for (let k2 = sh.u + sh.h - 1; k2 >= 1; k2--)
      if (fits(r, k2, h, sh.id) && k2 + h - 1 >= sh.u) {
        u = k2;
        break;
      }
  }
  if (!u) return `${h}U分の空きがないで（上か下を空けてな）`;
  Object.assign(sh, { u, h, hh: h * UMM, sd: p.sd ?? 350, d: p.sd ?? 350, tray: p.tray ?? 2, name: p.name, model: p.model ?? '' });
  if (p.hw) sh.hw = p.hw;
  else delete sh.hw;
  if (p.slide) sh.slide = true;
  else delete sh.slide;
  return null;
}

/** スライド式にする・やめる：スライド式は金具の上に 1U 空ける。上が埋まっていれば理由を返す。 */
export function setSlide(r: RackDoc, id: string, on: boolean): string | null {
  const s = r.items.find((x) => x.id === id);
  if (!s || s.kind !== 'shelf' || s.direct) return null;
  const hw = hwU(s);
  if (on) {
    const h = Math.max(s.h, hw + 1);
    if (h > s.h && !fits(r, s.u, h, s.id)) return `上に1U空きがないで（${s.u + s.h}Uを空けてな）`;
    Object.assign(s, { slide: true, h, hh: h * UMM, hw });
  } else {
    delete s.slide;
    Object.assign(s, { h: hw, hh: hw * UMM, hw });
  }
  return null;
}

/** 寸法を直したら、同じ型番の次の 1 台にも使えるよう覚えておく（系統図の機材だけ）。 */
export function rememberDims(r: RackDoc, e: RackEntry): void {
  if (!e.dev || !e.model.trim() || e.kind === 'shelf') return;
  r.models = { ...r.models, [modelKey(e.model)]: dimsOf(e) };
}

/** 系統図で名前・型番が変わった機材を、置いた方にもそろえる。変わった物があれば新しい RackDoc。 */
export function syncNames(r: RackDoc, units: RackUnit[]): RackDoc | null {
  const by = new Map(units.map((u) => [u.key, u]));
  let changed = false;
  const fix = (e: RackEntry): RackEntry => {
    const u = e.dev ? by.get(e.dev) : undefined;
    if (!u) return e;
    const model = [u.maker, u.model].filter(Boolean).join(' ').trim() || u.model;
    if (e.name === u.name && e.model === model) return e;
    changed = true;
    return { ...e, name: u.name, model };
  };
  const items = r.items.map((it) => {
    const top = fix(it);
    return top.contents ? { ...top, contents: top.contents.map(fix) } : top;
  });
  return changed ? { ...r, items } : null;
}
