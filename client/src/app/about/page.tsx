import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { APP_INFO } from "@/config";
import type { CSSProperties, ReactNode } from "react";
import { AboutNav, type AboutNavItem } from "@/components/AboutNav";
import { COPYRIGHT, SITE_NOTICE } from "@/components/Footer";
import { InView } from "@/components/InView";
import { CREDITS, type OrgLogo } from "@/data/organizations";
import { PARTNERS, partnerLogoSrc, type Partner } from "@/data/partners";
import students from "@/data/students.json";
import { findPublicAsset } from "@/lib/public-assets";
import {
  STUDENT_CLASS_LABELS,
  type Student,
  type StudentClass,
} from "@/types/student";
import dreamJongno from "../../../public/logo/dream-jongno.png";
import dreamStudio from "../../../public/logo/dream-studio.png";
import jongnoFoundation from "../../../public/logo/jongno-foundation.png";

export const metadata: Metadata = {
  title: "스튜디오 소개",
  alternates: { canonical: "/about" },
  openGraph: {
    type: "website",
    siteName: APP_INFO.name,
    locale: "ko_KR",
    title: `스튜디오 소개 - ${APP_INFO.title}`,
    description: APP_INFO.description,
    url: "/about",
    images: APP_INFO.ogImage,
  },
};

/*
 * 사업 소개 페이지 (헤더 오른쪽 "스튜디오 소개" 버튼에서 들어옴). 요청서(한글 파일) 내용·순서 그대로 네 장으로 나눔:
 * 01 기관·사업 소개      종로문화재단 / 꿈의 스튜디오 / 꿈의 스튜디오 '종로' (문단마다 BI 로고)
 * 02 2026 교육활동       네 가지 시각언어: 판화·패브릭·드로잉·목공
 * 03 함께한 공간과 사람들 창작공간 4곳(사진·로고), 꿈의 예술가 31명, 예술가 8명, 운영인력 4명
 * 04 관찰의 언어로 자라는 예술  맺음말 + 작품 보러가기 / 인스타그램 버튼 + 주최·주관·후원·협력
 * 넓은 화면에선 왼쪽에 목차가 붙어 따라오고, 휴대폰에선 헤더 아래 글자 탭 (components/AboutNav.tsx)
 * 흰 바탕 + 연회색 패널, 이 페이지만 푸터를 숨김 → 안내·저작권 문구는 맨 아래에 (globals.css "사업 소개")
 *
 * 사진·로고 넣는 곳 (파일 이름은 영어로, 확장자는 png/jpg/webp 아무거나):
 * - 창작공간 사진: public/img/spaces/<SPACES의 photo>.jpg
 * - 창작공간·협력 기관 로고: public/logo/<src/data/partners.ts의 logo>.png  (맨 아래 "협력"과 푸터에도 같이 쓰임)
 * 사진은 파일이 없으면 자리만 비워 두고(개발 서버에서는 넣을 경로를 적어 보여 줌), 넣으면 바로 나타납니다.
 */

/* ───────── 01 기관·사업 소개 ───────── */

type Org = {
  id: string;
  name: string;
  logo: StaticImageData;
  /** 로고 높이(px): 가로로 긴 BI와 동그란 로고가 비슷한 무게로 보이도록 따로 */
  logoHeight: { base: number; sm: number };
  /** 줄을 바꾸면 문단이 나뉨 */
  body: string;
};

const ORG_INTROS: Org[] = [
  {
    id: "jongno-foundation",
    name: "종로문화재단",
    logo: jongnoFoundation,
    logoHeight: { base: 30, sm: 36 },
    body: `종로문화재단은 종로 문화예술 진흥과 구민복지 증진을 위해 설립되었습니다. 미술관, 공연장, 도서관 등 종로의 특색이 담긴 문화시설을 전문적으로 운영하고 있으며, 종로한복축제, 지역·생활문화사업, 공연진흥사업 등 다양한 정책사업을 추진하고 있습니다.`,
  },
  {
    id: "dream-studio",
    name: "꿈의 스튜디오",
    logo: dreamStudio,
    logoHeight: { base: 34, sm: 40 },
    body: `꿈의 스튜디오는 문화체육관광부와 한국문화예술교육진흥원이 추진하는 ‘꿈의 예술단’의 시각예술교육 분야 사업으로, ‘예술적 영감과 실천이 일어나는 아이들의 창작공간’이라는 비전 아래 아동·청소년을 위한 시각예술교육사업을 지원합니다.`,
  },
  {
    id: "dream-studio-jongno",
    name: "꿈의 스튜디오 ‘종로’",
    logo: dreamJongno,
    logoHeight: { base: 64, sm: 76 },
    body: `꿈의 스튜디오 ‘종로’는 우리 동네를 하나의 창작교육 플랫폼으로 확장하는 아동·청소년 시각예술교육사업입니다.
    지역 예술가와 함께 관찰하고 탐색하며 자신의 감각과 경험을 고유한 시각언어로 표현하는 과정 중심의 창작교육을 지향하며, 특히 독립출판물(ZINE)을 매개로 자신의 창작 과정을 기록하고 구성하여, 이를 타인과 공유하는 시각적 소통의 경험을 제공합니다. 나아가 교육과 창작, 공유가 유기적으로 연결되는 지속 가능한 지역 창작 생태계를 만들어가고자 합니다.`,
  },
];

/* ───────── 02 2026 교육활동 ───────── */

const PROGRAM_LEAD =
  "2026년에는 판화·패브릭·드로잉·목공이라는 네 가지 시각언어를 중심으로 지역 예술가의 창작공간에서 다양한 재료와 표현 방식을 탐색하며 자신과 주변 세계를 새롭게 바라보았습니다.";

/** 카드마다 분야별 선 그림(GenreGlyph) */
const GENRES: { class: StudentClass; en: string; body: string }[] = [
  {
    class: "printmaking",
    en: "PRINTMAKING",
    body: "다양한 판화 기법을 탐색하며 찍어내는 과정에서 발견한 우연한 흔적과 변화를 자신만의 시각언어로 표현합니다.",
  },
  {
    class: "fabric",
    en: "FABRIC & MIXED MEDIA",
    body: "섬유를 중심으로 다양한 재료를 탐색하고, 이미지와 오브제, 문장을 연결하여 자신만의 이야기를 구성합니다.",
  },
  {
    class: "drawing",
    en: "DRAWING",
    body: "자신과 주변 세계를 세심하게 관찰하며 발견한 감각과 경험을 다양한 선과 색, 이미지로 표현합니다.",
  },
  {
    class: "woodworking",
    en: "WOODWORKING",
    body: "나무의 물성과 다양한 도구의 쓰임을 탐색하며 자신의 생각과 상상을 입체적인 형태로 구현합니다.",
  },
];

/* ───────── 03 함께한 공간과 사람들 ───────── */

/** 창작공간. photo: public/img/spaces/<photo>.(jpg|png|webp), 로고는 협력 기관 로고와 같은 파일 */
const SPACES: {
  name: string;
  program: string;
  photo: string;
  partner: Partner;
}[] = [
  {
    name: "프린트아트리서치센터",
    program: "판화·드로잉 교육",
    photo: "print-art-research-center",
    partner: PARTNERS.printArt,
  },
  {
    name: "이룹빠!",
    program: "패브릭 교육",
    photo: "irubpa",
    partner: PARTNERS.irubpa,
  },
  {
    name: "마무르다!",
    program: "목공 교육",
    photo: "mamureuda",
    partner: PARTNERS.mamureuda,
  },
  {
    name: "자문밖 아트레지던시",
    program: "특별교육",
    photo: "jamunbak-art-residency",
    partner: PARTNERS.jamunbak,
  },
];

/** 31명의 꿈의 예술가 (가나다순). 작품 페이지가 있는 이름은 그 페이지로 연결 */
const DREAM_ARTISTS =
  "김규리, 김도겸, 김도연, 김라경, 김명선, 김명주, 김시온, 김시찬, 김이솔, 김이현, 김종명, 박목하, 박송현, 박정윤, 배연우, 성영훈, 신윤하, 신재이, 신주하, 신지안, 심지현, 윤상현, 윤테오, 이시아, 이지원, 이태훈, 이한, 이해나, 정현준, 주상현, 채수현".split(
    ", ",
  );

const ARTISTS: { label: string; names: string[] }[] = [
  { label: "판화", names: ["남천우", "안진영"] },
  { label: "패브릭", names: ["유지나", "이화영"] },
  { label: "드로잉", names: ["류송이", "이채린"] },
  { label: "목공", names: ["박정우", "신도영"] },
];

const STAFF: { label: string; names: string[] }[] = [
  { label: "기획자", names: ["이화진"] },
  { label: "연구원", names: ["손배영"] },
  { label: "코디네이터", names: ["유화경"] },
  { label: "행정인력", names: ["차서경"] },
];

/* ───────── 04 관찰의 언어로 자라는 예술 ───────── */

/** 연(stanza)마다 한 묶음, 줄은 요청서 그대로 */
const CLOSING = [
  [
    "진정한 의미의 ‘봄’은 대상에 천천히 다가서고,",
    "보이지 않던 것들이 서서히 드러나도록 기다리는 일이다.",
  ],
  [
    "우리는 아이들이 익숙한 일상 속에서",
    "아직 이름 붙이지 못한 감정과 장면을 발견하고,",
    "그것을 자신만의 언어로 펼쳐내기를 바란다.",
  ],
  [
    "자신의 삶을 스스로 바라볼 수 있는 어린이는",
    "자기 삶의 예술가가 될 수 있다는 믿음으로.",
  ],
];

/* ───────── 목차 ───────── */

const NAV: AboutNavItem[] = [
  {
    id: "about",
    no: "01",
    label: "기관·사업 소개",
    children: ORG_INTROS.map(({ id, name }) => ({ id, label: name })),
  },
  { id: "program", no: "02", label: "2026 교육활동" },
  {
    id: "with",
    no: "03",
    label: "함께한 공간과 사람들",
    children: [
      { id: "spaces", label: "창작공간" },
      { id: "dream-artists", label: "꿈의 예술가" },
      { id: "artists", label: "예술가" },
      { id: "staff", label: "운영인력" },
    ],
  },
  { id: "vision", no: "04", label: "관찰의 언어로 자라는 예술" },
];

const STUDENTS_BY_NAME = new Map(
  (students as Student[]).map((student) => [student.name, student]),
);

const isDev = process.env.NODE_ENV === "development";

const paragraphs = (body: string) =>
  body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/* ───────── 조각들 ───────── */

/**
 * 글자 크기는 다섯 단계만 씀 (처음 사업 소개의 제목 28/36px·본문 15/17px 기준)
 * 제목 → 장 제목 → 본문 · 강조(본문 크기 굵게) → 작은 글
 */
const TYPE = {
  title:
    "text-[28px] leading-tight font-extrabold tracking-tight text-zinc-900 sm:text-4xl",
  heading:
    "text-[20px] leading-snug font-bold tracking-tight text-zinc-900 sm:text-[24px]",
  body: "text-[15px] leading-[1.85] break-keep sm:text-[17px]",
  strong: "text-[15px] leading-snug font-bold text-zinc-900 sm:text-[17px]",
  small: "text-[13px] leading-normal sm:text-[14px]",
};

/** 연회색 패널 (흰 바탕 위) */
const PANEL = "rounded-xl bg-[#f5f5f3]";

/** 장 머리: 번호(·작은 글) → 제목 → 도입 문장 */
function Chapter({
  id,
  no,
  kicker,
  title,
  aside,
  children,
}: {
  id: string;
  no: string;
  /** 번호 옆 작은 글 */
  kicker?: string;
  title: string;
  /** 제목 아래 도입 문장 */
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="about-anchor">
      <InView>
        <p className={`${TYPE.small} flex gap-3 text-zinc-400`}>
          <span className="about-num">{no}</span>
          {kicker && <span>{kicker}</span>}
        </p>
        <h2 id={`${id}-title`} className={`${TYPE.heading} mt-2 break-keep`}>
          {title}
        </h2>
      </InView>
      {aside && (
        <InView
          as="p"
          delay={120}
          className={`${TYPE.body} mt-3 max-w-[40em] text-zinc-700`}
        >
          {aside}
        </InView>
      )}
      <div className="mt-6 sm:mt-8">{children}</div>
    </section>
  );
}

/** 03 안의 작은 섹션 머리: "4곳의 창작공간" */
function SubSection({
  id,
  count,
  label,
  children,
}: {
  id: string;
  count: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="about-anchor">
      <InView>
        <h3 id={`${id}-title`} className={`${TYPE.strong} mb-3 sm:mb-4`}>
          <span className="text-zinc-400">{count}</span> {label}
        </h3>
      </InView>
      {children}
    </section>
  );
}

/** 2026 교육활동 카드의 선 그림 (분야마다 하나) */
function GenreGlyph({ genre }: { genre: StudentClass }) {
  const common = {
    viewBox: "0 0 120 120",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.1,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-20 w-20 text-zinc-900 sm:h-24 sm:w-24",
    "aria-hidden": true,
  };
  switch (genre) {
    // 판화: 판과 찍힌 자국이 겹친 자리에 빗금
    case "printmaking":
      return (
        <svg {...common}>
          <defs>
            <clipPath id="glyph-print-overlap">
              <rect x="40" y="40" width="40" height="40" />
            </clipPath>
          </defs>
          <rect x="20" y="40" width="60" height="60" />
          <rect x="40" y="20" width="60" height="60" />
          <g clipPath="url(#glyph-print-overlap)">
            {Array.from({ length: 12 }, (_, i) => (
              <line
                key={i}
                x1={40 + i * 7 - 40}
                y1="80"
                x2={40 + i * 7}
                y2="40"
              />
            ))}
          </g>
        </svg>
      );
    // 패브릭: 날실 사이를 지나는 씨실
    case "fabric":
      return (
        <svg {...common}>
          {[30, 50, 70, 90].map((x) => (
            <line key={x} x1={x} y1="18" x2={x} y2="102" />
          ))}
          {[30, 48, 66, 84].map((y, i) => (
            <path
              key={y}
              d={`M14 ${y} q8 ${i % 2 ? 8 : -8} 16 0 t20 0 t20 0 t20 0 t20 0 t16 0`}
            />
          ))}
        </svg>
      );
    // 드로잉: 한 번에 그은 선과 끝점
    case "drawing":
      return (
        <svg {...common}>
          <path d="M10 94 C30 94 24 28 54 28 C84 28 82 90 56 90 C30 90 36 20 76 16 C104 13 106 60 110 52" />
          <circle cx="10" cy="94" r="3" fill="currentColor" stroke="none" />
          <circle cx="110" cy="52" r="3" fill="currentColor" stroke="none" />
        </svg>
      );
    // 목공: 나뭇결이 있는 나무 블록
    case "woodworking":
      return (
        <svg {...common}>
          <path d="M60 18 L98 40 L60 62 L22 40 Z" />
          <path d="M22 40 V80 L60 102 V62" />
          <path d="M98 40 V80 L60 102" />
          <path d="M22 53 L60 75 M22 66 L60 88" />
          <path d="M40 40 C48 34 66 34 76 41 C66 47 50 47 40 40 Z" />
        </svg>
      );
  }
}

/** 사진·로고가 들어갈 빈자리. 개발 서버에서만 넣을 파일 경로를 적어 보여 줌 */
function Placeholder({
  path,
  className = "",
}: {
  path: string;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center bg-[#e9e9e6] ${className}`}
      aria-hidden
    >
      {isDev && (
        <span className="px-3 text-center font-mono text-[11px] leading-snug break-all text-zinc-400">
          public{path}.jpg
        </span>
      )}
    </div>
  );
}

function SpaceCard({
  space,
  index,
}: {
  space: (typeof SPACES)[number];
  index: number;
}) {
  // 파일 이름은 영어 photo 값 (한글 파일명은 배포에서 404), 확장자는 findPublicAsset이 찾아 붙임
  const photoBase = `/img/spaces/${space.photo}`;
  const photo = findPublicAsset(photoBase);
  const logo = partnerLogoSrc(space.partner);

  return (
    <InView as="li" delay={90 * index} className={`${PANEL} p-3 sm:p-4`}>
      <figure>
        <div className="relative aspect-[16/9] overflow-hidden rounded-lg">
          {photo ? (
            <Image
              src={photo}
              alt={`${space.name} 공간 사진`}
              fill
              sizes="(min-width: 1280px) 440px, (min-width: 640px) 45vw, 100vw"
              className="object-cover"
            />
          ) : (
            <Placeholder path={photoBase} className="absolute inset-0" />
          )}
        </div>
        <figcaption className="flex items-end justify-between gap-4 px-1 pt-4 pb-1 sm:px-2 sm:pt-5">
          <span className="grid gap-0.5">
            <span className={TYPE.strong}>{space.name}</span>
            <span className={`${TYPE.small} text-zinc-500`}>
              {space.program}
            </span>
          </span>
          {/* 정사각형 로고: 이름 두 줄 높이보다 조금 크게 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logo}
            alt=""
            className="size-14 shrink-0 object-contain sm:size-16"
          />
        </figcaption>
      </figure>
    </InView>
  );
}

/** 역할(분야) | 이름. 넓으면 세로선으로 나눈 네 칸, 좁으면 가로선으로 나눈 줄 */
function RoleList({ items }: { items: { label: string; names: string[] }[] }) {
  return (
    <InView>
      <dl
        className={`${PANEL} grid divide-y divide-zinc-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0`}
      >
        {items.map(({ label, names }) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-4 px-5 py-4 sm:block sm:px-6 sm:pt-5 sm:pb-6"
          >
            <dt className={`${TYPE.small} text-zinc-500`}>{label}</dt>
            <dd className={`${TYPE.strong} sm:mt-4`}>{names.join(", ")}</dd>
          </div>
        ))}
      </dl>
    </InView>
  );
}

/** 오른쪽 위 화살표 (버튼) */
function ArrowUpRight() {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      className="about-cta-arrow"
      aria-hidden
    >
      <path d="M7 21 L21 7 M9 7 H21 V19" />
    </svg>
  );
}

/** 맨 아래 주최·주관·후원·협력 */
/** 가로로 긴 로고는 한 줄로 (주최·주관·후원) */
function LogoRow({ logos }: { logos: OrgLogo[] }) {
  return (
    <dd className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:gap-x-8">
      {logos.map(({ name, src, scale }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={name}
          src={src}
          alt={name}
          className="credit-logo"
          style={{ "--s": scale } as CSSProperties}
        />
      ))}
    </dd>
  );
}

/** 정사각형 로고는 같은 크기 칸에 하나씩 + 아래 이름 (협력). 한 줄로 늘어놓으면 로고 사이 여백이 커 보여서 */
function LogoGrid({ logos }: { logos: OrgLogo[] }) {
  return (
    <dd>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {logos.map(({ name, src }) => (
          <li key={name}>
            <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-[78%] w-auto object-contain" />
            </div>
            <p className={`${TYPE.small} mt-2 text-center text-zinc-500`}>
              {name}
            </p>
          </li>
        ))}
      </ul>
    </dd>
  );
}

/** 맨 아래 주최·주관·후원·협력 */
function Credits() {
  return (
    <InView className={`${PANEL} mt-12 sm:mt-16`}>
      <h3 className="sr-only">주최·주관·후원·협력</h3>
      <dl className="divide-y divide-zinc-200">
        {CREDITS.map(({ label, logos }) => {
          const isGrid = label === "협력";
          return (
            <div
              key={label}
              className={`grid gap-3 px-5 py-4 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-6 sm:px-7 sm:py-5 ${
                isGrid ? "sm:items-start sm:pt-6 sm:pb-6" : "sm:items-center"
              }`}
            >
              <dt className={`${TYPE.small} text-zinc-500`}>{label}</dt>
              {isGrid ? <LogoGrid logos={logos} /> : <LogoRow logos={logos} />}
            </div>
          );
        })}
      </dl>
    </InView>
  );
}

/* ───────── 페이지 ───────── */

export default function AboutPage() {
  return (
    <div className="about-page mx-auto w-full max-w-[1240px] px-5 pt-8 pb-10 sm:px-8 sm:pt-12 sm:pb-12">
      <h1 className={TYPE.title}>스튜디오 소개</h1>

      {/* 휴대폰·태블릿: 헤더 아래 붙는 글자 탭 (페이지 끝까지 따라오도록 감싸지 않고 바로 둠) */}
      <AboutNav items={NAV} variant="bar" />

      <div className="mt-10 sm:mt-12 lg:mt-10 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-14 xl:gap-20">
        {/* 넓은 화면: 왼쪽에 붙어 따라오는 목차 */}
        <aside className="hidden lg:block">
          <div className="sticky top-[112px]">
            <AboutNav items={NAV} variant="side" />
          </div>
        </aside>

        <div className="grid gap-20 sm:gap-24 lg:gap-28">
          {/* 01 기관·사업 소개 */}
          <Chapter id="about" no="01" title="기관·사업 소개">
            <ol className={`${PANEL} divide-y divide-zinc-200`}>
              {ORG_INTROS.map(({ id, name, logo, logoHeight, body }, i) => (
                <li
                  key={id}
                  id={id}
                  className="about-anchor grid gap-5 px-5 py-7 sm:grid-cols-[32px_170px_minmax(0,1fr)] sm:gap-7 sm:px-7 sm:py-9 xl:grid-cols-[40px_190px_minmax(0,1fr)]"
                >
                  <span
                    className={`${TYPE.small} about-num hidden text-zinc-400 sm:block`}
                  >
                    0{i + 1}
                  </span>
                  <InView className="flex items-start">
                    <Image
                      src={logo}
                      alt={name}
                      sizes="320px"
                      className="about-logo w-auto max-w-full"
                      style={
                        {
                          "--logo-h": `${logoHeight.base}px`,
                          "--logo-h-sm": `${logoHeight.sm}px`,
                        } as CSSProperties
                      }
                    />
                  </InView>
                  <div className={`${TYPE.body} grid gap-3 text-zinc-700`}>
                    {/* 로고가 곧 이름이라 화면에는 쓰지 않음 (읽기 프로그램용) */}
                    <h3 className="sr-only">{name}</h3>
                    {paragraphs(body).map((text, j) => (
                      <InView
                        as="p"
                        key={text.slice(0, 24)}
                        delay={90 * (j + 1)}
                      >
                        {text}
                      </InView>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </Chapter>

          {/* 02 2026 교육활동 */}
          <Chapter
            id="program"
            no="02"
            title="2026 교육활동"
            aside={PROGRAM_LEAD}
          >
            <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {GENRES.map((genre, i) => (
                <InView
                  as="li"
                  key={genre.class}
                  delay={90 * i}
                  className={`${PANEL} flex flex-col p-5 sm:p-7`}
                >
                  <div
                    className={`${TYPE.small} flex justify-between text-zinc-400`}
                  >
                    <span className="about-num">0{i + 1}</span>
                    <span className="tracking-[0.04em]">{genre.en}</span>
                  </div>
                  <div className="flex justify-center py-6 sm:py-8">
                    <GenreGlyph genre={genre.class} />
                  </div>
                  <h3 className={TYPE.strong}>
                    {STUDENT_CLASS_LABELS[genre.class]}
                  </h3>
                  <p className={`${TYPE.body} mt-1.5 text-zinc-700`}>
                    {genre.body}
                  </p>
                </InView>
              ))}
            </ul>
          </Chapter>

          {/* 03 함께한 공간과 사람들 */}
          <Chapter
            id="with"
            no="03"
            title="함께 만든 2026 꿈의 스튜디오 ‘종로’"
            aside="지역의 창작공간과 예술가, 그리고 31명의 꿈의 예술가가 함께 꿈의 스튜디오 ‘종로’의 첫해를 만들었습니다."
          >
            <div className="grid gap-12 sm:gap-14">
              <SubSection id="spaces" count="4곳의" label="창작공간">
                <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                  {SPACES.map((space, i) => (
                    <SpaceCard key={space.photo} space={space} index={i} />
                  ))}
                </ul>
              </SubSection>

              <SubSection id="dream-artists" count="31명의" label="꿈의 예술가">
                <InView className={`${PANEL} px-5 py-5 sm:px-7 sm:py-7`}>
                  <ul className="grid grid-cols-3 gap-x-4 gap-y-2 sm:grid-cols-5 sm:gap-y-3 xl:grid-cols-6">
                    {DREAM_ARTISTS.map((name) => {
                      const student = STUDENTS_BY_NAME.get(name);
                      return (
                        <li key={name} className={`${TYPE.body} text-zinc-700`}>
                          {student ? (
                            <Link
                              href={`/${student.slug}`}
                              className="underline decoration-transparent decoration-1 underline-offset-[5px] transition-colors hover:decoration-zinc-900"
                            >
                              {name}
                            </Link>
                          ) : (
                            name
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </InView>
              </SubSection>

              <SubSection id="artists" count="8명의" label="예술가">
                <RoleList items={ARTISTS} />
              </SubSection>

              <SubSection id="staff" count="4명의" label="운영인력">
                <RoleList items={STAFF} />
              </SubSection>
            </div>
          </Chapter>

          {/* 04 관찰의 언어로 자라는 예술 */}
          <Chapter
            id="vision"
            no="04"
            kicker="2026 꿈의 스튜디오 ‘종로’"
            title="관찰의 언어로 자라는 예술"
          >
            <div className={`${TYPE.body} grid gap-5 text-zinc-700 sm:gap-6`}>
              {CLOSING.map((stanza, i) => (
                <InView as="p" key={i} delay={120 * i}>
                  {stanza.map((line, j) => (
                    <span key={j} className="block">
                      {line}
                    </span>
                  ))}
                </InView>
              ))}
            </div>

            <InView className="mt-12 grid gap-3 sm:mt-16 sm:grid-cols-2 sm:gap-4">
              <Link href="/" className="about-cta about-cta-primary">
                <span className="grid gap-1">
                  <span className={`${TYPE.small} opacity-70`}>
                    꿈의 스튜디오 ‘종로’
                  </span>
                  <span className="text-[15px] leading-snug font-bold sm:text-[17px]">
                    작품 보러가기
                  </span>
                </span>
                <ArrowUpRight />
              </Link>
              <a
                href="https://www.instagram.com/dreamstudiojongno/"
                target="_blank"
                rel="noopener noreferrer"
                className="about-cta"
              >
                <span className="grid gap-1">
                  <span className={`${TYPE.small} opacity-70`}>
                    꿈의 스튜디오 ‘종로’
                  </span>
                  <span className="text-[15px] leading-snug font-bold sm:text-[17px]">
                    인스타그램
                  </span>
                </span>
                <ArrowUpRight />
              </a>
            </InView>

            <Credits />

            {/* 이 페이지는 푸터를 숨기므로 안내·저작권 문구를 여기에 */}
            <div
              className={`${TYPE.small} mt-12 flex flex-col gap-1 text-zinc-500 sm:mt-16 sm:flex-row sm:justify-between`}
            >
              <p>{SITE_NOTICE}</p>
              <p>{COPYRIGHT}</p>
            </div>
          </Chapter>
        </div>
      </div>
    </div>
  );
}
