"use client";

import { useGesture } from "@use-gesture/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Artwork } from "@/types/student";
import { BounceLoader } from "./BounceLoader";

/*
 * 작품 크게 보기 (상세 페이지에서 작품을 누르면 열림)
 *
 * - 휴대폰: 두 손가락으로 벌려 확대, 두 번 탭해서 확대/원래대로, 확대한 상태에선 끌어서 이동
 *           확대 안 한 상태에선 옆으로 밀어 이전·다음 작품, 아래로 내려 닫기
 * - PC: 더블클릭·휠로 확대, 끌어서 이동, ←/→로 이전·다음, Esc로 닫기
 * - 휴대폰 "뒤로" 제스처로도 닫힘 (열 때 history에 한 칸 쌓음)
 * - 작품명이 있으면 위 띠에 이름과 함께, 이야기가 있으면 아래 패널에 (위 오른쪽 버튼으로 펼치고 접음)
 */

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type View = { scale: number; x: number; y: number };

export function ImageViewer({
  name,
  works,
  start,
  startWithStory = false,
  onChange,
  onClose,
}: {
  name: string;
  works: Artwork[];
  start: number;
  /** 종이의 "이야기 보기"로 열었으면 이야기 패널을 펼친 채로 시작 */
  startWithStory?: boolean;
  /** 보고 있는 작품이 바뀔 때 (뒤의 스케치북도 같은 장으로) */
  onChange: (index: number) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [closing, setClosing] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hint, setHint] = useState(true);
  // 이야기 패널을 펼쳐 둘지 (이야기가 없는 작품으로 넘기면 안 보이고, 있는 작품으로 오면 다시 보임)
  const [storyOpen, setStoryOpen] = useState(startWithStory);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ scale: 1, x: 0, y: 0 });
  const [fit, setFit] = useState({ width: 0, height: 0 });
  const work = works[index]!;
  const showStory = storyOpen && !!work.story;

  /* ── 화면에 맞춘 그림 크기 ── */
  useLayoutEffect(() => {
    const stage = stageRef.current!;
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect();
      const ratio = Math.min(width / work.width, height / work.height);
      setFit({ width: work.width * ratio, height: work.height * ratio });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [work.width, work.height]);

  /** view → 화면. animate면 부드럽게 */
  const apply = useCallback((next: View, animate: boolean) => {
    view.current = next;
    const frame = frameRef.current;
    if (!frame) return;
    frame.style.transition = animate ? "transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s" : "none";
    frame.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
    setZoomed(next.scale > 1.01);
  }, []);

  /** 확대했을 때 그림이 화면 밖으로 너무 나가지 않게 이동 범위 제한 */
  const bounded = useCallback(
    (next: View): View => {
      const stage = stageRef.current!.getBoundingClientRect();
      const maxX = Math.max(0, (fit.width * next.scale - stage.width) / 2);
      const maxY = Math.max(0, (fit.height * next.scale - stage.height) / 2);
      return { scale: next.scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
    },
    [fit],
  );

  /** (clientX, clientY) 지점을 기준으로 scale까지 확대/축소 */
  const zoomAt = useCallback(
    (scale: number, clientX: number, clientY: number, animate: boolean) => {
      const rect = stageRef.current!.getBoundingClientRect();
      const ox = clientX - (rect.left + rect.width / 2);
      const oy = clientY - (rect.top + rect.height / 2);
      const { scale: s0, x: x0, y: y0 } = view.current;
      const s = clamp(scale, 1, MAX_SCALE);
      const next = { scale: s, x: ox - ((ox - x0) * s) / s0, y: oy - ((oy - y0) * s) / s0 };
      apply(s <= 1 ? { scale: 1, x: 0, y: 0 } : bounded(next), animate);
    },
    [apply, bounded],
  );

  /* ── 열고 닫기 + 뒤로가기 ── */
  const pushed = useRef(false);
  const finish = useCallback(() => {
    setClosing(true);
    setTimeout(onClose, 180);
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (pushed.current) {
      pushed.current = false;
      window.history.back(); // → popstate에서 finish
    } else {
      finish();
    }
  }, [finish]);

  useEffect(() => {
    // Next 라우터의 history 상태는 그대로 두고 한 칸만 쌓음
    window.history.pushState(window.history.state, "");
    pushed.current = true;
    const onPop = () => {
      pushed.current = false;
      finish();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [finish]);

  useEffect(() => {
    const timer = setTimeout(() => setHint(false), 2600);
    return () => clearTimeout(timer);
  }, []);

  /* ── 작품 넘기기 ── */
  const go = useCallback(
    (next: number, direction = Math.sign(next - index)) => {
      if (next < 0 || next >= works.length || next === index) {
        if (view.current.scale <= 1.01) apply({ scale: 1, x: 0, y: 0 }, true);
        return;
      }
      const frame = frameRef.current;
      const width = stageRef.current?.clientWidth ?? 400;
      // 지금 그림을 밀어내고 → 새 그림이 반대쪽에서 들어옴
      if (frame) {
        frame.style.transition = "transform 0.18s ease-in, opacity 0.18s";
        frame.style.transform = `translate3d(${-direction * width * 0.35}px, 0, 0)`;
        frame.style.opacity = "0";
      }
      setTimeout(() => {
        setLoaded(false);
        setIndex(next);
        onChange(next);
        if (frame) {
          frame.style.transition = "none";
          frame.style.transform = `translate3d(${direction * width * 0.25}px, 0, 0)`;
          requestAnimationFrame(() => {
            frame.style.opacity = "1";
            apply({ scale: 1, x: 0, y: 0 }, true);
          });
        }
      }, 170);
    },
    [apply, index, onChange, works.length],
  );

  // 이웃 작품 미리 불러오기
  useEffect(() => {
    for (const i of [index - 1, index + 1]) {
      if (works[i]) new window.Image().src = works[i].src;
    }
  }, [index, works]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
      else if (event.key === "ArrowRight") go(index + 1);
      else if (event.key === "ArrowLeft") go(index - 1);
      else if (event.key === "+" || event.key === "=") zoomAt(view.current.scale * 1.5, innerWidth / 2, innerHeight / 2, true);
      else if (event.key === "-") zoomAt(view.current.scale / 1.5, innerWidth / 2, innerHeight / 2, true);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [go, index, requestClose, zoomAt]);

  // 휠·트랙패드 핀치: 커서 위치를 기준으로 확대
  useEffect(() => {
    const stage = stageRef.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      zoomAt(view.current.scale * Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0025)), event.clientX, event.clientY, false);
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  /* ── 손가락·마우스 ── */
  const lastTap = useRef(0);
  useGesture(
    {
      onPinch: ({ origin: [ox, oy], offset: [scale], first, memo, last }) => {
        // 손가락 사이 지점을 기준으로 확대 (손가락이 움직이면 같이 이동)
        if (first) memo = { ...view.current };
        const rect = stageRef.current!.getBoundingClientRect();
        const cx = ox - (rect.left + rect.width / 2);
        const cy = oy - (rect.top + rect.height / 2);
        const s = clamp(scale, 1, MAX_SCALE);
        const next = { scale: s, x: cx - ((cx - memo.x) * s) / memo.scale, y: cy - ((cy - memo.y) * s) / memo.scale };
        if (last) apply(s <= 1.02 ? { scale: 1, x: 0, y: 0 } : bounded(next), true);
        else apply(next, false);
        return memo;
      },
      onDrag: ({ tap, event, first, last, movement: [mx, my], velocity: [vx, vy], direction: [dx, dy], pinching, cancel, memo }) => {
        if (pinching) return cancel();
        const pointer = event as PointerEvent;
        if (tap) {
          const now = performance.now();
          const onImage = !!(event.target as Element).closest(".viewer-frame");
          if (now - lastTap.current < 320) {
            lastTap.current = 0;
            // 두 번 탭: 확대 ↔ 원래대로
            if (view.current.scale > 1.01) apply({ scale: 1, x: 0, y: 0 }, true);
            else zoomAt(DOUBLE_TAP_SCALE, pointer.clientX, pointer.clientY, true);
          } else {
            lastTap.current = now;
            // 그림 바깥 빈 곳을 한 번 누르면 닫기 (확대 안 했을 때)
            if (!onImage && view.current.scale <= 1.01) {
              const at = now;
              setTimeout(() => lastTap.current === at && requestClose(), 330);
            }
          }
          return memo;
        }
        const state = (first || !memo ? { ...view.current, axis: null as "x" | "y" | null } : memo) as View & {
          axis: "x" | "y" | null;
        };
        if (state.scale > 1.01) {
          // 확대 상태: 끌어서 이동
          apply(bounded({ scale: state.scale, x: state.x + mx, y: state.y + my }), false);
          return state;
        }
        if (!state.axis && Math.hypot(mx, my) > 8) state.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
        const root = rootRef.current!;
        if (state.axis === "x") {
          // 옆으로: 따라오다가 놓으면 이전·다음
          const edge = (mx > 0 && index === 0) || (mx < 0 && index === works.length - 1);
          apply({ scale: 1, x: edge ? mx * 0.3 : mx, y: 0 }, false);
          if (last) {
            const commit = !edge && (Math.abs(mx) > 70 || (vx > 0.4 && Math.sign(dx) === Math.sign(mx)));
            if (commit) go(index - Math.sign(mx), -Math.sign(mx));
            else apply({ scale: 1, x: 0, y: 0 }, true);
          }
        } else if (state.axis === "y") {
          // 아래로 내리면 닫기 (배경이 점점 투명해짐)
          const down = Math.max(0, my);
          apply({ scale: 1 - Math.min(0.15, down / 2000), x: mx * 0.3, y: my > 0 ? my : my * 0.2 }, false);
          root.style.setProperty("--backdrop", String(1 - Math.min(0.7, down / 400)));
          if (last) {
            if (down > 110 || (vy > 0.5 && dy > 0 && my > 20)) {
              requestClose();
            } else {
              root.style.setProperty("--backdrop", "1");
              apply({ scale: 1, x: 0, y: 0 }, true);
            }
          }
        }
        return state;
      },
    },
    {
      target: stageRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true, pointer: { touch: true, keys: false } },
      pinch: { scaleBounds: { min: 0.8, max: MAX_SCALE }, rubberband: true, from: () => [view.current.scale, 0] },
    },
  );

  // 작품이 바뀌면 다시 불러오는 동안 스켈레톤
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) setLoaded(true);
  }, [index]);

  const toggleZoom = () => {
    if (view.current.scale > 1.01) apply({ scale: 1, x: 0, y: 0 }, true);
    else zoomAt(DOUBLE_TAP_SCALE, innerWidth / 2, innerHeight / 2, true);
  };

  return createPortal(
    <div
      ref={rootRef}
      className={`viewer ${closing ? "is-closing" : ""} ${showStory ? "has-story" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${name} 학생의 작품 ${index + 1} 크게 보기`}
    >
      <div className="viewer-bar">
        <p className="viewer-caption">
          <b>{name}</b>
          {work.title ? <em className="viewer-title">{work.title}</em> : null}
          <span>
            {index + 1} / {works.length}
          </span>
        </p>
        <div className="viewer-actions">
          {work.story ? (
            <button
              type="button"
              className={`viewer-button viewer-story-toggle ${storyOpen ? "is-on" : ""}`}
              onClick={() => setStoryOpen((open) => !open)}
              aria-pressed={storyOpen}
              aria-label={storyOpen ? "작품 이야기 접기" : "작품 이야기 보기"}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M5 6.5h14M5 11h14M5 15.5h9" />
              </svg>
              <span>이야기</span>
            </button>
          ) : null}
          <button type="button" className="viewer-button" onClick={toggleZoom} aria-label={zoomed ? "원래 크기로" : "확대"}>
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d={zoomed ? "M7.5 10.5h6M20 20l-4.8-4.8" : "M7.5 10.5h6M10.5 7.5v6M20 20l-4.8-4.8"} />
            </svg>
          </button>
          <button type="button" className="viewer-button" onClick={requestClose} aria-label="닫기">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div ref={stageRef} className={`viewer-stage ${zoomed ? "is-zoomed" : ""}`}>
        <div ref={frameRef} className="viewer-frame" style={{ width: fit.width, height: fit.height }}>
          {/* 확대해도 선명하도록 최적화 버전 대신 원본(웹용으로 줄인 파일)을 그대로 씀 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={work.id}
            ref={imgRef}
            src={work.src}
            width={work.width}
            height={work.height}
            alt={`${name} 작품 ${index + 1}`}
            draggable={false}
            className={loaded ? "is-loaded" : ""}
            onLoad={(event) => event.currentTarget.naturalWidth > 0 && setLoaded(true)}
          />
          {loaded ? null : <BounceLoader size={40} className="viewer-loading" />}
        </div>
      </div>

      {index > 0 ? (
        <button type="button" className="viewer-arrow is-prev" onClick={() => go(index - 1)} aria-label="이전 작품">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      ) : null}
      {index < works.length - 1 ? (
        <button type="button" className="viewer-arrow is-next" onClick={() => go(index + 1)} aria-label="다음 작품">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      ) : null}

      {/* 작품 이야기: 그림 아래 패널 (그림은 남은 자리에 맞춰 줄어듦) */}
      {showStory ? (
        <section className="viewer-story" aria-label="작품 이야기">
          <div className="viewer-story-inner">
            {work.title ? <h2>{work.title}</h2> : null}
            <p>{work.story}</p>
          </div>
        </section>
      ) : null}

      <p className={`viewer-hint ${hint && !zoomed && !showStory ? "" : "is-hidden"}`} aria-hidden>
        <span className="for-touch">두 손가락으로 벌리거나 두 번 탭하면 확대돼요</span>
        <span className="for-mouse">더블클릭하거나 휠을 굴리면 확대돼요</span>
      </p>
    </div>,
    document.body,
  );
}
