import { existsSync } from "node:fs";
import path from "node:path";

/**
 * public 폴더에 넣은 이미지가 있으면 그 주소를, 없으면 null. (서버 전용: 사업 소개의 창작공간 사진)
 * - 개발 서버: 요청마다 폴더를 직접 확인 → 파일을 넣고 새로고침하면 바로 보임
 * - 배포: next.config.ts가 빌드할 때 만든 목록으로 확인 (배포 서버에는 public 폴더가 없을 수 있음)
 * 파일 이름은 영어로: 한글 파일명은 맥(NFD)과 서버(NFC) 표기가 달라 배포에서 404가 남
 */
const BUILT_FILES = new Set<string>(JSON.parse(process.env.PUBLIC_ASSETS ?? "[]"));
const EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".svg"];

const exists =
  process.env.NODE_ENV === "development"
    ? (file: string) => existsSync(path.join(process.cwd(), "public", file))
    : (file: string) => BUILT_FILES.has(file);

/** base: 확장자 없는 경로. 예: "/img/spaces/mamureuda" → "/img/spaces/mamureuda.jpg" */
export function findPublicAsset(base: string): string | null {
  for (const ext of EXTENSIONS) {
    for (const file of [base + ext, base + ext.toUpperCase()]) {
      if (exists(file)) return file;
    }
  }
  return null;
}
