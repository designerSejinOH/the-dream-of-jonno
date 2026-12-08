import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 개발 서버를 휴대폰 등 같은 와이파이의 다른 기기에서 열 수 있게 (예: http://192.168.0.12:3000).
  // Next 16은 localhost 외의 주소에서 오는 개발용 요청을 막아서, 없으면 화면은 뜨지만 스크립트·이미지가 동작하지 않습니다.
  // 개발 서버에만 해당하고 배포에는 영향 없음
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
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
