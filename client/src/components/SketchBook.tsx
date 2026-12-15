"use client";

import { useDrag } from "@use-gesture/react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { STUDENT_CLASS_COLORS, STUDENT_CLASS_LABELS, type Artwork, type StudentClass } from "@/types/student";
import { ImageViewer } from "./ImageViewer";
import { BounceLoader } from "./BounceLoader";

/*
 * 학생 작품 넘겨보기
 *
 * 같은 비율의 종이에 작품 사진이 한 장씩 붙어 있고, 종이들이 한 더미로 쌓여 있습니다.
 * 내리면 맨 위 장이 위쪽 모서리를 축으로 넘어가고, 아래 장들은 살짝 비뚤게 깔려 있다가
 * 맨 위로 올라오면 반듯하게 펴집니다.
 *
 * - 넘김 진행도 = 화면 안쪽 스크롤 영역(.book-scroller)의 스크롤 위치. 거꾸로 올리면 되넘겨집니다.
 *   문서 전체는 스크롤하지 않습니다 → 휴대폰 브라우저 주소창·툴바가 나왔다 들어갔다 하며 화면 높이가 바뀌지 않음.
 * - 터치 세로 스와이프는 브라우저 스크롤 + CSS scroll-snap 그대로 (관성이 가장 자연스러움, 한 번에 한 장).
 * - 휠·트랙패드·버튼·키·드래그·목록 고르기는 "움직임 엔진"이 목표 장을 향해 부드럽게 따라가며 스크롤을 직접 씁니다.
 * - 맨 위 작품을 누르면(또는 돋보기 버튼) 크게 보기(ImageViewer)가 열립니다. 그 밖의 곳을 누르면 다음 장.
 * - 작품 목록: 세로 화면은 아래 가로 띠, 가로 화면(태블릿 가로·PC)은 오른쪽 그리드.
 *   누르면 그 장으로 가고, 넘길 때마다 지금 보는 작품이 표시되며 목록 안에서 보이게 따라 움직입니다.
 */

type Props = {
  slug: string;
  name: string;
  /** 반 (이름 옆에 컬러칩 + 반 이름) */
  group?: StudentClass;
  works: Artwork[];
};

/** 한 장 넘기는 데 필요한 스크롤 = 무대 높이 × 이 비율 */
const STEP_RATIO = 0.7;
/** 맨 위 장 아래로 몇 장까지 보여 줄지 */
const PILE_DEPTH = 3;
/** 종이 비율(가로/세로) 후보. 모든 장이 같은 비율이고, 이 학생의 작품들이 가장 크게 보이는 것을 고릅니다 */
const PAPER_RATIOS = [3 / 4, 1, 4 / 3];
/** 가로 화면(태블릿 가로·PC)이면 목록이 오른쪽, 이전·다음 버튼이 종이 아래. 아니면 목록이 아래 띠 (CSS와 같은 조건) */
const WIDE_QUERY = "(orientation: landscape) and (min-width: 640px)";

/**
 * 영역(areaW × areaH)에 종이 비율 후보를 하나씩 넣어 보고, 작품 사진들이 평균적으로 가장 크게 보이는 비율을 고릅니다.
 * (가로 사진이 많은 학생은 세로 화면에서도 정사각형·가로 종이가 나을 수 있음)
 */
function choosePaper(works: Artwork[], areaW: number, areaH: number, padRatio: number) {
  if (works.length === 0 || areaW <= 0 || areaH <= 0) return areaW >= areaH ? 4 / 3 : 3 / 4;
  let best = PAPER_RATIOS[0]!;
  let bestScore = -1;
  for (const ratio of PAPER_RATIOS) {
    const sheetW = Math.min(areaW, areaH * ratio);
    const sheetH = sheetW / ratio;
    const pad = Math.min(sheetW, sheetH) * padRatio;
    const mountW = sheetW - pad * 2;
    const mountH = sheetH - pad * 2;
    let score = 0;
    for (const work of works) {
      const aspect = work.width / work.height;
      const w = Math.min(mountW, mountH * aspect);
      score += w * (w / aspect);
    }
    // 거의 같으면 영역 모양에 맞는 쪽(종이가 화면을 더 채움)
    score *= 1 + 0.02 * (1 - Math.abs(Math.log(ratio / (areaW / areaH))));
    if (score > bestScore) {
      bestScore = score;
      best = ratio;
    }
  }
  return best;
}
/** 작품 사진 크기 (미리 불러오기와 실제 <img>가 같은 파일을 받도록 한곳에서) */
const PHOTO_SIZES = "(min-width: 1000px) 960px, 92vw";
const THUMB_SIZES = "(orientation: landscape) and (min-width: 640px) 120px, 64px";
/** 이만큼 기다렸는데 다 안 왔으면, 맨 위 작품만 와 있어도 먼저 보여 줌 (나머지는 뒤에서 계속 받음) */
const SOFT_TIMEOUT = 5000;
/** 이 시간이 지나면 무조건 보여 줌 */
const HARD_TIMEOUT = 12000;

/** next/image가 고를 것과 같은 주소로 미리 받아 둡니다 (화면 크기·해상도에 맞는 파일만) */
function preload(work: Artwork, sizes: string): Promise<void> {
  const { props } = getImageProps({ src: work.src, width: work.width, height: work.height, alt: "", sizes });
  const image = new window.Image();
  image.decoding = "async";
  if (props.sizes) image.sizes = props.sizes;
  if (props.srcSet) image.srcset = props.srcSet;
  image.src = props.src;
  return image.decode().catch(() => undefined); // 못 받은 사진은 그 장에서 다시 시도함
}

/** 목록에서 이만큼 떨어진 작품은 넘기는 모션 없이 바로 이동 */
const JUMP_DISTANCE = 2;

/** 장마다 정해진 "비뚤어짐" (매번 같게). 번갈아 반대로 기울여 더미 모서리가 보이게 */
function jitter(index: number) {
  const a = Math.sin(index * 12.9898 + 4.1) * 43758.5453;
  const b = Math.sin(index * 78.233 + 1.7) * 12543.1234;
  const side = index % 2 === 0 ? 1 : -1;
  // 아주 살짝만: 더미 모서리가 겨우 보일 정도로 (종이가 눈에 띄지 않고 작품에 시선이 가게)
  return { rotate: side * (0.5 + (a - Math.floor(a)) * 0.9), x: side * (2 + (b - Math.floor(b)) * 4) };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function SketchBook({ name, group, works }: Props) {
  const total = works.length + 1; // 작품들 + 마지막 장
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const sheetRefs = useRef<(HTMLDivElement | null)[]>([]);
  const metrics = useRef({ step: 600, reduce: false });
  const indexRef = useRef(0);
  const [index, setIndex] = useState(0);
  // 작품 이야기 전체를 모달로 보고 있는 작품 번호
  const [storyFor, setStoryFor] = useState<number | null>(null);
  const [hint, setHint] = useState("넘겨 보세요");
  // 처음에 작품 사진을 다 받을 때까지 가운데 로딩 표시 → 다 오면 종이 더미가 쌓이며 나타남
  const [ready, setReady] = useState(works.length === 0);
  useEffect(() => {
    if (works.length === 0) return;
    let alive = true;
    let firstLoaded = false;
    let softPassed = false;
    const show = () => alive && setReady(true);
    const first = preload(works[0]!, PHOTO_SIZES).then(() => {
      firstLoaded = true;
      if (softPassed) show();
    });
    Promise.all([
      first,
      ...works.slice(1).map((work) => preload(work, PHOTO_SIZES)),
      ...works.map((work) => preload(work, THUMB_SIZES)),
    ]).then(show);
    const soft = setTimeout(() => {
      softPassed = true;
      if (firstLoaded) show();
    }, SOFT_TIMEOUT);
    const hard = setTimeout(show, HARD_TIMEOUT);
    return () => {
      alive = false;
      clearTimeout(soft);
      clearTimeout(hard);
    };
  }, [works]);
  // 크게 보기: 열려 있으면 보고 있는 작품 번호
  const [viewer, setViewer] = useState<number | null>(null);
  // 크게 보기·이야기 모달이 떠 있으면 종이 넘기기(휠·키)를 멈춤
  const viewerOpen = useRef(false);
  useEffect(() => {
    viewerOpen.current = viewer !== null || storyFor !== null;
  }, [viewer, storyFor]);

  /** 스크롤 위치(px) 읽기/쓰기: 문서가 아니라 안쪽 스크롤 영역 */
  const scrollPos = () => scrollerRef.current?.scrollTop ?? 0;
  const setScrollPos = (y: number) => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = y;
  };

  // 움직임 엔진 상태 (아래 "움직임 엔진" 참고). 크기 재기에서도 쓰므로 먼저 선언
  const engine = useRef({ target: 0, visual: 0, tau: 0.12, running: false, hold: false, frame: 0, last: 0 });

  const setSnap = (on: boolean) => {
    if (scrollerRef.current) scrollerRef.current.style.scrollSnapType = on ? "" : "none";
  };

  /* ── 스크롤 위치 → 각 장의 모양 ── */

  const render = useCallback(() => {
    const { step, reduce } = metrics.current;
    const p = clamp(scrollPos() / step, 0, total - 1);
    let above = 1; // 바로 위 장의 넘김 정도
    sheetRefs.current.forEach((sheet, i) => {
      if (!sheet) return;
      const d = i - p; // 0 = 맨 위, 음수 = 넘어가는 중, 양수 = 아래에 깔림
      const hidden = d <= -1 || d > PILE_DEPTH + 0.5;
      sheet.style.visibility = hidden ? "hidden" : "visible";
      // 맨 위에 반듯하게 놓인 장 (눌러서 크게 볼 수 있음)
      sheet.classList.toggle("is-top", Math.abs(d) < 0.02);
      if (hidden) {
        above = d <= -1 ? 1 : 0;
        return;
      }
      const f = clamp(-d, 0, 1);
      if (reduce) {
        sheet.style.transform = "none";
        sheet.style.opacity = String(1 - f);
      } else if (d < 0) {
        sheet.style.transform = `rotateX(${(f * 180).toFixed(2)}deg)`;
      } else {
        // 깔린 장: 같은 크기로 조금씩 아래·옆으로 밀리고 비뚤게. 맨 위로 올라올수록 반듯해짐
        const t = clamp(d, 0, 1);
        const depth = clamp(d, 0, PILE_DEPTH);
        const { rotate, x } = jitter(i);
        sheet.style.transform =
          `translate3d(${(x * t).toFixed(2)}px, ${(depth * 4).toFixed(2)}px, 0) ` +
          `rotate(${(rotate * t).toFixed(3)}deg)`;
      }
      sheet.style.setProperty("--depth", clamp(d, 0, PILE_DEPTH).toFixed(3));
      sheet.style.setProperty("--f", f.toFixed(4));
      // 위 장이 들리는 동안 이 장에 드리우는 그림자
      sheet.style.setProperty("--shade", (above > 0 && above < 1 ? 0.3 * (1 - above) : 0).toFixed(3));
      above = f;
    });
    progressRef.current?.style.setProperty("transform", `scaleX(${total > 1 ? (p / (total - 1)).toFixed(4) : 1})`);
    rootRef.current?.style.setProperty("--p", p.toFixed(4));
    const rounded = Math.round(p);
    if (rounded !== indexRef.current) {
      indexRef.current = rounded;
      setIndex(rounded);
    }
  }, [total]);

  /* ── 크기 재기: 헤더 높이, 무대, 사진 더미 영역 ── */

  useLayoutEffect(() => {
    const root = rootRef.current!;
    const stage = stageRef.current!;
    const pile = pileRef.current!;
    let lastStep = 0;
    const measure = () => {
      metrics.current.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const header = document.querySelector("body header");
      const headerHeight = header ? header.getBoundingClientRect().height : 64;
      root.style.setProperty("--book-top", `${headerHeight}px`);

      const { width: stageWidth, height: stageHeight } = stage.getBoundingClientRect();
      const step = stageHeight * STEP_RATIO;
      metrics.current.step = step;
      // 크기가 바뀌어도(회전 등) 보던 장 그대로.
      // (스크롤 위치로 다시 계산하면 브라우저가 먼저 스냅을 맞춰 둔 경우 한 장 어긋나므로, 마지막으로 그린 장 기준)
      if (lastStep > 0 && Math.abs(step - lastStep) > 0.5) {
        const e = engine.current;
        const page = e.running ? Math.round(e.target) : indexRef.current;
        if (e.running) {
          cancelAnimationFrame(e.frame);
          e.running = false;
          e.hold = false;
          setSnap(true);
        }
        setScrollPos(page * step);
      }
      lastStep = step;

      // 사진이 놓일 영역
      // - 세로 화면(휴대폰): 이전·다음 버튼은 아래 목록 띠 양옆에 있으므로 종이가 무대를 거의 다 씀
      // - 가로 화면: 위아래에 같은 여백(아래엔 이전·다음 버튼) → 종이가 무대 정가운데.
      //   휴대폰 가로처럼 낮은 화면은 위 여백을 줄이고 아래 버튼 자리만 비움 (종이를 살짝 위로)
      const wide = window.matchMedia(WIDE_QUERY).matches;
      const short = stageHeight < 480;
      // PC(넓고 키 큰 화면): 스케치북 둘레에 넉넉한 여백. 아래는 이전/다음 버튼 자리까지 확보
      const roomy = wide && !short && stageWidth >= 720;
      // 위에는 아무것도 없으니 여백을 줄여 종이를 위로 붙이고 크게. 아래는 이전·다음 버튼 자리만큼
      const top = !wide ? 12 : short ? 14 : roomy ? clamp(stageHeight * 0.045, 24, 44) : clamp(stageHeight * 0.04, 20, 36);
      const bottom = !wide
        ? 32
        : short
          ? 74
          : roomy
            ? Math.max(clamp(stageHeight * 0.13, 60, 130) + 16, 88)
            : clamp(stageHeight * 0.1, 48, 92);
      const side = roomy ? clamp(stageWidth * 0.1, 56, 160) : wide ? 20 : 12;
      const width = Math.min(stageWidth - side * 2, roomy ? 880 : 960);
      const height = stageHeight - top - bottom;
      const padRatio = wide ? 0.07 : 0.055;
      pile.style.setProperty("--pile-offset", `${bottom - top}px`);
      pile.style.setProperty("--area-w", `${Math.round(width)}px`);
      pile.style.setProperty("--area-h", `${Math.round(height)}px`);
      pile.style.setProperty("--pad-ratio", String(padRatio));
      pile.style.setProperty("--a", String(choosePaper(works, width, height, padRatio)));
      render();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [render, works]);

  useEffect(() => {
    const scroller = scrollerRef.current!;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(render);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [render]);

  useEffect(() => {
    const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    setHint(touch ? "위로 밀어서 넘겨 보세요" : "스크롤하거나 끌어서 넘겨 보세요");
  }, []);


  /* ── 움직임 엔진 ──
   * 휠·트랙패드·버튼·키·드래그 놓기는 모두 이 엔진으로 움직입니다.
   * 목표(target)를 정하면 화면(visual)이 매 프레임 부드럽게(지수 감쇠) 따라가며 스크롤 위치를 직접 씁니다.
   * → 고르지 않은 휠 입력이나 브라우저 스냅 보정이 그대로 떨림으로 보이지 않습니다.
   * 엔진이 움직이는 동안엔 CSS 스냅을 끄고, 멈추면 다시 켭니다(터치 스와이프는 브라우저 스크롤+스냅 그대로).
   */

  const stopEngine = useCallback(() => {
    const e = engine.current;
    if (!e.running) return;
    cancelAnimationFrame(e.frame);
    e.running = false;
    e.hold = false;
  }, []);

  const tick = useCallback(
    (now: number) => {
      const e = engine.current;
      const { step, reduce } = metrics.current;
      const dt = Math.min(0.05, (now - e.last) / 1000);
      e.last = now;
      e.visual += (e.target - e.visual) * (reduce ? 1 : 1 - Math.exp(-dt / e.tau));
      const settled = Math.abs(e.target - e.visual) < 0.0015;
      if (settled) e.visual = e.target;
      setScrollPos(e.visual * step);
      render(); // 같은 프레임에 바로 그림 (scroll 이벤트를 기다리면 한 프레임 늦음)
      if (settled && !e.hold) {
        e.running = false;
        setSnap(true);
        return;
      }
      e.frame = requestAnimationFrame(tick);
    },
    [render],
  );

  /** 엔진을 깨워 target을 향해 움직이게 합니다. tau가 작을수록 바짝 따라감 */
  const drive = useCallback(
    (tau: number) => {
      const e = engine.current;
      e.tau = tau;
      if (e.running) return;
      e.visual = scrollPos() / metrics.current.step;
      e.running = true;
      e.last = performance.now();
      setSnap(false);
      e.frame = requestAnimationFrame(tick);
    },
    [tick],
  );

  /** 지금 향하고 있는 장 (움직이는 중이면 도착할 장) */
  const currentPage = useCallback(
    () => (engine.current.running ? Math.round(engine.current.target) : Math.round(scrollPos() / metrics.current.step)),
    [],
  );

  const goTo = useCallback(
    (page: number) => {
      const e = engine.current;
      if (!e.running) e.visual = scrollPos() / metrics.current.step;
      e.target = clamp(Math.round(page), 0, total - 1);
      e.hold = false;
      drive(0.11);
    },
    [drive, total],
  );

  /** 넘기는 모션 없이 바로 그 장으로 */
  const jumpTo = useCallback(
    (page: number) => {
      stopEngine();
      setSnap(false);
      setScrollPos(clamp(Math.round(page), 0, total - 1) * metrics.current.step);
      render();
      requestAnimationFrame(() => setSnap(true));
    },
    [render, stopEngine, total],
  );

  /** 목록에서 고른 작품: 가까우면 넘겨서, 멀면 바로 */
  const show = useCallback(
    (page: number) => (Math.abs(page - currentPage()) <= JUMP_DISTANCE ? goTo(page) : jumpTo(page)),
    [currentPage, goTo, jumpTo],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input, textarea, select") || viewerOpen.current) return;
      const onButton = !!target?.closest("button, a");
      if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === "PageDown") goTo(currentPage() + 1);
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp") goTo(currentPage() - 1);
      else if (event.key === " " && !onButton) goTo(currentPage() + (event.shiftKey ? -1 : 1));
      else if (event.key === "Enter" && !onButton && indexRef.current < works.length) setViewer(indexRef.current);
      else if (event.key === "Home") jumpTo(0);
      else if (event.key === "End") jumpTo(total - 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, jumpTo, currentPage, total, works.length]);

  // 손가락으로 직접 스크롤하기 시작하면 엔진은 비켜 줌 (브라우저 스크롤·스냅에 맡김)
  useEffect(() => {
    const scroller = scrollerRef.current!;
    const onTouch = () => {
      if (!engine.current.running) return;
      stopEngine();
      setSnap(true);
    };
    scroller.addEventListener("touchstart", onTouch, { passive: true });
    return () => {
      scroller.removeEventListener("touchstart", onTouch);
      cancelAnimationFrame(engine.current.frame);
    };
  }, [stopEngine]);

  // 휠·트랙패드
  // - 마우스 휠 한 칸 = 한 장
  // - 트랙패드: 손가락을 따라 넘어가다가 0.25장만큼 밀면 그 자리에서 바로 한 장 넘김 (관성이 끝나길 기다리지 않음)
  //   덜 밀고 손을 떼면 가까운 장으로 안착.
  // - 넘긴 뒤 이어지는 관성 꼬리(점점 작아지는 입력)는 무시하고, 다시 커지는 입력 = 새 스와이프로 보고 바로 다음 장
  useEffect(() => {
    /** 트랙패드로 이만큼(장) 밀면 바로 넘김 */
    const COMMIT = 0.25;
    /** 입력이 이만큼(ms) 끊기면 다른 제스처 */
    const GAP = 140;

    let mode: "idle" | "notch" | "pad" | "tail" = "idle";
    let from = 0;
    let last = 0; // 마지막 입력 시각
    let notchLock = 0;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    // 관성 꼬리
    let tailSign = 0;
    let tailAbs = 0;
    let rising = 0;

    const settle = () => {
      if (mode !== "pad") return;
      const moved = engine.current.target - from;
      mode = "idle";
      goTo(moved > 0.15 ? from + 1 : moved < -0.15 ? from - 1 : from);
    };

    const onWheel = (event: WheelEvent) => {
      if (viewerOpen.current || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      // 작품 목록 위에서는 목록을 그냥 스크롤
      if (event.target instanceof Element && event.target.closest(".book-thumbs")) return;
      event.preventDefault();
      const now = performance.now();
      const { step } = metrics.current;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
      if (delta === 0) return;
      const sign = Math.sign(delta);
      const abs = Math.abs(delta);
      const gap = now - last;
      last = now;

      // 넘긴 뒤의 관성 꼬리: 같은 방향으로 점점 작아지는 동안은 무시.
      // 끊기거나, 방향이 바뀌거나, 두 번 연달아 커지면(손가락이 다시 밂) 새 제스처
      if (mode === "tail") {
        if (gap > GAP || sign !== tailSign) {
          mode = "idle";
        } else {
          rising = abs > tailAbs * 1.25 + 1.5 ? rising + 1 : 0;
          tailAbs = abs;
          if (rising >= 2 && abs >= 4) mode = "idle";
          else return;
        }
      }

      if (mode === "idle" || gap > GAP) {
        // 새 제스처: 첫 입력이 크면(또는 줄 단위면) 마우스 휠로 봄
        const notch = event.deltaMode !== 0 || abs >= 50;
        mode = notch ? "notch" : "pad";
        from = currentPage();
        if (!engine.current.running) engine.current.target = scrollPos() / step;
      }

      if (mode === "notch") {
        // 휠을 계속 굴리면 한 칸씩 이어서. 잘게 따라오는 입력은 무시
        if (abs < 50 || now < notchLock) return;
        notchLock = now + 260;
        goTo(currentPage() + sign);
        return;
      }

      const e = engine.current;
      const lo = Math.max(0, from - 1);
      const hi = Math.min(total - 1, from + 1);
      e.target = clamp(e.target + delta / step, lo, hi);
      const moved = e.target - from;
      clearTimeout(settleTimer);
      if (Math.abs(moved) >= COMMIT && from + Math.sign(moved) >= 0 && from + Math.sign(moved) <= total - 1) {
        // 충분히 밀었음 → 바로 넘김. 이어지는 관성은 꼬리로 흘려보냄
        mode = "tail";
        tailSign = sign;
        tailAbs = abs;
        rising = 0;
        goTo(from + Math.sign(moved));
        return;
      }
      e.hold = true; // 손가락이 움직이는 동안은 멈춰도 스냅하지 않음
      drive(0.07);
      settleTimer = setTimeout(settle, GAP);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      clearTimeout(settleTimer);
    };
  }, [goTo, drive, currentPage, total]);

  /* ── 드래그·스와이프 ── */

  const bind = useDrag(
    ({ first, last, tap, movement: [mx, my], velocity: [vx, vy], direction: [dx, dy], event, memo }) => {
      const target = event.target as Element | null;
      if (tap) {
        if (target?.closest("a, button")) return memo;
        // 맨 위 작품 사진을 누르면 크게 보기, 그 밖은 다음 장
        if (target?.closest(".sheet.is-top .sheet-photo.is-loaded") && !engine.current.running) setViewer(indexRef.current);
        else goTo(currentPage() + 1);
        return memo;
      }
      const state = (memo ?? { start: scrollPos(), axis: null, active: false }) as {
        start: number;
        axis: "x" | "y" | null;
        active: boolean;
      };
      if (first) {
        state.start = scrollPos();
        state.axis = null;
        state.active = false;
      }
      if (!state.axis && Math.hypot(mx, my) > 6) state.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      const isTouch = "pointerType" in event && (event as PointerEvent).pointerType !== "mouse";
      // 터치의 세로 스와이프는 브라우저 스크롤이 처리 (관성까지 자연스럽게)
      if (!state.axis || (isTouch && state.axis === "y")) return state;

      if (!state.active) {
        state.active = true;
        stopEngine();
        state.start = scrollPos();
        setSnap(false);
      }
      const stage = stageRef.current!;
      const { step } = metrics.current;
      // 화면 절반쯤 끌면 한 장
      const distance = state.axis === "x" ? stage.clientWidth * 0.55 : stage.clientHeight * 0.5;
      const moved = -(state.axis === "x" ? mx : my);
      setScrollPos(clamp(state.start + (moved / distance) * step, 0, (total - 1) * step));

      if (last) {
        const p = scrollPos() / step;
        const from = Math.round(state.start / step);
        const speed = state.axis === "x" ? vx : vy;
        const direction = -(state.axis === "x" ? dx : dy);
        let destination = Math.round(p);
        // 빠르게 튕기면 조금만 끌어도 넘어가게
        if (speed > 0.25 && direction !== 0) {
          destination = direction > 0 ? Math.max(destination, from + 1) : Math.min(destination, from - 1);
        }
        goTo(clamp(destination, from - 1, from + 1));
      }
      return state;
    },
    // keys: false → 버튼에 포커스가 있을 때 방향키를 use-gesture가 가로채지 않게 (←/→는 위의 키 처리로)
    { filterTaps: true, pointer: { touch: true, keys: false }, threshold: 2 },
  );

  /* ── 그리기 ── */


  return (
    <div
      ref={rootRef}
      className={`book-page ${ready ? "is-ready" : ""}`}
      style={{ "--pages": total } as CSSProperties}
    >
      <div className={`page-loader ${ready ? "is-done" : ""}`} aria-hidden={ready || undefined}>
        <BounceLoader size={44} label="작품을 불러오고 있어요" />
      </div>
      {/* 학생 이름 띠: 헤더 바로 아래, 로고와 같은 왼쪽 선에 맞춤. 아래 가장자리에 넘긴 만큼 차오르는 선 */}
      <div className="book-bar">
        <div className="book-title">
          <h1 className="book-name">{name}</h1>
          {group && STUDENT_CLASS_LABELS[group] ? (
            <span className="book-class">
              <i style={{ background: STUDENT_CLASS_COLORS[group] }} aria-hidden />
              {STUDENT_CLASS_LABELS[group]}
            </span>
          ) : null}
        </div>
        {/* 지금 몇 번째인지 */}
        <span className="book-count" aria-live="polite">
          {index >= works.length ? (
            "끝"
          ) : (
            <>
              <b>{index + 1}</b>
              <span> / {works.length}</span>
            </>
          )}
        </span>
        <span ref={progressRef} className="book-progress" aria-hidden />
      </div>

      <div className="book-body">

      <div ref={scrollerRef} className="book-scroller">
        <section className="book-scroll" aria-label={`${name} 학생의 작품 ${works.length}점`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="book-marker" style={{ "--i": i } as CSSProperties} aria-hidden />
          ))}

          <div ref={stageRef} className="book-stage" {...bind()}>
            <div ref={pileRef} className="pile">
              {works.map((work, i) => (
                <Sheet
                  key={work.id}
                  index={i}
                  total={total}
                  sheetRefs={sheetRefs}
                  ratio={work.width / work.height}
                  captionKind={work.story ? "story" : work.title ? "title" : undefined}
                  caption={
                    (work.title || work.story) && i >= index - 1 && i <= index + PILE_DEPTH ? (
                      <WorkCaption work={work} onOpen={() => setStoryFor(i)} />
                    ) : null
                  }
                >
                  {i >= index - 1 && i <= index + PILE_DEPTH ? (
                    <WorkImage
                      work={work}
                      alt={`${name} 작품 ${i + 1}`}
                      eager={i <= PILE_DEPTH}
                      onZoom={() => setViewer(i)}
                    />
                  ) : null}
                </Sheet>
              ))}

              <Sheet index={total - 1} total={total} sheetRefs={sheetRefs} className="is-end">
                <div className="book-end">
                  <p className="book-end-title">
                    <b>{name}</b>의 작품을 모두 봤어요
                  </p>
                  <div className="book-end-actions">
                    <button type="button" className="book-link" onClick={() => goTo(0)}>
                      처음부터 보기
                    </button>
                    <Link href="/" className="book-link">
                      다른 작품 보기
                    </Link>
                  </div>
                </div>
              </Sheet>
            </div>

            {works.length > 0 ? (
              <span className="book-hint" aria-hidden>
                <svg viewBox="0 0 24 24">
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
                {hint}
              </span>
            ) : null}

            <div className="book-controls">
              <button
                type="button"
                className="book-arrow"
                onClick={() => goTo(currentPage() - 1)}
                disabled={index === 0}
                aria-label="이전 장"
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
              <button
                type="button"
                className="book-arrow"
                onClick={() => goTo(currentPage() + 1)}
                disabled={index === total - 1}
                aria-label="다음 장"
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </section>
      </div>

      {works.length > 0 ? (
        <Thumbs
          works={works}
          current={index}
          onPick={show}
          onPrev={index > 0 ? () => goTo(currentPage() - 1) : null}
          onNext={index < total - 1 ? () => goTo(currentPage() + 1) : null}
        />
      ) : null}

      </div>

      {viewer !== null ? (
        <ImageViewer
          name={name}
          works={works}
          start={viewer}
          onChange={jumpTo}
          onClose={() => setViewer(null)}
        />
      ) : null}

      {storyFor !== null && works[storyFor] ? (
        <StoryModal work={works[storyFor]} number={storyFor + 1} onClose={() => setStoryFor(null)} />
      ) : null}
    </div>
  );
}

/** 종이 한 장: 앞면(작품을 붙인 면) + 뒷면. 모든 장이 같은 크기·비율 */
function Sheet({
  index,
  total,
  sheetRefs,
  className = "",
  ratio,
  captionKind,
  caption,
  children,
}: {
  index: number;
  total: number;
  sheetRefs: React.RefObject<(HTMLDivElement | null)[]>;
  className?: string;
  /** 작품 사진 비율 (사진 아래 글 칸 폭을 사진 폭에 맞추는 데 씀) */
  ratio?: number;
  /** 사진 아래 글 칸: 작품명만(title) / 작품명 + 이야기 두 줄(story). 자리는 미리 잡아 둠 */
  captionKind?: "title" | "story";
  /** 폴라로이드처럼 사진 바로 아래 적는 작품명·이야기 */
  caption?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      ref={(element) => {
        sheetRefs.current[index] = element;
      }}
      className={`sheet ${className}`}
      style={
        {
          zIndex: total - index,
          visibility: index > PILE_DEPTH ? "hidden" : undefined,
          // 처음 나타날 때 맨 아래 장부터 차례로 쌓임 (맨 위 장이 마지막)
          "--in": Math.max(0, PILE_DEPTH - index),
        } as CSSProperties
      }
    >
      <div className="sheet-face sheet-front">
        <div
          className={`sheet-mount ${captionKind ? `has-caption is-${captionKind}` : ""}`}
          style={ratio ? ({ "--ia": ratio } as CSSProperties) : undefined}
        >
          {children}
          {caption}
        </div>
      </div>
      <div className="sheet-face sheet-back" aria-hidden />
    </div>
  );
}

/** 작품 사진: 불러오는 동안 같은 비율의 스켈레톤 + 타이핑 문구, 다 오면 부드럽게 나타남 */
function WorkImage({ work, alt, eager, onZoom }: { work: Artwork; alt: string; eager: boolean; onZoom: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // 이미 캐시에 있어 hydration 전에 다 불러온 경우
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <span className={`sheet-photo ${loaded ? "is-loaded" : ""}`} style={{ "--ia": work.width / work.height } as CSSProperties}>
      <Image
        ref={ref}
        src={work.src}
        width={work.width}
        height={work.height}
        alt={alt}
        sizes={PHOTO_SIZES}
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        className="sheet-image"
        // next/image는 실패해도 onLoad를 부르므로 실제로 그려졌는지 확인
        onLoad={(event) => (event.currentTarget.naturalWidth > 0 ? setLoaded(true) : setFailed(true))}
        onError={() => setFailed(true)}
      />
      {loaded ? null : failed ? (
        <span className="sheet-failed">사진을 불러오지 못했어요</span>
      ) : (
        <BounceLoader size={34} className="sheet-loading" />
      )}
      <button type="button" className="sheet-zoom" onClick={onZoom} aria-label="크게 보기" tabIndex={-1}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="M8 10.5h5M10.5 8v5M19.5 19.5l-4.5-4.5" />
        </svg>
      </button>
    </span>
  );
}

/**
 * 폴라로이드처럼 사진 바로 아래: 작품명 + 이야기 앞부분 두 줄 (넘치면 "…").
 * 이야기가 있으면 눌러서 모달로 전체 글
 */
function WorkCaption({ work, onOpen }: { work: Artwork; onOpen: () => void }) {
  const body = (
    <>
      {work.title ? <span className="sheet-caption-title">{work.title}</span> : null}
      {work.story ? <span className="sheet-caption-story">{work.story}</span> : null}
    </>
  );
  return work.story ? (
    <button type="button" className="sheet-caption is-button" onClick={onOpen} tabIndex={-1} aria-label={`${work.title ?? "작품"} 이야기 전체 보기`}>
      {body}
    </button>
  ) : (
    <p className="sheet-caption">{body}</p>
  );
}

/** 작품 이야기 전체 보기 모달: 번호 → 작품명 → 이야기. 바깥·닫기·Esc로 닫힘 */
function StoryModal({ work, number, onClose }: { work: Artwork; number: number; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="story-modal" role="dialog" aria-modal="true" aria-labelledby="story-modal-title" onClick={onClose}>
      <div className="story-modal-panel" onClick={(event) => event.stopPropagation()}>
        <div className="story-modal-head">
          <span className="story-modal-no">{String(number).padStart(2, "0")}</span>
          <button ref={closeRef} type="button" className="story-modal-close" onClick={onClose} aria-label="닫기">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <h2 id="story-modal-title" className="story-modal-title">
          {work.title ?? "작품 이야기"}
        </h2>
        <p className="story-modal-story">{work.story}</p>
      </div>
    </div>
  );
}

/**
 * 작품 목록: 세로 화면은 아래 가로 띠, 가로 화면은 오른쪽 그리드 (모양은 CSS가 정함).
 * 지금 보는 작품에 테두리 표시 + 목록 안에서 가운데로 오도록 목록만 스크롤 (페이지는 그대로).
 */
function Thumbs({
  works,
  current,
  onPick,
  onPrev,
  onNext,
}: {
  works: Artwork[];
  current: number;
  onPick: (index: number) => void;
  /** 세로 화면에서 띠 양옆에 나오는 이전·다음 (null이면 비활성) */
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef(true);

  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[Math.min(current, works.length - 1)] as HTMLElement | undefined;
    if (!list || !item) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({
      left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2,
      top: item.offsetTop - (list.clientHeight - item.offsetHeight) / 2,
      behavior: firstRef.current || reduce ? "auto" : "smooth",
    });
    firstRef.current = false;
  }, [current, works.length]);

  return (
    <nav className="book-thumbs" aria-label="작품 목록">
      <button type="button" className="book-thumbs-arrow" onClick={onPrev ?? undefined} disabled={!onPrev} aria-label="이전 장">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <div ref={listRef} className="book-thumbs-list">
        {works.map((work, i) => (
          <button
            key={work.id}
            type="button"
            className={`book-thumb ${i === current ? "is-current" : ""}`}
            onClick={() => onPick(i)}
            aria-label={`작품 ${i + 1} 보기`}
            aria-current={i === current ? "true" : undefined}
          >
            <Thumb work={work} />
            <span className="book-thumb-number" aria-hidden>
              {i + 1}
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="book-thumbs-arrow" onClick={onNext ?? undefined} disabled={!onNext} aria-label="다음 장">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </nav>
  );
}

function Thumb({ work }: { work: Artwork }) {
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <Image
      ref={ref}
      src={work.src}
      width={work.width}
      height={work.height}
      alt=""
      sizes={THUMB_SIZES}
      loading="lazy"
      draggable={false}
      className={loaded ? "is-loaded" : ""}
      onLoad={(event) => event.currentTarget.naturalWidth > 0 && setLoaded(true)}
    />
  );
}
