import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { APP_INFO } from "@/config";
import type { CSSProperties } from "react";
import { FaInstagram } from "react-icons/fa";
import { InView } from "@/components/InView";
import dreamJongno from "../../../public/logo/dream-jongno.png";
import dreamStudio from "../../../public/logo/dream-studio.png";
import jongnoFoundation from "../../../public/logo/jongno-foundation.png";

export const metadata: Metadata = {
  title: "사업 소개",
  alternates: { canonical: "/about" },
  openGraph: {
    type: "website",
    siteName: APP_INFO.name,
    locale: "ko_KR",
    title: `사업 소개 - ${APP_INFO.title}`,
    description: APP_INFO.description,
    url: "/about",
    images: APP_INFO.ogImage,
  },
};

/*
 * 사업 소개 페이지 (헤더 오른쪽 "꿈의 스튜디오 소개" 버튼에서 들어옴)
 * 요청서: 문단마다 종로문화재단 BI / 꿈의 스튜디오 BI / 꿈의 스튜디오 '종로' 로고를 사용.
 * 로고가 곧 제목이라 화면에는 이름을 따로 쓰지 않고(읽기 프로그램용 제목만 숨겨 둠), 로고 + 본문으로 구성합니다.
 * 본문에서 줄을 바꾸면 문단이 나뉩니다.
 */

type Section = {
  name: string;
  logo: StaticImageData;
  /** 로고 높이(px): 가로로 긴 BI와 동그란 로고가 비슷한 무게로 보이도록 따로 */
  logoHeight: { base: number; sm: number };
  body: string;
};

const SECTIONS: Section[] = [
  {
    name: "종로문화재단",
    logo: jongnoFoundation,
    logoHeight: { base: 40, sm: 48 },
    body: `종로문화재단은 종로 문화예술 진흥과 구민복지 증진을 위해 설립되었습니다. 미술관, 공연장, 도서관 등 종로의 특색이 담긴 문화시설을 전문적으로 운영하고 있으며, 종로한복축제, 지역·생활문화사업, 공연진흥사업 등 다양한 정책사업을 추진하고 있습니다.`,
  },
  {
    name: "꿈의 스튜디오",
    logo: dreamStudio,
    logoHeight: { base: 44, sm: 52 },
    body: `꿈의 스튜디오는 문화체육관광부와 한국문화예술교육진흥원이 추진하는 ‘꿈의 예술단’의 시각예술교육 분야 사업으로, ‘예술적 영감과 실천이 일어나는 아이들의 창작공간’이라는 비전 아래 아동·청소년을 위한 시각예술교육사업을 지원합니다.`,
  },
  {
    name: "꿈의 스튜디오 '종로'",
    logo: dreamJongno,
    logoHeight: { base: 88, sm: 104 },
    body: `꿈의 스튜디오 '종로'는 우리 동네를 하나의 창작교육 플랫폼으로 확장하는 아동·청소년 시각예술교육사업입니다.
    지역 예술가와 함께 관찰하고 탐색하며 자신의 감각과 경험을 고유한 시각언어로 표현하는 과정 중심의 창작교육을 지향하며 특히 독립출판물(ZINE)을 매개로 자신의 창작 과정을 기록하고 구성하여, 이를 타인과 공유하는 시각적 소통의 경험을 제공합니다. 나아가 교육과 창작, 공유가 유기적으로 연결되는 지속 가능한 지역 창작 생태계를 만들어가고자 합니다.`,
  },
];

const paragraphs = (body: string) =>
  body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 pt-10 pb-16 sm:px-8 sm:pt-16 sm:pb-24">
      <InView as="h1" className="text-[28px] leading-tight font-extrabold tracking-tight text-zinc-900 sm:text-4xl">
        사업 소개
      </InView>

      {/* 위 굵은 선은 왼쪽에서 그어지듯 나타남 */}
      <div className="about-rule mt-8 sm:mt-12" aria-hidden />
      <div>
        {SECTIONS.map(({ name, logo, logoHeight, body }) => (
          <section
            key={name}
            aria-label={name}
            className="grid gap-6 border-b border-zinc-200 py-10 sm:grid-cols-[240px_minmax(0,1fr)] sm:gap-12 sm:py-14 lg:grid-cols-[300px_minmax(0,1fr)]"
          >
            <h2 className="sr-only">{name}</h2>
            <InView className="flex items-start">
              <Image
                src={logo}
                alt={name}
                sizes="320px"
                className="about-logo w-auto max-w-full"
                style={{ "--logo-h": `${logoHeight.base}px`, "--logo-h-sm": `${logoHeight.sm}px` } as CSSProperties}
              />
            </InView>
            <div className="grid gap-4 text-[15px] leading-[1.85] text-zinc-700 sm:text-[17px]">
              {/* 로고 다음에 문단이 차례로 */}
              {paragraphs(body).map((text, i) => (
                <InView as="p" key={text.slice(0, 24)} delay={90 * (i + 1)}>
                  {text}
                </InView>
              ))}
            </div>
          </section>
        ))}
      </div>

      <InView className="mt-12 flex flex-wrap gap-3 sm:mt-16">
        <Link
          href="/"
          className="rounded-full bg-zinc-900 px-6 py-3.5 text-[15px] font-bold text-white transition-colors hover:bg-zinc-700 active:scale-[0.97]"
        >
          작품 보러가기
        </Link>
        <a
          href="https://www.instagram.com/dreamstudiojongno/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-6 py-3.5 text-[15px] font-bold text-zinc-800 transition-colors hover:bg-zinc-50 active:scale-[0.97]"
        >
          <FaInstagram className="size-[18px]" aria-hidden />
          인스타그램
        </a>
      </InView>
    </div>
  );
}
