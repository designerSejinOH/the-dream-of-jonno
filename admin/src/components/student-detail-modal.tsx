"use client";

import {
  ArrowUpRight,
  Check,
  Crop,
  FileText,
  GripVertical,
  ImagePlus,
  Pencil,
  Shapes,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Artwork, Student, StudentClass } from "@client/types/student";
import {
  addWorks,
  deleteStudent,
  deleteWork,
  reorderWorks,
  replaceSticker,
  updateStudentInfo,
} from "@/app/actions";
import { CLASS_LABELS } from "@/lib/classes";
import { ClassBadge, ClassPicker } from "./class-picker";
import { Dropzone } from "./dropzone";
import { MaskEditor } from "./mask-editor";
import { WorkEditor } from "./work-editor";
import { WorkInfoEditor } from "./work-info-editor";
import { Modal } from "./modal";
import { StickerPicker } from "./sticker-picker";
import { useToast } from "./toast";

export type AdminStudent = Student;

import { slugProblem } from "@/lib/slug";
const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

export function StudentDetailModal({
  student,
  clientUrl,
  takenSlugs,
  onClose,
  onSlugChange,
}: {
  student: AdminStudent | null;
  clientUrl: string;
  takenSlugs: Set<string>;
  onClose: () => void;
  onSlugChange: (slug: string) => void;
}) {
  // 모양 편집 중 저장하지 않은 변경이 있으면 ESC·바깥 클릭으로 닫히지 않게 합니다.
  const [locked, setLocked] = useState(false);
  return (
    <Modal open={student !== null} onClose={onClose} busy={locked} size="lg" label="학생 정보">
      {student ? (
        <StudentDetail
          key={student.slug}
          student={student}
          clientUrl={clientUrl}
          takenSlugs={takenSlugs}
          onClose={onClose}
          onSlugChange={onSlugChange}
          onLockChange={setLocked}
        />
      ) : null}
    </Modal>
  );
}

function StudentDetail({
  student,
  clientUrl,
  takenSlugs,
  onClose,
  onSlugChange,
  onLockChange,
}: {
  student: AdminStudent;
  clientUrl: string;
  takenSlugs: Set<string>;
  onClose: () => void;
  onSlugChange: (slug: string) => void;
  onLockChange: (locked: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editingMask, setEditingMask] = useState(false);
  const [editingWorkId, setEditingWorkId] = useState<string | null>(null);
  // 작품명·이야기를 입력 중인 작품
  const [infoWorkId, setInfoWorkId] = useState<string | null>(null);

  if (editingMask) {
    return <MaskEditor student={student} onDone={() => setEditingMask(false)} onDirtyChange={onLockChange} />;
  }
  const infoIndex = student.works.findIndex((work) => work.id === infoWorkId);
  if (infoIndex >= 0) {
    return (
      <WorkInfoEditor
        student={student}
        index={infoIndex}
        onMove={setInfoWorkId}
        onDone={() => setInfoWorkId(null)}
        onDirtyChange={onLockChange}
      />
    );
  }
  const editingIndex = student.works.findIndex((work) => work.id === editingWorkId);
  if (editingIndex >= 0) {
    return (
      <WorkEditor
        student={student}
        work={student.works[editingIndex]!}
        index={editingIndex}
        onDone={() => setEditingWorkId(null)}
        onDirtyChange={onLockChange}
      />
    );
  }

  return (
    <div className="modal-form">
      <header className="modal-header detail-header">
        {editing ? (
          <InfoEditor
            student={student}
            takenSlugs={takenSlugs}
            onDone={(slug) => {
              setEditing(false);
              if (slug && slug !== student.slug) onSlugChange(slug);
            }}
          />
        ) : (
          <div className="detail-title">
            <h2>{student.name}</h2>
            <div className="detail-meta">
              <ClassBadge value={student.class} label={CLASS_LABELS[student.class]} />
              <span className="mono">/{student.slug}</span>
            </div>
          </div>
        )}
        <div className="header-actions">
          {!editing ? (
            <>
              <button type="button" className="button small" onClick={() => setEditing(true)}>
                <Pencil size={14} /> 정보 수정
              </button>
              <a
                className="button small"
                href={`${clientUrl}/${student.slug}`}
                target="_blank"
                rel="noreferrer"
              >
                사이트에서 보기 <ArrowUpRight size={14} />
              </a>
            </>
          ) : null}
          <button type="button" className="icon-button" onClick={onClose} aria-label="닫기">
            <X size={18} />
          </button>
        </div>
      </header>

      <div className="modal-body detail-layout">
        <aside className="detail-side">
          <StickerSection student={student} onEditMask={() => setEditingMask(true)} />
          <dl className="facts">
            <div>
              <dt>작품</dt>
              <dd>{student.works.length}점</dd>
            </div>
            <div>
              <dt>추가</dt>
              <dd>{dateFormat.format(new Date(student.createdAt))}</dd>
            </div>
            <div>
              <dt>수정</dt>
              <dd>{dateFormat.format(new Date(student.updatedAt))}</dd>
            </div>
          </dl>
          <DeleteStudent student={student} onDeleted={onClose} />
        </aside>
        <WorksSection student={student} onEdit={setEditingWorkId} onEditInfo={setInfoWorkId} />
      </div>
    </div>
  );
}

/* ───────────── 정보 수정 ───────────── */

function InfoEditor({
  student,
  takenSlugs,
  onDone,
}: {
  student: AdminStudent;
  takenSlugs: Set<string>;
  onDone: (slug?: string) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(student.name);
  const [slug, setSlug] = useState(student.slug);
  const [studentClass, setStudentClass] = useState<StudentClass>(student.class);
  const [pending, startTransition] = useTransition();

  const slugError =
    slugProblem(slug) ?? (slug !== student.slug && takenSlugs.has(slug) ? "이미 사용 중인 주소예요" : null);

  const save = () =>
    startTransition(async () => {
      const result = await updateStudentInfo(student.slug, { name, slug, class: studentClass });
      if (!result.ok) return toast(result.error, "error");
      toast("저장했어요");
      onDone(result.slug);
    });

  return (
    <form
      className="info-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (!slugError && name.trim()) save();
      }}
    >
      <div className="info-editor-row">
        <label className="field">
          <span className="field-label">이름</span>
          <input autoFocus value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">주소</span>
          <div className={`slug-input ${slugError ? "has-error" : ""}`}>
            <span>/</span>
            <input
              value={slug}
              spellCheck={false}
              onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"))}
            />
          </div>
          {slugError ? <span className="field-error">{slugError}</span> : null}
        </label>
      </div>
      <div className="info-editor-row">
        <ClassPicker value={studentClass} onChange={setStudentClass} />
        <div className="footer-actions">
          <button type="button" className="button small" onClick={() => onDone()} disabled={pending}>
            취소
          </button>
          <button
            type="submit"
            className="button small primary"
            disabled={pending || !!slugError || !name.trim()}
          >
            {pending ? <span className="spinner small light" /> : <Check size={14} />} 저장
          </button>
        </div>
      </div>
    </form>
  );
}

/* ───────────── 스티커 ───────────── */

function StickerSection({ student, onEditMask }: { student: AdminStudent; onEditMask: () => void }) {
  const toast = useToast();
  const [replacing, setReplacing] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      if (!file) return;
      const formData = new FormData();
      formData.set("sticker", file);
      const result = await replaceSticker(student.slug, formData);
      if (!result.ok) return toast(result.error, "error");
      toast("스티커를 바꿨어요");
      setReplacing(false);
    });

  if (replacing) {
    return (
      <div className="sticker-replace">
        <StickerPicker onChange={setFile} onBusyChange={setBusy} />
        <div className="footer-actions">
          <button type="button" className="button small" onClick={() => setReplacing(false)} disabled={pending}>
            취소
          </button>
          <button
            type="button"
            className="button small primary"
            onClick={save}
            disabled={!file || busy || pending}
          >
            {pending ? <span className="spinner small light" /> : null} 이 스티커로 교체
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sticker-card">
      <div className="sticker-stage checker">
        <img src={student.sticker.src} alt={`${student.name} 스티커`} />
      </div>
      <div className="sticker-card-actions">
        <button type="button" className="ghost-button small" onClick={() => setReplacing(true)}>
          <RefreshCw size={14} /> 스티커 교체
        </button>
        <button type="button" className="ghost-button small" onClick={onEditMask}>
          <Shapes size={14} /> 모양 조정
        </button>
      </div>
    </div>
  );
}

/* ───────────── 작품 ───────────── */

function WorksSection({
  student,
  onEdit,
  onEditInfo,
}: {
  student: AdminStudent;
  onEdit: (workId: string) => void;
  onEditInfo: (workId: string) => void;
}) {
  const toast = useToast();
  const [order, setOrder] = useState<Artwork[]>(student.works);
  const [dragId, setDragId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [fileOver, setFileOver] = useState(false);
  const [, startTransition] = useTransition();
  const orderBeforeDrag = useRef<string[]>([]);

  // 서버 데이터가 바뀌면(추가·삭제·정렬 저장 후) 다시 맞춥니다.
  useEffect(() => {
    if (!dragId) setOrder(student.works);
  }, [student.works, dragId]);

  const upload = (files: File[]) => {
    if (files.length === 0) return;
    setUploading((n) => n + files.length);
    startTransition(async () => {
      const formData = new FormData();
      for (const file of files) formData.append("works", file);
      const result = await addWorks(student.slug, formData);
      setUploading((n) => n - files.length);
      if (!result.ok) return toast(result.error, "error");
      toast(`작품 ${result.count}점을 추가했어요`);
    });
  };

  const moveOver = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setOrder((list) => {
      const from = list.findIndex((work) => work.id === dragId);
      const to = list.findIndex((work) => work.id === targetId);
      if (from < 0 || to < 0) return list;
      const next = [...list];
      next.splice(to, 0, next.splice(from, 1)[0]!);
      return next;
    });
  };

  const endDrag = () => {
    const ids = order.map((work) => work.id);
    setDragId(null);
    if (ids.join() === orderBeforeDrag.current.join()) return;
    startTransition(async () => {
      const result = await reorderWorks(student.slug, ids);
      if (!result.ok) {
        toast(result.error, "error");
        setOrder(student.works);
      }
    });
  };

  return (
    <section
      className={`works-section ${fileOver ? "is-file-over" : ""}`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setFileOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setFileOver(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setFileOver(false);
        upload([...event.dataTransfer.files].filter((file) => file.type.startsWith("image/")));
      }}
    >
      <div className="section-head">
        <h3 className="section-label">
          작품 <span className="count">{order.length}</span>
        </h3>
        <span className="muted small-text">
          끌어서 순서 바꾸기 · 더블클릭으로 사진 편집 · 아래 글자를 눌러 작품명·이야기 입력 · 이미지를 끌어다 놓아 추가
        </span>
      </div>

      <div className="works-grid">
        {order.map((work, index) => (
          <WorkTile
            key={work.id}
            work={work}
            index={index}
            slug={student.slug}
            dragging={dragId === work.id}
            onDragStart={() => {
              orderBeforeDrag.current = order.map((item) => item.id);
              setDragId(work.id);
            }}
            onDragEnter={() => moveOver(work.id)}
            onDragEnd={endDrag}
            onEdit={() => onEdit(work.id)}
            onEditInfo={() => onEditInfo(work.id)}
          />
        ))}
        {Array.from({ length: uploading }, (_, i) => (
          <div key={`uploading-${i}`} className="work-tile is-uploading">
            <span className="spinner" />
          </div>
        ))}
        <Dropzone multiple className="work-tile work-add" onFiles={upload}>
          <ImagePlus size={20} strokeWidth={1.6} />
          <span>작품 추가</span>
        </Dropzone>
      </div>
    </section>
  );
}

function WorkTile({
  work,
  index,
  slug,
  dragging,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onEdit,
  onEditInfo,
}: {
  work: Artwork;
  index: number;
  slug: string;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onEdit: () => void;
  onEditInfo: () => void;
}) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 2500);
    return () => clearTimeout(timer);
  }, [confirming]);

  const remove = () => {
    if (!confirming) return setConfirming(true);
    startTransition(async () => {
      const result = await deleteWork(slug, work.id);
      if (!result.ok) toast(result.error, "error");
    });
  };

  return (
    <div
      className={`work-tile is-work ${dragging ? "is-dragging" : ""} ${pending ? "is-pending" : ""}`}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", work.id);
        onDragStart();
      }}
      onDragEnter={onDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragEnd={onDragEnd}
      onDoubleClick={onEdit}
    >
      <img src={work.src} alt={`작품 ${index + 1}`} loading="lazy" draggable={false} />
      <span className="work-index">{index + 1}</span>
      {work.edit ? <span className="work-edited">편집됨</span> : null}
      <button type="button" className="work-edit" onClick={onEdit} aria-label="작품 편집" title="편집 (자르기·회전·밝기)">
        <Crop size={13} />
      </button>
      <span className="work-grip" aria-hidden>
        <GripVertical size={14} />
      </span>
      <button
        type="button"
        className={`work-delete ${confirming ? "is-confirming" : ""}`}
        onClick={remove}
        aria-label="작품 삭제"
      >
        <Trash2 size={13} />
        {confirming ? "삭제" : null}
      </button>
      {/* 작품명·이야기: 누르면 입력 화면 */}
      <button
        type="button"
        className={`work-info ${work.title || work.story ? "" : "is-empty"}`}
        onClick={onEditInfo}
        onDoubleClick={(event) => event.stopPropagation()}
        title="작품명·이야기 입력"
      >
        <span className="work-info-title">{work.title || (work.story ? "작품명 없음" : "+ 작품명·이야기")}</span>
        {work.story ? (
          <span className="work-info-story">
            <FileText size={11} /> 이야기
          </span>
        ) : null}
      </button>
    </div>
  );
}

/* ───────────── 학생 삭제 ───────────── */

function DeleteStudent({ student, onDeleted }: { student: AdminStudent; onDeleted: () => void }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button type="button" className="danger-link" onClick={() => setConfirming(true)}>
        <Trash2 size={14} /> 학생 삭제
      </button>
    );
  }

  return (
    <div className="delete-confirm">
      <p>
        <strong>{student.name}</strong> 학생을 삭제할까요?
        <br />
        작품 {student.works.length}점도 함께 삭제되고 되돌릴 수 없어요.
      </p>
      <div className="footer-actions">
        <button type="button" className="button small" onClick={() => setConfirming(false)} disabled={pending}>
          취소
        </button>
        <button
          type="button"
          className="button small danger"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await deleteStudent(student.slug);
              if (!result.ok) return toast(result.error, "error");
              toast(`${student.name} 학생을 삭제했어요`);
              onDeleted();
            })
          }
        >
          {pending ? <span className="spinner small light" /> : null} 삭제
        </button>
      </div>
    </div>
  );
}
