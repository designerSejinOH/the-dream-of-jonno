"use client";

import { ArrowLeft, ArrowRight, Check, ChevronLeft } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import type { Artwork } from "@client/types/student";
import { updateWorkInfo } from "@/app/actions";
import { cleanWorkInfo, WORK_STORY_MAX, WORK_TITLE_MAX } from "@/lib/work-info";
import type { AdminStudent } from "./student-detail-modal";
import { useToast } from "./toast";

/*
 * 작품 정보 입력: 사진을 보면서 작품명·작품 이야기를 적고, "저장하고 다음"으로 다음 작품으로 넘어가며 빠르게 입력.
 * 사이트에서는 사진 바로 아래 작품명, 그 밑에 이야기 두 줄(넘치면 …), 누르면 전체 글이 모달로 열립니다.
 */
export function WorkInfoEditor({
  student,
  index,
  onMove,
  onDone,
  onDirtyChange,
}: {
  student: AdminStudent;
  index: number;
  onMove: (workId: string) => void;
  onDone: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const work = student.works[index]!;
  return (
    <InfoForm
      key={work.id}
      student={student}
      work={work}
      index={index}
      onMove={onMove}
      onDone={onDone}
      onDirtyChange={onDirtyChange}
    />
  );
}

function InfoForm({
  student,
  work,
  index,
  onMove,
  onDone,
  onDirtyChange,
}: {
  student: AdminStudent;
  work: Artwork;
  index: number;
  onMove: (workId: string) => void;
  onDone: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(work.title ?? "");
  const [story, setStory] = useState(work.story ?? "");
  const [pending, startTransition] = useTransition();

  const total = student.works.length;
  const prev = index > 0 ? student.works[index - 1] : undefined;
  const next = index < total - 1 ? student.works[index + 1] : undefined;
  const cleaned = cleanWorkInfo({ title, story });
  const dirty = cleaned.title !== (work.title ?? "") || cleaned.story !== (work.story ?? "");
  const tooLong = title.length > WORK_TITLE_MAX || story.length > WORK_STORY_MAX;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  /** 저장 후 then: 다음 작품으로 / 목록으로 */
  const save = (then: "next" | "done" | "stay") =>
    startTransition(async () => {
      if (dirty) {
        const result = await updateWorkInfo(student.slug, work.id, { title, story });
        if (!result.ok) return toast(result.error, "error");
        toast(`작품 ${index + 1} 정보를 저장했어요`);
        onDirtyChange(false);
      }
      if (then === "next" && next) onMove(next.id);
      else if (then === "done" || (then === "next" && !next)) onDone();
    });

  const go = (target: Artwork | undefined) => {
    if (!target) return;
    if (dirty && !window.confirm("저장하지 않은 내용이 있어요. 저장하지 않고 이동할까요?")) return;
    onMove(target.id);
  };

  return (
    <div className="modal-form">
      <header className="modal-header">
        <div className="mask-title">
          <button type="button" className="icon-button" onClick={onDone} aria-label="돌아가기" disabled={pending || dirty}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2>
              작품 정보 <span className="muted info-count">{index + 1} / {total}</span>
            </h2>
            <p className="muted">{student.name} · 사이트에서 사진 아래에 작품명과 이야기 두 줄이 보이고, 누르면 이야기 전체가 열려요.</p>
          </div>
        </div>
      </header>

      <form
        className="modal-body work-info-layout"
        onSubmit={(event) => {
          event.preventDefault();
          if (!tooLong) save("next");
        }}
      >
        <div className="work-info-photo checker">
          <img src={work.src} alt={`작품 ${index + 1}`} />
          <div className="work-info-nav">
            <button type="button" className="button small" onClick={() => go(prev)} disabled={!prev || pending}>
              <ChevronLeft size={14} /> 이전 작품
            </button>
            <button type="button" className="button small" onClick={() => go(next)} disabled={!next || pending}>
              다음 작품 <ArrowRight size={14} />
            </button>
          </div>
        </div>

        <div className="work-info-fields">
          <label className="field">
            <span className="field-label">
              작품명 <small>비우면 사진만 보여요</small>
              <span className={`char-count ${title.length > WORK_TITLE_MAX ? "is-over" : ""}`}>
                {title.length}/{WORK_TITLE_MAX}
              </span>
            </span>
            <input
              autoFocus
              value={title}
              placeholder="예: 숲속 버섯 마을"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">
              작품 이야기 <small>줄바꿈은 그대로 보여요</small>
              <span className={`char-count ${story.length > WORK_STORY_MAX ? "is-over" : ""}`}>
                {story.length}/{WORK_STORY_MAX}
              </span>
            </span>
            <textarea
              className="textarea"
              rows={10}
              value={story}
              placeholder="작품 속 인물과 장소, 그 안에서 일어나는 일을 짧게 적어주세요."
              onChange={(event) => setStory(event.target.value)}
              onKeyDown={(event) => {
                // ⌘/Ctrl + Enter: 저장하고 다음
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  if (!tooLong) save("next");
                }
              }}
            />
          </label>

          {/* 사이트에서 보이는 모습 미리보기 (사진 아래 글 칸) */}
          {cleaned.title || cleaned.story ? (
            <div className="work-info-preview" aria-label="사이트 미리보기">
              <span className="work-info-preview-label">사이트 미리보기</span>
              {cleaned.title ? <strong>{cleaned.title}</strong> : null}
              {cleaned.story ? <p>{cleaned.story}</p> : null}
            </div>
          ) : null}
        </div>
      </form>

      <footer className="modal-footer">
        <p className="tool-hint">Enter(작품명) · ⌘/Ctrl+Enter(이야기): 저장하고 다음 작품</p>
        <div className="footer-actions">
          <button type="button" className="button" onClick={onDone} disabled={pending}>
            {dirty ? "변경 취소" : "닫기"}
          </button>
          <button type="button" className="button" onClick={() => save("done")} disabled={!dirty || tooLong || pending}>
            <Check size={14} /> 저장
          </button>
          <button type="button" className="button primary" onClick={() => save("next")} disabled={tooLong || pending}>
            {pending ? <span className="spinner small light" /> : null}
            {next ? (dirty ? "저장하고 다음" : "다음 작품") : dirty ? "저장하고 마치기" : "마치기"}
            {next ? <ArrowRight size={14} /> : null}
          </button>
        </div>
      </footer>
    </div>
  );
}
