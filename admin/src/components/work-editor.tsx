"use client";

import {
  ArrowLeft,
  Contrast,
  FlipHorizontal2,
  RotateCcw,
  RotateCcwSquare,
  RotateCwSquare,
  ScanEye,
  Sun,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import type { Artwork, WorkEdit } from "@client/types/student";
import { editWork } from "@/app/actions";
import { IDENTITY_EDIT, MAX_ANGLE, rotatedFrame } from "@/lib/image-options";
import type { AdminStudent } from "./student-detail-modal";
import { useToast } from "./toast";

/*
 * 작품 사진 편집: 자르기 · 90° 회전 · 기울기 바로잡기 · 좌우 반전 · 밝기 · 대비
 * 화면에서는 원본 미리보기를 캔버스로 돌려 그리고, 저장하면 서버가 원본에서 같은 순서로 다시 만듭니다.
 * 자르기 영역은 회전 후 빈 모서리가 생기지 않는 범위(safe) 안에서만 움직입니다.
 */

type Rect = { x: number; y: number; width: number; height: number };
type Ratio = "free" | "original" | "1:1" | "4:3" | "3:4" | "16:9";
type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const RATIOS: [Ratio, string][] = [
  ["free", "자유"],
  ["original", "원본 비율"],
  ["1:1", "1:1"],
  ["4:3", "4:3"],
  ["3:4", "3:4"],
  ["16:9", "16:9"],
];
const STAGE_HEIGHT = 520;
const MIN_CROP = 24; // 원본 미리보기 기준 px

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const near = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;

type Base = { image: HTMLImageElement; width: number; height: number; original: boolean };

export function WorkEditor({
  student,
  work,
  index,
  onDone,
  onDirtyChange,
}: {
  student: AdminStudent;
  work: Artwork;
  index: number;
  onDone: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [base, setBase] = useState<Base | null>(null);

  // 원본 미리보기 불러오기 (편집 전 상태)
  useEffect(() => {
    let cancelled = false;
    let url = "";
    (async () => {
      try {
        const response = await fetch(`/api/image?slug=${student.slug}&target=${work.id}&mode=source&v=${encodeURIComponent(work.src)}`);
        if (!response.ok) throw new Error();
        url = URL.createObjectURL(await response.blob());
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!cancelled) {
          setBase({
            image,
            width: image.naturalWidth,
            height: image.naturalHeight,
            original: response.headers.get("X-Source-Original") === "true",
          });
        }
      } catch {
        if (!cancelled) toast("원본 이미지를 불러오지 못했어요", "error");
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [student.slug, work.id, work.src, toast]);

  return (
    <div className="modal-form">
      <header className="modal-header">
        <div className="mask-title">
          <button type="button" className="icon-button" onClick={onDone} aria-label="돌아가기" disabled={pending}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2>작품 {index + 1} 편집</h2>
            <p className="muted">
              {student.name} · 원본은 그대로 보관되고, 저장하면 원본에서 새로 만들어요. 언제든 원본으로 되돌릴 수 있어요.
            </p>
          </div>
        </div>
      </header>
      {base ? (
        <EditorBody
          key={work.src}
          base={base}
          work={work}
          pending={pending}
          onDone={onDone}
          onDirtyChange={onDirtyChange}
          onSave={(edit) =>
            startTransition(async () => {
              const result = await editWork(student.slug, work.id, edit);
              if (!result.ok) return toast(result.error, "error");
              toast(edit ? "작품 편집을 저장했어요" : "원본으로 되돌렸어요");
              onDirtyChange(false);
              onDone();
            })
          }
        />
      ) : (
        <div className="modal-body">
          <div className="mask-stage" style={{ minHeight: STAGE_HEIGHT }}>
            <span className="spinner" />
          </div>
        </div>
      )}
    </div>
  );
}

function EditorBody({
  base,
  work,
  pending,
  onDone,
  onDirtyChange,
  onSave,
}: {
  base: Base;
  work: Artwork;
  pending: boolean;
  onDone: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onSave: (edit: WorkEdit | null) => void;
}) {
  const initial = work.edit ?? IDENTITY_EDIT;
  const [rotate, setRotate] = useState<WorkEdit["rotate"]>(initial.rotate);
  const [flip, setFlip] = useState(initial.flip);
  const [angle, setAngle] = useState(initial.angle);
  const [brightness, setBrightness] = useState(initial.brightness);
  const [contrast, setContrast] = useState(initial.contrast);
  const [ratio, setRatio] = useState<Ratio>("free");
  const [previewOnly, setPreviewOnly] = useState(false);

  const turned = rotate === 90 || rotate === 270;
  const w = turned ? base.height : base.width;
  const h = turned ? base.width : base.height;
  const frame = useMemo(() => rotatedFrame(w, h, angle), [w, h, angle]);
  const [crop, setCrop] = useState<Rect>(() => {
    const start = rotatedFrame(w, h, initial.angle);
    return {
      x: initial.crop.x * start.canvasW,
      y: initial.crop.y * start.canvasH,
      width: initial.crop.width * start.canvasW,
      height: initial.crop.height * start.canvasH,
    };
  });

  /* ── 비율 ── */

  const ratioValue = (value: Ratio): number | null => {
    if (value === "free") return null;
    if (value === "original") return w / h;
    const [a, b] = value.split(":").map(Number);
    return a! / b!;
  };
  const locked = ratioValue(ratio);

  /** 영역 안에 들어가는 가장 큰 비율 r 사각형, center 근처 */
  const fitRatio = (r: number, safe: Rect, center?: { x: number; y: number }): Rect => {
    const width = Math.min(safe.width, safe.height * r);
    const height = width / r;
    const cx = center?.x ?? safe.x + safe.width / 2;
    const cy = center?.y ?? safe.y + safe.height / 2;
    return {
      x: clamp(cx - width / 2, safe.x, safe.x + safe.width - width),
      y: clamp(cy - height / 2, safe.y, safe.y + safe.height - height),
      width,
      height,
    };
  };

  /** 영역이 바뀌었을 때(기울기) 자르기를 그 안으로. 가득 차 있었다면 계속 가득 */
  const fitInto = (rect: Rect, previousSafe: Rect, safe: Rect): Rect => {
    if (near(rect, previousSafe)) return { ...safe };
    let { width, height } = rect;
    const r = width / height;
    if (locked) {
      const scale = Math.min(1, safe.width / width, safe.height / height);
      width *= scale;
      height = width / r;
    } else {
      width = Math.min(width, safe.width);
      height = Math.min(height, safe.height);
    }
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    return {
      x: clamp(cx - width / 2, safe.x, safe.x + safe.width - width),
      y: clamp(cy - height / 2, safe.y, safe.y + safe.height - height),
      width,
      height,
    };
  };

  const chooseRatio = (value: Ratio) => {
    setRatio(value);
    const r = ratioValue(value);
    if (r) setCrop((rect) => fitRatio(r, frame.safe, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }));
  };

  const changeAngle = (next: number) => {
    const nextFrame = rotatedFrame(w, h, next);
    // 캔버스 크기가 바뀌므로 가운데 기준으로 옮긴 뒤 안전 영역에 맞춤
    const dx = (nextFrame.canvasW - frame.canvasW) / 2;
    const dy = (nextFrame.canvasH - frame.canvasH) / 2;
    const moved = { ...crop, x: crop.x + dx, y: crop.y + dy };
    const previousSafe = { ...frame.safe, x: frame.safe.x + dx, y: frame.safe.y + dy };
    setCrop(fitInto(moved, previousSafe, nextFrame.safe));
    setAngle(next);
  };

  const turn = (direction: 1 | -1) => {
    const next = (((rotate + direction * 90) % 360) + 360) % 360 as WorkEdit["rotate"];
    const nw = next === 90 || next === 270 ? base.height : base.width;
    const nh = next === 90 || next === 270 ? base.width : base.height;
    const nextFrame = rotatedFrame(nw, nh, angle);
    setRotate(next);
    const r = ratio === "original" ? nw / nh : ratioValue(ratio);
    setCrop(r ? fitRatio(r, nextFrame.safe) : { ...nextFrame.safe });
  };

  const mirror = () => {
    setFlip(!flip);
    setAngle(-angle); // 기울기도 거울처럼 → 보이는 모습이 그대로 좌우만 뒤집힘
    setCrop((rect) => ({ ...rect, x: frame.canvasW - rect.x - rect.width }));
  };

  const resetAll = () => {
    const start = rotatedFrame(base.width, base.height, 0);
    setRotate(0);
    setFlip(false);
    setAngle(0);
    setBrightness(0);
    setContrast(0);
    setRatio("free");
    setCrop({ ...start.safe });
  };

  /* ── 저장 값 ── */

  const edit: WorkEdit = {
    rotate,
    flip,
    angle: Math.round(angle * 10) / 10,
    crop: {
      x: crop.x / frame.canvasW,
      y: crop.y / frame.canvasH,
      width: crop.width / frame.canvasW,
      height: crop.height / frame.canvasH,
    },
    brightness,
    contrast,
  };
  const key = (value: WorkEdit) =>
    JSON.stringify({
      ...value,
      crop: Object.fromEntries(Object.entries(value.crop).map(([k, v]) => [k, Math.round(v * 1000)])),
    });
  const dirty = key(edit) !== key(initial);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  /* ── 화면 크기 ── */

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(600);
  useLayoutEffect(() => {
    const element = stageRef.current!;
    const observer = new ResizeObserver(() => setStageWidth(element.clientWidth - 40));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const k = Math.min(stageWidth / frame.canvasW, (STAGE_HEIGHT - 40) / frame.canvasH);

  /* ── 그리기 ── */

  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(frame.canvasW * k * dpr);
    canvas.height = Math.round(frame.canvasH * k * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, frame.canvasW * k, frame.canvasH * k);
    ctx.save();
    ctx.translate((frame.canvasW * k) / 2, (frame.canvasH * k) / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(flip ? -1 : 1, 1);
    ctx.rotate((rotate * Math.PI) / 180);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(base.image, (-base.width * k) / 2, (-base.height * k) / 2, base.width * k, base.height * k);
    ctx.restore();
  }, [base, frame, k, angle, flip, rotate]);

  /* ── 자르기 끌기 ── */

  const drag = useRef<{ mode: "move" | Handle; start: Rect; x: number; y: number } | null>(null);

  const onPointerDown = (mode: "move" | Handle) => (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { mode, start: crop, x: event.clientX, y: event.clientY };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const state = drag.current;
    if (!state) return;
    const dx = (event.clientX - state.x) / k;
    const dy = (event.clientY - state.y) / k;
    const { start } = state;
    const safe = frame.safe;
    const right = safe.x + safe.width;
    const bottom = safe.y + safe.height;

    if (state.mode === "move") {
      setCrop({
        ...start,
        x: clamp(start.x + dx, safe.x, right - start.width),
        y: clamp(start.y + dy, safe.y, bottom - start.height),
      });
      return;
    }

    const mode = state.mode;
    if (locked && mode.length === 2) {
      // 비율 고정: 반대쪽 모서리를 고정점으로
      const sx = mode.includes("e") ? 1 : -1;
      const sy = mode.includes("s") ? 1 : -1;
      const ax = sx > 0 ? start.x : start.x + start.width;
      const ay = sy > 0 ? start.y : start.y + start.height;
      const maxW = Math.min(sx > 0 ? right - ax : ax - safe.x, (sy > 0 ? bottom - ay : ay - safe.y) * locked);
      const wanted = Math.max(start.width + sx * dx, (start.height + sy * dy) * locked);
      const width = clamp(wanted, Math.min(MIN_CROP, maxW), maxW);
      const height = width / locked;
      setCrop({ x: sx > 0 ? ax : ax - width, y: sy > 0 ? ay : ay - height, width, height });
      return;
    }

    let { x, y, width, height } = start;
    if (mode.includes("e")) width = clamp(start.width + dx, MIN_CROP, right - start.x);
    if (mode.includes("s")) height = clamp(start.height + dy, MIN_CROP, bottom - start.y);
    if (mode.includes("w")) {
      x = clamp(start.x + dx, safe.x, start.x + start.width - MIN_CROP);
      width = start.x + start.width - x;
    }
    if (mode.includes("n")) {
      y = clamp(start.y + dy, safe.y, start.y + start.height - MIN_CROP);
      height = start.y + start.height - y;
    }
    setCrop({ x, y, width, height });
  };

  const endDrag = () => {
    drag.current = null;
  };

  const handles: Handle[] = locked ? ["nw", "ne", "sw", "se"] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  const outW = Math.round(crop.width);
  const outH = Math.round(crop.height);

  return (
    <>
      <div className="modal-body mask-layout">
        <div ref={stageRef} className="mask-stage checker work-edit-stage" style={{ height: STAGE_HEIGHT }}>
          <div
            className="work-edit-canvas"
            style={{ width: frame.canvasW * k, height: frame.canvasH * k }}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <canvas
              ref={canvasRef}
              style={{
                width: frame.canvasW * k,
                height: frame.canvasH * k,
                filter: `brightness(${1 + brightness / 100}) contrast(${1 + contrast / 100})`,
              }}
            />
            <div
              className={`crop-box ${previewOnly ? "is-preview" : ""}`}
              style={{ left: crop.x * k, top: crop.y * k, width: crop.width * k, height: crop.height * k }}
              onPointerDown={onPointerDown("move")}
            >
              <span className="crop-thirds" aria-hidden />
              {handles.map((handle) => (
                <span key={handle} className={`crop-handle is-${handle}`} onPointerDown={onPointerDown(handle)} />
              ))}
            </div>
          </div>
        </div>

        <aside className="mask-tools">
          <section>
            <h3 className="section-label">자르기 비율</h3>
            <div className="ratio-grid" role="radiogroup" aria-label="자르기 비율">
              {RATIOS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={ratio === value}
                  className="tool-option"
                  onClick={() => chooseRatio(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="button small" onClick={() => setCrop(locked ? fitRatio(locked, frame.safe) : { ...frame.safe })}>
              자르기 전체로
            </button>
            <p className="tool-hint">
              결과 {outW}×{outH}px (미리보기 기준 · 저장은 원본 해상도로)
            </p>
          </section>

          <section>
            <h3 className="section-label">회전</h3>
            <div className="op-grid">
              <button type="button" className="button small" onClick={() => turn(-1)}>
                <RotateCcwSquare size={14} /> 왼쪽으로
              </button>
              <button type="button" className="button small" onClick={() => turn(1)}>
                <RotateCwSquare size={14} /> 오른쪽으로
              </button>
              <button type="button" className="button small" aria-pressed={flip} onClick={mirror}>
                <FlipHorizontal2 size={14} /> 좌우 반전
              </button>
            </div>
            <label className="range-field">
              <span>
                기울기 바로잡기 <b>{angle > 0 ? "+" : ""}{angle.toFixed(1)}°</b>
              </span>
              <input
                type="range"
                min={-MAX_ANGLE / 3}
                max={MAX_ANGLE / 3}
                step={0.1}
                value={angle}
                onChange={(event) => changeAngle(Number(event.target.value))}
                onDoubleClick={() => changeAngle(0)}
              />
              <span className="range-ends">
                <small>-15°</small>
                <small>더블클릭: 0°</small>
                <small>+15°</small>
              </span>
            </label>
          </section>

          <section>
            <h3 className="section-label">색</h3>
            <label className="range-field">
              <span>
                <Sun size={13} /> 밝기 <b>{brightness > 0 ? "+" : ""}{brightness}</b>
              </span>
              <input type="range" min={-50} max={50} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} onDoubleClick={() => setBrightness(0)} />
            </label>
            <label className="range-field">
              <span>
                <Contrast size={13} /> 대비 <b>{contrast > 0 ? "+" : ""}{contrast}</b>
              </span>
              <input type="range" min={-50} max={50} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} onDoubleClick={() => setContrast(0)} />
            </label>
          </section>

          <section>
            <div className="op-grid">
              <button type="button" className="button small" aria-pressed={previewOnly} onClick={() => setPreviewOnly(!previewOnly)}>
                <ScanEye size={14} /> 결과만 보기
              </button>
            </div>
            {!base.original ? (
              <p className="tool-hint">원본 보관 기능 전에 올린 사진이라, 지금 사이트의 사진을 원본 삼아 편집해요.</p>
            ) : null}
          </section>
        </aside>
      </div>

      <footer className="modal-footer">
        <div className="history-actions">
          <button type="button" className="ghost-button small" onClick={resetAll}>
            <RotateCcw size={14} /> 편집 모두 지우기
          </button>
          {work.edit ? (
            <button type="button" className="ghost-button small" disabled={pending} onClick={() => onSave(null)}>
              원본으로 되돌리고 저장
            </button>
          ) : null}
        </div>
        <div className="footer-actions">
          <button type="button" className="button" onClick={onDone} disabled={pending}>
            {dirty ? "변경 취소" : "닫기"}
          </button>
          <button type="button" className="button primary" onClick={() => onSave(edit)} disabled={!dirty || pending}>
            {pending ? <span className="spinner small light" /> : null} 저장
          </button>
        </div>
      </footer>
    </>
  );
}
