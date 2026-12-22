import { type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { say, useStore } from '../model/store';
import { MetaPanel } from '../ui/inspector/MetaPanel';
import { Section } from '../ui/inspector/fields';
import { isField } from '../ui/keys';
import { ACCESSORIES, type Accessory, BOX_TYPES, FRAMES, INNER, RACK_TYPES, UMM, catalogFor, dimsFor } from './catalog';
import { drawingSVG } from './drawing';
import {
  type DropTarget,
  type RackNeed,
  type RackSource,
  type RackUnit,
  U,
  ZONES,
  baseOf,
  displayNames,
  entryFrom,
  findEntry,
  firstOfNumber,
  fits,
  floorU,
  hwU,
  issues,
  moveEntry,
  needU,
  nudge,
  numbers,
  orphans,
  placeNew,
  rackItems,
  rackNeeds,
  rackOf,
  rackUnits,
  rememberDims,
  removeEntry,
  setSlide,
  shelfKeyOf,
  swapShelf,
  SHELF_KEYS,
  shelfClear,
  shelfLayout,
  shelfName,
  shelves,
  syncNames,
  usedW,
} from './model';
import type { RackDoc, RackEntry, RackZone } from './types';

/*
 * ラック図ボードの画面。左に「入れる機材」（同じ案件の系統図から）、真ん中にラック（四角を
 * パズルみたいに並べる）、右に選んだ機材の設定と、その場で変わる図面。
 * 変更はほかのボードと同じく doc に入るので、⌘Z・履歴・保存・書き出しはそのまま効く。
 */

/** 1U の高さ（px）。並べる画面は 1U ＝ 24px の四角で、横幅だけ実寸の比率。 */
const RH = 24;

type Result = { sel: string } | { error: string } | string | null | void;

/** ラックを書き換える：複製に fn を当てて、うまくいけば 1 手として残す。理由が返ったら言うだけ。 */
function editRack(fn: (r: RackDoc) => Result, record = true): string | null {
  const s = useStore.getState();
  if (s.viewing) return null;
  const next = structuredClone(rackOf(s.doc));
  const res = fn(next);
  const err = typeof res === 'string' ? res : res && 'error' in res ? res.error : null;
  if (err) {
    say(err);
    return null;
  }
  s.mutate((d) => ({ ...d, rack: next }), record);
  return res && typeof res === 'object' && 'sel' in res ? res.sel : null;
}

/** いまドラッグしている物（ライブラリ・入れる機材の行・置いた機材）。 */
let dragging: { src: RackSource; shelfKey?: string; h: number } | { id: string } | null = null;

const n0 = (v: string, f = 0): number => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : f;
};

/** 数字の欄：打ち終わり（Enter か欄を離れたとき）に 1 手として入れる。 */
function NumField({ label, value, onCommit, min, step }: { label: string; value: number; onCommit: (v: number) => void; min?: number; step?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const v = n0(text, value);
    if (v !== value) onCommit(v);
    else setText(String(value));
  };
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" value={text} min={min} step={step} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
    </label>
  );
}
/** 文字の欄：打ち終わりに 1 手として入れる。 */
function TextField({ label, value, onCommit, placeholder }: { label: string; value: string; onCommit: (v: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onCommit(text)} onKeyDown={(e) => !e.nativeEvent.isComposing && e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
    </label>
  );
}

/** 寸法の札：ラックに付ける物は U、置くだけの物は高さ mm。 */
function SizeTag({ kind, h, hh }: { kind: 'rack' | 'box' | 'shelf'; h?: number; hh?: number }) {
  return kind === 'box' ? (
    <span className="rk-size box">
      {Math.round((hh ?? 0) * 10) / 10}
      <small>mm</small>
    </span>
  ) : (
    <span className="rk-size">{h}U</span>
  );
}

/* ---------- 左：入れる機材とライブラリ ---------- */

function NeedRow({ need, onAdd }: { need: RackNeed; onAdd: (u: RackUnit) => void }) {
  const r = rackOf(useStore.getState().doc);
  const dm = dimsFor(need.model, need.name, r.models, need.category);
  const done = need.left.length === 0;
  const next = need.left[0];
  const src = next ? { unit: next } : null;
  const h = dm.kind === 'rack' ? (dm.h ?? 1) : needU(dm.hh, dm.shelf === 'shtx' ? 0 : 2);
  return (
    <div
      className={`rk-need${done ? ' done' : ''}`}
      draggable={!done}
      onDragStart={(e) => {
        if (!src) return;
        dragging = { src, shelfKey: dm.shelf, h };
        e.dataTransfer.setData('text/plain', need.name);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onDragEnd={() => (dragging = null)}
      title={`${need.name}　${[need.maker, need.model].filter(Boolean).join(' ')}　${dm.kind === 'rack' ? `${dm.h}U・奥行${dm.d}mm` : `W${dm.w}×H${dm.hh}×D${dm.d}mm`}${dm.unk ? '（寸法は仮）' : ''}`}
    >
      <SizeTag kind={dm.kind} h={dm.h} hh={dm.hh} />
      <span className="rk-need-text">
        <b>{need.name}</b>
        <small>{[need.maker, need.model].filter(Boolean).join(' ') || '型番なし'}</small>
        <small>
          {dm.kind === 'rack' ? `ラック直付け ${dm.h}U・奥行${dm.d}mm` : `高さ${dm.hh}mm（${h}U分）・幅${dm.w}・奥行${dm.d}`}
          {dm.unk ? '・寸法は仮' : ''}
        </small>
      </span>
      <span className="rk-left">
        {done ? (
          <>
            <b>✓</b>
            <small>{need.units.length}台 済</small>
          </>
        ) : (
          <>
            <b>あと{need.left.length}</b>
            <small>
              {need.units.length - need.left.length}/{need.units.length}台
            </small>
          </>
        )}
      </span>
      {!done && (
        <button className="mini" title="空いているところに入れる" aria-label={`${need.name}を入れる`} onClick={() => next && onAdd(next)}>
          ＋
        </button>
      )}
    </div>
  );
}

function LeftPanel({ needs, lost, project, onAddUnit, onAddAcc }: { needs: RackNeed[]; lost: RackEntry[]; project: string; onAddUnit: (u: RackUnit) => void; onAddAcc: (a: Accessory) => void }) {
  const total = needs.reduce((a, n) => a + n.units.length, 0);
  const left = needs.reduce((a, n) => a + n.left.length, 0);
  const groups = [...new Set(ACCESSORIES.map((a) => a.group))];
  return (
    <aside className="rk-panel rk-leftpanel">
      <h3>
        入れる機材
        {total > 0 && (
          <small>
            {left ? `あと ${left} 台` : 'ぜんぶ入った'}（全 {total} 台）
          </small>
        )}
      </h3>
      {!project ? (
        <p className="hint">右の「ボード設定」で案件名を、系統図と同じにしてください。その案件の系統図の機材がここに並びます。</p>
      ) : !total ? (
        <p className="hint">案件「{project}」の系統図に機材がまだありません（会場の物は出しません）。</p>
      ) : (
        <p className="hint">系統図の機材です。ラックや棚にドラッグするか ＋ で入れます。</p>
      )}
      <div className="rk-needs">
        {needs
          .slice()
          .sort((a, b) => Number(a.left.length === 0) - Number(b.left.length === 0))
          .map((n) => (
            <NeedRow key={n.group} need={n} onAdd={onAddUnit} />
          ))}
      </div>
      {lost.length > 0 && (
        <div className="rk-warn">
          <b>系統図から消えた機材</b>
          <ul>
            {lost.map((e) => (
              <li key={e.id}>{e.name}</li>
            ))}
          </ul>
          <small>要らなければ外してください。</small>
        </div>
      )}
      <h3>棚板・パネル</h3>
      {groups.map((g) => (
        <div key={g} className="rk-lib">
          <h4>{g}</h4>
          {ACCESSORIES.filter((a) => a.group === g).map((a) => (
            <div
              key={a.k}
              className="rk-need"
              draggable
              onDragStart={(e) => {
                dragging = { src: { acc: a }, h: a.kind === 'box' ? needU(a.hh ?? 50) : (a.h ?? 1) };
                e.dataTransfer.setData('text/plain', a.name);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onDragEnd={() => (dragging = null)}
            >
              {a.slide ? <span className="rk-size">{a.hw}U+1</span> : <SizeTag kind={a.kind} h={a.h} hh={a.hh} />}
              <span className="rk-need-text">
                <b>{a.name}</b>
                <small>{a.kind === 'shelf' ? (a.slide ? `奥行${a.sd}mm・上に＋1U（引き出し用）` : `奥行${a.sd}mm`) : a.kind === 'rack' ? `奥行${a.d}mm` : `${a.w}×${a.hh}×${a.d}`}</small>
              </span>
              <button className="mini" aria-label={`${a.name}を入れる`} onClick={() => onAddAcc(a)}>
                ＋
              </button>
            </div>
          ))}
        </div>
      ))}
    </aside>
  );
}

/* ---------- 真ん中：ラック ---------- */

function Chip({ it, n, sel, bad, onSelect }: { it: RackEntry; n?: number; sel: boolean; bad: boolean; onSelect: (id: string) => void }) {
  return (
    <span
      className={`rk-chip${sel ? ' sel' : ''}${bad ? ' bad' : ''}`}
      tabIndex={0}
      draggable
      data-id={it.id}
      title={`${it.name}　${it.model}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(it.id);
      }}
      onDragStart={(e) => {
        e.stopPropagation();
        dragging = { id: it.id };
        e.dataTransfer.setData('text/plain', it.name);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={() => (dragging = null)}
    >
      {n ? <span className="n">{n}</span> : null}
      {it.label || it.name}
    </span>
  );
}

function RackEditor({ r, sel, onSelect, place }: { r: RackDoc; sel: string | null; onSelect: (id: string | null) => void; place: (t: DropTarget) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(380);
  const [move, setMove] = useState<{ id: string; y0: number; u: number; moved: boolean } | null>(null);
  const [over, setOver] = useState<{ key: string; rows?: number[] } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = U(r);
  const pw = Math.max(200, Math.min(380, width - 40));
  const ES = pw / 482.6;
  const nums = numbers(r);
  const dn = displayNames(r);
  const first = firstOfNumber(r, nums);
  const bad = new Set(issues(r).map((x) => x[0]));
  const fu = floorU(r);

  /** 落とした先（重ねる → 棚 → 機材の上 → 置き場 → ラックの段）。 */
  const targetOf = (e: DragEvent): { t: DropTarget; key: string; rows?: number[] } | null => {
    const el = e.target as HTMLElement;
    const dragId = dragging && 'id' in dragging ? dragging.id : null;
    const chip = el.closest<HTMLElement>('.rk-chip.hit');
    if (chip && chip.dataset.id !== dragId) return { t: { on: chip.dataset.id! }, key: chip.dataset.id! };
    const sh = el.closest<HTMLElement>('.rk-it.shelf');
    if (sh) {
      // 機材の真上の空き（棚の中）に落としたら、その機材の上に重ねる。
      const so = r.items.find((x) => x.id === sh.dataset.id);
      const rc = sh.getBoundingClientRect();
      const xmm = (e.clientX - rc.left) / ES;
      const up = ((rc.bottom - e.clientY) * UMM) / RH;
      if (so) for (const { c, x, z } of shelfLayout(so)) if (!z && c.id !== dragId && xmm >= x && xmm <= x + c.w && up > c.hh + 1) return { t: { on: c.id }, key: c.id };
      return { t: { shelf: sh.dataset.id! }, key: sh.dataset.id! };
    }
    const dv = el.closest<HTMLElement>('.rk-it:not(.shelf)');
    if (dv && dv.dataset.id !== dragId) return { t: { dev: dv.dataset.id! }, key: dv.dataset.id! };
    const z = el.closest<HTMLElement>('.rk-zone');
    if (z) return { t: { zone: z.dataset.zone as Exclude<RackZone, 'rack'> }, key: 'zone:' + z.dataset.zone };
    const rk = el.closest<HTMLElement>('.rk-rack');
    if (rk) {
      const top = rk.getBoundingClientRect().top;
      const u = Math.max(1, Math.min(n, n - Math.floor((e.clientY - top) / RH)));
      const h = dragging && 'h' in dragging ? dragging.h : (() => {
        const f = dragId ? findEntry(r, dragId) : null;
        return f ? (f.it.kind === 'box' ? needU(f.it.hh) : f.it.h) : 1;
      })();
      return { t: { u }, key: 'u', rows: Array.from({ length: h }, (_, i) => u - i) };
    }
    return null;
  };
  const onDragOver = (e: DragEvent) => {
    if (!dragging) return;
    e.preventDefault();
    const t = targetOf(e);
    const k = t ? t.key + (t.rows?.join(',') ?? '') : '';
    if ((over ? over.key + (over.rows?.join(',') ?? '') : '') !== k) setOver(t ? { key: t.key, rows: t.rows } : null);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const t = targetOf(e);
    if (t && dragging) place(t.t);
    dragging = null;
  };

  const startMove = (e: ReactPointerEvent<HTMLDivElement>, it: RackEntry) => {
    if ((e.target as HTMLElement).closest('.rk-chip') || e.button > 0) return;
    setMove({ id: it.id, y0: e.clientY, u: it.u, moved: false });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ポインタがもうない：その場で終わる。
    }
  };
  const onMove = (e: ReactPointerEvent, it: RackEntry) => {
    if (!move || move.id !== it.id) return;
    const dy = e.clientY - move.y0;
    const moved = move.moved || Math.abs(dy) > 3;
    if (!moved) return;
    setMove({ ...move, moved, u: Math.max(1, Math.min(n - it.h + 1, it.u - Math.round(dy / RH))) });
  };
  const endMove = (it: RackEntry) => {
    const m = move;
    setMove(null);
    if (!m || m.id !== it.id) return;
    if (!m.moved) return onSelect(it.id);
    if (m.u === it.u) return;
    if (!fits(r, m.u, it.h, it.id)) return say('そこは埋まってるで');
    editRack((x) => {
      const t = x.items.find((y) => y.id === it.id);
      if (t) t.u = m.u;
    });
    onSelect(it.id);
  };

  const zone = (z: Exclude<RackZone, 'rack'>) => {
    const list = r.items.filter((i) => i.zone === z);
    return (
      <div className={`rk-zone${over?.key === 'zone:' + z ? ' drop' : ''}`} data-zone={z}>
        <b>{ZONES[z]}</b>
        {list.length ? list.map((it) => <Chip key={it.id} it={it} n={nums[it.id]} sel={sel === it.id} bad={bad.has(it.id)} onSelect={onSelect} />) : <span className="hint">ここにドラッグ</span>}
      </div>
    );
  };
  const used = rackItems(r).reduce((a, it) => a + it.h, 0) + fu;
  const flo = r.items.filter((i) => i.zone === 'floor');
  return (
    <div className="rk-editor" ref={box} onDragOver={onDragOver} onDrop={onDrop} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)} onClick={(e) => e.target === e.currentTarget && onSelect(null)}>
      {zone('top')}
      <div className="rk-rack" style={{ height: n * RH, width: pw + 40 }}>
        {Array.from({ length: n }, (_, i) => n - i).map((u) => (
          <div key={u} className={`rk-row${over?.rows?.includes(u) ? ' drop' : ''}`} data-u={u} style={{ top: (n - u) * RH, height: RH }} onClick={() => onSelect(null)}>
            <span>{u}</span>
          </div>
        ))}
        {fu > 0 && (
          <div className="rk-floorocc" style={{ top: (n - fu) * RH, height: fu * RH }}>
            <span>
              床置き（{flo.map((i) => i.label || i.name).join('・')}）で使用中：1〜{fu}U
            </span>
          </div>
        )}
        {rackItems(r).map((it) => {
          const u = move?.id === it.id ? move.u : it.u;
          const top = (n - (u + it.h - 1)) * RH;
          const moving = move?.id === it.id && move.moved;
          const cls = ['rk-it', it.kind === 'shelf' ? 'shelf' : '', it.direct ? 'direct' : '', it.kind === 'shelf' && !it.contents?.length ? 'empty' : '', sel === it.id ? 'sel' : '', bad.has(it.id) || (moving && !fits(r, u, it.h, it.id)) ? 'bad' : '', moving ? 'drag' : '', over?.key === it.id ? 'drop' : ''].filter(Boolean).join(' ');
          return (
            <div
              key={it.id}
              className={cls}
              data-id={it.id}
              tabIndex={0}
              title={it.name + (it.model ? '　' + it.model : '')}
              style={{ top, height: it.h * RH, width: pw }}
              onPointerDown={(e) => startMove(e, it)}
              onPointerMove={(e) => onMove(e, it)}
              onPointerUp={() => endMove(it)}
              onPointerCancel={() => setMove(null)}
              onKeyDown={(e: ReactKeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(it.id))}
            >
              {it.kind === 'shelf' ? (
                <>
                  <span className="sl">
                    {shelfName(it)}
                    {it.contents?.length ? '' : '（ここに機材をドラッグ）'}
                  </span>
                  {hwU(it) < it.h && (
                    <>
                      <span className="hwl" style={{ bottom: hwU(it) * RH - 1 }} />
                      <span className="hwt" style={{ bottom: hwU(it) * RH + 2 }}>
                        ↑ {it.slide ? `${hwU(it)}Uスライド棚、上${it.h - hwU(it)}U はスライド用` : `${hwU(it)}U棚、上${it.h - hwU(it)}U 空け`}
                      </span>
                    </>
                  )}
                  {shelfLayout(it).map(({ c, x, z }) => {
                    const lift = (Number(it.tray ?? 2) > 0 ? 4 : 1) + (z * RH) / UMM;
                    const w = c.w * ES;
                    // 高さは機材の実寸（棚が 2U でも機材は大きくならない）。
                    const hgt = Math.max(12, Math.min((c.hh * RH) / UMM, it.h * RH - lift - 1));
                    return (
                      <span
                        key={c.id}
                        className={`rk-chip hit${sel === c.id ? ' sel' : ''}${bad.has(c.id) ? ' bad' : ''}${over?.key === c.id ? ' drop' : ''}`}
                        tabIndex={0}
                        draggable
                        data-id={c.id}
                        title={`${c.name}　${c.model}　W${c.w}×H${c.hh}×D${c.d}mm`}
                        style={{ left: x * ES, width: Math.max(12, w), height: hgt, bottom: lift }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(c.id);
                        }}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          dragging = { id: c.id };
                          e.dataTransfer.setData('text/plain', c.name);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => (dragging = null)}
                      >
                        {nums[c.id] && first.has(c.id) ? <span className="n">{nums[c.id]}</span> : null}
                        <span className="cl">
                          {c.label || c.name}
                          {w > 70 ? <span className="mm"> {+c.hh}mm</span> : null}
                        </span>
                      </span>
                    );
                  })}
                </>
              ) : (
                <>
                  {nums[it.id] ? <span className="no">{nums[it.id]}</span> : null}
                  <span className="nm">
                    {dn[it.id] ?? it.name}
                    {it.h > 1 ? <br /> : ' '}
                    <span className="md">{it.model}</span>
                  </span>
                  <span className="hu">{it.h}U</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      {zone('side')}
      {zone('floor')}
      <p className="hint rk-free">
        使用 {used}U ／ 空き {n - used}U（全{n}U）。四角は上下にドラッグで動かせます。棚の機材は、ほかの棚・機材の上・置き場へドラッグ。
      </p>
    </div>
  );
}

/* ---------- 右：選んだ機材・ラックの設定・図面 ---------- */

function placeOptions(r: RackDoc, it: RackEntry): [string, string][] {
  const o: [string, string][] = [];
  if (it.kind !== 'shelf') for (const [z, t] of Object.entries(ZONES)) o.push([`zone:${z}`, t]);
  o.push(['rack', it.kind === 'box' ? 'ラック内（新しい棚板にのせる）' : 'ラック内']);
  if (it.kind === 'box')
    for (const s of shelves(r)) {
      o.push([`shelf:${s.id}`, `${s.u}Uの${shelfName(s)}にのせる`]);
      for (const b of baseOf(s)) if (b.id !== it.id) o.push([`on:${b.id}`, `　└ ${s.u}Uの「${b.label || b.name}」の上に重ねる`]);
    }
  return o;
}

function EntryPanel({ r, it, parent, onSelect }: { r: RackDoc; it: RackEntry; parent: RackEntry | null; onSelect: (id: string | null) => void }) {
  const nums = numbers(r);
  const no = nums[it.id];
  const cat = catalogFor(it.model, it.name);
  const set = (fn: (e: RackEntry, x: RackDoc) => void, remember = false) =>
    editRack((x) => {
      const f = findEntry(x, it.id);
      if (!f) return;
      fn(f.it, x);
      if (remember) rememberDims(x, f.it);
    });
  const where = parent ? `${parent.u}Uの${shelfName(parent)}の上` : it.zone === 'rack' ? `${it.u}U〜${it.u + it.h - 1}U` : ZONES[it.zone as Exclude<RackZone, 'rack'>];
  const cur = parent ? (it.on ? `on:${it.on}` : `shelf:${parent.id}`) : it.zone === 'rack' ? 'rack' : `zone:${it.zone}`;
  const types = it.kind === 'rack' ? RACK_TYPES : BOX_TYPES;
  return (
    <>
      <h3>{it.kind === 'shelf' ? '棚板' : no ? `機材 ${no}` : '機材'}</h3>
      {it.dev ? (
        <Section title="名前・型番" note="系統図の機材">
          <p className="rk-name">
            <b>{it.name}</b>
            <br />
            {it.model || '型番なし'}
          </p>
          <p className="hint">名前と型番は系統図で直すと、ここにも反映されます。</p>
        </Section>
      ) : (
        <Section title="名前・型番">
          <TextField label="機器名（表に出る）" value={it.name} onCommit={(v) => set((e) => (e.name = v))} />
          <TextField label="型番（表に出る）" value={it.model} onCommit={(v) => set((e) => (e.model = v))} />
        </Section>
      )}
      <Section title="置き場所" note={where}>
        <label className="field">
          <span>どこに置くか</span>
          <select
            value={cur}
            onChange={(e) => {
              const sel = editRack((x) => moveEntry(x, it.id, e.target.value));
              if (sel) onSelect(sel);
            }}
          >
            {placeOptions(r, it).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {it.zone === 'rack' && !parent && (
          <div className="grid2">
            <button onClick={() => editRack((x) => nudge(x, it.id, 1))}>↑ 1U上へ</button>
            <button onClick={() => editRack((x) => nudge(x, it.id, -1))}>↓ 1U下へ</button>
          </div>
        )}
      </Section>
      {it.kind === 'shelf' ? (
        <Section title="棚板">
          {!it.direct && (
            <label className="field">
              <span>棚板の種類（載ってる機材はそのまま取り替え）</span>
              <select value={shelfKeyOf(it)} onChange={(e) => e.target.value && editRack((x) => swapShelf(x, it.id, e.target.value))}>
                {!shelfKeyOf(it) && <option value="">（今：{shelfName(it)}）</option>}
                {SHELF_KEYS.map((k) => {
                  const a = ACCESSORIES.find((x) => x.k === k)!;
                  return (
                    <option key={k} value={k}>
                      {a.name}
                      {a.slide ? '（＋上1U）' : ''}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
          <div className="grid2">
            <NumField label="棚板の金具（U）" value={hwU(it)} min={1} onCommit={(v) => set((e) => (e.hw = Math.max(1, Math.min(e.h, Math.round(v)))))} />
            <NumField
              label="上の空き込みの高さ（U）"
              value={it.h}
              min={1}
              onCommit={(v) => {
                const h = Math.max(1, Math.min(20, Math.round(v)));
                editRack((x) => {
                  const e = x.items.find((y) => y.id === it.id);
                  if (!e) return;
                  if (!fits(x, e.u, h, e.id)) {
                    const u = (() => {
                      for (let k = U(x) - h + 1; k >= 1; k--) if (fits(x, k, h, e.id)) return k;
                      return 0;
                    })();
                    if (!u) return `${h}U分の空きがないで`;
                    e.u = u;
                  }
                  e.h = h;
                  e.hh = h * UMM;
                  if ((e.hw ?? h) > h) e.hw = h;
                });
              }}
            />
            <NumField label="棚の奥行 mm" value={it.sd ?? 350} onCommit={(v) => set((e) => (e.sd = Math.max(0, v)))} />
            <NumField label="棚板の厚み mm" value={it.tray ?? 2} onCommit={(v) => set((e) => (e.tray = Math.max(0, v)))} />
          </div>
          <p className="hint">
            入る高さは約{Math.floor(shelfClear(it))}mm、横幅は約{INNER}mm（今 {Math.round(usedW(it))}mm 使用）。
          </p>
          {!it.direct && (
            <label className="check">
              <input type="checkbox" checked={!!it.slide} onChange={(e) => editRack((x) => setSlide(x, it.id, e.target.checked))} /> スライド式（引き出す分、上に＋1U 空ける）
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={it.numbered} onChange={(e) => set((x) => (x.numbered = e.target.checked))} /> 棚板そのものにも番号を付けて機器表に載せる
          </label>
        </Section>
      ) : (
        <Section title="寸法と描き方" note={it.unk ? '寸法は仮' : undefined}>
          {cat?.faces && (
            <label className="field">
              <span>前に向ける面</span>
              <select
                value={Math.max(0, cat.faces.findIndex((f) => f.art === it.art))}
                onChange={(e) => {
                  const f = cat.faces![+e.target.value];
                  set((x) => Object.assign(x, { art: f.art, w: f.w, d: f.d }), true);
                }}
              >
                {cat.faces.map((f, i) => (
                  <option key={f.art} value={i}>
                    {f.t}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid2">
            {it.kind === 'rack' ? (
              <NumField
                label="高さ（U）"
                value={it.h}
                min={1}
                onCommit={(v) => {
                  const h = Math.max(1, Math.min(20, Math.round(v)));
                  editRack((x) => {
                    const e = x.items.find((y) => y.id === it.id);
                    if (!e) return;
                    if (e.zone === 'rack' && !fits(x, e.u, h, e.id)) return `${h}U分の空きがないで`;
                    e.h = h;
                    e.hh = h * UMM;
                    rememberDims(x, e);
                  });
                }}
              />
            ) : (
              <>
                <NumField label="幅 mm" value={it.w} onCommit={(v) => set((e) => (e.w = Math.max(1, v)), true)} />
                <NumField label="高さ mm" value={it.hh} onCommit={(v) => set((e) => (e.hh = Math.max(1, v)), true)} />
              </>
            )}
            <NumField label="奥行 mm" value={it.d} onCommit={(v) => set((e) => (e.d = Math.max(0, v)), true)} />
          </div>
          {(it.zone === 'top' || it.zone === 'floor' || it.zone === 'side') && !parent && (
            <div className="grid2">
              <NumField label="前からの位置 mm（側面図）" value={it.fo} onCommit={(v) => set((e) => (e.fo = Math.max(0, v)))} />
              {it.zone === 'side' && <NumField label="床からの高さ mm" value={it.z} onCommit={(v) => set((e) => (e.z = Math.max(0, v)))} />}
            </div>
          )}
          <label className="field">
            <span>描き方</span>
            <select value={it.type} onChange={(e) => set((x) => (x.type = e.target.value), true)}>
              {types.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <TextField label="図の中に書く文字" value={it.label} placeholder="例：GT-BE98" onCommit={(v) => set((e) => (e.label = v), true)} />
          {it.kind === 'box' && (
            <label className="check">
              <input
                type="checkbox"
                checked={!!it.rot}
                onChange={(e) =>
                  set((x) => {
                    [x.w, x.hh] = [x.hh, x.w];
                    if (e.target.checked) x.rot = 90;
                    else delete x.rot;
                  })
                }
              />{' '}
              横倒し（90度回転：幅と高さを入れ替え）
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={it.unk} onChange={(e) => set((x) => (x.unk = e.target.checked), true)} /> 寸法は仮（未確認）
          </label>
          <label className="check">
            <input type="checkbox" checked={it.numbered} onChange={(e) => set((x) => (x.numbered = e.target.checked))} /> 番号（{no ? `今は ${no}` : 'なし'}）を付けて機器表に載せる
          </label>
          {cat?.note && <p className="hint">{cat.note}</p>}
          {it.dev && <p className="hint">寸法を直すと、同じ型番の次の 1 台にも使います。</p>}
        </Section>
      )}
      <button
        className="danger wide"
        onClick={() => {
          editRack((x) => removeEntry(x, it.id));
          onSelect(null);
        }}
      >
        外す
      </button>
    </>
  );
}

function RackSettings({ r }: { r: RackDoc }) {
  const set = (fn: (x: RackDoc) => Result) => editRack(fn);
  return (
    <>
      <MetaPanel />
      <Section title="ラック">
        <label className="field">
          <span>よく使うラック</span>
          <select
            value={FRAMES.findIndex((f) => f.model === r.frame.model)}
            onChange={(e) => {
              const f = FRAMES[+e.target.value];
              if (f) set((x) => void (x.frame = { ...f }));
            }}
          >
            <option value={-1}>（自分で入れる）</option>
            {FRAMES.map((f, i) => (
              <option key={f.model} value={i}>
                {f.maker} {f.model}（{f.u}U）
              </option>
            ))}
          </select>
        </label>
        <TextField label="メーカー" value={r.frame.maker} onCommit={(v) => set((x) => void (x.frame.maker = v))} />
        <TextField label="型番" value={r.frame.model} onCommit={(v) => set((x) => void (x.frame.model = v))} />
        <div className="grid2">
          <NumField
            label="高さ（U）"
            value={r.frame.u}
            min={4}
            onCommit={(v) =>
              set((x) => {
                const n = Math.max(4, Math.min(60, Math.round(v)));
                const over = rackItems(x).filter((it) => it.u + it.h - 1 > n);
                if (over.length) return `上の${over.length}台がはみ出すから、先に下ろしてな`;
                x.frame.u = n;
              })
            }
          />
          <NumField label="前レールの位置 mm" value={r.frame.rf} onCommit={(v) => set((x) => void (x.frame.rf = Math.max(0, v)))} />
          <NumField label="幅 W mm" value={r.frame.w} onCommit={(v) => set((x) => void (x.frame.w = Math.max(500, v)))} />
          <NumField label="奥行 D mm" value={r.frame.d} onCommit={(v) => set((x) => void (x.frame.d = Math.max(100, v)))} />
          <NumField label="高さ H mm" value={r.frame.h} onCommit={(v) => set((x) => void (x.frame.h = Math.max(200, v)))} />
        </div>
      </Section>
      <Section title="図面に入れるもの">
        {(
          [
            ['side', '側面図', true],
            ['person', '人（身長170cm）', true],
            ['cap', 'ラックの型番（正面図の下）', true],
            ['dim', '機器表に寸法の列', false],
            ['tb', '表題欄（作成者・日付・備考）', false],
          ] as const
        ).map(([k, t, on]) => (
          <label key={k} className="check">
            <input type="checkbox" checked={r[k] ?? on} onChange={(e) => set((x) => void (x[k] = e.target.checked))} /> {t}
          </label>
        ))}
        {r.tb && (
          <>
            <TextField label="作成者" value={r.author ?? ''} onCommit={(v) => set((x) => void (x.author = v))} />
            <TextField label="日付" value={r.date ?? ''} onCommit={(v) => set((x) => void (x.date = v))} />
            <TextField label="備考" value={r.note ?? ''} onCommit={(v) => set((x) => void (x.note = v))} />
          </>
        )}
      </Section>
    </>
  );
}

function Drawing({ r, title, prefix, className, onClick }: { r: RackDoc; title: string; prefix: string; className: string; onClick?: () => void }) {
  const svg = useMemo(() => drawingSVG(r, { title }, prefix), [r, title, prefix]);
  return <div className={className} onClick={onClick} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/* ---------- ボード全体 ---------- */

export function RackBoard({ notice }: { notice: ReactNode }) {
  const doc = useStore((s) => s.doc);
  const others = useStore((s) => s.others);
  const viewing = useStore((s) => !!s.viewing);
  const r = useMemo(() => rackOf(doc), [doc]);
  const units = useMemo(() => rackUnits(others), [others]);
  const needs = useMemo(() => rackNeeds(r, units), [r, units]);
  const lost = useMemo(() => orphans(r, units), [r, units]);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState<'edit' | 'drawing'>('edit');

  // 系統図で名前・型番が変わったら、置いた方にもそろえる（1 手には数えない）。
  useEffect(() => {
    if (viewing) return;
    const next = syncNames(r, units);
    if (next) useStore.getState().mutate((d) => ({ ...d, rack: next }), false);
  }, [r, units, viewing]);

  const found = sel ? findEntry(r, sel) : null;
  const place = (t: DropTarget) => {
    const d = dragging;
    if (!d) return;
    let s: string | null;
    if ('id' in d) {
      const place = !t ? null : 'on' in t ? `on:${t.on}` : 'dev' in t ? `dev:${t.dev}` : 'zone' in t ? `zone:${t.zone}` : 'shelf' in t ? `shelf:${t.shelf}` : 'rack';
      if (!place) return;
      s = editRack((x) => moveEntry(x, d.id, place, t && 'u' in t ? t.u : undefined));
    } else s = editRack((x) => placeNew(x, entryFrom(x, d.src), t, d.shelfKey));
    if (s) setSel(s);
  };
  const addUnit = (u: RackUnit) => {
    const dm = dimsFor(u.model, u.name, r.models, u.category);
    const s = editRack((x) => placeNew(x, entryFrom(x, { unit: u }), null, dm.shelf));
    if (s) setSel(s);
  };
  const addAcc = (a: Accessory) => {
    const s = editRack((x) => placeNew(x, entryFrom(x, { acc: a }), null));
    if (s) setSel(s);
  };

  // Delete で外す、↑↓ で 1U ずつ（文字を打っている欄では効かない）。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!sel || isField(e.target) || view !== 'edit' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('.modal-bg')) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        editRack((x) => removeEntry(x, sel));
        setSel(null);
      } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && r.items.some((i) => i.id === sel && i.zone === 'rack')) {
        e.preventDefault();
        editRack((x) => nudge(x, sel, e.key === 'ArrowUp' ? 1 : -1));
      } else if (e.key === 'Escape') setSel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sel, view, r]);

  const is = issues(r);
  return (
    <div className="rk-board">
      <LeftPanel needs={needs} lost={lost} project={doc.meta.project?.trim() ?? ''} onAddUnit={addUnit} onAddAcc={addAcc} />
      <section className="rk-center">
        <div className="rk-tabs" role="tablist">
          <button role="tab" aria-selected={view === 'edit'} className={view === 'edit' ? 'on' : ''} onClick={() => setView('edit')}>
            並べる
          </button>
          <button role="tab" aria-selected={view === 'drawing'} className={view === 'drawing' ? 'on' : ''} onClick={() => setView('drawing')}>
            図面
          </button>
          <span className="grow" />
          {viewing && <span className="hint">履歴の版を表示中（編集できません）</span>}
        </div>
        {view === 'edit' ? (
          <div className="rk-scroll">
            <fieldset className="plain" disabled={viewing}>
              <RackEditor r={r} sel={sel} onSelect={setSel} place={place} />
            </fieldset>
            {is.length ? (
              <div className="rk-warn">
                <b>収まりチェック：{is.length}件</b>
                <ul>
                  {is.map(([id, t], i) => (
                    <li key={i}>
                      {id ? (
                        <button className="link" onClick={() => setSel(id)}>
                          {t}
                        </button>
                      ) : (
                        t
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rk-ok">収まりチェック：横幅・高さ・奥行きとも収まってます</div>
            )}
          </div>
        ) : (
          <div className="rk-scroll rk-sheet">
            <Drawing r={r} title={doc.meta.title} prefix="rdb" className="rk-paper" />
            <p className="hint">書き出し（右上）で PDF・PNG・SVG にできます。</p>
          </div>
        )}
        {notice}
      </section>
      <aside className="inspector rk-side">
        <fieldset className="plain" disabled={viewing}>
          {found ? <EntryPanel key={found.it.id} r={r} it={found.it} parent={found.parent} onSelect={setSel} /> : <RackSettings r={r} />}
        </fieldset>
        {view === 'edit' && (
          <Section title="図面" note="クリックで大きく">
            <Drawing r={r} title={doc.meta.title} prefix="rdp" className="rk-preview" onClick={() => setView('drawing')} />
          </Section>
        )}
      </aside>
    </div>
  );
}
