import saved from "@/data/board-settings.json";

/**
 * 메인 스티커 보드 설정.
 * 값은 src/data/board-settings.json에 기기(화면 폭)별로 따로 저장합니다: 모바일 / 태블릿 / PC.
 * 개발 서버의 "보기 옵션" 패널에서 지금 화면에 해당하는 기기 설정을 조절하고 "저장"을 누르면
 * 이 파일이 바로 바뀌고, 배포 사이트는 화면 폭에 맞는 설정으로 그려집니다.
 */
export type BoardSettings = {
  /** 배치 seed. null이면 새로고침할 때마다 랜덤, 숫자면 항상 같은 구성 */
  seed: number | null;
  /** 전체 스티커 크기 배율 */
  sizeScale: number;
  /** 크기 편차: 0 = 모두 같은 크기, 1 = 기본, 2 = 크게 들쭉날쭉 */
  sizeVariance: number;
  /** 가장 작은/큰 스티커 배율(기본 크기 대비). 편차를 키워도 이 범위 안 */
  sizeMin: number;
  sizeMax: number;
  /** 스티커(이름띠 포함)끼리의 최소 간격(px) */
  gap: number;
  /** 최대 기울기(도) */
  maxTilt: number;

  /** 이름: 끔 / 위쪽에 한 번 / 테두리를 따라 반복 */
  nameMode: "off" | "once" | "repeat";
  /** true면 마우스를 올렸을 때만 이름 표시 */
  nameOnHover: boolean;
  /** 스티커 가장자리와 이름 사이 간격(px) */
  nameOffset: number;
  /** 이름 글자 크기(px) */
  nameSize: number;
  /** 이름 글자 굵기 */
  nameWeight: number;
  /** 이름 옆에 반 컬러칩 + 반 이름. 이름을 "한 번"으로 쓸 때만 */
  classTag: boolean;
  /** 테두리 반복일 때 이름 개수 비율: 1 = 빽빽하게, 0.3 = 30%만 → 이름 사이가 넓게 벌어져 둘레에 고르게 */
  nameRepeat: number;

  /** 흰 테두리(실제 스티커처럼 오려낸 여백) 두께(px). 0이면 없음 */
  outline: number;
  /** 그림자 세기 0~1 */
  shadow: number;
  /** 마우스를 올렸을 때: 없음 / 살짝 떠오름 / 흔들림 */
  hover: "none" | "lift" | "wiggle";
  /** 처음 나타날 때(다 불러온 뒤 위에서부터 한 장씩): 없음 / 붙이기 / 톡 튀어나옴 / 위에서 떨어짐 */
  entrance: "none" | "stick" | "pop" | "drop";
};

export const DEFAULT_SETTINGS: BoardSettings = {
  seed: null,
  sizeScale: 1,
  sizeVariance: 1,
  sizeMin: 0.7,
  sizeMax: 1.7,
  gap: 6,
  maxTilt: 8,
  nameMode: "repeat",
  nameOnHover: false,
  nameOffset: 5,
  nameSize: 11,
  nameWeight: 600,
  nameRepeat: 1,
  classTag: true,
  outline: 0,
  shadow: 0.5,
  hover: "lift",
  entrance: "stick",
};

const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const num = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** JSON에 빠졌거나 잘못된 값은 기본값으로 채웁니다. */
export function resolveSettings(input: Partial<Record<keyof BoardSettings, unknown>>): BoardSettings {
  const d = DEFAULT_SETTINGS;
  return {
    seed: typeof input.seed === "number" && Number.isFinite(input.seed) ? Math.floor(input.seed) : null,
    sizeScale: num(input.sizeScale, d.sizeScale, 0.3, 3),
    sizeVariance: num(input.sizeVariance, d.sizeVariance, 0, 2),
    sizeMin: num(input.sizeMin, d.sizeMin, 0.2, 1),
    sizeMax: num(input.sizeMax, d.sizeMax, 1, 3),
    gap: num(input.gap, d.gap, 0, 80),
    maxTilt: num(input.maxTilt, d.maxTilt, 0, 45),
    nameMode: pick(input.nameMode, ["off", "once", "repeat"] as const, d.nameMode),
    nameOnHover: typeof input.nameOnHover === "boolean" ? input.nameOnHover : d.nameOnHover,
    nameOffset: num(input.nameOffset, d.nameOffset, 0, 40),
    nameSize: num(input.nameSize, d.nameSize, 6, 32),
    nameWeight: num(input.nameWeight, d.nameWeight, 100, 900),
    nameRepeat: num(input.nameRepeat, d.nameRepeat, 0.1, 1),
    classTag: typeof input.classTag === "boolean" ? input.classTag : d.classTag,
    outline: num(input.outline, d.outline, 0, 24),
    shadow: num(input.shadow, d.shadow, 0, 1),
    hover: pick(input.hover, ["none", "lift", "wiggle"] as const, d.hover),
    entrance: pick(input.entrance, ["none", "stick", "pop", "drop"] as const, d.entrance),
  };
}

/* ── 기기별 설정 ── */

export type DeviceKey = "mobile" | "tablet" | "desktop";
export type BoardProfiles = Record<DeviceKey, BoardSettings>;

/** 화면(브라우저 창) 폭으로 기기를 나눕니다. 보드는 세로로 길게 스크롤되므로 화면 높이·비율보다 폭이 배치를 좌우함 */
export const DEVICES: { key: DeviceKey; label: string; range: string; min: number }[] = [
  { key: "mobile", label: "모바일", range: "~639px", min: 0 },
  { key: "tablet", label: "태블릿", range: "640~1023px", min: 640 },
  { key: "desktop", label: "PC", range: "1024px~", min: 1024 },
];

export function deviceForWidth(width: number): DeviceKey {
  let found: DeviceKey = "mobile";
  for (const device of DEVICES) if (width >= device.min) found = device.key;
  return found;
}

type RawSettings = Partial<Record<keyof BoardSettings, unknown>>;

/**
 * JSON → 기기별 설정. 예전처럼 설정 하나만 있는 파일이면 세 기기에 똑같이 씁니다.
 * 한 기기가 빠져 있으면 PC → 태블릿 → 모바일 순으로 있는 값을 빌려 옵니다.
 */
export function resolveProfiles(input: unknown): BoardProfiles {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const isProfiles = DEVICES.some(({ key }) => raw[key] && typeof raw[key] === "object");
  if (!isProfiles) {
    const single = resolveSettings(raw as RawSettings);
    return { mobile: { ...single }, tablet: { ...single }, desktop: { ...single } };
  }
  const fallback = (raw.desktop ?? raw.tablet ?? raw.mobile) as RawSettings;
  return {
    mobile: resolveSettings((raw.mobile ?? raw.tablet ?? fallback) as RawSettings),
    tablet: resolveSettings((raw.tablet ?? raw.desktop ?? fallback) as RawSettings),
    desktop: resolveSettings((raw.desktop ?? raw.tablet ?? fallback) as RawSettings),
  };
}

export const SAVED_PROFILES = resolveProfiles(saved);
