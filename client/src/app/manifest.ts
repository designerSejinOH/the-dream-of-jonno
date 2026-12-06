import type { MetadataRoute } from "next";
import { APP_INFO } from "@/config";

// /manifest.webmanifest — Next가 <link rel="manifest">도 알아서 붙인다
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_INFO.title,
    short_name: APP_INFO.name,
    description: APP_INFO.description,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#000000",
    icons: [
      {
        src: "/icons/android-icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/android-icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
