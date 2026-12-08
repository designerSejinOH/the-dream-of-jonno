"use client";

import { ImagePlus, Layers, PaintBucket, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { previewSticker } from "@/app/actions";
import type { StickerMode } from "@/lib/background-removal";
import { Dropzone } from "./dropzone";

const MODES: { value: StickerMode; title: string; description: string; icon: typeof Sparkles }[] = [
  { value: "ai", title: "AI 배경 제거", description: "사진 속 주인공만 남겨요", icon: Sparkles },
  { value: "solid", title: "단색 배경 제거", description: "흰 종이 그림·스캔본", icon: PaintBucket },
  { value: "none", title: "원본 그대로", description: "이미 배경을 지운 PNG", icon: Layers },
];

type Processed = { url: string; file: File };
type ModeState =
  | { status: "loading"; startedAt: number }
  | { status: "done"; result: Processed }
  | { status: "error"; error: string };

/** 브라우저에서 바로 확인: 이미 투명한 부분이 있는 이미지인지 */
async function detectTransparency(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale)),
    );
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let transparent = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! < 16) transparent++;
    return transparent / (data.length / 4) > 0.02;
  } catch {
    return false;
  }
}

/**
 * 스티커 이미지 선택 + 배경 처리 + 미리보기.
 * 처리된 투명 PNG를 onChange로 넘겨줍니다. 처리 중이면 onBusyChange(true).
 */
export function StickerPicker({
  onChange,
  onBusyChange,
}: {
  onChange: (file: File | null) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [mode, setMode] = useState<StickerMode>("ai");
  const [states, setStates] = useState<Partial<Record<StickerMode, ModeState>>>({});
  const [now, setNow] = useState(() => Date.now());
  const sourceRef = useRef<File | null>(null);

  const current = states[mode];
  const busy = current?.status === "loading";

  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);
  useEffect(() => {
    onChange(current?.status === "done" ? current.result.file : null);
  }, [current, onChange]);
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [busy]);

  const run = async (file: File, nextMode: StickerMode) => {
    setStates((s) => ({ ...s, [nextMode]: { status: "loading", startedAt: Date.now() } }));
    const formData = new FormData();
    formData.set("file", file);
    formData.set("mode", nextMode);
    const result = await previewSticker(formData);
    if (sourceRef.current !== file) return; // 그새 다른 이미지로 바뀜

    if (!result.ok) {
      setStates((s) => ({ ...s, [nextMode]: { status: "error", error: result.error } }));
      return;
    }
    const blob = await (await fetch(result.dataUrl)).blob();
    const processed = new File([blob], "sticker.png", { type: "image/png" });
    setStates((s) => ({
      ...s,
      [nextMode]: { status: "done", result: { url: result.dataUrl, file: processed } },
    }));
  };

  const selectFile = async (file: File) => {
    if (source) URL.revokeObjectURL(source.url);
    sourceRef.current = file;
    setSource({ file, url: URL.createObjectURL(file) });
    setStates({});
    const initial: StickerMode = (await detectTransparency(file)) ? "none" : "ai";
    setMode(initial);
    void run(file, initial);
  };

  const selectMode = (next: StickerMode) => {
    setMode(next);
    if (source && !states[next]) void run(source.file, next);
  };

  if (!source) {
    return (
      <Dropzone className="sticker-drop" onFiles={([file]) => file && selectFile(file)}>
        <span className="dropzone-icon">
          <ImagePlus size={26} strokeWidth={1.6} />
        </span>
        <strong>스티커 이미지</strong>
        <span className="muted">끌어다 놓거나 클릭해서 선택</span>
        <span className="dropzone-hint">투명 PNG는 그대로, 일반 사진은 배경을 지워드려요</span>
      </Dropzone>
    );
  }

  const elapsed = current?.status === "loading" ? Math.floor((now - current.startedAt) / 1000) : 0;

  return (
    <div className="sticker-picker">
      <div className="sticker-stage checker">
        {current?.status === "done" ? (
          <img src={current.result.url} alt="처리된 스티커 미리보기" />
        ) : (
          <img src={source.url} alt="원본" className={busy ? "is-dimmed" : ""} />
        )}
        {busy ? (
          <div className="stage-overlay">
            <span className="spinner" />
            <strong>{mode === "ai" ? "AI가 배경을 지우는 중" : "처리 중"}</strong>
            <span>{elapsed}초</span>
            {mode === "ai" && elapsed > 4 ? (
              <small>보통 10~20초 걸려요. 처음 한 번은 모델 다운로드(약 220MB)로 더 걸려요.</small>
            ) : null}
          </div>
        ) : null}
        {current?.status === "error" ? (
          <div className="stage-overlay is-error">
            <TriangleAlert size={22} />
            <span>{current.error}</span>
          </div>
        ) : null}
      </div>

      <div className="mode-list" role="radiogroup" aria-label="배경 처리 방식">
        {MODES.map(({ value, title, description, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            className={`mode-option ${mode === value ? "is-selected" : ""}`}
            onClick={() => selectMode(value)}
          >
            <Icon size={16} />
            <span>
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
            {states[value]?.status === "loading" ? <span className="spinner small" /> : null}
          </button>
        ))}
      </div>

      <Dropzone className="ghost-button small" onFiles={([file]) => file && selectFile(file)}>
        <RefreshCw size={14} />
        다른 이미지
      </Dropzone>
    </div>
  );
}
