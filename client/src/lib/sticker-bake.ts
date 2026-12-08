import { getImageProps } from "next/image";
import { edt } from "@/lib/sticker-layout";
import type { ImageAsset } from "@/types/student";

/**
 * 스티커 굽기: 흰 테두리와 그림자를 스티커마다 한 번만 캔버스에 그려 둡니다.
 *
 * 예전에는 CSS/SVG 필터(feMorphology + 블러, drop-shadow)를 스티커마다 걸어 두었는데,
 * 휴대폰(특히 iOS Safari)은 스크롤할 때마다 이 필터를 다시 계산하다가 그림을 놓쳐서
 * 스티커가 깜빡이며 사라졌다 나타났습니다. 미리 구워 둔 캔버스는 그냥 그림이라 스크롤이 가볍습니다.
 */

export type BakedSticker = {
  canvas: HTMLCanvasElement;
  /** 구울 때의 스티커(이미지) 크기, CSS px */
  width: number;
  height: number;
  /** 이미지 바깥으로 테두리·그림자가 차지하는 여백, CSS px */
  margin: number;
  /** 캔버스 전체 크기(여백 포함), CSS px */
  fullWidth: number;
  fullHeight: number;
  outline: number;
  shadow: number;
};

/**
 * 스티커 이미지를 미리 불러와 디코딩까지 끝냅니다.
 * next/image 최적화 주소(srcset)를 그대로 써서, 화면에 그릴 크기와 기기 해상도에 맞는 파일만 받습니다.
 */
export function loadStickerImage(sticker: ImageAsset, displayWidth: number): Promise<HTMLImageElement> {
  const { props } = getImageProps({
    src: sticker.src,
    width: sticker.width,
    height: sticker.height,
    alt: "",
    sizes: `${Math.ceil(displayWidth)}px`,
  });
  const image = new window.Image();
  image.decoding = "async";
  // srcset 고르기가 src보다 먼저 정해져야 큰 원본을 받지 않음
  if (props.sizes) image.sizes = props.sizes;
  if (props.srcSet) image.srcset = props.srcSet;
  image.src = props.src;
  return image.decode().then(() => image);
}

/** 그림자 모양: 예전 CSS drop-shadow와 같은 값 (shadow 0~1) */
const shadowOf = (shadow: number) => ({
  offsetY: 1 + 4 * shadow,
  blur: 2 + 8 * shadow,
  alpha: 0.3 * shadow,
});

const makeCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
};

/** 화면 해상도. 너무 높으면 메모리만 먹고 차이가 거의 없어 2.5배까지만 */
const pixelRatio = () => Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));

/**
 * 이미지 + 흰 테두리 + 그림자를 하나의 캔버스로 굽습니다.
 * 테두리는 실제 스티커처럼 모양을 따라 둥글게: 불투명 영역에서 outline(px) 이내를 흰색으로 칠함 (거리 변환).
 */
export function bakeSticker(
  image: HTMLImageElement,
  width: number,
  height: number,
  outline: number,
  shadow: number,
): BakedSticker {
  const ratio = pixelRatio();
  const s = shadowOf(shadow);
  const margin = Math.ceil(outline + (shadow > 0 ? s.offsetY + s.blur * 1.5 : 0) + 2);
  const pixelWidth = Math.ceil((width + margin * 2) * ratio);
  const pixelHeight = Math.ceil((height + margin * 2) * ratio);
  const out = makeCanvas(pixelWidth, pixelHeight);
  const context = out.getContext("2d")!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  // 흰 테두리 모양: 테두리는 부드러운 곡선이라 낮은 해상도로 계산해도 충분 (계산량이 해상도의 제곱)
  let silhouette: HTMLCanvasElement | null = null;
  if (outline > 0) {
    const scale = Math.min(ratio, 1.5);
    const w = Math.ceil((width + margin * 2) * scale);
    const h = Math.ceil((height + margin * 2) * scale);
    silhouette = makeCanvas(w, h);
    const sc = silhouette.getContext("2d", { willReadFrequently: true })!;
    sc.drawImage(image, margin * scale, margin * scale, width * scale, height * scale);
    const pixels = sc.getImageData(0, 0, w, h);
    const data = pixels.data;
    const filled = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) filled[i] = data[i * 4 + 3]! >= 110 ? 1 : 0;
    const dist = edt(filled, w, h);
    const radius = outline * scale;
    for (let i = 0; i < w * h; i++) {
      // 경계에서 1px에 걸쳐 투명해지게 (계단 없이 매끈한 가장자리)
      const alpha = Math.min(1, Math.max(0, radius + 0.5 - dist[i]!));
      const j = i * 4;
      data[j] = 255;
      data[j + 1] = 255;
      data[j + 2] = 255;
      data[j + 3] = Math.round(alpha * 255);
    }
    sc.putImageData(pixels, 0, 0);
  }

  if (shadow > 0) {
    // canvas 그림자는 변환(scale)의 영향을 안 받으므로 직접 해상도를 곱함
    context.shadowColor = `rgba(0, 0, 0, ${s.alpha})`;
    context.shadowBlur = s.blur * ratio;
    context.shadowOffsetY = s.offsetY * ratio;
  }
  if (silhouette) {
    // 그림자는 흰 테두리 모양을 따라감
    context.drawImage(silhouette, 0, 0, pixelWidth, pixelHeight);
    context.shadowColor = "transparent";
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;
    // 다 쓴 임시 캔버스는 바로 비워서 메모리를 돌려줌 (iOS Safari는 캔버스 메모리 한도가 작음)
    silhouette.width = silhouette.height = 0;
  }
  context.drawImage(image, margin * ratio, margin * ratio, width * ratio, height * ratio);

  return {
    canvas: out,
    width,
    height,
    margin,
    fullWidth: pixelWidth / ratio,
    fullHeight: pixelHeight / ratio,
    outline,
    shadow,
  };
}

/** 크기가 많이 바뀌었거나 테두리·그림자 설정이 바뀌었으면 다시 굽습니다 (조금 바뀐 건 늘려서 씀) */
export function needsRebake(baked: BakedSticker, width: number, outline: number, shadow: number) {
  const ratio = width / baked.width;
  return baked.outline !== outline || baked.shadow !== shadow || ratio > 1.1 || ratio < 0.8;
}
