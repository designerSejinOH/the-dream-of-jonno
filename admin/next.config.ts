import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 네이티브 모듈은 번들하지 않고 node_modules에서 그대로 불러옵니다.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "sharp"],
  experimental: {
    serverActions: {
      // 휴대폰으로 찍은 작품 사진 여러 장을 한 번에 올릴 수 있도록 넉넉하게 둡니다. (로컬 전용)
      bodySizeLimit: "300mb",
    },
  },
};

export default nextConfig;
