"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import dreamJongno from "../../public/logo/dream-jongno.png";
import { LoadingText } from "./LoadingText";

/**
 * 로딩 표시: 동그란 "꿈의 스튜디오 종로" 로고가 공처럼 왼쪽에서 떨어져
 * 세 번 통통 튀며(점점 낮게) 오른쪽으로 굴러갑니다. 바닥 그림자는 공이 높을수록 작고 옅어짐.
 *
 * - size: 공 지름(px). 이동 거리와 튀는 높이는 이 크기에 비례
 * - label: 있으면 공 아래에 작게 타이핑되는 문구
 */
export function BounceLoader({
  size = 36,
  label,
  className = "",
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  const text = label ?? "작품을 불러오고 있어요";
  return (
    <span className={`bounce-loader ${className}`} role="status" aria-label={text} style={{ "--ball": `${size}px` } as CSSProperties}>
      <span className="bounce-loader-track" aria-hidden>
        {/* 가로 이동 → 세로 튐 → 착지할 때 찌그러짐 → 굴러가는 회전 (각각 다른 요소에 줘야 서로 안 섞임) */}
        <span className="bounce-loader-x">
          <span className="bounce-loader-shadow" />
          <span className="bounce-loader-y">
            <span className="bounce-loader-squash">
              <Image src={dreamJongno} alt="" sizes="64px" className="bounce-loader-ball" draggable={false} />
            </span>
          </span>
        </span>
      </span>
      {label ? <LoadingText text={label} className="bounce-loader-label" /> : null}
    </span>
  );
}
