"use client";

import Image from "next/image";
import { BounceLoader } from "./BounceLoader";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  DEFAULT_SETTINGS,
  DEVICES,
  SAVED_PROFILES,
  deviceForWidth,
  type BoardProfiles,
  type BoardSettings,
  type DeviceKey,
} from "@/lib/board-settings";
import { decodeMask, layoutStickers, type LayoutInput } from "@/lib/sticker-layout";
import type { StickerAsset } from "@/types/student";

export type BoardStudent = {
  slug: string;
  name: string;
  sticker: StickerAsset;
};

const isDev = process.env.NODE_ENV === "development";
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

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
  const setSettings = (next: BoardSettings) => setProfiles((all) => ({ ...all, [device]: next }));
  // seed가 null이면 새로고침할 때마다 새 seed → 크기·순서·위치가 매번 달라짐
  const [randomized, setRandomized] = useState<number | null>(null);
  const [fontFamily, setFontFamily] = useState<string | null>(null);

  useEffect(() => {
    setRandomized(randomSeed());
    // 글꼴이 다 불러와진 뒤에 재야 이름 길이가 정확함
    let alive = true;
    document.fonts.ready.then(() => alive && setFontFamily(getComputedStyle(document.body).fontFamily));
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
      if (event.code !== "KeyH" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input[type=text], input[type=number], textarea")) return;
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
    if ("letterSpacing" in context) context.letterSpacing = `${settings.nameSize * 0.02}px`;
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

  const inputs = useMemo<LayoutInput[]>(
    () =>
      students.map((student) => ({
        id: student.slug,
        aspect: student.sticker.width / student.sticker.height,
        mask: decodeMask(student.sticker.mask),
        // 이름 폭(대략): 한글 한 글자 ≈ 글자 크기. 글꼴 로딩을 기다리지 않아 배치가 다시 바뀌지 않음
        textWidth: [...student.name].length * settings.nameSize * 1.02,
      })),
    [students, settings.nameSize],
  );

  const { sizeScale, sizeVariance, sizeMin, sizeMax, gap, maxTilt, nameMode, nameOffset, nameSize, outline } = settings;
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
    });
  }, [inputs, width, seed, maxTilt, nameMode, nameSize, sizeScale, sizeVariance, sizeMin, sizeMax, gap, nameOffset, outline]);

  const bySlug = useMemo(() => new Map(students.map((s) => [s.slug, s])), [students]);

  return (
    <>
      {outline > 0 ? <OutlineFilter radius={outline} /> : null}
      <div
        ref={containerRef}
        className="sticker-board relative w-full"
        style={
          {
            height: layout ? layout.height : "100dvh",
            "--sticker-shadow": settings.shadow,
          } as CSSProperties
        }
        data-name-hover={settings.nameOnHover || undefined}
        data-hover={settings.hover}
        data-entrance={settings.entrance}
      >
        {layout ? null : (
          <div className="absolute inset-x-0 top-[30vh] grid place-items-center">
            <BounceLoader size={44} label="작품을 불러오고 있어요" />
          </div>
        )}
        {layout?.items.map((item) => {
          const student = bySlug.get(item.id)!;
          let label = student.name;
          // 반복: 100%면 둘레를 빽빽하게 한 줄로. 줄이면 이름 개수가 줄고, 남은 이름들이 둘레에 고르게 벌어져 놓임
          let spread: { text: string; offset: number }[] | null = null;
          if (nameMode === "repeat" && measure) {
            const separator = "\u00a0·\u00a0"; // SVG는 연속 공백을 합치므로 줄바꿈 없는 공백
            const length = item.textPathLength;
            const dense = Math.max(1, Math.round(length / measure(student.name + separator)));
            if (settings.nameRepeat >= 0.99) {
              label = (student.name + separator).repeat(dense);
            } else {
              const count = Math.max(1, Math.round(dense * settings.nameRepeat));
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
                if (count > 1) spread.push({ text: "·", offset: at(center + spacing / 2) });
              }
            }
          }
          return (
            <Link
              key={item.id}
              href={`/${item.id}`}
              aria-label={student.name}
              className="sticker absolute block"
              style={{
                left: item.left,
                top: item.top,
                width: item.boxWidth,
                height: item.boxHeight,
                transform: `rotate(${item.rotation}deg)`,
                animationDelay: `${Math.round(item.enterDelay * 500)}ms`,
              }}
            >
              {/* 그림자와 마우스 효과는 바깥, 흰 테두리는 이미지에 → 그림자가 테두리 모양을 따라감 */}
              <span
                className="sticker-art absolute block"
                style={{ left: item.pad, top: item.pad, width: item.width, height: item.height }}
              >
                <Image
                  src={student.sticker.src}
                  width={student.sticker.width}
                  height={student.sticker.height}
                  alt=""
                  sizes={`${Math.ceil(item.width)}px`}
                  // 스티커는 전부 합쳐도 작아서 처음부터 다 불러옵니다 (스크롤할 때 하나씩 늦게 나타나지 않게)
                  loading="eager"
                  draggable={false}
                  className="sticker-image block h-full w-full"
                  onLoad={(event) => event.currentTarget.parentElement?.classList.add("is-loaded")}
                  style={outline > 0 ? { filter: "url(#sticker-outline)" } : undefined}
                />
              </span>
              {item.textPath && nameMode !== "off" ? (
                <svg
                  className="sticker-name pointer-events-none absolute inset-0 overflow-visible"
                  width={item.boxWidth}
                  height={item.boxHeight}
                  aria-hidden
                >
                  <path id={`name-path-${item.id}`} d={spread ? item.textPath + item.textPath : item.textPath} fill="none" />
                  <text fontSize={nameSize} fontWeight={settings.nameWeight} letterSpacing="0.02em">
                    {spread ? (
                      spread.map((mark, i) => (
                        <textPath key={i} href={`#name-path-${item.id}`} startOffset={mark.offset} textAnchor="middle">
                          {mark.text}
                        </textPath>
                      ))
                    ) : nameMode === "repeat" ? (
                      <textPath href={`#name-path-${item.id}`} textLength={item.textPathLength} lengthAdjust="spacing">
                        {label}
                      </textPath>
                    ) : (
                      <textPath href={`#name-path-${item.id}`} startOffset={item.textTopOffset} textAnchor="middle">
                        {label}
                      </textPath>
                    )}
                  </text>
                </svg>
              ) : null}
            </Link>
          );
        })}
      </div>

      {isDev && !panelHidden ? (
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
          }}
          count={students.length}
        />
      ) : null}
    </>
  );
}

/**
 * 실제 스티커처럼 모양을 따라 흰 여백을 두르는 SVG 필터.
 * 알파를 부풀리고(dilate) 살짝 흐린 뒤 다시 또렷하게 잘라 둥근 테두리를 만듭니다.
 */
function OutlineFilter({ radius }: { radius: number }) {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <filter id="sticker-outline" x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius={radius * 0.7} result="grown" />
        <feGaussianBlur in="grown" stdDeviation={Math.max(0.5, radius * 0.35)} result="soft" />
        <feComponentTransfer in="soft" result="shape">
          <feFuncA type="linear" slope="8" intercept="-2" />
        </feComponentTransfer>
        <feFlood floodColor="#ffffff" result="white" />
        <feComposite in="white" in2="shape" operator="in" result="outline" />
        <feMerge>
          <feMergeNode in="outline" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </svg>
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
  const setDevice = (next: BoardSettings) => onChange({ ...profiles, [device]: next });
  const set = <K extends keyof BoardSettings>(key: K, value: BoardSettings[K]) => setDevice({ ...settings, [key]: value });
  const changed = (key: DeviceKey) => JSON.stringify(profiles[key]) !== JSON.stringify(SAVED_PROFILES[key]);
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
    setStatus(response.ok ? "세 기기 설정 모두 board-settings.json에 저장했어요" : "저장하지 못했어요");
  };

  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(profiles, null, 2));
    setStatus("JSON을 복사했어요");
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-h-[calc(100dvh-7rem)] w-72 flex-col rounded-2xl border border-zinc-200 bg-white/95 text-xs shadow-xl backdrop-blur">
      <div className="flex items-center">
        <button type="button" className="flex min-w-0 flex-1 items-center justify-between py-3 pl-3 font-bold" onClick={() => setOpen(!open)}>
          <span>
            보기 옵션 <span className="ml-0.5 rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-600">{current.label}</span>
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
                      <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-orange-400" title="저장 안 됨" />
                    ) : null}
                  </span>
                ))}
              </div>
              <p className="leading-relaxed text-zinc-500">
                지금 화면은 <b className="text-zinc-800">{current.label}</b> (화면 폭 {screenWidth}px · {current.range}). 아래 값은{" "}
                {current.label}에만 적용돼요. 다른 기기는 그 기기(또는 창 폭)로 열어서 조절하세요.
              </p>
              <div className="flex items-center gap-1.5 text-zinc-500">
                <span className="mr-auto">다른 기기 값 가져오기</span>
                {DEVICES.filter(({ key }) => key !== device).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    className="rounded-md bg-white px-2 py-1 font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-100"
                    onClick={() => setDevice({ ...profiles[key] })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            <Section title="배치">
              <Slider label="크기" value={settings.sizeScale} min={0.5} max={1.8} step={0.05} format={(v) => `×${v.toFixed(2)}`} onChange={(v) => set("sizeScale", v)} />
              <Slider label="크기 편차" value={settings.sizeVariance} min={0} max={2} step={0.1} format={(v) => (v === 0 ? "모두 같게" : `×${v.toFixed(1)}`)} onChange={(v) => set("sizeVariance", v)} />
              <Slider label="가장 작은 크기" value={settings.sizeMin} min={0.3} max={1} step={0.05} format={(v) => `×${v.toFixed(2)}`} onChange={(v) => set("sizeMin", v)} />
              <Slider label="가장 큰 크기" value={settings.sizeMax} min={1} max={2.5} step={0.05} format={(v) => `×${v.toFixed(2)}`} onChange={(v) => set("sizeMax", v)} />
              <Slider label="스티커 사이 간격" value={settings.gap} min={0} max={40} step={1} format={(v) => `${v}px`} onChange={(v) => set("gap", v)} />
              <Slider label="기울기" value={settings.maxTilt} min={0} max={25} step={1} format={(v) => `±${v}°`} onChange={(v) => set("maxTilt", v)} />
              <Field label="배치 seed" hint={currentSeed !== null ? `#${currentSeed}` : ""}>
                <Segmented
                  value={settings.seed === null ? "random" : "fixed"}
                  options={[
                    ["random", "매번 랜덤"],
                    ["fixed", "지금 배치로 고정"],
                  ]}
                  onChange={(v) => set("seed", v === "fixed" ? currentSeed : null)}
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
              {settings.nameMode === "repeat" ? (
                <>
                  <Slider label="반복 양 (이름 개수)" value={settings.nameRepeat} min={0.1} max={1} step={0.05} format={(v) => (v >= 0.99 ? "빽빽하게" : `${Math.round(v * 100)}% · 간격 넓게`)} onChange={(v) => set("nameRepeat", v)} />
                </>
              ) : null}
              <Slider label="스티커와 이름 사이" value={settings.nameOffset} min={0} max={30} step={1} format={(v) => `${v}px`} onChange={(v) => set("nameOffset", v)} />
              <Slider label="글자 크기" value={settings.nameSize} min={8} max={20} step={0.5} format={(v) => `${v}px`} onChange={(v) => set("nameSize", v)} />
              <Slider label="글자 굵기" value={settings.nameWeight} min={300} max={800} step={100} format={(v) => `${v}`} onChange={(v) => set("nameWeight", v)} />
            </Section>

            <Section title="스티커 효과">
              <Slider label="흰 테두리" value={settings.outline} min={0} max={16} step={1} format={(v) => (v === 0 ? "없음" : `${v}px`)} onChange={(v) => set("outline", v)} />
              <Slider label="그림자" value={settings.shadow} min={0} max={1} step={0.05} format={(v) => (v === 0 ? "없음" : `${Math.round(v * 100)}%`)} onChange={(v) => set("shadow", v)} />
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
              <Field label="처음 나타날 때" hint="다시 섞기로 확인">
                <Segmented
                  value={settings.entrance}
                  options={[
                    ["none", "없음"],
                    ["pop", "톡"],
                    ["drop", "떨어짐"],
                  ]}
                  onChange={(v) => set("entrance", v)}
                />
              </Field>
            </Section>
          </div>

          <div className="grid gap-2 border-t border-zinc-100 p-3">
            <button type="button" className="rounded-lg bg-zinc-100 py-2 font-bold hover:bg-zinc-200" onClick={onShuffle}>
              다시 섞기
            </button>
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" className="rounded-lg bg-black py-2 font-bold text-white hover:bg-zinc-800 disabled:opacity-40" disabled={!dirty} onClick={save}>
                저장
              </button>
              <button type="button" className="rounded-lg bg-zinc-100 py-2 font-semibold hover:bg-zinc-200" onClick={copy}>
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
            <button type="button" className="text-zinc-400 hover:text-zinc-700" onClick={() => setDevice({ ...DEFAULT_SETTINGS })}>
              {current.label} 설정을 처음 기본값으로
            </button>
            {status ? <p className="text-center text-zinc-500">{status}</p> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h3 className="text-[11px] font-bold tracking-wide text-zinc-400">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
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
        {label} <span className="font-semibold text-zinc-800 tabular-nums">{format(value)}</span>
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
