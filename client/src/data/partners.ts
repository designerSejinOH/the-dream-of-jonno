/**
 * 협력 기관 (사업 소개의 창작공간 카드와 맨 아래 "협력"). 로고: public/logo/<logo>.png
 * 로고 파일은 모두 정사각형(900×900, 투명 배경)
 */
export type Partner = { name: string; logo: string };

export const PARTNERS = {
  printArt: { name: "프린트아트리서치센터", logo: "partner-print-art-research-center" },
  irubpa: { name: "이룹빠!", logo: "partner-irubpa" },
  mamureuda: { name: "마무르다!", logo: "partner-mamureuda" },
  jamunbak: { name: "자문밖문화포럼", logo: "partner-jamunbak" },
} satisfies Record<string, Partner>;

export const PARTNER_LIST: Partner[] = Object.values(PARTNERS);

export const partnerLogoSrc = (partner: Partner) => `/logo/${partner.logo}.png`;
