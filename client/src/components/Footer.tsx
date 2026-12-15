import type { CSSProperties } from "react";
import { ORGS } from "@/data/organizations";

/**
 * 모든 페이지 아래 푸터: 주최·주관·후원 로고 + 사업 안내 문구. (사업 소개 페이지에선 숨김 → 본문 맨 아래에 같은 내용)
 * - 휴대폰: 왼쪽에 "주최/주관/후원" 칸, 오른쪽에 로고를 줄 맞춰 쌓음
 * - 넓은 화면: 세 묶음을 한 줄로, 안내 문구는 오른쪽 아래
 * 기관 목록과 로고 크기 보정(scale)은 src/data/organizations.ts
 */

/** 사업 안내·저작권 문구. 푸터를 숨기는 사업 소개 페이지는 본문 맨 아래에 같은 문구를 씀 */
export const SITE_NOTICE = "본 웹사이트는 2026 꿈의 스튜디오 사업의 일환으로 제작되었습니다.";
export const COPYRIGHT = `© ${new Date().getFullYear()} 꿈의 스튜디오 종로`;

export const Footer = () => {
  return (
    <footer className="site-footer">
      <dl className="footer-orgs">
        {ORGS.map(({ label, logos }) => (
          <div key={label} className="footer-org">
            <dt>{label}</dt>
            <dd>
              {logos.map(({ name, src, scale }) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={name}
                  src={src}
                  alt={name}
                  className="footer-logo"
                  style={{ "--s": scale } as CSSProperties}
                />
              ))}
            </dd>
          </div>
        ))}
      </dl>

      <div className="footer-meta">
        <p>{SITE_NOTICE}</p>
        <p>{COPYRIGHT}</p>
      </div>
    </footer>
  );
};
