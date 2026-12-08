export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * 학생 페이지가 사이트 루트(/kim-minji)에 바로 붙기 때문에
 * client의 폴더·경로와 겹치는 이름은 slug로 쓸 수 없습니다.
 */
export const RESERVED_SLUGS = new Set([
  "api",
  "students",
  "dummy",
  "logo",
  "icons",
  "img",
  "static",
  "admin",
  "manifest",
  "sw",
  "workbox",
  "offline",
  "robots",
  "sitemap",
  "favicon",
  "font",
  "about",
]);

/** 문제가 있으면 안내 문구, 괜찮으면 null */
export function slugProblem(slug: string): string | null {
  if (!SLUG_PATTERN.test(slug)) return "영문 소문자, 숫자, 하이픈(-)만 쓸 수 있어요";
  if (RESERVED_SLUGS.has(slug)) return "사이트에서 이미 쓰는 주소라 쓸 수 없어요";
  return null;
}
