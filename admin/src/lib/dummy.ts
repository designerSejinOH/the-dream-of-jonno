import sharp from "sharp";
import type { Student, StudentClass } from "@client/types/student";
import { dummyAssets } from "./asset-storage";
import { CLASS_OPTIONS } from "./classes";
import { dummyStudents } from "./student-repository";

/*
 * 개발용 더미 학생 생성기.
 * 다양한 실루엣(별, 꽃, 구름, 초승달, 도넛, 캡슐 등)의 스티커를 절차적으로 그려서
 * client 메인의 모양 맞춤 배치를 미리 확인할 수 있게 합니다.
 */

const SURNAMES = "김이박최정강조윤장임한오서신권황안송류홍".split("");
const SYLLABLES =
  "민서지하윤도연수현준우은예주아린채원유나건시온태율다빈소희재찬규진".split("");
const PALETTE = [
  "#ff5a5f", "#ffb400", "#00a699", "#3d5afe", "#ff7eb6", "#7c4dff",
  "#00c2ff", "#8bc34a", "#ff8a3d", "#2ec4b6", "#e71d36", "#6a4c93",
  "#f4d35e", "#0ead69", "#ee6c4d", "#3a86ff",
];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]!;

function koreanName() {
  return pick(SURNAMES) + pick(SYLLABLES) + pick(SYLLABLES);
}

/** 점들을 지나는 부드러운 닫힌 곡선 (Catmull-Rom → 베지어) */
function smoothPath(points: [number, number][]) {
  const n = points.length;
  let d = `M${points[0]![0]},${points[0]![1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n]!;
    const p1 = points[i]!;
    const p2 = points[(i + 1) % n]!;
    const p3 = points[(i + 2) % n]!;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d + "Z";
}

const polygon = (points: [number, number][]) =>
  `M${points.map((p) => p.join(",")).join(" L")}Z`;

// 시계 방향(sweep=1)으로 그려 다른 도형과 겹쳐도 채우기가 상쇄되지 않게 합니다.
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r},${cy} a${r},${r} 0 1,1 ${r * 2},0 a${r},${r} 0 1,1 ${-r * 2},0`;

// 모든 도형은 600x600 캔버스 중앙(300,300) 기준
const SHAPES: Record<string, () => { d: string; evenodd?: boolean }> = {
  blob: () => {
    const n = randInt(9, 14);
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = rand(170, 270);
      pts.push([300 + Math.cos(a) * r, 300 + Math.sin(a) * r]);
    }
    return { d: smoothPath(pts) };
  },
  star: () => {
    const n = randInt(5, 9);
    const inner = rand(110, 170);
    const pts: [number, number][] = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 270 : inner;
      pts.push([300 + Math.cos(a) * r, 300 + Math.sin(a) * r]);
    }
    return { d: polygon(pts) };
  },
  flower: () => {
    const n = randInt(5, 8);
    const petal = rand(80, 110);
    let d = circle(300, 300, 130);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      d += circle(300 + Math.cos(a) * 170, 300 + Math.sin(a) * 170, petal);
    }
    return { d };
  },
  cloud: () => {
    let d = "";
    const n = randInt(4, 6);
    for (let i = 0; i < n; i++) {
      const x = 90 + (420 / (n - 1)) * i;
      d += circle(x, 320 + rand(-40, 20), rand(70, 120));
    }
    d += `M90,330 h420 v80 h-420 Z`;
    return { d };
  },
  heart: () => ({
    d: "M300,520 C120,400 40,300 80,190 C120,90 250,90 300,190 C350,90 480,90 520,190 C560,300 480,400 300,520 Z",
  }),
  crescent: () => ({
    d: "M380,60 A250,250 0 1,0 380,540 A200,200 0 1,1 380,60 Z",
  }),
  donut: () => ({ d: circle(300, 300, 260) + circle(300, 300, rand(80, 130)), evenodd: true }),
  capsule: () => ({ d: "M120,230 h360 a70,70 0 0,1 0,140 h-360 a70,70 0 0,1 0,-140 Z" }),
  bolt: () => ({
    d: polygon([[340, 40], [140, 330], [290, 330], [230, 560], [460, 250], [310, 250], [400, 40]]),
  }),
  blobL: () => {
    // L자처럼 오목한 모양: 배치가 오목한 부분을 활용하는지 확인용
    return { d: smoothPath([[100, 80], [260, 90], [270, 360], [520, 350], [520, 520], [90, 520]]) };
  },
};

function stickerSvg(name: string) {
  const shapeKey = pick(Object.keys(SHAPES));
  const { d, evenodd } = SHAPES[shapeKey]!();
  const color = pick(PALETTE);
  const accent = pick(PALETTE.filter((c) => c !== color));
  const sx = rand(0.6, 1.4);
  const sy = rand(0.6, 1.4);
  const rule = evenodd ? 'fill-rule="evenodd"' : "";
  const pattern =
    Math.random() < 0.5
      ? `<pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="18" cy="18" r="7" fill="${accent}" opacity="0.55"/></pattern>`
      : `<pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(${randInt(0, 90)})"><rect width="18" height="40" fill="${accent}" opacity="0.45"/></pattern>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(640 * sx)}" height="${Math.round(640 * sy)}" viewBox="-20 -20 640 640" preserveAspectRatio="none">
    <defs>${pattern}</defs>
    <path d="${d}" ${rule} fill="none" stroke="rgba(0,0,0,0.14)" stroke-width="30" stroke-linejoin="round"/>
    <path d="${d}" ${rule} fill="#fff" stroke="#fff" stroke-width="24" stroke-linejoin="round"/>
    <path d="${d}" ${rule} fill="${color}"/>
    <path d="${d}" ${rule} fill="url(#p)"/>
    <text x="300" y="300" text-anchor="middle" dominant-baseline="central" font-family="Apple SD Gothic Neo, Noto Sans KR, sans-serif" font-weight="800" font-size="150" fill="#fff" opacity="0.92">${name[1] ?? ""}</text>
  </svg>`;
}

function workSvg() {
  const portrait = Math.random() < 0.5;
  const w = portrait ? randInt(800, 1000) : randInt(1100, 1400);
  const h = portrait ? randInt(1100, 1400) : randInt(750, 1000);
  const [a, b, c] = [pick(PALETTE), pick(PALETTE), pick(PALETTE)];
  let shapes = "";
  for (let i = 0; i < randInt(3, 7); i++) {
    const color = pick([a, b, c, "#fff", "#111"]);
    shapes +=
      Math.random() < 0.5
        ? `<circle cx="${rand(0, w)}" cy="${rand(0, h)}" r="${rand(60, 320)}" fill="${color}" opacity="${rand(0.5, 0.95)}"/>`
        : `<rect x="${rand(0, w)}" y="${rand(0, h)}" width="${rand(80, 500)}" height="${rand(80, 500)}" fill="${color}" opacity="${rand(0.5, 0.95)}" transform="rotate(${rand(-30, 30)} ${w / 2} ${h / 2})"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/>${shapes}</svg>`;
}

export async function countDummies() {
  return (await dummyStudents.list()).length;
}

export async function clearDummies() {
  await dummyAssets.removeAll();
}

export async function generateDummies(count: number) {
  await clearDummies();
  const now = new Date().toISOString();
  const used = new Set<string>();

  for (let i = 1; i <= count; i++) {
    let name = koreanName();
    while (used.has(name)) name = koreanName();
    used.add(name);

    const slug = `dummy-${String(i).padStart(3, "0")}`;
    const sticker = await dummyAssets.saveSticker(
      slug,
      await sharp(Buffer.from(stickerSvg(name))).png().toBuffer(),
    );
    const works = [];
    for (let j = 0; j < randInt(1, 5); j++) {
      works.push(
        await dummyAssets.saveWork(
          slug,
          await sharp(Buffer.from(workSvg())).jpeg({ quality: 80 }).toBuffer(),
        ),
      );
    }

    const student: Student = {
      slug,
      name,
      class: pick(CLASS_OPTIONS)[0] as StudentClass,
      sticker,
      works,
      createdAt: now,
      updatedAt: now,
    };
    await dummyStudents.insert(student);
  }
}
