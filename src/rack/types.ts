/**
 * ラック図ボード（kind: 'rack'）のデータ。ボードの `rack` に入る。
 *
 * 寸法はすべて mm。ラックの U は下から 1, 2, 3 …（1U = 44.45mm、穴 3 つで 1U）。
 * 機材は 1 台ずつ 1 つの項目で、まとめて「×3」にはしない。
 */

/** どこに置いてあるか：ラックの中・天板の上・ラックの側面・床（ラックの底）。 */
export type RackZone = 'rack' | 'top' | 'side' | 'floor';

/**
 * 描き方。ラックに付ける機材（rack）は panel / switch / amp / power / vent / blank / cable、
 * 置くだけの機材（box）は box / router / laptop / laptopc / deck / switchbox / mixer / tower / ups。
 */
export type RackDrawType = string;

export interface RackEntry {
  id: string;
  /** rack: ラックに直接付ける（U 単位）。box: 棚などに置くだけ。shelf: 棚板（中に box が載る）。 */
  kind: 'rack' | 'box' | 'shelf';
  /** 機器表に出る名前と型番。 */
  name: string;
  model: string;
  /** 図の中に書く短い文字（GT-BE98 など）。 */
  label: string;
  type: RackDrawType;
  /** 番号を付けて機器表に載せる（棚板・ブランクパネルは既定で載せない）。 */
  numbered: boolean;
  /** 寸法が仮（未確認）。図では側面を点線にして、表の下に注記を出す。 */
  unk: boolean;
  /** 正面図（RACK_ART のキー）。 */
  art?: string;
  /** 横倒し（90 度回転）：w と hh は回したあとの幅・高さ。正面図は元の向きの絵を回して描く。 */
  rot?: 90;
  /** 正面の向きを選べる機材の、どの面か（catalog の faces の番号）。 */
  face?: number;
  /** 系統図の機材のどの 1 台か（rackUnits のキー）。系統図にない物（棚板・パネル）は持たない。 */
  dev?: string;
  zone: RackZone;
  /** ラックの中：一番下の U。 */
  u: number;
  /** 高さ（U）。rack と shelf だけ。shelf は上に空けておく分も含む。 */
  h: number;
  /** 幅・高さ・奥行（mm）。 */
  w: number;
  hh: number;
  d: number;
  /** 天板の上・床置き・側面：前からの位置（mm、側面図）。 */
  fo: number;
  /** 側面：床からの高さ（mm）。 */
  z: number;
  /** 棚の上で、ほかの機材の上に重ねたとき：土台の機材の id。 */
  on?: string;
  /** 棚板：奥行・板の厚み（mm）・金具の高さ（U、未設定は h と同じ）。 */
  sd?: number;
  tray?: number;
  hw?: number;
  /** スライド式の棚板：引き出す分のゆとりとして、金具の上に 1U 空ける（h = hw + 1）。その 1U には機材を入れない。 */
  slide?: boolean;
  /** 板なしで、ラックに付けた機材（この id）の上にじかに置いている。 */
  direct?: string;
  /** 棚板に載っている機材。 */
  contents?: RackEntry[];
}

export interface RackFrame {
  maker: string;
  model: string;
  /** 何 U か。 */
  u: number;
  /** 外寸（mm）。 */
  w: number;
  d: number;
  h: number;
  /** 前のマウントレールが前面から何 mm 奥か（奥行の収まりを見る）。 */
  rf: number;
}

/** 型番ごとに覚えた寸法（ボードの上で直したもの）。同じ型番の次の 1 台にも使う。 */
export interface RackModelDims {
  kind: 'rack' | 'box';
  h?: number;
  w: number;
  hh: number;
  d: number;
  type: RackDrawType;
  art?: string;
  label?: string;
  unk?: boolean;
}

export interface RackDoc {
  frame: RackFrame;
  items: RackEntry[];
  /** 図面の作成者・日付・備考（表題欄）。 */
  author?: string;
  date?: string;
  note?: string;
  /** 図面に入れるもの（未設定は cap・side・person が入り、tb・dim は入らない）。 */
  tb?: boolean;
  cap?: boolean;
  side?: boolean;
  dim?: boolean;
  person?: boolean;
  /** 型番（小文字・空白なし）ごとの寸法。 */
  models?: Record<string, RackModelDims>;
}
