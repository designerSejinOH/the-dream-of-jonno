"use client";

import { TypeAnimation } from "react-type-animation";

/** "작품을 불러오고 있어요"가 작게 타이핑되는 로딩 문구 */
export function LoadingText({ text = "작품을 불러오고 있어요", className = "" }: { text?: string; className?: string }) {
  return (
    <span className={`loading-text ${className}`} role="status" aria-label={text}>
      <TypeAnimation
        sequence={[text, 1400, "", 400]}
        speed={40}
        deletionSpeed={70}
        repeat={Infinity}
        cursor
        aria-hidden
      />
    </span>
  );
}
