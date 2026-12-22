import { describe, expect, it } from 'vitest';
import { boardImage } from '../src/export/exporters';
import { drawingSVG } from '../src/rack/drawing';
import { emptyRack, entryFrom, findEntry, setSlide, shelfClear, swapShelf, fits, floorU, issues, moveEntry, needU, numbers, placeNew, rackNeeds, rackUnits, removeEntry, syncNames } from '../src/rack/model';
import { ACCESSORIES } from '../src/rack/catalog';
import type { DeviceNode, Doc } from '../src/model/types';
import { blank } from './helpers';

const device = (id: string, text: string, maker: string, model: string, p: Partial<DeviceNode> = {}): DeviceNode => ({ id, type: 'device', x: 0, y: 0, w: 160, h: 0, text, maker, model, category: '', note: '', ports: [], ...p });

const system = (): Doc => ({
  ...blank(),
  id: 'sys',
  nodes: [
    device('hd', 'Disc Recorder', 'Blackmagic', 'HyperDeck Studio HD Mini', { qty: 4 }),
    device('dbx', 'Crossover', 'dbx', '223xs'),
    device('mix', 'Mixer', 'MACKIE', 'MIX5'),
    device('ups', 'UPS', 'OMRON', 'BN100T'),
    device('wall', '会場電源', '', '', { venue: true }),
  ],
});
const acc = (k: string) => ACCESSORIES.find((a) => a.k === k)!;

describe('rack board', () => {
  it('lists the system board devices one unit at a time, leaving out the venue', () => {
    const units = rackUnits([system()]);
    expect(units.map((u) => u.name)).toEqual(['Disc Recorder（①）', 'Disc Recorder（②）', 'Disc Recorder（③）', 'Disc Recorder（④）', 'Crossover', 'Mixer', 'UPS']);
    const r = emptyRack();
    const need = rackNeeds(r, units).find((n) => n.name === 'Disc Recorder')!;
    expect(need.left).toHaveLength(4);
    placeNew(r, entryFrom(r, { unit: need.left[0] }), null, 'shtx');
    expect(rackNeeds(r, units).find((n) => n.name === 'Disc Recorder')!.left).toHaveLength(3);
  });

  it('takes the size of a known model, and counts the shelf board in the height', () => {
    const units = rackUnits([system()]);
    const r = emptyRack();
    const dbx = entryFrom(r, { unit: units.find((u) => u.name === 'Crossover')! });
    expect([dbx.kind, dbx.h, dbx.art]).toEqual(['rack', 1, 'dbx']);
    // 43mm on a 2mm board is more than 1U; 42.4mm is not; a HyperDeck on a Teranex shelf (no board) is 1U.
    expect(needU(43)).toBe(2);
    expect(needU(42.4)).toBe(1);
    expect(needU(44.2, 0)).toBe(1);
    const mix = entryFrom(r, { unit: units.find((u) => u.name === 'Mixer')! });
    placeNew(r, mix, null);
    expect(findEntry(r, mix.id)!.parent!.h).toBe(2);
    expect(issues(r)).toEqual([]);
  });

  it('numbers a shelf and what is on it as one', () => {
    const r = emptyRack();
    const units = rackUnits([system()]);
    for (const u of units.filter((x) => x.name.startsWith('Disc'))) placeNew(r, entryFrom(r, { unit: u }), null, 'shtx');
    const nums = numbers(r);
    const shelf = r.items.find((i) => i.kind === 'shelf')!;
    expect(new Set(shelf.contents!.map((c) => nums[c.id])).size).toBe(1);
    expect(drawingSVG(r, { title: 't' })).toContain('Recorder（①）');
  });

  it('keeps the rack units above a floor-standing UPS free', () => {
    const r = emptyRack();
    const ups = entryFrom(r, { unit: rackUnits([system()]).find((u) => u.name === 'UPS')! });
    placeNew(r, ups, { zone: 'floor' });
    expect(floorU(r)).toBe(4);
    expect(fits(r, 4, 1)).toBe(false);
    expect(fits(r, 5, 1)).toBe(true);
    const blankPanel = entryFrom(r, { acc: acc('b1') });
    expect('error' in placeNew(r, blankPanel, { u: 2 })).toBe(true);
  });

  it('puts a box straight on top of a rack device, and takes the bare stand away with the box', () => {
    const r = emptyRack();
    const dev = entryFrom(r, { acc: acc('g1') });
    placeNew(r, dev, { u: 10 });
    const box = entryFrom(r, { acc: acc('gb') });
    const res = placeNew(r, box, { dev: dev.id });
    expect('sel' in res).toBe(true);
    const stand = findEntry(r, box.id)!.parent!;
    expect([stand.direct, stand.u]).toEqual([dev.id, 11]);
    moveEntry(r, box.id, 'zone:top');
    expect(r.items.some((i) => i.direct)).toBe(false);
    removeEntry(r, dev.id);
    expect(r.items.map((i) => i.id)).toEqual([box.id]);
  });

  it('follows a name changed on the system board', () => {
    const sys = system();
    const r = emptyRack();
    placeNew(r, entryFrom(r, { unit: rackUnits([sys]).find((u) => u.name === 'Crossover')! }), null);
    const renamed: Doc = { ...sys, nodes: sys.nodes.map((n) => (n.id === 'dbx' ? { ...n, text: 'Crossover（LPF）' } : n)) };
    const next = syncNames(r, rackUnits([renamed]))!;
    expect(next.items[0].name).toBe('Crossover（LPF）');
    expect(syncNames(next, rackUnits([renamed]))).toBeNull();
  });

  it('writes every model number in full in the table, folding long ones', () => {
    const r = emptyRack();
    const units = rackUnits([system()]);
    for (const u of units) placeNew(r, entryFrom(r, { unit: u }), null, 'shtx');
    const box = entryFrom(r, { acc: acc('gb') });
    box.model = 'Blackmagic Design Mini Converter SDI Distribution 4K Extra Long Model Name';
    placeNew(r, box, { zone: 'side' });
    const svg = drawingSVG(r, { title: 't' });
    expect(svg).not.toContain('…');
    expect(svg).toContain('Blackmagic');
    expect(svg).toContain('Long');
  });

  it('tells the same devices apart with ①②… in the table', () => {
    const r = emptyRack();
    for (let i = 0; i < 3; i++) {
      const g = entryFrom(r, { acc: acc('g1') });
      g.name = 'Power Conditioner';
      g.model = 'TASCAM AV-P2803';
      placeNew(r, g, null);
    }
    const svg = drawingSVG(r, { title: 't' });
    for (const c of ['①', '②', '③']) expect(svg).toContain(`Power Conditioner（${c}）`);
  });

  it('lets a box stand out of a 1U shelf when the unit above is free', () => {
    const r = emptyRack();
    const sh = entryFrom(r, { acc: acc('sh1') });
    placeNew(r, sh, { u: 10 });
    const box = entryFrom(r, { acc: acc('gb') });
    box.hh = 44.2;
    placeNew(r, box, { shelf: sh.id });
    expect(issues(r)).toEqual([]);
    placeNew(r, entryFrom(r, { acc: acc('b1') }), { u: 11 });
    expect(issues(r).map((x) => x[0])).toContain(box.id);
  });

  it('changes just the shelf board, keeping what is on it', () => {
    const r = emptyRack();
    const sh = entryFrom(r, { acc: acc('sh1') });
    placeNew(r, sh, { u: 10 });
    const box = entryFrom(r, { acc: acc('gb') });
    placeNew(r, box, { shelf: sh.id });
    expect(swapShelf(r, sh.id, 'shs1')).toBeNull();
    expect([sh.u, sh.h, sh.slide, sh.contents!.map((c) => c.id)]).toEqual([10, 2, true, [box.id]]);
    placeNew(r, entryFrom(r, { acc: acc('b1') }), { u: 12 });
    expect(swapShelf(r, sh.id, 'sh3')).toBeNull();
    expect([sh.u, sh.h]).toEqual([9, 3]);
    // dropping a library shelf on a shelf swaps it too
    expect('sel' in placeNew(r, entryFrom(r, { acc: acc('sh1') }), { shelf: sh.id })).toBe(true);
    expect([sh.u, sh.h, sh.slide]).toEqual([9, 1, undefined]);
  });

  it('draws a box laid on its side turned by 90 degrees', () => {
    const r = emptyRack();
    const sh = entryFrom(r, { acc: acc('sh2') });
    placeNew(r, sh, { u: 10 });
    const box = entryFrom(r, { acc: acc('gb') });
    Object.assign(box, { w: 38, hh: 80, rot: 90 });
    placeNew(r, box, { shelf: sh.id });
    expect(issues(r)).toEqual([]);
    expect(drawingSVG(r, { title: 't' })).toContain('rotate(90)');
  });

  it('keeps 1U free above a slide shelf', () => {
    const r = emptyRack();
    const sh = entryFrom(r, { acc: acc('shs1') });
    placeNew(r, sh, { u: 20 });
    expect([sh.u, sh.h, sh.slide]).toEqual([19, 2, true]);
    expect(shelfClear(sh)).toBeCloseTo(42.45);
    const plain = entryFrom(r, { acc: acc('sh1') });
    placeNew(r, plain, { u: 10 });
    placeNew(r, entryFrom(r, { acc: acc('b1') }), { u: 11 });
    expect(setSlide(r, plain.id, true)).toMatch(/空きがない/);
    expect(setSlide(r, sh.id, false)).toBeNull();
    expect(r.items.find((i) => i.id === sh.id)!.h).toBe(1);
  });

  it('exports the drawing as the board picture', () => {
    const doc: Doc = { ...blank(), kind: 'rack', rack: emptyRack() };
    const img = boardImage(doc, true);
    expect([img.w, img.h]).toEqual([1123, 794]);
    expect(img.svg.startsWith('<svg')).toBe(true);
  });
});
