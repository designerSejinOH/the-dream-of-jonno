"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * 스크롤해서 화면에 들어오면 아래에서 살짝 떠오르며 나타납니다 (한 번만).
 * - delay(ms): 같은 묶음 안에서 차례로 나타나게
 * - 스크립트가 꺼진 브라우저에선 숨기지 않음 (globals.css의 @media (scripting: enabled))
 */
export function InView({
  as: Tag = "div",
  delay = 0,
  className = "",
  style,
  children,
}: {
  as?: "div" | "p" | "section" | "h1" | "li";
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // 다시 그려도 React가 className을 바꾸지 않으므로 클래스를 직접 붙여도 유지됨
    const show = () => element.classList.add("is-in");
    if (typeof IntersectionObserver === "undefined") return show();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        show();
        observer.disconnect();
      },
      // 화면 아래 가장자리보다 조금 더 올라왔을 때 → 움직임이 보이는 자리에서 나타남
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref as never}
      className={`inview ${className}`}
      style={delay ? { ...style, transitionDelay: `${delay}ms` } : style}
    >
      {children}
    </Tag>
  );
}
