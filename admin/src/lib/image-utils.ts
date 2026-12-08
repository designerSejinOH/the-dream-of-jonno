import sharp, { type OutputInfo, type Sharp } from "sharp";
import type { AlphaMask, WorkEdit } from "@client/types/student";
import { toneLinear, type EncodeSettings, type ImageKind } from "./image-options";

export const MASK_SIZE = 64;

export class ImageDecodeError extends Error {}

/** 휴대폰 사진의 EXIF 회전을 픽셀에 반영하고, 너무 큰 원본은 줄여서 RGBA PNG로 통일합니다. */
export async function normalizeImage(input: Buffer, maxSize: number) {
  try {
    return await sharp(input)
      .rotate()
      .resize({
        width: maxSize,
        height: maxSize,
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .png()
      .toBuffer();
  } catch {
    throw new ImageDecodeError(
      "이미지를 읽을 수 없습니다. JPG, PNG, WEBP 파일을 사용해주세요.",
    );
  }
}

/** 투명한 여백을 잘라내 스티커 경계에 딱 맞게 만듭니다. */
export async function trimTransparent(png: Buffer) {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + 3]! > 8) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) throw new Error("이미지가 완전히 투명합니다.");

  return sharp(png)
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .png()
    .toBuffer();
}

/** 알파 채널을 긴 변 64칸 격자로 줄여 1비트 마스크(base64)로 만듭니다. */
export async function computeMask(image: Buffer): Promise<AlphaMask> {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .extractChannel("alpha")
    .resize({ width: MASK_SIZE, height: MASK_SIZE, fit: "inside" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const bytes = new Uint8Array(Math.ceil((width * height) / 8));
  for (let i = 0; i < width * height; i++) {
    if (data[i * channels]! >= 128) bytes[i >> 3]! |= 0x80 >> (i & 7);
  }
  return { width, height, data: Buffer.from(bytes).toString("base64") };
}

/* ───────────── 원본 → 배포용 이미지 ───────────── */

type Raw = { data: Buffer; info: OutputInfo };

const toRaw = (image: Sharp): Promise<Raw> => image.raw().toBuffer({ resolveWithObject: true });
const fromRaw = ({ data, info }: Raw) =>
  sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });

async function decode(source: Buffer): Promise<Raw> {
  try {
    return await toRaw(sharp(source).rotate()); // EXIF 회전 반영
  } catch {
    throw new ImageDecodeError("이미지를 읽을 수 없습니다. JPG, PNG, WEBP 파일을 사용해주세요.");
  }
}

/**
 * 원본에 작품 편집을 적용합니다. 순서: 90° 회전 → 좌우 반전 → 미세 회전 → 자르기 → 밝기·대비.
 * 단계마다 따로 처리해 sharp의 내부 연산 순서에 휘둘리지 않게 합니다. 크기는 줄이지 않습니다(자른 뒤 줄여야 선명).
 */
export async function applyWorkEdit(source: Buffer, edit?: WorkEdit): Promise<Raw> {
  let image = await decode(source);
  if (!edit) return image;
  if (edit.rotate) image = await toRaw(fromRaw(image).rotate(edit.rotate));
  if (edit.flip) image = await toRaw(fromRaw(image).flop());
  if (Math.abs(edit.angle) >= 0.01) {
    image = await toRaw(fromRaw(image).rotate(edit.angle, { background: { r: 255, g: 255, b: 255, alpha: 1 } }));
  }
  const { width: W, height: H } = image.info;
  const left = Math.min(W - 1, Math.max(0, Math.round(edit.crop.x * W)));
  const top = Math.min(H - 1, Math.max(0, Math.round(edit.crop.y * H)));
  const width = Math.max(1, Math.min(W - left, Math.round(edit.crop.width * W)));
  const height = Math.max(1, Math.min(H - top, Math.round(edit.crop.height * H)));
  if (left > 0 || top > 0 || width < W || height < H) {
    image = await toRaw(fromRaw(image).extract({ left, top, width, height }));
  }
  if (edit.brightness !== 0 || edit.contrast !== 0) {
    const { a, b } = toneLinear(edit.brightness, edit.contrast);
    const alpha = image.info.channels === 4 || image.info.channels === 2;
    const color = image.info.channels - (alpha ? 1 : 0);
    const as = [...Array(color).fill(a), ...(alpha ? [1] : [])];
    const bs = [...Array(color).fill(b), ...(alpha ? [0] : [])];
    image = await toRaw(fromRaw(image).linear(as, bs));
  }
  return image;
}

/** 긴 변을 maxSize 이하로 줄이고 webp로 */
export async function encodeWebp(image: Raw, { maxSize, quality }: EncodeSettings, alphaQuality?: number) {
  return fromRaw(image)
    .resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true })
    .webp({ quality, ...(alphaQuality ? { alphaQuality } : {}) })
    .toBuffer({ resolveWithObject: true });
}

/** 작품: 원본 + 편집 → 배포용 webp */
export async function renderWork(source: Buffer, settings: EncodeSettings, edit?: WorkEdit) {
  return encodeWebp(await applyWorkEdit(source, edit), settings);
}

/** 스티커: 원본(배경 제거된 투명 이미지) → 여백 자르기 → 배포용 webp */
export async function renderSticker(source: Buffer, { maxSize, quality }: EncodeSettings) {
  const trimmed = await trimTransparent(await normalizeImage(source, maxSize));
  const output = await sharp(trimmed).webp({ quality, alphaQuality: 100 }).toBuffer({ resolveWithObject: true });
  return { ...output, trimmed };
}

/** 편집 화면에 띄울 원본 미리보기 (EXIF 회전 반영, 긴 변 2000px) */
export async function previewSource(source: Buffer) {
  return sharp(source)
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
}

/* ───────────── 화질 비교·예상 용량 ───────────── */

/** 인코딩 직전 상태(편집·크기 줄이기까지)로 만들어 둡니다. 화질만 바꿔 여러 번 인코딩할 때 씁니다. */
export async function prepareForEncode(kind: ImageKind, source: Buffer, maxSize: number, edit?: WorkEdit): Promise<Raw> {
  if (kind === "stickers") return toRaw(sharp(await trimTransparent(await normalizeImage(source, maxSize))));
  const edited = await applyWorkEdit(source, edit);
  return toRaw(fromRaw(edited).resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true }));
}

export async function encodeAt(kind: ImageKind, image: Raw, quality: number) {
  return fromRaw(image)
    .webp({ quality, ...(kind === "stickers" ? { alphaQuality: 100 } : {}) })
    .toBuffer({ resolveWithObject: true });
}
