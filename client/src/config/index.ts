export const APP_INFO = {
  name: "Dream Studio",
  title: "꿈의 스튜디오 종로",
  titleTemplate: "%s - 꿈의 스튜디오 종로",
  description:
    "꿈의 스튜디오 '종로'는 우리 동네를 하나의 창작교육 플랫폼으로 확장하는 아동·청소년 시각예술교육사업입니다.",
  keywords: [],
  authors: {
    name: "OH SEJIN",
    url: "https://ohsejin.com",
  },

  // 사이트 주소: 공유 미리보기(카카오톡 등) 이미지·대표 주소에 쓰입니다.
  // NEXT_PUBLIC_SITE_URL 환경 변수가 있으면 그 값, 없으면 Vercel이 알려주는 배포 주소를 씁니다.
  url:
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ""),
  /** 공유 미리보기 기본 이미지 */
  ogImage: "/icons/op-image.png",
  google_site_verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
};
