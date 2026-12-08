import type { WorkEdit } from "@client/types/student";

/* 서버·화면 양쪽에서 쓰는 이미지 저장 옵션 (node 모듈 없음) */

export type ImageKind = "works" | "stickers";

/** 긴 변 최대 크기(px)와 webp 화질(1~100) */
export type EncodeSettings = { maxSize: number; quality: number };
export type ImageSettings = Record<ImageKind, EncodeSettings>;

export const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  works: { maxSize: 2400, quality: 85 },
  stickers: { maxSize: 1200, quality: 90 },
};

export const QUALITY_OPTIONS = [50, 60, 70, 75, 80, 85, 90, 95] as const;
export const SIZE_OPTIONS: Record<ImageKind, readonly number[]> = {
  works: [1200, 1600, 2000, 2400, 3200],
  stickers: [600, 800, 1000, 1200, 1600],
};

export const KIND_LABELS: Record<ImageKind, string> = { works: "작품 사진", stickers: "스티커" };

const clampNumber = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function resolveEncode(input: unknown, fallback: EncodeSettings): EncodeSettings {
  const value = (input ?? {}) as Partial<EncodeSettings>;
  return {
    maxSize: Math.round(clampNumber(value.maxSize, 300, 6000, fallback.maxSize)),
    quality: Math.round(clampNumber(value.quality, 1, 100, fallback.quality)),
  };
}

export function resolveImageSettings(input: unknown): ImageSettings {
  const value = (input ?? {}) as Partial<ImageSettings>;
  return {
    works: resolveEncode(value.works, DEFAULT_IMAGE_SETTINGS.works),
    stickers: resolveEncode(value.stickers, DEFAULT_IMAGE_SETTINGS.stickers),
  };
}

/* ───────────── 작품 편집 ───────────── */

export const IDENTITY_EDIT: WorkEdit = {
  rotate: 0,
  flip: false,
  angle: 0,
  crop: { x: 0, y: 0, width: 1, height: 1 },
  brightness: 0,
  contrast: 0,
};

export const MAX_ANGLE = 45;

/** 화면에서 넘어온 편집 값을 안전한 범위로 맞춥니다. */
export function resolveEdit(input: unknown): WorkEdit {
  const value = (input ?? {}) as Partial<WorkEdit>;
  const rotate = [0, 90, 180, 270].includes(value.rotate as number) ? (value.rotate as WorkEdit["rotate"]) : 0;
  const crop = (value.crop ?? {}) as Partial<WorkEdit["crop"]>;
  const x = clampNumber(crop.x, 0, 1, 0);
  const y = clampNumber(crop.y, 0, 1, 0);
  return {
    rotate,
    flip: value.flip === true,
    angle: clampNumber(value.angle, -MAX_ANGLE, MAX_ANGLE, 0),
    crop: {
      x,
      y,
      width: clampNumber(crop.width, 0.01, 1 - x, 1 - x),
      height: clampNumber(crop.height, 0.01, 1 - y, 1 - y),
    },
    brightness: clampNumber(value.brightness, -100, 100, 0),
    contrast: clampNumber(value.contrast, -100, 100, 0),
  };
}

export function isIdentityEdit(edit: WorkEdit) {
  const { crop } = edit;
  return (
    edit.rotate === 0 &&
    !edit.flip &&
    Math.abs(edit.angle) < 0.01 &&
    crop.x < 0.0005 &&
    crop.y < 0.0005 &&
    crop.width > 0.9995 &&
    crop.height > 0.9995 &&
    edit.brightness === 0 &&
    edit.contrast === 0
  );
}

/**
 * 90° 회전·미세 회전 후 캔버스 크기와, 빈 모서리가 보이지 않는 가장 큰 영역(원래 비율, 가운데).
 * 자르기 영역은 이 안에서만 움직입니다. (w, h는 90° 회전까지 적용한 크기)
 */
export function rotatedFrame(w: number, h: number, angle: number) {
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const canvasW = w * cos + h * sin;
  const canvasH = w * sin + h * cos;
  const scale = Math.min(w / (w * cos + h * sin), h / (w * sin + h * cos));
  const safeW = w * scale;
  const safeH = h * scale;
  return {
    canvasW,
    canvasH,
    safe: { x: (canvasW - safeW) / 2, y: (canvasH - safeH) / 2, width: safeW, height: safeH },
  };
}

/** 밝기·대비를 한 번의 선형 변환(a·x + b)으로: CSS filter "brightness() contrast()"와 같은 결과 */
export function toneLinear(brightness: number, contrast: number) {
  const b = 1 + brightness / 100;
  const k = 1 + contrast / 100;
  return { a: k * b, b: 128 * (1 - k) };
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)}GB`;
}
