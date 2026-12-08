import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Layout } from "@/components";
import { APP_INFO } from "@/config";
import "@/styles/globals.css";

// SUIT 가변 폰트(100~900). next/font가 직접 호스팅하고 미리 불러와 글꼴이 늦게 바뀌는 깜빡임을 줄입니다.
const suit = localFont({
  src: "../../public/font/SUIT-Variable.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-suit",
  fallback: ["-apple-system", "BlinkMacSystemFont", "Apple SD Gothic Neo", "Malgun Gothic", "sans-serif"],
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={suit.variable}>
      <body className="antialiased">
        <Layout>{children}</Layout>
      </body>
      <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID || ""} />
    </html>
  );
}

export const metadata: Metadata = {
  title: {
    default: APP_INFO.title,
    template: APP_INFO.titleTemplate,
  },
  description: APP_INFO.description,
  authors: APP_INFO.authors,
  creator: APP_INFO.name,
  publisher: APP_INFO.name,
  generator: APP_INFO.name,
  applicationName: APP_INFO.name,
  keywords: APP_INFO.keywords,
  appleWebApp: {
    capable: true,
    // 헤더가 흰색이라 홈 화면 앱에서도 상태 표시줄 글자가 보이도록 기본(흰 바탕·검은 글자)
    statusBarStyle: "default",
    title: APP_INFO.title,
  },
  metadataBase: APP_INFO.url ? new URL(APP_INFO.url) : undefined,
  category: "webapp",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    siteName: APP_INFO.name,
    title: APP_INFO.title,
    description: APP_INFO.description,
    locale: "ko_KR",
    images: APP_INFO.ogImage,
  },
  verification: {
    google: APP_INFO.google_site_verification,
  },
  referrer: "origin-when-cross-origin",
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/icons/apple-touch-icon.png" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32" },
      { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32" },
      { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
    ],
    other: {
      rel: "mask-icon",
      url: "/icons/safari-pinned-tab.svg",
      color: "#000000",
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  userScalable: false,
  // 모바일 브라우저 주소창 색: 사이트 바탕과 같은 흰색
  themeColor: "#ffffff",
  viewportFit: "cover",
};
