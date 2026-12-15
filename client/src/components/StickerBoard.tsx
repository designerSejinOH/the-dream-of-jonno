"use client";

import Image from "next/image";
import { BounceLoader } from "./BounceLoader";
import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  DEFAULT_SETTINGS,
  DEVICES,
  SAVED_PROFILES,
  deviceForWidth,
  type BoardProfiles,
  type BoardSettings,
  type DeviceKey,
} from "@/lib/board-settings";
import {
  decodeMask,
  layoutStickers,
  type LayoutInput,
} from "@/lib/sticker-layout";
import {
  bakeSticker,
  loadStickerImage,
  needsRebake,
  type BakedSticker,
} from "@/lib/sticker-bake";
import { DOODLE_COLORS, DOODLES } from "@/data/doodles";
import {
  STUDENT_CLASS_COLORS,
  STUDENT_CLASS_LABELS,
  type StickerAsset,
  type StudentClass,
} from "@/types/student";

export type BoardStudent = {
  slug: string;
  name: string;
  /** 반 (드로잉·목공·패브릭·판화) */
  group: StudentClass;
  sticker: StickerAsset;
};

const isDev = process.env.NODE_ENV === "development";
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

/** 이 시간이 지나도 안 온 스티커는 기다리지 않고 나중에 그냥 보여 줌 */
const LOAD_TIMEOUT = 12000;
/** 스티커가 하나씩 붙는 간격(ms) */
const STICK_STEP = 95;
/** 로딩 표시가 사라지기 시작한 뒤 첫 스티커가 붙기까지(ms) */
const STICK_START = 180;

/** 빈자리 낙서 그림: 배치에 쓰는 비율·기울기 */
const DOODLE_SHAPES = DOODLES.map((doodle) => ({
  aspect: doodle.width / doodle.height,
  tilt: doodle.tilt,
  mirror: doodle.mirror,
}));

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function StickerBoard({ students }: { students: BoardStudent[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // 기기 구분은 화면(브라우저 창) 폭으로
  const [screenWidth, setScreenWidth] = useState(0);
  // 배포 사이트는 src/data/board-settings.json 값을 그대로 씁니다. 개발 서버에서만 패널로 바꿀 수 있음
  // 설정은 기기(보드 폭)별로 따로: 모바일 / 태블릿 / PC
  const [profiles, setProfiles] = useState<BoardProfiles>(SAVED_PROFILES);
  const device = deviceForWidth(screenWidth);
  const settings = profiles[device];
  const setSettings = (next: BoardSettings) =>
    setProfiles((all) => ({ ...all, [device]: next }));
  // seed가 null이면 새로고침할 때마다 새 seed → 크기·순서·위치가 매번 달라짐
  const [randomized, setRandomized] = useState<number | null>(null);
  const [fontFamily, setFontFamily] = useState<string | null>(null);

  useEffect(() => {
    setRandomized(randomSeed());
    // 글꼴이 다 불러와진 뒤에 재야 이름 길이가 정확함
    let alive = true;
    document.fonts.ready.then(
      () => alive && setFontFamily(getComputedStyle(document.body).fontFamily),
    );
    return () => {
      alive = false;
    };
  }, []);

  // 개발 패널: H 키 또는 패널의 끄기 버튼으로 숨김 (실제 화면 그대로 확인용). 새로고침하면 다시 보임
  const [panelHidden, setPanelHidden] = useState(false);
  useEffect(() => {
    if (!isDev) return;
    const onKey = (event: KeyboardEvent) => {
      // 한글 입력 상태에서도 되도록 event.code로 확인
      if (
        event.code !== "KeyH" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("input[type=text], input[type=number], textarea")
      )
        return;
      setPanelHidden((hidden) => !hidden);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const seed = settings.seed ?? randomized;

  // 반복 이름의 횟수를 정하려고 글자 폭을 잽니다.
  const measure = useMemo(() => {
    if (!fontFamily) return null;
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = `${settings.nameWeight} ${settings.nameSize}px ${fontFamily}`;
    // SVG 글자에 준 자간과 같게 (지원하는 브라우저에서)
    if ("letterSpacing" in context)
      context.letterSpacing = `${settings.nameSize * 0.02}px`;
    return (text: string) => context.measureText(text).width;
  }, [fontFamily, settings.nameSize, settings.nameWeight]);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      setWidth(Math.round(element.clientWidth));
      setScreenWidth(window.innerWidth);
    };
    update();
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(update, 120);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  // 반 표시(컬러칩 + 반 이름): 이름을 위쪽에 한 번 쓸 때 이름 바로 뒤에 (테두리 반복이면 둘레가 이름으로 차 있어 안 붙임)
  const showTag = settings.classTag && settings.nameMode === "once";
  const tagSize = Math.round(settings.nameSize * 0.88 * 2) / 2;

  const inputs = useMemo<LayoutInput[]>(
    () =>
      students.map((student) => ({
        id: student.slug,
        aspect: student.sticker.width / student.sticker.height,
        mask: decodeMask(student.sticker.mask),
        // 이름 폭(대략): 한글 한 글자 ≈ 글자 크기. 글꼴 로딩을 기다리지 않아 배치가 다시 바뀌지 않음
        // 이름 뒤에 반(컬러칩 + 반 이름)이 붙으면 그만큼 더 길게 자리를 잡음
        textWidth:
          [...student.name].length * settings.nameSize * 1.02 +
          (showTag
            ? ([...(STUDENT_CLASS_LABELS[student.group] ?? "")].length + 2.2) *
              tagSize *
              1.02
            : 0),
      })),
    [students, settings.nameSize, showTag, tagSize],
  );

  const {
    sizeScale,
    sizeVariance,
    sizeMin,
    sizeMax,
    gap,
    maxTilt,
    nameMode,
    nameOffset,
    nameSize,
    outline,
    shadow,
  } = settings;
  const layout = useMemo(() => {
    if (!width || seed === null) return null;
    return layoutStickers(inputs, {
      width,
      seed,
      maxTilt,
      withText: nameMode !== "off",
      textMode: nameMode === "once" ? "once" : "around",
      fontSize: nameSize,
      sizeScale,
      sizeVariance,
      sizeMin,
      sizeMax,
      gap,
      textOffset: nameOffset,
      outline,
      doodles: DOODLE_SHAPES,
    });
  }, [
    inputs,
    width,
    seed,
    maxTilt,
    nameMode,
    nameSize,
    sizeScale,
    sizeVariance,
    sizeMin,
    sizeMax,
    gap,
    nameOffset,
    outline,
  ]);

  const bySlug = useMemo(
    () => new Map(students.map((s) => [s.slug, s])),
    [students],
  );

  // ── 1. 스티커 이미지를 전부 미리 불러오기 (그동안 가운데에 로딩 표시)
  // 배치가 처음 정해지면 그 크기에 맞는 해상도로 한 번만 받습니다.
  const layoutRef = useRef(layout);
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);
  const hasLayout = layout !== null;
  const [images, setImages] = useState<Map<string, HTMLImageElement> | null>(
    null,
  );
  useEffect(() => {
    const first = layoutRef.current;
    if (!first) return;
    const widths = new Map(first.items.map((item) => [item.id, item.width]));
    const loaded = new Map<string, HTMLImageElement>();
    let alive = true;
    let done = false;
    const finish = () => {
      if (!alive || done) return;
      done = true;
      setImages(new Map(loaded));
    };
    const timer = setTimeout(finish, LOAD_TIMEOUT);
    Promise.all(
      students.map((student) =>
        loadStickerImage(student.sticker, widths.get(student.slug) ?? 200).then(
          (image) => void loaded.set(student.slug, image),
          () => undefined, // 못 불러온 스티커는 평범한 이미지로 대신 보여 줌
        ),
      ),
    ).then(finish);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [hasLayout, students]);

  // ── 2. 흰 테두리·그림자를 캔버스에 한 번만 굽기 (스크롤할 때 필터를 다시 계산하지 않게)
  const [baked, setBaked] = useState<Map<string, BakedSticker>>(
    () => new Map(),
  );
  const bakedRef = useRef(baked);
  const [bakedOnce, setBakedOnce] = useState(false);
  useEffect(() => {
    if (!images || !layout) return;
    let alive = true;
    (async () => {
      const next = new Map(bakedRef.current);
      let changed = false;
      for (const item of layout.items) {
        const image = images.get(item.id);
        if (!image) continue;
        const previous = next.get(item.id);
        if (previous && !needsRebake(previous, item.width, outline, shadow))
          continue;
        // 하나 굽고 숨 돌리기: 로딩 애니메이션이 끊기지 않게
        if (changed) await nextFrame();
        if (!alive) return;
        try {
          next.set(
            item.id,
            bakeSticker(image, item.width, item.height, outline, shadow),
          );
          changed = true;
        } catch {
          // 굽지 못하면 평범한 이미지로
        }
      }
      if (!alive) return;
      if (changed) {
        bakedRef.current = next;
        setBaked(next);
      }
      setBakedOnce(true);
    })();
    return () => {
      alive = false;
    };
  }, [images, layout, outline, shadow]);

  const ready = layout !== null && images !== null && bakedOnce;

  // ── 3. 다 준비되면 위에서부터 한 장씩 붙이기. 화면 밖 스티커는 스크롤해서 보일 때 붙음 (한 번만)
  const [replay, setReplay] = useState(0);
  const entrance = settings.entrance;
  useEffect(() => {
    const board = containerRef.current;
    if (!ready || !board) return;
    // 낙서 그림도 스티커와 같은 순서(위에서부터)로 나타남
    const stickers = [
      ...board.querySelectorAll<HTMLElement>(".sticker, .board-doodle"),
    ];
    for (const element of stickers) {
      element.classList.remove("is-in");
      element.style.animationDelay = "";
    }
    const instant =
      entrance === "none" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (instant || typeof IntersectionObserver === "undefined") {
      for (const element of stickers) element.classList.add("is-in");
      return;
    }
    let slot = performance.now() + STICK_START;
    const observer = new IntersectionObserver(
      (entries) => {
        const now = performance.now();
        slot = Math.max(slot, now);
        const shown = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top ||
              a.boundingClientRect.left - b.boundingClientRect.left,
          );
        for (const { target } of shown) {
          const element = target as HTMLElement;
          observer.unobserve(element);
          element.style.animationDelay = `${Math.round(slot - now)}ms`;
          element.classList.add("is-in");
          slot += STICK_STEP;
        }
      },
      // 화면 안으로 조금 들어왔을 때 붙여야 모션이 보임
      { rootMargin: "0px 0px -6% 0px" },
    );
    // 다음 프레임에 관찰 시작 → 클래스를 뺐다 다시 넣을 때 애니메이션이 처음부터 다시 재생됨
    const frame = requestAnimationFrame(() =>
      stickers.forEach((element) => observer.observe(element)),
    );
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [ready, entrance, replay]);

  return (
    <>
      <div
        className={`page-loader ${ready ? "is-done" : ""}`}
        aria-hidden={ready || undefined}
      >
        <BounceLoader size={44} label="작품을 불러오고 있어요" />
      </div>
      <div
        ref={containerRef}
        className="sticker-board relative w-full"
        style={{ height: layout ? layout.height : "100dvh" }}
        aria-busy={!ready || undefined}
        data-name-hover={settings.nameOnHover || undefined}
        data-hover={settings.hover}
        data-entrance={settings.entrance}
      >
        {ready
          ? layout.items.map((item) => {
              const student = bySlug.get(item.id)!;
              let label = student.name;
              // 반복: 100%면 둘레를 빽빽하게 한 줄로. 줄이면 이름 개수가 줄고, 남은 이름들이 둘레에 고르게 벌어져 놓임
              let spread: { text: string; offset: number }[] | null = null;
              if (nameMode === "repeat" && measure) {
                const separator = " · "; // SVG는 연속 공백을 합치므로 줄바꿈 없는 공백
                const length = item.textPathLength;
                const dense = Math.max(
                  1,
                  Math.round(length / measure(student.name + separator)),
                );
                if (settings.nameRepeat >= 0.99) {
                  label = (student.name + separator).repeat(dense);
                } else {
                  const count = Math.max(
                    1,
                    Math.round(dense * settings.nameRepeat),
                  );
                  const spacing = length / count;
                  // 이어 붙인 윤곽(두 바퀴)의 가운데 구간에 놓아 시작점에서 글자가 잘리지 않게
                  const at = (position: number) => {
                    const offset = ((position % length) + length) % length;
                    return offset < length / 2 ? offset + length : offset;
                  };
                  spread = [];
                  for (let i = 0; i < count; i++) {
                    const center = item.textTopOffset + i * spacing;
                    spread.push({ text: student.name, offset: at(center) });
                    if (count > 1)
                      spread.push({
                        text: "·",
                        offset: at(center + spacing / 2),
                      });
                  }
                }
              }
              const art = baked.get(item.id);
              return (
                <Link
                  key={item.id}
                  href={`/${item.id}`}
                  aria-label={student.name}
                  className="sticker absolute block"
                  style={
                    {
                      left: item.left,
                      top: item.top,
                      width: item.boxWidth,
                      height: item.boxHeight,
                      transform: `rotate(${item.rotation}deg)`,
                      // 붙을 때 살짝 비틀어진 채로 내려앉는 방향 (스티커마다 다르게)
                      "--enter-tilt": `${((item.enterDelay - 0.5) * 16).toFixed(1)}deg`,
                    } as CSSProperties
                  }
                >
                  <span
                    className="sticker-art absolute block"
                    style={{
                      left: item.pad,
                      top: item.pad,
                      width: item.width,
                      height: item.height,
                    }}
                  >
                    {art ? (
                      <BakedArt baked={art} width={item.width} />
                    ) : (
                      <Image
                        src={student.sticker.src}
                        width={student.sticker.width}
                        height={student.sticker.height}
                        alt=""
                        sizes={`${Math.ceil(item.width)}px`}
                        loading="eager"
                        draggable={false}
                        className="sticker-image block h-full w-full"
                      />
                    )}
                  </span>
                  {item.textPath && nameMode !== "off" ? (
                    <svg
                      className="sticker-name pointer-events-none absolute inset-0 overflow-visible"
                      width={item.boxWidth}
                      height={item.boxHeight}
                      aria-hidden
                    >
                      <path
                        id={`name-path-${item.id}`}
                        d={
                          spread ? item.textPath + item.textPath : item.textPath
                        }
                        fill="none"
                      />
                      <text
                        fontSize={nameSize}
                        fontWeight={settings.nameWeight}
                        letterSpacing="0.02em"
                      >
                        {spread ? (
                          spread.map((mark, i) => (
                            <textPath
                              key={i}
                              href={`#name-path-${item.id}`}
                              startOffset={mark.offset}
                              textAnchor="middle"
                            >
                              {mark.text}
                            </textPath>
                          ))
                        ) : nameMode === "repeat" ? (
                          <textPath
                            href={`#name-path-${item.id}`}
                            textLength={item.textPathLength}
                            lengthAdjust="spacing"
                          >
                            {label}
                          </textPath>
                        ) : (
                          <textPath
                            href={`#name-path-${item.id}`}
                            startOffset={item.textTopOffset}
                            textAnchor="middle"
                          >
                            {label}
                            {/* 이름 바로 뒤에: 반 컬러칩 + 반 이름 (조금 작고 옅게) */}
                            {showTag && STUDENT_CLASS_LABELS[student.group] ? (
                              <>
                                {"\u00a0\u00a0"}
                                <tspan
                                  className="sticker-tag-chip"
                                  fontSize={tagSize * 0.8}
                                  style={{
                                    fill: STUDENT_CLASS_COLORS[student.group],
                                  }}
                                >
                                  ●
                                </tspan>
                                <tspan
                                  className="sticker-tag"
                                  fontSize={tagSize}
                                  fontWeight={600}
                                >
                                  {"\u00a0"}
                                  {STUDENT_CLASS_LABELS[student.group]}
                                </tspan>
                              </>
                            ) : null}
                          </textPath>
                        )}
                      </text>
                    </svg>
                  ) : null}
                </Link>
              );
            })
          : null}
        {ready
          ? layout.doodles.map((doodle, i) => {
              const shape = DOODLES[doodle.kind]!;
              return (
                <svg
                  key={i}
                  className="board-doodle"
                  viewBox={`0 0 ${shape.width} ${shape.height}`}
                  width={doodle.width}
                  height={doodle.height}
                  style={{
                    left: doodle.cx - doodle.width / 2,
                    top: doodle.cy - doodle.height / 2,
                    transform: `rotate(${doodle.rotation.toFixed(1)}deg)${doodle.flip ? " scaleX(-1)" : ""}`,
                    fill: DOODLE_COLORS[doodle.tone % DOODLE_COLORS.length],
                  }}
                  aria-hidden
                >
                  {shape.paths.map((path, k) => (
                    <path
                      key={k}
                      d={path.d}
                      fillRule={path.evenOdd ? "evenodd" : undefined}
                      clipRule={path.evenOdd ? "evenodd" : undefined}
                    />
                  ))}
                </svg>
              );
            })
          : null}
      </div>

      {/* {isDev && !panelHidden ? (
        <DevPanel
          profiles={profiles}
          device={device}
          screenWidth={screenWidth}
          onChange={setProfiles}
          onHide={() => setPanelHidden(true)}
          currentSeed={seed}
          onShuffle={() => {
            const next = randomSeed();
            setRandomized(next);
            if (settings.seed !== null) setSettings({ ...settings, seed: next });
            setReplay((count) => count + 1);
          }}
          count={students.length}
        />
      ) : null} */}
    </>
  );
}

/**
 * 미리 구워 둔 스티커 캔버스를 그대로 붙입니다 (다시 그리지 않음).
 * 구울 때보다 화면 크기가 조금 달라지면 CSS로 늘려서 씀.
 */
function BakedArt({ baked, width }: { baked: BakedSticker; width: number }) {
  const holder = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = holder.current;
    if (!element) return;
    element.appendChild(baked.canvas);
    return () => baked.canvas.remove();
  }, [baked]);
  const k = width / baked.width;
  return (
    <span
      ref={holder}
      className="sticker-canvas"
      style={{
        left: -baked.margin * k,
        top: -baked.margin * k,
        width: baked.fullWidth * k,
        height: baked.fullHeight * k,
      }}
    />
  );
}

/* ───────────── 개발 서버 전용 보기 옵션 패널 ───────────── */

function DevPanel({
  profiles,
  device,
  screenWidth,
  onChange,
  onHide,
  currentSeed,
  onShuffle,
  count,
}: {
  profiles: BoardProfiles;
  device: DeviceKey;
  screenWidth: number;
  onChange: (profiles: BoardProfiles) => void;
  onHide: () => void;
  currentSeed: number | null;
  onShuffle: () => void;
  count: number;
}) {
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  // 휴대폰처럼 좁은 화면에선 접힌 채로 시작 (화면을 가리지 않게)
  useEffect(() => {
    if (window.innerWidth < 640) setOpen(false);
  }, []);
  // 지금 화면 폭에 해당하는 기기의 설정을 고칩니다
  const settings = profiles[device];
  const current = DEVICES.find(({ key }) => key === device)!;
  const setDevice = (next: BoardSettings) =>
    onChange({ ...profiles, [device]: next });
  const set = <K extends keyof BoardSettings>(
    key: K,
    value: BoardSettings[K],
  ) => setDevice({ ...settings, [key]: value });
  const changed = (key: DeviceKey) =>
    JSON.stringify(profiles[key]) !== JSON.stringify(SAVED_PROFILES[key]);
  const dirty = DEVICES.some(({ key }) => changed(key));
  const deviceDirty = changed(device);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  const save = async () => {
    const response = await fetch("/api/board-settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profiles),
    });
    setStatus(
      response.ok
        ? "세 기기 설정 모두 board-settings.json에 저장했어요"
        : "저장하지 못했어요",
    );
  };

  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(profiles, null, 2));
    setStatus("JSON을 복사했어요");
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-h-[calc(100dvh-7rem)] w-72 flex-col rounded-2xl border border-zinc-200 bg-white/95 text-xs shadow-xl backdrop-blur">
      <div className="flex items-center">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center justify-between py-3 pl-3 font-bold"
          onClick={() => setOpen(!open)}
        >
          <span>
            보기 옵션{" "}
            <span className="ml-0.5 rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-600">
              {current.label}
            </span>
          </span>
          <span className="font-normal text-zinc-400">
            {count}명 {dirty ? "· 저장 안 됨" : ""} {open ? "▾" : "▸"}
          </span>
        </button>
        <button
          type="button"
          className="m-1.5 flex h-8 items-center gap-1 rounded-lg px-2.5 font-semibold text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          onClick={onHide}
          title="패널 끄기 (키보드: H) · 새로고침하면 다시 보여요"
        >
          끄기 ✕
        </button>
      </div>

      {open ? (
        <>
          <div className="grid gap-4 overflow-y-auto px-3 pb-3">
            <section className="grid gap-2 rounded-xl bg-zinc-50 p-2.5">
              <div className="grid grid-cols-3 gap-1">
                {DEVICES.map(({ key, label }) => (
                  <span
                    key={key}
                    className={`relative rounded-lg py-1.5 text-center font-semibold ${
                      key === device ? "bg-black text-white" : "text-zinc-400"
                    }`}
                  >
                    {label}
                    {changed(key) ? (
                      <span
                        className="absolute top-1 right-1.5 size-1.5 rounded-full bg-orange-400"
                        title="저장 안 됨"
                      />
                    ) : null}
                  </span>
                ))}
              </div>
              <p className="leading-relaxed text-zinc-500">
                지금 화면은 <b className="text-zinc-800">{current.label}</b>{" "}
                (화면 폭 {screenWidth}px · {current.range}). 아래 값은{" "}
                {current.label}에만 적용돼요. 다른 기기는 그 기기(또는 창 폭)로
                열어서 조절하세요.
              </p>
              <div className="flex items-center gap-1.5 text-zinc-500">
                <span className="mr-auto">다른 기기 값 가져오기</span>
                {DEVICES.filter(({ key }) => key !== device).map(
                  ({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      className="rounded-md bg-white px-2 py-1 font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-100"
                      onClick={() => setDevice({ ...profiles[key] })}
                    >
                      {label}
                    </button>
                  ),
                )}
              </div>
            </section>

            <Section title="배치">
              <Slider
                label="크기"
                value={settings.sizeScale}
                min={0.5}
                max={1.8}
                step={0.05}
                format={(v) => `×${v.toFixed(2)}`}
                onChange={(v) => set("sizeScale", v)}
              />
              <Slider
                label="크기 편차"
                value={settings.sizeVariance}
                min={0}
                max={2}
                step={0.1}
                format={(v) => (v === 0 ? "모두 같게" : `×${v.toFixed(1)}`)}
                onChange={(v) => set("sizeVariance", v)}
              />
              <Slider
                label="가장 작은 크기"
                value={settings.sizeMin}
                min={0.3}
                max={1}
                step={0.05}
                format={(v) => `×${v.toFixed(2)}`}
                onChange={(v) => set("sizeMin", v)}
              />
              <Slider
                label="가장 큰 크기"
                value={settings.sizeMax}
                min={1}
                max={2.5}
                step={0.05}
                format={(v) => `×${v.toFixed(2)}`}
                onChange={(v) => set("sizeMax", v)}
              />
              <Slider
                label="스티커 사이 간격"
                value={settings.gap}
                min={0}
                max={40}
                step={1}
                format={(v) => `${v}px`}
                onChange={(v) => set("gap", v)}
              />
              <Slider
                label="기울기"
                value={settings.maxTilt}
                min={0}
                max={25}
                step={1}
                format={(v) => `±${v}°`}
                onChange={(v) => set("maxTilt", v)}
              />
              <Field
                label="배치 seed"
                hint={currentSeed !== null ? `#${currentSeed}` : ""}
              >
                <Segmented
                  value={settings.seed === null ? "random" : "fixed"}
                  options={[
                    ["random", "매번 랜덤"],
                    ["fixed", "지금 배치로 고정"],
                  ]}
                  onChange={(v) =>
                    set("seed", v === "fixed" ? currentSeed : null)
                  }
                />
              </Field>
            </Section>

            <Section title="이름">
              <Segmented
                value={settings.nameMode}
                options={[
                  ["off", "끔"],
                  ["once", "한 번"],
                  ["repeat", "테두리 반복"],
                ]}
                onChange={(v) => set("nameMode", v)}
              />
              <Segmented
                value={settings.nameOnHover ? "hover" : "always"}
                options={[
                  ["always", "항상 보이기"],
                  ["hover", "마우스 올릴 때"],
                ]}
                onChange={(v) => set("nameOnHover", v === "hover")}
              />
              <Field
                label="반 표시"
                hint={
                  settings.nameMode === "once"
                    ? "이름 옆"
                    : "이름 '한 번'일 때만"
                }
              >
                <Segmented
                  value={settings.classTag ? "on" : "off"}
                  options={[
                    ["on", "컬러칩 + 반"],
                    ["off", "끔"],
                  ]}
                  onChange={(v) => set("classTag", v === "on")}
                />
              </Field>
              {settings.nameMode === "repeat" ? (
                <>
                  <Slider
                    label="반복 양 (이름 개수)"
                    value={settings.nameRepeat}
                    min={0.1}
                    max={1}
                    step={0.05}
                    format={(v) =>
                      v >= 0.99
                        ? "빽빽하게"
                        : `${Math.round(v * 100)}% · 간격 넓게`
                    }
                    onChange={(v) => set("nameRepeat", v)}
                  />
                </>
              ) : null}
              <Slider
                label="스티커와 이름 사이"
                value={settings.nameOffset}
                min={0}
                max={30}
                step={1}
                format={(v) => `${v}px`}
                onChange={(v) => set("nameOffset", v)}
              />
              <Slider
                label="글자 크기"
                value={settings.nameSize}
                min={8}
                max={20}
                step={0.5}
                format={(v) => `${v}px`}
                onChange={(v) => set("nameSize", v)}
              />
              <Slider
                label="글자 굵기"
                value={settings.nameWeight}
                min={300}
                max={800}
                step={100}
                format={(v) => `${v}`}
                onChange={(v) => set("nameWeight", v)}
              />
            </Section>

            <Section title="스티커 효과">
              <Slider
                label="흰 테두리"
                value={settings.outline}
                min={0}
                max={16}
                step={1}
                format={(v) => (v === 0 ? "없음" : `${v}px`)}
                onChange={(v) => set("outline", v)}
              />
              <Slider
                label="그림자"
                value={settings.shadow}
                min={0}
                max={1}
                step={0.05}
                format={(v) => (v === 0 ? "없음" : `${Math.round(v * 100)}%`)}
                onChange={(v) => set("shadow", v)}
              />
              <Field label="마우스 올릴 때">
                <Segmented
                  value={settings.hover}
                  options={[
                    ["none", "없음"],
                    ["lift", "떠오름"],
                    ["wiggle", "흔들림"],
                  ]}
                  onChange={(v) => set("hover", v)}
                />
              </Field>
              <Field label="처음 나타날 때" hint="고르면 다시 재생">
                <Segmented
                  value={settings.entrance}
                  options={[
                    ["none", "없음"],
                    ["stick", "붙이기"],
                    ["pop", "톡"],
                    ["drop", "떨어짐"],
                  ]}
                  onChange={(v) => set("entrance", v)}
                />
              </Field>
            </Section>
          </div>

          <div className="grid gap-2 border-t border-zinc-100 p-3">
            <button
              type="button"
              className="rounded-lg bg-zinc-100 py-2 font-bold hover:bg-zinc-200"
              onClick={onShuffle}
            >
              다시 섞기
            </button>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                className="rounded-lg bg-black py-2 font-bold text-white hover:bg-zinc-800 disabled:opacity-40"
                disabled={!dirty}
                onClick={save}
              >
                저장
              </button>
              <button
                type="button"
                className="rounded-lg bg-zinc-100 py-2 font-semibold hover:bg-zinc-200"
                onClick={copy}
              >
                JSON 복사
              </button>
              <button
                type="button"
                className="rounded-lg bg-zinc-100 py-2 font-semibold hover:bg-zinc-200 disabled:opacity-40"
                disabled={!deviceDirty}
                onClick={() => setDevice(SAVED_PROFILES[device])}
                title={`${current.label} 설정을 저장된 값으로`}
              >
                되돌리기
              </button>
            </div>
            <button
              type="button"
              className="text-zinc-400 hover:text-zinc-700"
              onClick={() => setDevice({ ...DEFAULT_SETTINGS })}
            >
              {current.label} 설정을 처음 기본값으로
            </button>
            {status ? (
              <p className="text-center text-zinc-500">{status}</p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h3 className="text-[11px] font-bold tracking-wide text-zinc-400">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <span className="flex justify-between text-zinc-500">
        {label} <span className="text-zinc-400">{hint}</span>
      </span>
      {children}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1">
      <span className="flex justify-between text-zinc-500">
        {label}{" "}
        <span className="font-semibold text-zinc-800 tabular-nums">
          {format(value)}
        </span>
      </span>
      <input
        type="range"
        className="dev-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg bg-zinc-100 p-0.5">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`flex-1 rounded-md px-1.5 py-1 font-semibold transition ${value === key ? "bg-white text-black shadow-sm" : "text-zinc-500 hover:text-zinc-800"}`}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
