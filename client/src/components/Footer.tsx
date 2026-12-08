import type { CSSProperties } from "react";

/**
 * 모든 페이지 아래 푸터: 주최·주관·후원 로고 + 사업 안내 문구.
 * - 휴대폰: 왼쪽에 "주최/주관/후원" 칸, 오른쪽에 로고를 줄 맞춰 쌓음
 * - 넓은 화면: 세 묶음을 한 줄로, 안내 문구는 오른쪽 아래
 * 로고 파일마다 글자 크기가 달라서(예: 종로구는 글자가 큼) scale로 눈에 보이는 크기를 맞춥니다.
 */
const ORGS: { label: string; logos: { name: string; file: string; scale: number }[] }[] = [
  { label: "주최", logos: [{ name: "문화체육관광부", file: "mcst", scale: 1 }] },
  {
    label: "주관",
    logos: [
      { name: "한국문화예술교육진흥원", file: "arte", scale: 1 },
      { name: "종로문화재단", file: "jongno-foundation", scale: 0.92 },
    ],
  },
  { label: "후원", logos: [{ name: "종로구", file: "jongno-gu", scale: 0.8 }] },
];

export const Footer = () => {
  return (
    <footer className="site-footer">
      <dl className="footer-orgs">
        {ORGS.map(({ label, logos }) => (
          <div key={label} className="footer-org">
            <dt>{label}</dt>
            <dd>
              {/* 파일 이름은 영어로: 한글 파일명은 맥(NFD)과 서버(NFC) 표기가 달라 배포에서 404가 남 */}
              {logos.map(({ name, file, scale }) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={file}
                  src={`/logo/${file}.png`}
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
        <p>본 웹사이트는 2026 꿈의 스튜디오 사업의 일환으로 제작되었습니다.</p>
        <p>© {new Date().getFullYear()} 꿈의 스튜디오 종로</p>
      </div>
    </footer>
  );
};
