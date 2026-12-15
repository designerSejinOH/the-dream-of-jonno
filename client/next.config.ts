import { readdirSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/**
 * public/img 안에 있는 파일 목록 (예: "/img/spaces/mamureuda.jpg").
 * 사업 소개의 창작공간 사진처럼 "파일을 넣으면 그때부터 보이는" 자리를 배포에서 확인할 때 씁니다(src/lib/public-assets.ts).
 * 개발 서버는 이 목록 대신 폴더를 직접 보므로 다시 켤 필요 없음.
 */
function listPublicFiles(dirs: string[]) {
  const root = path.join(process.cwd(), "public");
  return dirs.flatMap((dir) => {
    try {
      return readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).map((file) =>
        `/${dir}/${file.split(path.sep).join("/")}`.normalize("NFC"),
      );
    } catch {
      return [];
    }
  });
}

const nextConfig: NextConfig = {
  // 개발 서버를 휴대폰 등 같은 와이파이의 다른 기기에서 열 수 있게 (예: http://192.168.0.12:3000).
  // Next 16은 localhost 외의 주소에서 오는 개발용 요청을 막아서, 없으면 화면은 뜨지만 스크립트·이미지가 동작하지 않습니다.
  // 개발 서버에만 해당하고 배포에는 영향 없음
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  env: {
    PUBLIC_ASSETS: JSON.stringify(listPublicFiles(["img"])),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
