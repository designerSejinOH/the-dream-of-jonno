"use client";

import { ImagePlus, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { StudentClass } from "@client/types/student";
import { createStudent } from "@/app/actions";
import { suggestSlug } from "@/lib/romanize";
import { ClassPicker } from "./class-picker";
import { Dropzone } from "./dropzone";
import { Modal } from "./modal";
import { StickerPicker } from "./sticker-picker";
import { useToast } from "./toast";

import { slugProblem } from "@/lib/slug";

type LocalWork = { id: string; file: File; url: string };

export function CreateStudentModal({
  open,
  onClose,
  onCreated,
  takenSlugs,
  defaultClass,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (slug: string) => void;
  takenSlugs: Set<string>;
  defaultClass: StudentClass | null;
}) {
  return (
    <Modal open={open} onClose={onClose} size="lg" label="새 학생 추가">
      {/* 모달을 열 때마다 새 폼으로 시작 */}
      <CreateStudentForm
        onClose={onClose}
        onCreated={onCreated}
        takenSlugs={takenSlugs}
        defaultClass={defaultClass}
      />
    </Modal>
  );
}

function CreateStudentForm({
  onClose,
  onCreated,
  takenSlugs,
  defaultClass,
}: {
  onClose: () => void;
  onCreated: (slug: string) => void;
  takenSlugs: Set<string>;
  defaultClass: StudentClass | null;
}) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [studentClass, setStudentClass] = useState<StudentClass | null>(defaultClass);
  const [sticker, setSticker] = useState<File | null>(null);
  const [stickerBusy, setStickerBusy] = useState(false);
  const [works, setWorks] = useState<LocalWork[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  // 미리보기용 object URL은 모달이 닫힐 때 한꺼번에 정리
  const objectUrls = useRef<string[]>([]);
  useEffect(() => () => objectUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const slugError = useMemo(() => {
    if (!slug) return null;
    const problem = slugProblem(slug);
    if (problem) return problem;
    if (takenSlugs.has(slug)) return "이미 사용 중인 주소예요";
    return null;
  }, [slug, takenSlugs]);

  const missing = [
    !name.trim() && "이름",
    (!slug || slugError) && "주소",
    !studentClass && "반",
    !sticker && "스티커",
  ].filter(Boolean) as string[];

  const canSave = missing.length === 0 && !stickerBusy && !saving;

  const submit = () => {
    if (!canSave || !sticker || !studentClass) return;
    setError(null);
    startSaving(async () => {
      const formData = new FormData();
      formData.set("name", name);
      formData.set("slug", slug);
      formData.set("class", studentClass);
      formData.set("sticker", sticker);
      for (const work of works) formData.append("works", work.file);
      const result = await createStudent(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast(`${name.trim()} 학생을 추가했어요`);
      onCreated(result.slug);
    });
  };

  return (
    <form
      className="modal-form"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <header className="modal-header">
        <div>
          <h2>새 학생</h2>
          <p className="muted">스티커와 작품을 올리면 사이트에 바로 반영돼요.</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="닫기" disabled={saving}>
          <X size={18} />
        </button>
      </header>

      <div className="modal-body create-layout">
        <section className="create-sticker">
          <h3 className="section-label">스티커</h3>
          <StickerPicker onChange={setSticker} onBusyChange={setStickerBusy} />
        </section>

        <section className="create-fields">
          <label className="field">
            <span className="field-label">이름</span>
            <input
              autoFocus
              value={name}
              placeholder="김민지"
              onChange={(event) => {
                setName(event.target.value);
                if (!slugEdited) setSlug(suggestSlug(event.target.value));
              }}
            />
          </label>

          <label className="field">
            <span className="field-label">
              주소 <small>사이트 URL에 쓰여요</small>
            </span>
            <div className={`slug-input ${slugError ? "has-error" : ""}`}>
              <span>/</span>
              <input
                value={slug}
                placeholder="kim-minji"
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => {
                  setSlugEdited(true);
                  setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"));
                }}
              />
            </div>
            {slugError ? <span className="field-error">{slugError}</span> : null}
          </label>

          <div className="field">
            <span className="field-label">반</span>
            <ClassPicker value={studentClass} onChange={setStudentClass} />
          </div>

          <div className="field">
            <span className="field-label">
              작품 <small>{works.length > 0 ? `${works.length}장` : "나중에 추가해도 돼요"}</small>
            </span>
            <div className="work-picker">
              {works.map((work) => (
                <div key={work.id} className="work-picker-item">
                  <img src={work.url} alt="" />
                  <button
                    type="button"
                    className="thumb-remove"
                    aria-label="빼기"
                    onClick={() => setWorks((list) => list.filter((item) => item.id !== work.id))}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              <Dropzone
                multiple
                className="work-picker-add"
                onFiles={(files) =>
                  setWorks((list) => [
                    ...list,
                    ...files.map((file) => {
                      const url = URL.createObjectURL(file);
                      objectUrls.current.push(url);
                      return { id: crypto.randomUUID(), file, url };
                    }),
                  ])
                }
              >
                {works.length === 0 ? <ImagePlus size={18} /> : <Plus size={18} />}
                <span>{works.length === 0 ? "작품 이미지 추가" : "추가"}</span>
              </Dropzone>
            </div>
          </div>
        </section>
      </div>

      <footer className="modal-footer">
        <span className={error ? "footer-error" : "muted"}>
          {error ??
            (stickerBusy
              ? "스티커를 처리하고 있어요…"
              : missing.length > 0
                ? `${missing.join(", ")}을(를) 입력해주세요`
                : "준비됐어요")}
        </span>
        <div className="footer-actions">
          <button type="button" className="button" onClick={onClose} disabled={saving}>
            취소
          </button>
          <button type="submit" className="button primary" disabled={!canSave}>
            {saving ? (
              <>
                <span className="spinner small light" /> 저장 중…
              </>
            ) : (
              "학생 추가"
            )}
          </button>
        </div>
      </footer>
    </form>
  );
}
