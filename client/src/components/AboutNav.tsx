"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/**
 * 사업 소개 목차. 누르면 그 섹션으로 부드럽게 이동하고, 스크롤하면 지금 읽는 섹션에 불이 들어옵니다.
 * - variant="bar": 휴대폰·태블릿. 헤더 바로 아래 붙는 글자 탭 (큰 섹션만)
 * - variant="side": 넓은 화면. 왼쪽에 붙는 세로 목차 (지금 장은 작은 섹션까지 펼침)
 * 섹션 위치 보정(헤더에 가리지 않게)은 globals.css의 .about-anchor
 */
export type AboutNavItem = { id: string; no: string; label: string; children?: { id: string; label: string }[] };

/** 화면 위에서 이만큼 내려온 선을 지난 섹션 중 마지막 것이 "지금 섹션" */
const readingLine = () => Math.min(window.innerHeight * 0.35, 240);

function useActiveIds(items: AboutNavItem[]) {
  const [active, setActive] = useState<{ chapter: string; child: string | null }>({
    chapter: items[0]?.id ?? "",
    child: null,
  });

  useEffect(() => {
    let frame = 0;
    const passed = (ids: string[]) => {
      const line = readingLine();
      let current: string | null = null;
      for (const id of ids) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= line) current = id;
      }
      return current;
    };
    const update = () => {
      frame = 0;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const chapter = atBottom ? items[items.length - 1] : items.find(({ id }) => id === passed(items.map((i) => i.id)));
      const current = chapter ?? items[0];
      if (!current) return;
      const child = current.children ? passed(current.children.map((c) => c.id)) : null;
      setActive((prev) =>
        prev.chapter === current.id && prev.child === child ? prev : { chapter: current.id, child },
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);

  return active;
}

function scrollToSection(event: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  history.replaceState(null, "", `#${id}`);
}

export function AboutNav({ items, variant }: { items: AboutNavItem[]; variant: "bar" | "side" }) {
  const active = useActiveIds(items);
  const barRef = useRef<HTMLOListElement>(null);

  // 가로 탭: 지금 섹션 탭이 화면 안에 보이도록 가로로만 스크롤
  useEffect(() => {
    if (variant !== "bar") return;
    const bar = barRef.current;
    const tab = bar?.querySelector<HTMLElement>(`[data-id="${active.chapter}"]`);
    if (!bar || !tab) return;
    const left = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
    bar.scrollTo({ left, behavior: "smooth" });
  }, [active.chapter, variant]);

  if (variant === "bar") {
    return (
      <nav aria-label="사업 소개 목차" className="about-tabs">
        <ol ref={barRef}>
          {items.map(({ id, no, label }) => (
            <li key={id} data-id={id}>
              <a
                href={`#${id}`}
                onClick={(event) => scrollToSection(event, id)}
                aria-current={active.chapter === id ? "true" : undefined}
                className="about-tab"
              >
                <span className="about-num">{no}</span>
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    );
  }

  // 넓은 화면: 지금 장(과 마우스를 올린 장)만 작은 섹션까지 부드럽게 펼침 (globals.css .about-side-sub)
  return (
    <nav aria-label="사업 소개 목차">
      <ol className="grid">
        {items.map(({ id, no, label, children }) => {
          const isActive = active.chapter === id;
          return (
            <li key={id} className="about-side-item" data-open={isActive && children ? "" : undefined}>
              <a
                href={`#${id}`}
                onClick={(event) => scrollToSection(event, id)}
                aria-current={isActive ? "true" : undefined}
                className="about-side-link"
              >
                <span className="about-num w-5 shrink-0">{no}</span>
                <span>{label}</span>
              </a>
              {children && (
                <div className="about-side-sub">
                  <ol>
                    {children.map((child) => (
                      <li key={child.id}>
                        <a
                          href={`#${child.id}`}
                          onClick={(event) => scrollToSection(event, child.id)}
                          aria-current={isActive && active.child === child.id ? "true" : undefined}
                          className="about-side-sublink"
                        >
                          {child.label}
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
