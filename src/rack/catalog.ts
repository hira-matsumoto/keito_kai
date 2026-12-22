import type { RackDrawType, RackEntry, RackFrame, RackModelDims } from './types';

/** 1U の高さ（mm）と、19 インチラックの中で棚に使える横幅（mm）。 */
export const UMM = 44.45;
export const INNER = 450;
/** 19 インチのパネル幅（mm）。 */
export const PANEL = 482.6;

/**
 * 寸法を知っている機材。型番や名前に keys のどれかが入っていたらこれを使う。
 * 寸法はメーカー・販売店の公開値（mm）。unk は未確認・推定。
 */
export interface CatalogItem {
  keys: string[];
  kind: 'rack' | 'box';
  name: string;
  model: string;
  /** ラックに付ける機材の高さ（U）。 */
  h?: number;
  w?: number;
  hh?: number;
  d: number;
  type: RackDrawType;
  art?: string;
  label?: string;
  unk?: boolean;
  note?: string;
  /** 前に向ける面を選べる機材の、面ごとの正面図と寸法。 */
  faces?: { art: string; w: number; d: number; t: string }[];
  /** 載せるのに向いた棚（Teranex Mini 棚など）。 */
  shelf?: string;
}

export const CATALOG: CatalogItem[] = [
  { keys: ['gt-be98', 'rog rapture'], kind: 'box', name: 'Wi-Fiルーター', model: 'ASUS ROG Rapture GT-BE98', w: 350, hh: 221, d: 350, type: 'router', art: 'gt', label: 'GT-BE98' },
  { keys: ['tb4adp10gbe', 'owc'], kind: 'box', name: 'Thunderbolt4 10G Ethernet Adapter', model: 'OWC TB4ADP10GBE', w: 80, hh: 38, d: 126, type: 'box', art: 'owc', label: 'OWC' },
  { keys: ['m5stack'], kind: 'box', name: 'M5Stack', model: 'M5Stack', w: 54, hh: 18, d: 54, type: 'box', label: 'M5', unk: true, note: 'Basic 想定の 54×54×18。機種を確認' },
  { keys: ['qsw-m408', 'qsw'], kind: 'box', name: 'Ethernet Switching hub', model: 'QNAP QSW-M408-4C', w: 290, hh: 42.4, d: 127, type: 'switchbox', art: 'qsw', label: 'QSW-M408-4C', note: '卓上型（ラック金具なし）' },
  { keys: ['gss108'], kind: 'box', name: 'Ethernet Switching hub', model: 'NETGEAR GSS108E', w: 158, hh: 29, d: 101, type: 'switchbox', label: 'GSS108E', unk: true, note: '寸法未確認。仮に GS108E の値' },
  { keys: ['alienware'], kind: 'box', name: 'ノートPC', model: 'Dell Alienware 16 Area-51', w: 365, hh: 28.5, d: 290, type: 'laptopc', label: 'Alienware', note: 'Dell 公称：幅 365・奥行 290・高さ最大 28.5（閉じた状態）。開いて置くなら描き方を「ノートPC（開いた状態）」に' },
  { keys: ['hyperdeck'], kind: 'box', name: 'Disc Recorder', model: 'Blackmagic HyperDeck Studio HD Mini', w: 140, hh: 44.2, d: 176.8, type: 'deck', art: 'hd', note: '1/3 ラック幅。Teranex Mini 棚に 3 台', shelf: 'shtx' },
  { keys: ['sdi distribution', '分配'], kind: 'box', name: 'SDI Distribution', model: 'Blackmagic Mini Converter SDI Distribution', w: 92, hh: 23, d: 115, type: 'box', art: 'mini', label: 'BMD', unk: true, note: 'SDI to Audio と同じ筐体と想定' },
  { keys: ['sdi to audio', 'sdi-audio', 'mini converter'], kind: 'box', name: 'SDI to Audio', model: 'Blackmagic Mini Converter SDI to Audio', w: 92, hh: 23, d: 115, type: 'box', art: 'mini', label: 'BMD' },
  {
    keys: ['ode mk3', 'enttec ode'],
    kind: 'box',
    name: 'DMX Node',
    model: 'ENTTEC ODE MK3',
    w: 58,
    hh: 40,
    d: 129,
    type: 'box',
    art: 'ode',
    label: 'ODE',
    note: '公称 129×58×40',
    faces: [
      { art: 'ode', w: 58, d: 129, t: 'DMX端子の面を前' },
      { art: 'odee', w: 58, d: 129, t: '電源・Ethernetの面を前' },
      { art: 'odeside', w: 134, d: 58, t: '長い辺を前（端子は左右）' },
    ],
  },
  { keys: ['mix5'], kind: 'box', name: 'Mixer', model: 'MACKIE MIX5', w: 140, hh: 43, d: 196, type: 'mixer', art: 'mix5', label: 'MIX5' },
  { keys: ['luminode'], kind: 'rack', name: 'DMX Processor', model: 'LUMINEX LumiNode 12', h: 1, d: 150, type: 'panel', art: 'lum' },
  { keys: ['xr18'], kind: 'rack', name: 'Digital Mixer', model: 'BEHRINGER X AIR XR18', h: 3, d: 149, type: 'panel', art: 'xr18', label: 'XR18', note: 'ラック金具付属。本体幅 333' },
  { keys: ['223xs', '233xs'], kind: 'rack', name: 'Crossover', model: 'dbx 223xs', h: 1, d: 175, type: 'panel', art: 'dbx' },
  { keys: ['powerzone', 'blaze'], kind: 'rack', name: 'Amplifier', model: 'Blaze Audio PowerZone Connect 508', h: 1, d: 320, type: 'amp', art: 'blz', note: '本体幅 439。ラック金具は別売' },
  { keys: ['cpx500'], kind: 'rack', name: 'Amplifier', model: 'CLASSIC PRO CPX500', h: 2, d: 253, type: 'amp', art: 'cpx', note: '取っ手・後ろ金具は含まない奥行' },
  { keys: ['av-p2803'], kind: 'rack', name: 'Power Conditioner', model: 'TASCAM AV-P2803', h: 1, d: 300, type: 'power', art: 'tas', unk: true, note: '奥行未確認' },
  { keys: ['bn100t'], kind: 'box', name: 'UPS', model: 'OMRON BN100T', w: 172, hh: 225, d: 415, type: 'ups', art: 'ups', note: '公称 W172×D415×H225、ゴム足 12mm、約 21kg' },
];

/** 型番の覚え方：小文字にして空白を詰める。 */
export const modelKey = (model: string): string => model.toLowerCase().replace(/\s+/g, '');

/** 型番・名前から、知っている機材を探す。 */
export function catalogFor(model: string, name = ''): CatalogItem | null {
  const hay = `${model} ${name}`.toLowerCase();
  if (!hay.trim()) return null;
  return CATALOG.find((c) => c.keys.some((k) => hay.includes(k))) ?? null;
}

/**
 * ラック図のライブラリに出す部品（系統図にない物）：棚板・パネル・汎用の機材。
 * 系統図の機材は、左の「入れる機材」から置く。
 */
export interface Accessory {
  k: string;
  group: string;
  kind: 'rack' | 'box' | 'shelf';
  name: string;
  h?: number;
  w?: number;
  hh?: number;
  d?: number;
  sd?: number;
  tray?: number;
  /** 棚板の金具の高さ（U）と、スライド式か（金具の上に 1U 空ける）。 */
  hw?: number;
  slide?: boolean;
  type: RackDrawType;
  /** 番号を付けない（機器表に載せない）。 */
  off?: boolean;
  model?: string;
}

export const ACCESSORIES: Accessory[] = [
  { k: 'sh1', group: '棚板・ラックスタンド', kind: 'shelf', name: '1U 棚板', h: 1, sd: 350, tray: 2, type: 'shelf' },
  { k: 'sh2', group: '棚板・ラックスタンド', kind: 'shelf', name: '2U 棚板', h: 2, sd: 350, tray: 2, type: 'shelf' },
  { k: 'sh3', group: '棚板・ラックスタンド', kind: 'shelf', name: '3U 棚板', h: 3, sd: 350, tray: 2, type: 'shelf' },
  { k: 'shs1', group: '棚板・ラックスタンド', kind: 'shelf', name: '1U スライド棚', h: 2, hw: 1, slide: true, sd: 350, tray: 2, type: 'shelf' },
  { k: 'shs2', group: '棚板・ラックスタンド', kind: 'shelf', name: '2U スライド棚', h: 3, hw: 2, slide: true, sd: 350, tray: 2, type: 'shelf' },
  { k: 'shtx', group: '棚板・ラックスタンド', kind: 'shelf', name: 'Teranex Mini Rack Shelf（1U・1/3幅×3）', model: 'Blackmagic Teranex Mini Rack Shelf', h: 1, sd: 213, tray: 0, type: 'shelf' },
  { k: 'b1', group: 'パネル類', kind: 'rack', name: '1U ブランクパネル', h: 1, d: 10, type: 'blank', off: true },
  { k: 'b2', group: 'パネル類', kind: 'rack', name: '2U ブランクパネル', h: 2, d: 10, type: 'blank', off: true },
  { k: 'v1', group: 'パネル類', kind: 'rack', name: '1U 通気パネル', h: 1, d: 10, type: 'vent', off: true },
  { k: 'cm', group: 'パネル類', kind: 'rack', name: 'ケーブルマネージャー', h: 1, d: 80, type: 'cable', off: true },
  { k: 'g1', group: '系統図にない機材', kind: 'rack', name: '1U 機器', h: 1, d: 300, type: 'panel' },
  { k: 'g2', group: '系統図にない機材', kind: 'rack', name: '2U 機器', h: 2, d: 300, type: 'panel' },
  { k: 'gb', group: '系統図にない機材', kind: 'box', name: '置くだけの機材', w: 200, hh: 50, d: 200, type: 'box' },
];

export const RACK_TYPES: [string, string][] = [
  ['panel', '汎用機器'],
  ['switch', 'スイッチ'],
  ['amp', 'アンプ'],
  ['power', '電源・パワコン'],
  ['vent', '通気パネル'],
  ['blank', 'ブランクパネル'],
  ['cable', 'ケーブルマネージャー'],
];
export const BOX_TYPES: [string, string][] = [
  ['box', '箱'],
  ['router', 'ルーター（アンテナ付き）'],
  ['laptop', 'ノートPC（開いた状態）'],
  ['laptopc', 'ノートPC（閉じた状態）'],
  ['deck', 'レコーダー'],
  ['switchbox', '卓上スイッチ'],
  ['mixer', '卓上ミキサー'],
  ['tower', 'タワー（汎用）'],
  ['ups', 'UPS（オムロン BN系の正面）'],
];

/** 新しいラック図の最初のラック。 */
export const DEFAULT_FRAME: RackFrame = { maker: '日東工業', model: 'FSN60-620EKN', u: 42, w: 598, d: 600, h: 2000, rf: 50 };

/** 知っているラック（型番を選ぶと寸法が入る）。 */
export const FRAMES: RackFrame[] = [DEFAULT_FRAME];

/** 型番・名前から決まる、置くときの寸法と描き方。覚えた寸法 → 知っている機材 → 仮の箱の順。 */
export function dimsFor(model: string, name: string, models: Record<string, RackModelDims> | undefined, category = ''): RackModelDims & { note?: string; shelf?: string; faces?: CatalogItem['faces'] } {
  const own = model.trim() ? models?.[modelKey(model)] : undefined;
  const cat = catalogFor(model, name);
  if (own) return { ...own, note: cat?.note, shelf: cat?.shelf, faces: cat?.faces };
  if (cat)
    return cat.kind === 'rack'
      ? { kind: 'rack', h: cat.h ?? 1, w: PANEL, hh: (cat.h ?? 1) * UMM, d: cat.d, type: cat.type, art: cat.art, label: cat.label, unk: cat.unk, note: cat.note }
      : { kind: 'box', w: cat.w ?? 200, hh: cat.hh ?? 50, d: cat.d, type: cat.type, art: cat.art, label: cat.label, unk: cat.unk, note: cat.note, shelf: cat.shelf, faces: cat.faces };
  // 知らない機材は仮の箱。名前や区分からそれらしい描き方だけ選ぶ（寸法は置いてから直す）。
  const t = `${name} ${category}`.toLowerCase();
  const type = /ups/.test(t) ? 'ups' : /pc|ノート|laptop|mac/.test(t) ? 'laptopc' : /switch|スイッチ|hub|ハブ/.test(t) ? 'switchbox' : /mixer|ミキサー/.test(t) ? 'mixer' : /router|ルーター|wi-?fi/.test(t) ? 'router' : 'box';
  return { kind: 'box', w: 200, hh: 50, d: 200, type, unk: true };
}

/** 置いた機材の寸法を型番のぶんとして覚える形。 */
export const dimsOf = (e: RackEntry): RackModelDims => ({
  kind: e.kind === 'rack' ? 'rack' : 'box',
  ...(e.kind === 'rack' ? { h: e.h } : {}),
  w: e.w,
  hh: e.hh,
  d: e.d,
  type: e.type,
  art: e.art,
  label: e.label || undefined,
  unk: e.unk || undefined,
});
