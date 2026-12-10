"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import dreamJongno from "../../public/logo/dream-jongno.png";
import dreamWord from "../../public/logo/dream-word.png";
import dreamStudio from "../../public/logo/dream-studio.png";
import jongnoFoundation from "../../public/logo/jongno-foundation.png";

/**
 * 모든 페이지 위쪽에 붙는 헤더. 스티커 보드와 같은 좌우 여백을 씁니다.
 * 왼쪽: 꿈의 스튜디오 + 꿈의 스튜디오 종로 로고 (누르면 메인) / 오른쪽: 사업 소개 버튼
 * (학생 페이지의 이름은 헤더 아래 띠에 — SketchBook)
 * 인스타그램 링크는 푸터에 있습니다.
 */
export function Header() {
  const pathname = usePathname();
  const onAbout = pathname === "/about";
  return (
    <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md">
      <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:h-20 sm:px-6">
        <Link
          href="/"
          aria-label="꿈의 스튜디오 종로 홈"
          className="home-link flex min-w-0 items-center gap-2 sm:gap-3"
        >
          <Image
            src={jongnoFoundation}
            alt="종로문화재단"
            sizes="200px"
            preload
            className="home-link-studio h-[26px] w-auto sm:h-12"
          />
          <span className="h-5 w-px -ml-1.5 bg-zinc-200 sm:h-8" aria-hidden />
          <Image
            src={dreamJongno}
            alt="꿈의 스튜디오 종로 · 관찰의 언어"
            sizes="64px"
            preload
            className="home-link-round h-[30px] w-auto sm:h-12"
          />
        </Link>
        <Link
          href="/about"
          className={`about-button ${onAbout ? "is-active" : ""}`}
          aria-current={onAbout ? "page" : undefined}
        >
          {/* <Image
            src={dreamStudio}
            alt="꿈의 스튜디오"
            sizes="120px"
            preload
            className="about-button-logo"
          /> */}
          {/* 꿈의 스튜디오 로고 세 가지 색을 작은 점으로 */}
          <span className="about-button-mark" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="about-button-label">스튜디오 소개</span>
        </Link>
      </div>
    </header>
  );
}
