import type { AlphaMask } from "@/types/student";

/*
 * 스티커 모양 맞춤 배치(packing)
 *
 * 1. 각 스티커의 알파 마스크(긴 변 64칸)로 거리장(distance field)을 만듭니다.
 *    → "모양에서 몇 칸 떨어져 있는가"를 모든 칸에 대해 알 수 있음
 * 2. 거리 ≤ (간격 + 이름 띠) 인 영역 = 그 스티커가 차지하는 발자국(footprint)
 *    이름을 위쪽에 한 번만 쓸 때("once")는 둘레 전체가 아니라 이름 글자가 실제로 놓이는 짧은 호만 더 차지합니다.
 *    → 이름이 있어도 이름 없을 때처럼 촘촘하게 모임
 * 3. 화면을 작은 격자로 나누고, 스티커를 랜덤 순서·랜덤 크기로 하나씩
 *    "위에서부터 처음 들어갈 수 있는 자리(first-fit)"에 놓습니다. (워드 클라우드와 같은 방식)
 * 4. 이름 텍스트 경로는 거리장의 등고선(marching squares)을 매끄럽게 다듬어 만듭니다.
 */

export type DecodedMask = {
  width: number;
  height: number;
  bits: Uint8Array;
  fill: number; // 불투명 비율 (0~1)
};

export type LayoutInput = {
  id: string;
  aspect: number; // 스티커 이미지 가로/세로
  mask: DecodedMask;
  /** 이름 글자 폭(px, 대략). textMode "once"일 때 이름이 차지할 호의 길이 */
  textWidth?: number;
};

/** 고정 위치에 먼저 놓이는 요소(로고 등). 스티커가 이 모양을 피해서 배치됩니다. */
export type Obstacle = {
  left: number;
  top: number;
  width: number;
  height: number;
  mask: DecodedMask;
};

export type LayoutOptions = {
  width: number;
  obstacles?: Obstacle[];
  seed: number;
  /** 스티커 기울이기 최대 각도(도). 0이면 기울이지 않음 */
  maxTilt: number;
  /** 이름 텍스트 경로를 만들지 */
  withText: boolean;
  /** around: 이름이 둘레 전체를 돎(반복) → 둘레 전체에 띠를 둠 / once: 위쪽에 한 번 → 그 부분만 띠를 둠 */
  textMode?: "around" | "once";
  fontSize: number;
  /** 전체 스티커 크기 배율 (1 = 기본) */
  sizeScale: number;
  /** 크기 편차: 0 = 모두 같은 크기, 1 = 기본, 2 = 더 들쭉날쭉 */
  sizeVariance: number;
  /** 편차를 줘도 이 배율 아래·위로는 안 나감 (기본 크기 대비) */
  sizeMin: number;
  sizeMax: number;
  /** 스티커(이름띠 포함)끼리의 최소 간격(px) */
  gap: number;
  /** 스티커 가장자리(흰 테두리 포함)와 이름 사이 간격(px) */
  textOffset: number;
  /** 흰 테두리 두께(px). 스티커가 그만큼 커 보이므로 배치에 반영합니다. */
  outline: number;
  /** 스티커 사이 빈자리를 채울 낙서 그림들 (가로/세로 비율·최대 기울기) */
  doodles?: { aspect: number; tilt: number; mirror?: boolean }[];
};

export type PlacedSticker = {
  id: string;
  /** 요소(스티커 + 여백) 박스의 왼쪽 위 좌표와 크기 */
  left: number;
  top: number;
  boxWidth: number;
  boxHeight: number;
  /** 박스 안에서 스티커 이미지의 위치와 크기 */
  pad: number;
  width: number;
  height: number;
  rotation: number;
  /** 박스 좌표계의 SVG path (시계 방향, 이름이 바깥쪽에 놓임) */
  textPath: string | null;
  textPathLength: number;
  /** 이름 한 번 표시용: 경로상에서 가장 위쪽 지점까지의 길이 */
  textTopOffset: number;
  enterDelay: number;
};

/** 빈자리에 놓인 낙서 그림: 중심 좌표·크기·기울기 */
export type PlacedDoodle = {
  kind: number;
  /** 색 순번 (색 목록은 그리는 쪽에서) */
  tone: number;
  /** 좌우 반전해서 그림 */
  flip: boolean;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotation: number;
};

export type Layout = { items: PlacedSticker[]; doodles: PlacedDoodle[]; height: number };

const CLOSE_RADIUS = 16; // 이름을 표시할 때 메울 오목한 틈의 크기(px)
const OBSTACLE_GAP = 8; // 로고와 스티커 사이 추가 간격(px)
const INF = 1e20;

/* ───────────── 마스크 ───────────── */

export function decodeMask(mask: AlphaMask): DecodedMask {
  const raw = atob(mask.data);
  const total = mask.width * mask.height;
  const bits = new Uint8Array(total);
  let filled = 0;
  for (let i = 0; i < total; i++) {
    const bit = (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    bits[i] = bit;
    filled += bit;
  }
  return {
    width: mask.width,
    height: mask.height,
    bits,
    fill: Math.max(0.05, filled / total),
  };
}

/* ───────────── 난수 ───────────── */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────── 거리장 (Felzenszwalb–Huttenlocher EDT) ───────────── */

function edt1d(
  f: Float64Array,
  n: number,
  d: Float64Array,
  v: Int32Array,
  z: Float64Array,
) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    d[q] = (q - v[k]!) ** 2 + f[v[k]!]!;
  }
}

type DistanceField = {
  width: number;
  height: number;
  pad: number;
  dist: Float64Array;
};

/** 각 칸에서 가장 가까운 "채워진 칸"까지의 유클리드 거리(칸 단위) */
export function edt(filled: Uint8Array, w: number, h: number): Float64Array {
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = filled[i] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x]!;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y]!;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x]!);
  }
  return grid;
}

/** 마스크 둘레에 pad칸 여백을 두고, 각 칸에서 가장 가까운 불투명 칸까지의 거리(칸 단위) */
function distanceField(mask: DecodedMask, pad: number): DistanceField {
  const w = mask.width + pad * 2;
  const h = mask.height + pad * 2;
  const filled = new Uint8Array(w * h);
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if (mask.bits[y * mask.width + x]) filled[(y + pad) * w + x + pad] = 1;
    }
  }
  return { width: w, height: h, pad, dist: edt(filled, w, h) };
}

/**
 * 모폴로지 닫힘(closing): radius만큼 부풀렸다가 다시 깎아서 오목한 틈을 메웁니다.
 * L자·번개처럼 오목한 모양에서 이름이 안쪽 구석으로 파고들어 스티커를 덮는 것을 막습니다.
 */
function closeField(field: DistanceField, radius: number): DistanceField {
  const { width: w, height: h, dist } = field;
  const outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) outside[i] = dist[i]! > radius ? 1 : 0;
  const toOutside = edt(outside, w, h);
  const closed = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) closed[i] = toOutside[i]! > radius ? 1 : 0;
  return { ...field, dist: edt(closed, w, h) };
}

/* ───────────── 등고선 (marching squares) ───────────── */

type Point = [number, number];

/** 거리 = level 인 등고선 중 가장 큰 고리. 좌표는 거리장 칸 인덱스 기준 */
function contour(field: DistanceField, level: number): Point[] {
  const { width: w, height: h, dist } = field;
  const g = (x: number, y: number) => dist[y * w + x]! - level; // ≤ 0 이면 안쪽
  const points = new Map<number, Point>();
  const links = new Map<number, number[]>();

  const edgePoint = (x0: number, y0: number, x1: number, y1: number) => {
    const horizontal = y0 === y1;
    const key =
      ((horizontal ? y0 * w + Math.min(x0, x1) : Math.min(y0, y1) * w + x0) <<
        1) |
      (horizontal ? 0 : 1);
    if (!points.has(key)) {
      const a = g(x0, y0);
      const b = g(x1, y1);
      const t = a / (a - b);
      points.set(key, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
    return key;
  };
  const link = (a: number, b: number) => {
    (links.get(a) ?? links.set(a, []).get(a)!).push(b);
    (links.get(b) ?? links.set(b, []).get(b)!).push(a);
  };

  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const tl = g(x, y) <= 0;
      const tr = g(x + 1, y) <= 0;
      const br = g(x + 1, y + 1) <= 0;
      const bl = g(x, y + 1) <= 0;
      const code = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const top = () => edgePoint(x, y, x + 1, y);
      const right = () => edgePoint(x + 1, y, x + 1, y + 1);
      const bottom = () => edgePoint(x, y + 1, x + 1, y + 1);
      const left = () => edgePoint(x, y, x, y + 1);
      switch (code) {
        case 1:
        case 14:
          link(left(), bottom());
          break;
        case 2:
        case 13:
          link(bottom(), right());
          break;
        case 3:
        case 12:
          link(left(), right());
          break;
        case 4:
        case 11:
          link(top(), right());
          break;
        case 6:
        case 9:
          link(top(), bottom());
          break;
        case 7:
        case 8:
          link(left(), top());
          break;
        case 5:
          link(left(), top());
          link(bottom(), right());
          break;
        case 10:
          link(top(), right());
          link(left(), bottom());
          break;
      }
    }
  }

  // 선분들을 이어 고리로 만들고 가장 큰 것을 고릅니다.
  const visited = new Set<number>();
  let best: Point[] = [];
  let bestArea = 0;
  for (const start of links.keys()) {
    if (visited.has(start)) continue;
    const loop: Point[] = [];
    let prev = -1;
    let current = start;
    while (!visited.has(current)) {
      visited.add(current);
      loop.push(points.get(current)!);
      const next = (links.get(current) ?? []).find(
        (key) => key !== prev && !visited.has(key),
      );
      if (next === undefined) break;
      prev = current;
      current = next;
    }
    const area = Math.abs(signedArea(loop));
    if (area > bestArea) {
      bestArea = area;
      best = loop;
    }
  }
  return best;
}

function signedArea(points: Point[]) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[(i + 1) % points.length]!;
    sum += x0 * y1 - x1 * y0;
  }
  return sum / 2;
}

/** 모서리를 깎아 부드럽게 (Chaikin) */
function smooth(points: Point[], iterations: number) {
  let result = points;
  for (let it = 0; it < iterations; it++) {
    const next: Point[] = [];
    for (let i = 0; i < result.length; i++) {
      const [x0, y0] = result[i]!;
      const [x1, y1] = result[(i + 1) % result.length]!;
      next.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25]);
      next.push([x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
    }
    result = next;
  }
  return result;
}

/** 둘레를 step px 간격으로 고르게 다시 찍기 */
function resample(loop: Point[], step: number): Point[] {
  const result: Point[] = [];
  let carry = 0;
  for (let i = 0; i < loop.length; i++) {
    const [x0, y0] = loop[i]!;
    const [x1, y1] = loop[(i + 1) % loop.length]!;
    const length = Math.hypot(x1 - x0, y1 - y0);
    let t = carry;
    while (t < length) {
      result.push([
        x0 + ((x1 - x0) * t) / length,
        y0 + ((y1 - y0) * t) / length,
      ]);
      t += step;
    }
    carry = t - length;
  }
  return result;
}

/** 원형 이동평균: 뾰족한 꼭짓점 주변 글자가 뭉치지 않도록 곡률을 완만하게 */
function movingAverage(loop: Point[], radius: number): Point[] {
  const n = loop.length;
  if (n < radius * 2 + 1) return loop;
  return loop.map((_, i) => {
    let sx = 0;
    let sy = 0;
    for (let k = -radius; k <= radius; k++) {
      const [x, y] = loop[(i + k + n) % n]!;
      sx += x;
      sy += y;
    }
    return [sx / (radius * 2 + 1), sy / (radius * 2 + 1)] as Point;
  });
}

/** 텍스트용 경로: 시계 방향, 아래쪽에서 시작(위쪽이 경로 중간에 오도록) */
function buildTextPath(
  field: DistanceField,
  level: number,
  toBox: (p: Point) => Point,
) {
  let loop = contour(field, level);
  if (loop.length < 8) return null;
  loop = movingAverage(resample(smooth(loop, 2).map(toBox), 2), 4);
  if (signedArea(loop) < 0) loop.reverse(); // 화면 좌표(y 아래)에서 양수 = 시계 방향

  let bottom = 0;
  for (let i = 1; i < loop.length; i++)
    if (loop[i]![1] > loop[bottom]![1]) bottom = i;
  loop = [...loop.slice(bottom), ...loop.slice(0, bottom)];

  let length = 0;
  let topOffset = 0;
  let topY = Infinity;
  const along = [0]; // 각 점까지의 경로 길이
  let d = `M${loop[0]![0].toFixed(1)},${loop[0]![1].toFixed(1)}`;
  for (let i = 1; i <= loop.length; i++) {
    const [x0, y0] = loop[i - 1]!;
    const [x1, y1] = loop[i % loop.length]!;
    length += Math.hypot(x1 - x0, y1 - y0);
    if (i < loop.length) {
      along.push(length);
      d += `L${x1.toFixed(1)},${y1.toFixed(1)}`;
      if (y1 < topY) {
        topY = y1;
        topOffset = length;
      }
    }
  }
  return { d: d + "Z", length, topOffset, points: loop, along };
}

/**
 * once 모드에서 이름 글자가 차지하는 자리: 경로의 맨 위 지점을 가운데로 글자 폭만큼의 호를 따라
 * 바깥쪽(글자가 서는 쪽)으로 조금 옮긴 원들. 반지름 안의 칸은 다른 스티커가 못 들어옴.
 */
function nameGlyphArea(
  text: { points: Point[]; along: number[]; length: number; topOffset: number },
  textWidth: number,
  fontSize: number,
  gap: number,
) {
  const { points, along, length, topOffset } = text;
  const half = textWidth / 2 + fontSize * 0.4;
  const step = Math.max(2, fontSize * 0.35);
  const centers: number[] = [];
  let last = -Infinity;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    let delta = Math.abs(along[i]! - topOffset);
    delta = Math.min(delta, length - delta); // 닫힌 경로라 반대편으로 돌아가는 거리도
    if (delta > half) continue;
    if (Math.abs(along[i]! - last) < step && i > 0) continue;
    last = along[i]!;
    const [x0, y0] = points[(i - 1 + n) % n]!;
    const [x1, y1] = points[(i + 1) % n]!;
    const tl = Math.hypot(x1 - x0, y1 - y0) || 1;
    // 시계 방향 경로에서 바깥쪽 = 진행 방향의 왼쪽 (화면 좌표: (ty, -tx))
    const ox = (y1 - y0) / tl;
    const oy = -(x1 - x0) / tl;
    const [px, py] = points[i]!;
    centers.push(px + ox * fontSize * 0.4, py + oy * fontSize * 0.4);
  }
  const radius = fontSize * 0.7 + gap;
  return { centers, radius2: radius * radius };
}

/* ───────────── 배치 ───────────── */

type Footprint = {
  cols: number;
  rows: number;
  cells: Int32Array; /* dx,dy 쌍 */
};

export function layoutStickers(
  inputs: LayoutInput[],
  options: LayoutOptions,
): Layout {
  const { width } = options;
  const random = mulberry32(options.seed);
  const cell = width < 640 ? 4 : 6;
  const columns = Math.max(1, Math.floor(width / cell));
  const base = Math.min(160, Math.max(64, width * 0.095)) * options.sizeScale;
  const maxSide = Math.min(width * 0.42, 380);
  const outline = Math.max(0, options.outline);
  const textOffset = outline + Math.max(0, options.textOffset);
  const textBand = options.withText
    ? textOffset + options.fontSize * 1.25
    : outline;
  const padPx = Math.max(0, options.gap) + textBand;

  // 순서와 크기·기울기를 seed로 정합니다. (창 크기가 바뀌어도 같은 seed면 같은 구성)
  const order = inputs.map((input) => {
    // 작은 스티커가 더 많도록 (평균 약 1). sizeVariance로 편차를 줄이거나 키움
    const varied = Math.min(
      Math.max(options.sizeMin, options.sizeMax),
      Math.max(
        options.sizeMin,
        1 + options.sizeVariance * (0.7 + 0.95 * random() ** 1.7 - 1),
      ),
    );
    const tilt = (random() * 2 - 1) * options.maxTilt;
    const sortKey = random();
    const delay = random();
    return {
      input,
      sizeFactor: varied,
      tilt,
      sortKey,
      delay,
    };
  });
  order.sort((a, b) => a.sortKey - b.sortKey);

  // 점유 격자 (필요하면 아래로 늘어남)
  let capacity = 256;
  let grid = new Uint8Array(columns * capacity);
  const ensureRows = (rows: number) => {
    if (rows <= capacity) return;
    while (capacity < rows) capacity *= 2;
    const next = new Uint8Array(columns * capacity);
    next.set(grid);
    grid = next;
  };
  let firstOpenRow = 0;
  const rowFill = new Int32Array(1 << 16);
  let bottomRow = 0;

  const occupy = (row: number, col: number) => {
    const index = row * columns + col;
    if (grid[index]) return;
    grid[index] = 1;
    rowFill[row]!++;
    if (row > bottomRow) bottomRow = row;
  };

  // 로고 같은 고정 요소의 모양을 먼저 점유해 둡니다.
  for (const obstacle of options.obstacles ?? []) {
    const { mask } = obstacle;
    const scale = obstacle.width / mask.width;
    const padCells = Math.ceil(OBSTACLE_GAP / scale) + 2;
    const field = distanceField(mask, padCells);
    const level = (OBSTACLE_GAP + cell * 0.5) / scale;
    const col0 = Math.max(0, Math.floor((obstacle.left - OBSTACLE_GAP) / cell));
    const col1 = Math.min(
      columns - 1,
      Math.ceil((obstacle.left + obstacle.width + OBSTACLE_GAP) / cell),
    );
    const row0 = Math.max(0, Math.floor((obstacle.top - OBSTACLE_GAP) / cell));
    const row1 = Math.ceil(
      (obstacle.top + obstacle.height + OBSTACLE_GAP) / cell,
    );
    ensureRows(row1 + 1);
    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const gx = Math.floor(
          ((col + 0.5) * cell - obstacle.left) / scale + padCells,
        );
        const gy = Math.floor(
          ((row + 0.5) * cell - obstacle.top) / scale + padCells,
        );
        if (gx < 0 || gy < 0 || gx >= field.width || gy >= field.height)
          continue;
        if (field.dist[gy * field.width + gx]! <= level) occupy(row, col);
      }
    }
  }

  // 스티커끼리의 간격은 보드 가장자리에선 필요 없으므로 그만큼은 바깥으로 걸쳐도 됨
  const edge = Math.floor(Math.max(0, options.gap) / cell);
  const placed: {
    footprint: Footprint;
    x: number;
    y: number;
    /** 발자국 왼쪽 위 칸 → 스티커 중심까지(칸) */
    offX: number;
    offY: number;
    item: Omit<PlacedSticker, "left" | "top">;
  }[] = [];

  for (const { input, sizeFactor, tilt, delay } of order) {
    const { mask, aspect } = input;

    // 보이는 면적이 비슷하도록: 불투명 비율이 낮은(가늘거나 뾰족한) 스티커는 박스를 키움
    const visible = (base * sizeFactor) ** 2;
    let w = Math.sqrt((visible / mask.fill) * aspect);
    let h = w / aspect;
    const fit = Math.min(
      1,
      maxSide / Math.max(w, h),
      (width - padPx * 2 - cell * 2) / w,
    );
    w *= fit;
    h *= fit;

    const scale = w / mask.width; // 마스크 한 칸 = scale px
    const closeCells = options.withText ? CLOSE_RADIUS / scale : 0;
    const padCells =
      Math.ceil((padPx + (options.withText ? CLOSE_RADIUS : 0)) / scale) + 2;
    const plain = distanceField(mask, padCells);
    const field = options.withText ? closeField(plain, closeCells) : plain;
    const packLevel = (padPx + cell * 0.5) / scale;

    // 이름 경로 (박스 좌표). once 모드는 발자국을 정하는 데도 씁니다.
    const toBox = ([x, y]: Point): Point => [
      (x - padCells + 0.5) * scale + padPx,
      (y - padCells + 0.5) * scale + padPx,
    ];
    const text = options.withText
      ? buildTextPath(field, textOffset / scale, toBox)
      : null;

    // once: 스티커 모양(+흰 테두리·간격)만큼 + 이름 글자가 놓이는 자리만 차지
    const once =
      options.withText && options.textMode === "once" && text !== null;
    const tightLevel =
      (Math.max(0, options.gap) + outline + cell * 0.5) / scale;
    const glyphs = once
      ? nameGlyphArea(
          text,
          input.textWidth ?? options.fontSize * 3,
          options.fontSize,
          Math.max(0, options.gap),
        )
      : null;
    const inGlyphs = (bx: number, by: number) => {
      if (!glyphs) return false;
      const { centers, radius2 } = glyphs;
      for (let k = 0; k < centers.length; k += 2) {
        const dx = bx - centers[k]!;
        const dy = by - centers[k + 1]!;
        if (dx * dx + dy * dy <= radius2) return true;
      }
      return false;
    };

    // 회전된 발자국을 배치 격자 칸으로 샘플링
    const rad = (tilt * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const halfW = w / 2 + padPx;
    const halfH = h / 2 + padPx;
    const extentX = Math.abs(halfW * cos) + Math.abs(halfH * sin);
    const extentY = Math.abs(halfW * sin) + Math.abs(halfH * cos);
    const ni = Math.ceil(extentX / cell);
    const nj = Math.ceil(extentY / cell);
    const cells: number[] = [];
    for (let j = -nj; j < nj; j++) {
      for (let i = -ni; i < ni; i++) {
        const cx = (i + 0.5) * cell;
        const cy = (j + 0.5) * cell;
        // 회전을 되돌려 스티커 좌표로
        const lx = cx * cos + cy * sin + w / 2;
        const ly = -cx * sin + cy * cos + h / 2;
        const gx = Math.floor(lx / scale + padCells);
        const gy = Math.floor(ly / scale + padCells);
        if (gx < 0 || gy < 0 || gx >= field.width || gy >= field.height)
          continue;
        const taken = once
          ? plain.dist[gy * plain.width + gx]! <= tightLevel ||
            inGlyphs(lx + padPx, ly + padPx)
          : field.dist[gy * field.width + gx]! <= packLevel;
        if (taken) cells.push(i + ni, j + nj);
      }
    }
    // 실제로 차지하는 칸만 감싸도록 발자국을 잘라냄
    // (네모 박스의 빈 여백까지 보드 안에 넣느라 가장자리에 못 붙던 문제)
    let minI = Infinity;
    let maxI = -Infinity;
    let minJ = Infinity;
    let maxJ = -Infinity;
    for (let k = 0; k < cells.length; k += 2) {
      minI = Math.min(minI, cells[k]!);
      maxI = Math.max(maxI, cells[k]!);
      minJ = Math.min(minJ, cells[k + 1]!);
      maxJ = Math.max(maxJ, cells[k + 1]!);
    }
    if (!cells.length) minI = maxI = minJ = maxJ = 0;
    const trimmed = new Int32Array(cells.length);
    for (let k = 0; k < cells.length; k += 2) {
      trimmed[k] = cells[k]! - minI;
      trimmed[k + 1] = cells[k + 1]! - minJ;
    }
    const footprint: Footprint = {
      cols: maxI - minI + 1,
      rows: maxJ - minJ + 1,
      cells: trimmed,
    };

    // first-fit: 위에서부터 처음 들어맞는 자리 (보드 밖으로 걸친 칸은 비어 있는 것으로 봄)
    const fits = (x: number, y: number) => {
      const c = footprint.cells;
      for (let k = 0; k < c.length; k += 2) {
        const col = x + c[k]!;
        if (col < 0 || col >= columns) continue;
        if (grid[(y + c[k + 1]!) * columns + col]) return false;
      }
      return true;
    };
    while (firstOpenRow < capacity && rowFill[firstOpenRow] === columns)
      firstOpenRow++;
    let placeX = -edge;
    let placeY = 0;
    const maxX = Math.max(-edge, columns - footprint.cols + edge);
    search: for (let y = firstOpenRow; ; y++) {
      ensureRows(y + footprint.rows + 1);
      for (let x = -edge; x <= maxX; x++) {
        if (fits(x, y)) {
          placeX = x;
          placeY = y;
          break search;
        }
      }
    }
    const c = footprint.cells;
    for (let k = 0; k < c.length; k += 2) {
      const col = placeX + c[k]!;
      if (col >= 0 && col < columns) occupy(placeY + c[k + 1]!, col);
    }

    const boxWidth = w + padPx * 2;
    const boxHeight = h + padPx * 2;

    placed.push({
      footprint,
      x: placeX,
      y: placeY,
      offX: ni - minI,
      offY: nj - minJ,
      item: {
        id: input.id,
        boxWidth,
        boxHeight,
        pad: padPx,
        width: w,
        height: h,
        rotation: tilt,
        textPath: text?.d ?? null,
        textPathLength: text?.length ?? 0,
        textTopOffset: text?.topOffset ?? 0,
        enterDelay: delay,
      },
    });
  }

  spreadToEdges(placed, columns, edge, bottomRow + 2);

  const items: PlacedSticker[] = placed.map(({ x, y, offX, offY, item }) => ({
    ...item,
    left: (x + offX) * cell - item.boxWidth / 2,
    top: (y + offY) * cell - item.boxHeight / 2,
  }));
  const doodles = options.doodles?.length
    ? placeDoodles(placed, options.doodles, columns, bottomRow + 1, cell, width, random)
    : [];
  return { items, doodles, height: (bottomRow + 1) * cell + cell * 2 };
}

/**
 * 스티커를 다 놓은 뒤 남은 빈자리 중 가장 넓은 곳부터 낙서 그림을 작게 하나씩 놓습니다.
 * 빈 칸마다 "가장 가까운 스티커(이름·간격 포함)까지 거리"를 재서, 그 거리가 큰 곳 = 넓은 빈자리.
 * 그 거리를 반지름으로 하는 원 안에 그림이 들어가도록 크기를 정하므로 스티커·이름과 겹치지 않음.
 */
function placeDoodles(
  placed: { footprint: Footprint; x: number; y: number }[],
  shapes: { aspect: number; tilt: number; mirror?: boolean }[],
  columns: number,
  rows: number,
  cell: number,
  width: number,
  random: () => number,
): PlacedDoodle[] {
  // 보드 바깥(양옆·위·아래)도 막힌 것으로 봐서 그림이 가장자리 밖으로 나가지 않게: 둘레 한 칸씩 막음
  const w = columns + 2;
  const h = rows + 2;
  const filled = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) filled[x] = filled[(h - 1) * w + x] = 1;
  for (let y = 0; y < h; y++) filled[y * w] = filled[y * w + w - 1] = 1;
  for (const { footprint, x, y } of placed) {
    const c = footprint.cells;
    for (let k = 0; k < c.length; k += 2) {
      const col = x + c[k]!;
      const row = y + c[k + 1]!;
      if (col < 0 || col >= columns || row < 0 || row >= rows) continue;
      filled[(row + 1) * w + col + 1] = 1;
    }
  }

  // 크기: 화면 폭에 비례 (휴대폰 작게, 넓은 화면 크게). 이보다 좁은 빈자리엔 놓지 않음
  // 크게는 maxSide, 작게는 그 3분의 1 정도까지 그림마다 들쭉날쭉
  const maxSide = Math.min(130, Math.max(56, width * 0.085));
  const minSide = Math.max(28, maxSide * 0.3); // 휴대폰에서 점처럼 너무 작아지지 않게
  const margin = Math.max(4, cell);
  const bottomBand = Math.ceil((maxSide * 1.2) / cell);
  // 스티커 수에 비례해 몇 개만 (너무 많으면 어지러움)
  const limit = Math.max(2, Math.round(placed.length / 4));

  // 모양 순서: 섞어서 돌아가며 (세 모양이 고루 나오게)
  const order = shapes.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }

  // 색은 모양과 따로 돌려서 같은 모양도 색이 섞이게
  const toneShift = Math.floor(random() * 4);
  const result: PlacedDoodle[] = [];
  for (let n = 0; n < limit; n++) {
    const dist = edt(filled, w, h);
    let best = -1;
    let bestD = 0;
    for (let i = 0; i < dist.length; i++) {
      // 맨 아래 줄은 스티커 밑자락이라 늘 비어 보이므로 덜 고름 + 같은 크기면 살짝 무작위로
      const nearBottom = Math.floor(i / w) > h - 1 - bottomBand;
      const d = dist[i]! * (nearBottom ? 0.6 : 1) + random() * 0.5;
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    const radius = (dist[best] ?? 0) * cell - margin;
    const kind = order[n % order.length]!;
    const { aspect, tilt, mirror } = shapes[kind]!;
    // 원(지름 2r) 안에 들어가는 비율 a의 사각형
    const diagonal = Math.sqrt(1 + aspect * aspect);
    let gw = (2 * radius * aspect) / diagonal;
    let gh = (2 * radius) / diagonal;
    const longSide = Math.max(gw, gh);
    if (longSide < minSide) break;
    // 작은 쪽이 더 많도록 (작은 점 같은 낙서 사이에 가끔 큰 것)
    const target = maxSide * (0.35 + 0.65 * random() ** 1.6);
    const shrink = Math.min(1, Math.max(target, minSide) / longSide);
    gw *= shrink;
    gh *= shrink;
    const cx = ((best % w) - 1 + 0.5) * cell;
    const cy = (Math.floor(best / w) - 1 + 0.5) * cell;
    // mirror 모양: 보드 왼쪽 절반엔 원래대로, 오른쪽 절반엔 좌우 반전 (바깥에서 안쪽을 향하도록)
    const flip = !!mirror && cx > width / 2;
    result.push({ kind, tone: (n + toneShift) % 4, flip, cx, cy, width: gw, height: gh, rotation: (random() * 2 - 1) * tilt });

    // 놓은 자리 둘레를 넉넉히 막아서 다음 그림은 멀리 떨어진 다른 빈자리로 (한곳에 몰리지 않게)
    // 작은 그림도 최소 maxSide의 2.6배 거리는 띄움 → 낙서끼리 모이지 않고 스티커 사이사이에 하나씩
    const block = Math.max(Math.hypot(gw, gh) * 1.6 + margin * 3, maxSide * 2.6) / cell;
    const bx = best % w;
    const by = Math.floor(best / w);
    const r = Math.ceil(block);
    for (let y = Math.max(0, by - r); y <= Math.min(h - 1, by + r); y++) {
      for (let x = Math.max(0, bx - r); x <= Math.min(w - 1, bx + r); x++) {
        if ((x - bx) ** 2 + (y - by) ** 2 <= block * block) filled[y * w + x] = 1;
      }
    }
  }
  return result;
}

/**
 * 위에서부터 채우다 보면 오른쪽(또는 왼쪽)에 자투리가 남습니다.
 * 왼쪽 끝을 기준으로 가로 위치만 조금씩 벌려서 양쪽 끝까지 닿게 합니다.
 * 벌린 뒤 겹치는 스티커가 생기면 덜 벌리고, 그래도 안 되면 가운데로만 옮깁니다.
 */
function spreadToEdges(
  placed: { footprint: Footprint; x: number; y: number }[],
  columns: number,
  edge: number,
  rows: number,
) {
  if (placed.length < 2) return;
  const lt = -edge;
  const rt = columns + edge; // 오른쪽 끝(포함 안 함)
  let left = Infinity;
  let right = -Infinity;
  for (const p of placed) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x + p.footprint.cols);
  }
  const slack = rt - lt - (right - left);
  if (slack <= 0) return;

  // 가장 많이 벌릴 수 있는 배율: 어느 스티커도 오른쪽 끝을 넘지 않게
  let maxScale = 1.2;
  for (const p of placed) {
    const center = p.x + p.footprint.cols / 2 - left;
    if (center > 0)
      maxScale = Math.min(maxScale, (rt - lt - p.footprint.cols / 2) / center);
  }
  maxScale = Math.max(1, maxScale);

  const grid = new Uint8Array(columns * rows);
  const tryScale = (scale: number, shift: number) => {
    grid.fill(0);
    const next = placed.map((p) => {
      const x = Math.round(
        lt +
          shift +
          (p.x + p.footprint.cols / 2 - left) * scale -
          p.footprint.cols / 2,
      );
      return Math.min(Math.max(x, lt), rt - p.footprint.cols);
    });
    for (let n = 0; n < placed.length; n++) {
      const { footprint, y } = placed[n]!;
      const c = footprint.cells;
      for (let k = 0; k < c.length; k += 2) {
        const col = next[n]! + c[k]!;
        if (col < 0 || col >= columns) continue;
        const index = (y + c[k + 1]!) * columns + col;
        if (index >= grid.length) continue;
        if (grid[index]) return null;
        grid[index] = 1;
      }
    }
    return next;
  };

  for (const t of [1, 0.8, 0.6, 0.4, 0.2]) {
    const next = tryScale(1 + (maxScale - 1) * t, 0);
    if (next) {
      placed.forEach((p, n) => (p.x = next[n]!));
      return;
    }
  }
  // 벌릴 수 없으면 양쪽 여백이 같도록 가운데로 (통째로 옮기는 것이라 겹칠 일 없음)
  const move = lt - left + Math.floor(slack / 2);
  for (const p of placed) p.x += move;
}
