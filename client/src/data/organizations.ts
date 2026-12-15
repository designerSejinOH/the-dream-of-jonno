import { PARTNER_LIST, partnerLogoSrc } from "@/data/partners";

/**
 * 주최·주관·후원 기관 (모든 페이지 푸터) + 협력 기관 (사업 소개 맨 아래에만).
 * scale: 로고 파일마다 글자 크기가 달라서(예: 종로구는 글자가 큼) 눈에 보이는 크기를 맞추는 보정값
 */
export type OrgLogo = { name: string; src: string; scale: number };
export type OrgGroup = { label: string; logos: OrgLogo[] };

// 파일 이름은 영어로: 한글 파일명은 맥(NFD)과 서버(NFC) 표기가 달라 배포에서 404가 남
const logo = (name: string, file: string, scale = 1): OrgLogo => ({ name, src: `/logo/${file}.png`, scale });

/** 푸터: 주최·주관·후원 */
export const ORGS: OrgGroup[] = [
  { label: "주최", logos: [logo("문화체육관광부", "mcst")] },
  { label: "주관", logos: [logo("한국문화예술교육진흥원", "arte"), logo("종로문화재단", "jongno-foundation", 0.92)] },
  { label: "후원", logos: [logo("종로구", "jongno-gu", 0.8)] },
];

/** 사업 소개 맨 아래: 주최·주관·후원 + 협력 (정사각형 로고라 칸 그리드로 따로 그림) */
export const CREDITS: OrgGroup[] = [
  ...ORGS,
  {
    label: "협력",
    logos: PARTNER_LIST.map((partner) => ({ name: partner.name, src: partnerLogoSrc(partner), scale: 1 })),
  },
];
