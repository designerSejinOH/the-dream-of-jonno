"use client";

import { FlaskConical, Minus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { setDummies } from "@/app/actions";
import { useToast } from "./toast";

const STEP = 10;
const MAX = 300;

/** client 메인 느낌을 미리 보기 위한 가짜 학생 생성/끄기 */
export function DummyPanel({ count }: { count: number }) {
  const toast = useToast();
  const [target, setTarget] = useState(count > 0 ? count : 60);
  const [pending, startTransition] = useTransition();
  const enabled = count > 0;

  const apply = (next: number) =>
    startTransition(async () => {
      const result = await setDummies(next);
      if (!result.ok) return toast(result.error, "error");
      toast(next === 0 ? "더미 데이터를 껐어요" : `더미 학생 ${result.count}명을 만들었어요`);
    });

  return (
    <section className={`dummy-panel ${enabled ? "is-on" : ""}`}>
      <header>
        <FlaskConical size={15} />
        <strong>더미 데이터</strong>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="더미 데이터 켜기"
          className="switch"
          disabled={pending}
          onClick={() => apply(enabled ? 0 : target)}
        >
          <span />
        </button>
      </header>
      <p>
        {pending
          ? "만드는 중… 잠시만요"
          : enabled
            ? `가짜 학생 ${count}명이 사이트에 보여요`
            : "사이트 느낌을 미리 볼 가짜 학생"}
      </p>
      <div className="stepper">
        <button
          type="button"
          aria-label="줄이기"
          disabled={pending || target <= STEP}
          onClick={() => setTarget((n) => Math.max(STEP, n - STEP))}
        >
          <Minus size={13} />
        </button>
        <input
          type="number"
          min={1}
          max={MAX}
          value={target}
          onChange={(event) => setTarget(Math.max(1, Math.min(MAX, Number(event.target.value) || 1)))}
        />
        <button
          type="button"
          aria-label="늘리기"
          disabled={pending || target >= MAX}
          onClick={() => setTarget((n) => Math.min(MAX, n + STEP))}
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          className="button small"
          disabled={pending}
          onClick={() => apply(target)}
        >
          {pending ? <span className="spinner small" /> : enabled ? "다시 만들기" : "만들기"}
        </button>
      </div>
      <small>개발 서버에서만 보이고 배포에는 포함되지 않아요.</small>
    </section>
  );
}
