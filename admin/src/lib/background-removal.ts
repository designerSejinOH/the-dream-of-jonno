import path from "node:path";
import sharp from "sharp";
import { normalizeImage, trimTransparent } from "./image-utils";

/**
 * 스티커 배경 처리 방식
 * - ai:    AI 모델(BiRefNet lite, MIT)로 주인공만 남기기. 사진에 적합. CPU에서 10~20초.
 * - solid: 테두리와 같은 색(흰 종이 등)을 바깥에서부터 지우기. 스캔한 그림에 적합. 즉시.
 * - none:  이미 배경을 지운 투명 PNG를 그대로 사용.
 */
export type StickerMode = "ai" | "solid" | "none";

export const STICKER_MODES: StickerMode[] = ["ai", "solid", "none"];

const MODEL_ID = "onnx-community/BiRefNet_lite-ONNX";
const MAX_INPUT = 1600;

type Remover = (image: unknown) => Promise<unknown>;
let removerPromise: Promise<Remover> | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function getRemover() {
  removerPromise ??= (async () => {
    const { pipeline, env } = await import("@huggingface/transformers");
    // 모델(약 224MB)은 처음 한 번만 받아서 admin/.cache 에 보관합니다.
    env.cacheDir = path.join(process.cwd(), ".cache/transformers");
    return (await pipeline("background-removal", MODEL_ID, {
      dtype: "fp32",
    })) as unknown as Remover;
  })().catch((error) => {
    removerPromise = null;
    throw error;
  });
  return removerPromise;
}

async function removeWithAI(png: Buffer) {
  const remover = await getRemover();
  const { RawImage } = await import("@huggingface/transformers");
  const image = await RawImage.fromBlob(new Blob([new Uint8Array(png)]));
  const result = (await remover(image)) as {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    channels: 1 | 2 | 3 | 4;
  };
  return sharp(Buffer.from(result.data), {
    raw: {
      width: result.width,
      height: result.height,
      channels: result.channels,
    },
  })
    .png()
    .toBuffer();
}

/** 테두리 색과 비슷한 영역을 바깥에서부터 채워 지웁니다(flood fill). 가장자리는 부드럽게. */
async function removeSolidBackground(png: Buffer) {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const TOLERANCE = 42;
  const FEATHER = 28;

  // 테두리 픽셀의 중앙값을 배경색으로 봅니다.
  const border: number[][] = [[], [], []];
  const pushBorder = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) border[c]!.push(data[i + c]!);
  };
  for (let x = 0; x < w; x++) {
    pushBorder(x, 0);
    pushBorder(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushBorder(0, y);
    pushBorder(w - 1, y);
  }
  const bg = border.map((values) => {
    values.sort((a, b) => a - b);
    return values[values.length >> 1]!;
  });

  const distance = (p: number) => {
    const i = p * 4;
    if (data[i + 3]! < 16) return 0; // 이미 투명하면 배경
    return Math.hypot(
      data[i]! - bg[0]!,
      data[i + 1]! - bg[1]!,
      data[i + 2]! - bg[2]!,
    );
  };

  const isBackground = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let size = 0;
  const visit = (p: number) => {
    if (!isBackground[p] && distance(p) < TOLERANCE) {
      isBackground[p] = 1;
      stack[size++] = p;
    }
  };
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (size > 0) {
    const p = stack[--size]!;
    const x = p % w;
    if (x > 0) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }

  for (let p = 0; p < w * h; p++) {
    if (isBackground[p]) {
      data[p * 4 + 3] = 0;
      continue;
    }
    const x = p % w;
    const nearBackground =
      (x > 0 && isBackground[p - 1]) ||
      (x < w - 1 && isBackground[p + 1]) ||
      (p >= w && isBackground[p - w]) ||
      (p < w * (h - 1) && isBackground[p + w]);
    if (nearBackground) {
      const t = Math.min(1, Math.max(0, (distance(p) - TOLERANCE) / FEATHER));
      data[p * 4 + 3] = Math.round(data[p * 4 + 3]! * (0.35 + 0.65 * t));
    }
  }

  return sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
}

/** 업로드한 스티커 원본을 선택한 방식으로 처리해 투명 PNG로 돌려줍니다. */
export async function processSticker(input: Buffer, mode: StickerMode) {
  const png = await normalizeImage(input, MAX_INPUT);
  let result: Buffer;
  if (mode === "ai") {
    // 무거운 작업이라 한 번에 하나씩만 실행합니다.
    const run = queue.then(() => removeWithAI(png));
    queue = run.catch(() => undefined);
    result = await run;
  } else if (mode === "solid") {
    result = await removeSolidBackground(png);
  } else {
    result = png;
  }
  const trimmed = await trimTransparent(result);
  const { width = 0, height = 0 } = await sharp(trimmed).metadata();
  return { png: trimmed, width, height };
}
