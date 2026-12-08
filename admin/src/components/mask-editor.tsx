"use client";

import {
  ArrowLeft,
  Brush,
  Eraser,
  Expand,
  Eye,
  EyeOff,
  Grid3x3,
  PaintBucket,
  Redo2,
  RotateCcw,
  Shrink,
  Sparkle,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { AlphaMask } from "@client/types/student";
import { updateStickerMask } from "@/app/actions";
import type { AdminStudent } from "./student-detail-modal";
import { useToast } from "./toast";

/* ───────────── 마스크 데이터 ───────────── */

type Bits = Uint8Array;

function decode(mask: AlphaMask): Bits {
  const raw = atob(mask.data);
  const bits = new Uint8Array(mask.width * mask.height);
  for (let i = 0; i < bits.length; i++) bits[i] = (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
  return bits;
}

function encode(bits: Bits, width: number, height: number): AlphaMask {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) bytes[i >> 3]! |= 0x80 >> (i & 7);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { width, height, data: btoa(binary) };
}

const same = (a: Bits, b: Bits) => a.length === b.length && a.every((v, i) => v === b[i]);

/** 4방향으로 한 칸 넓히기(grow) 또는 줄이기(shrink) */
function morph(bits: Bits, w: number, h: number, grow: boolean): Bits {
  const out = new Uint8Array(bits.length);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : bits[y * w + x]!);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = [at(x, y), at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
      out[y * w + x] = grow ? (n.some(Boolean) ? 1 : 0) : n.every(Boolean) ? 1 : 0;
    }
  }
  return out;
}

/** 바깥과 이어지지 않은 빈칸(구멍)을 채웁니다. */
function fillHoles(bits: Bits, w: number, h: number): Bits {
  const outside = new Uint8Array(bits.length);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const i = y * w + x;
    if (!bits[i] && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) push(x, 0), push(x, h - 1);
  for (let y = 0; y < h; y++) push(0, y), push(w - 1, y);
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  return bits.map((v, i) => (v || !outside[i] ? 1 : 0));
}

/** 가장 큰 덩어리에 비해 아주 작은 조각(잡티)을 지웁니다. */
function removeSpecks(bits: Bits, w: number, h: number): Bits {
  const label = new Int32Array(bits.length).fill(-1);
  const sizes: number[] = [];
  for (let start = 0; start < bits.length; start++) {
    if (!bits[start] || label[start] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [start];
    label[start] = id;
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % w;
      const y = (i - x) / w;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (bits[j] && label[j] === -1) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    sizes.push(size);
  }
  const keep = Math.max(4, Math.max(0, ...sizes) * 0.04);
  return bits.map((v, i) => (v && sizes[label[i]!]! >= keep ? 1 : 0));
}

/** 붓 크기 1 = 한 칸, 2 = 십자, 3 이상 = 원 */
function brushCells(cx: number, cy: number, size: number, w: number, h: number) {
  const r = size - 1;
  const cells: number[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r * 0.8) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && y >= 0 && x < w && y < h) cells.push(y * w + x);
    }
  }
  return cells;
}

/** 원본 이미지 알파를 마스크 칸 크기로 평균 낸 값(0~255) */
async function loadAlphaGrid(src: string, w: number, h: number) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);

  const sum = new Float64Array(w * h);
  const count = new Float64Array(w * h);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(h - 1, Math.floor((y / height) * h));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(w - 1, Math.floor((x / width) * w));
      sum[gy * w + gx]! += data[(y * width + x) * 4 + 3]!;
      count[gy * w + gx]! += 1;
    }
  }
  return { image, alpha: sum.map((s, i) => s / Math.max(1, count[i]!)) };
}

/* ───────────── 편집기 ───────────── */

type Tool = "draw" | "erase";
const HISTORY_LIMIT = 60;

export function MaskEditor({
  student,
  onDone,
  onDirtyChange,
}: {
  student: AdminStudent;
  onDone: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const { width: w, height: h } = student.sticker.mask;
  const saved = useMemo(() => decode(student.sticker.mask), [student.sticker.mask]);

  const [bits, setBitsState] = useState<Bits>(saved);
  // 포인터 이벤트가 렌더보다 빨리 와도 최신 상태에 칠하도록 ref로도 들고 있습니다.
  const bitsRef = useRef(bits);
  const setBits = (next: Bits) => {
    bitsRef.current = next;
    setBitsState(next);
  };
  const [undoStack, setUndoStack] = useState<Bits[]>([]);
  const [redoStack, setRedoStack] = useState<Bits[]>([]);
  const [tool, setTool] = useState<Tool>("draw");
  const [brush, setBrush] = useState(2);
  const [showImage, setShowImage] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [threshold, setThreshold] = useState(128);
  const [hover, setHover] = useState<{ x: number; y: number; erase: boolean } | null>(null);
  const [source, setSource] = useState<{ image: HTMLImageElement; alpha: Float64Array } | null>(null);
  const [pending, startTransition] = useTransition();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ erase: boolean; last: [number, number] } | null>(null);
  const sliderSession = useRef(false);

  const cell = Math.max(3, Math.floor(Math.min(520 / w, 460 / h)));
  const dirty = !same(bits, saved);
  const filled = bits.reduce((n, v) => n + v, 0);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  useEffect(() => {
    let cancelled = false;
    loadAlphaGrid(student.sticker.src, w, h)
      .then((result) => !cancelled && setSource(result))
      .catch(() => !cancelled && toast("스티커 이미지를 불러오지 못했어요", "error"));
    return () => {
      cancelled = true;
    };
  }, [student.sticker.src, w, h, toast]);

  /** 모든 편집은 여기를 거쳐 실행 취소 기록을 남깁니다. */
  const commit = (next: Bits, { record = true }: { record?: boolean } = {}) => {
    if (record) {
      const previous = bitsRef.current;
      setUndoStack((stack) => [...stack.slice(-HISTORY_LIMIT + 1), previous]);
      setRedoStack([]);
    }
    setBits(next);
  };

  const apply = (operation: (bits: Bits, w: number, h: number) => Bits) => {
    sliderSession.current = false;
    const next = operation(bits, w, h);
    if (!same(next, bits)) commit(next);
  };

  const undo = () => {
    if (!undoStack.length) return;
    sliderSession.current = false;
    setRedoStack((stack) => [...stack, bitsRef.current]);
    setBits(undoStack.at(-1)!);
    setUndoStack((stack) => stack.slice(0, -1));
  };

  const redo = () => {
    if (!redoStack.length) return;
    sliderSession.current = false;
    setUndoStack((stack) => [...stack, bitsRef.current]);
    setBits(redoStack.at(-1)!);
    setRedoStack((stack) => stack.slice(0, -1));
  };

  // 단축키 핸들러가 항상 최신 undo/redo를 부르도록
  const historyRef = useRef({ undo, redo });
  historyRef.current = { undo, redo };

  const autoFromImage = (value: number) => {
    setThreshold(value);
    if (!source) return;
    const next = source.alpha.reduce((out, a, i) => ((out[i] = a >= value ? 1 : 0), out), new Uint8Array(w * h));
    // 슬라이더를 움직이는 동안은 실행 취소 기록을 한 번만 남깁니다.
    commit(next, { record: !sliderSession.current });
    sliderSession.current = true;
  };

  /* ── 그리기 ── */

  const cellAt = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * w);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * h);
    return [Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))] as [number, number];
  };

  const paint = (target: Bits, from: [number, number], to: [number, number], erase: boolean) => {
    // 빠르게 움직여도 끊기지 않도록 두 점 사이를 칸 단위로 이어 칠합니다.
    const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), 1);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(from[0] + ((to[0] - from[0]) * s) / steps);
      const y = Math.round(from[1] + ((to[1] - from[1]) * s) / steps);
      for (const i of brushCells(x, y, brush, w, h)) target[i] = erase ? 0 : 1;
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sliderSession.current = false;
    const erase = tool === "erase" ? !event.altKey && event.button !== 2 : event.altKey || event.button === 2;
    const at = cellAt(event);
    stroke.current = { erase, last: at };
    const next = bitsRef.current.slice();
    paint(next, at, at, erase);
    commit(next);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const at = cellAt(event);
    const current = stroke.current;
    setHover({
      x: at[0],
      y: at[1],
      erase: current ? current.erase : (tool === "erase") !== event.altKey,
    });
    if (!current) return;
    if (at[0] === current.last[0] && at[1] === current.last[1]) return;
    const next = bitsRef.current.slice();
    paint(next, current.last, at, current.erase);
    current.last = at;
    commit(next, { record: false });
  };

  const endStroke = () => {
    stroke.current = null;
  };

  /* ── 단축키 ── */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches("input:not([type=range]), textarea")) return;
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) historyRef.current.redo();
        else historyRef.current.undo();
      } else if (mod) {
        return;
      } else if (event.key === "b") setTool("draw");
      else if (event.key === "e") setTool("erase");
      else if (event.key === "[") setBrush((b) => Math.max(1, b - 1));
      else if (event.key === "]") setBrush((b) => Math.min(6, b + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ── 화면 그리기 ── */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * cell * dpr;
    canvas.height = h * cell * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w * cell, h * cell);

    if (source) {
      ctx.globalAlpha = showImage ? 1 : 0.18;
      ctx.drawImage(source.image, 0, 0, w * cell, h * cell);
      ctx.globalAlpha = 1;
    }

    // 칠해진 칸
    ctx.fillStyle = showImage ? "rgb(37 99 235 / 0.34)" : "rgb(37 99 235 / 0.72)";
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) if (bits[y * w + x]) ctx.fillRect(x * cell, y * cell, cell, cell);
    }

    if (showGrid && cell >= 5) {
      ctx.strokeStyle = "rgb(0 0 0 / 0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < w; x++) ctx.moveTo(x * cell + 0.5, 0), ctx.lineTo(x * cell + 0.5, h * cell);
      for (let y = 1; y < h; y++) ctx.moveTo(0, y * cell + 0.5), ctx.lineTo(w * cell, y * cell + 0.5);
      ctx.stroke();
    }

    // 모양 테두리
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && bits[y * w + x] === 1;
    ctx.strokeStyle = "#1d4ed8";
    ctx.lineWidth = 2;
    ctx.lineCap = "square";
    ctx.beginPath();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!on(x, y)) continue;
        const [l, t, r, b] = [x * cell, y * cell, (x + 1) * cell, (y + 1) * cell];
        if (!on(x, y - 1)) ctx.moveTo(l, t), ctx.lineTo(r, t);
        if (!on(x, y + 1)) ctx.moveTo(l, b), ctx.lineTo(r, b);
        if (!on(x - 1, y)) ctx.moveTo(l, t), ctx.lineTo(l, b);
        if (!on(x + 1, y)) ctx.moveTo(r, t), ctx.lineTo(r, b);
      }
    }
    ctx.stroke();

    // 붓 미리보기
    if (hover) {
      ctx.fillStyle = hover.erase ? "rgb(220 38 38 / 0.35)" : "rgb(37 99 235 / 0.45)";
      ctx.strokeStyle = hover.erase ? "#dc2626" : "#1d4ed8";
      ctx.lineWidth = 1;
      for (const i of brushCells(hover.x, hover.y, brush, w, h)) {
        const x = i % w;
        const y = (i - x) / w;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }, [bits, source, showImage, showGrid, hover, brush, cell, w, h]);

  /* ── 저장 ── */

  const save = () =>
    startTransition(async () => {
      const result = await updateStickerMask(student.slug, encode(bits, w, h));
      if (!result.ok) return toast(result.error, "error");
      toast("스티커 모양을 저장했어요");
      onDirtyChange(false);
      onDone();
    });

  return (
    <div className="modal-form">
      <header className="modal-header">
        <div className="mask-title">
          <button type="button" className="icon-button" onClick={onDone} aria-label="돌아가기" disabled={pending}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2>스티커 모양 조정</h2>
            <p className="muted">
              {student.name} · 메인 화면에서 이 파란 영역을 기준으로 스티커를 맞물리고 이름을 두릅니다.
            </p>
          </div>
        </div>
      </header>

      <div className="modal-body mask-layout">
        <div className="mask-stage checker">
          <canvas
            ref={canvasRef}
            style={{ width: w * cell, height: h * cell }}
            className={tool === "erase" ? "is-erase" : ""}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            onPointerLeave={() => setHover(null)}
            onContextMenu={(event) => event.preventDefault()}
          />
          {!source ? <span className="spinner mask-loading" /> : null}
        </div>

        <aside className="mask-tools">
          <section>
            <h3 className="section-label">도구</h3>
            <div className="tool-row" role="radiogroup" aria-label="도구">
              <button
                type="button"
                role="radio"
                aria-checked={tool === "draw"}
                className="tool-option"
                onClick={() => setTool("draw")}
              >
                <Brush size={16} /> 칠하기 <kbd>B</kbd>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={tool === "erase"}
                className="tool-option"
                onClick={() => setTool("erase")}
              >
                <Eraser size={16} /> 지우기 <kbd>E</kbd>
              </button>
            </div>
            <label className="range-field">
              <span>
                붓 크기 <b>{brush}</b>
                <kbd>[</kbd>
                <kbd>]</kbd>
              </span>
              <input type="range" min={1} max={6} value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
            </label>
            <p className="tool-hint">⌥ Option을 누르거나 오른쪽 클릭으로 그리면 반대 도구가 돼요.</p>
          </section>

          <section>
            <h3 className="section-label">이미지에서 다시 잡기</h3>
            <label className="range-field">
              <span>
                투명도 기준 <b>{Math.round((threshold / 255) * 100)}%</b>
              </span>
              <input
                type="range"
                min={8}
                max={248}
                value={threshold}
                disabled={!source}
                onChange={(e) => autoFromImage(Number(e.target.value))}
              />
              <span className="range-ends">
                <small>반투명까지 넓게</small>
                <small>진한 부분만</small>
              </span>
            </label>
          </section>

          <section>
            <h3 className="section-label">한 번에 고치기</h3>
            <div className="op-grid">
              <button type="button" className="button small" onClick={() => apply((b) => morph(b, w, h, true))}>
                <Expand size={14} /> 한 칸 넓히기
              </button>
              <button type="button" className="button small" onClick={() => apply((b) => morph(b, w, h, false))}>
                <Shrink size={14} /> 한 칸 줄이기
              </button>
              <button type="button" className="button small" onClick={() => apply(fillHoles)}>
                <PaintBucket size={14} /> 구멍 메우기
              </button>
              <button type="button" className="button small" onClick={() => apply(removeSpecks)}>
                <Sparkle size={14} /> 잡티 지우기
              </button>
            </div>
          </section>

          <section>
            <h3 className="section-label">보기</h3>
            <div className="op-grid">
              <button type="button" className="button small" aria-pressed={showImage} onClick={() => setShowImage(!showImage)}>
                {showImage ? <Eye size={14} /> : <EyeOff size={14} />} 이미지
              </button>
              <button type="button" className="button small" aria-pressed={showGrid} onClick={() => setShowGrid(!showGrid)}>
                <Grid3x3 size={14} /> 격자
              </button>
            </div>
            <p className="tool-hint">
              {w}×{h}칸 중 {filled}칸 ({Math.round((filled / (w * h)) * 100)}%)
            </p>
          </section>
        </aside>
      </div>

      <footer className="modal-footer">
        <div className="history-actions">
          <button type="button" className="icon-button" onClick={undo} disabled={!undoStack.length} aria-label="실행 취소 (⌘Z)" title="실행 취소 (⌘Z)">
            <Undo2 size={16} />
          </button>
          <button type="button" className="icon-button" onClick={redo} disabled={!redoStack.length} aria-label="다시 실행 (⇧⌘Z)" title="다시 실행 (⇧⌘Z)">
            <Redo2 size={16} />
          </button>
          <button
            type="button"
            className="ghost-button small"
            disabled={!dirty}
            onClick={() => {
              sliderSession.current = false;
              commit(saved);
            }}
          >
            <RotateCcw size={14} /> 저장된 상태로
          </button>
        </div>
        <div className="footer-actions">
          <button type="button" className="button" onClick={onDone} disabled={pending}>
            {dirty ? "변경 취소" : "닫기"}
          </button>
          <button type="button" className="button primary" onClick={save} disabled={!dirty || pending || filled === 0}>
            {pending ? <span className="spinner small light" /> : null} 모양 저장
          </button>
        </div>
      </footer>
    </div>
  );
}
