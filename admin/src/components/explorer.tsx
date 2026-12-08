"use client";

import {
  ArrowUpRight,
  ChevronRight,
  Folder,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { StudentClass } from "@client/types/student";
import { setStudentClass } from "@/app/actions";
import { CLASS_COLORS, CLASS_LABELS, CLASS_OPTIONS, isStudentClass } from "@/lib/classes";
import { ClassBadge } from "./class-picker";
import { CreateStudentModal } from "./create-student-modal";
import { DummyPanel } from "./dummy-panel";
import { StoragePanel } from "./storage-panel";
import { StudentDetailModal, type AdminStudent } from "./student-detail-modal";
import { useToast } from "./toast";

type View = "grid" | "list";
type Sort = "recent" | "name" | "works";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric" });

/** URL 쿼리만 바꿔서(서버 왕복 없이) 폴더·모달 상태를 기록합니다. 뒤로 가기도 동작합니다. */
function useQueryState() {
  const params = useSearchParams();
  const set = (patch: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    const url = query ? `?${query}` : window.location.pathname;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  };
  return [params, set] as const;
}

export function Explorer({
  students,
  dummyCount,
  clientUrl,
  storage,
}: {
  students: AdminStudent[];
  dummyCount: number;
  clientUrl: string;
  storage: { total: number; files: number };
}) {
  const toast = useToast();
  const [params, setQuery] = useQueryState();
  const folderParam = params.get("folder");
  const folder: StudentClass | null = isStudentClass(folderParam) ? folderParam : null;
  const openSlug = params.get("student");
  const creating = params.get("new") === "1";

  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("grid");
  const [sort, setSort] = useState<Sort>("recent");
  const [dragSlug, setDragSlug] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<StudentClass | null>(null);
  const [, startTransition] = useTransition();

  // 보기 방식은 브라우저에 기억
  useEffect(() => {
    const saved = localStorage.getItem("admin:view");
    if (saved === "grid" || saved === "list") setView(saved);
  }, []);
  const changeView = (next: View) => {
    setView(next);
    localStorage.setItem("admin:view", next);
  };

  // "/" 키로 검색창 포커스
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(target.tagName)) {
        event.preventDefault();
        document.getElementById("explorer-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = useMemo(() => {
    const result = Object.fromEntries(CLASS_OPTIONS.map(([key]) => [key, 0])) as Record<StudentClass, number>;
    for (const student of students) result[student.class]++;
    return result;
  }, [students]);

  const visible = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const list = students.filter(
      (student) =>
        (!folder || student.class === folder) &&
        (!keyword ||
          student.name.toLowerCase().includes(keyword) ||
          student.slug.includes(keyword)),
    );
    return list.sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name, "ko")
        : sort === "works"
          ? b.works.length - a.works.length
          : b.createdAt.localeCompare(a.createdAt),
    );
  }, [students, folder, search, sort]);

  const takenSlugs = useMemo(() => new Set(students.map((s) => s.slug)), [students]);
  const openStudent = students.find((student) => student.slug === openSlug) ?? null;

  const moveToClass = (slug: string, target: StudentClass) => {
    const student = students.find((s) => s.slug === slug);
    if (!student || student.class === target) return;
    startTransition(async () => {
      const result = await setStudentClass(slug, target);
      if (!result.ok) return toast(result.error, "error");
      toast(`${student.name} → ${CLASS_LABELS[target]} 반으로 옮겼어요`);
    });
  };

  const folderTitle = folder ? CLASS_LABELS[folder] : "전체 학생";

  return (
    <div className="explorer">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">꿈</span>
          <div>
            <strong>학생 아카이브</strong>
            <small>꿈의 스튜디오 종로</small>
          </div>
        </div>

        <nav className="folders">
          <button
            type="button"
            className={`folder ${!folder ? "is-active" : ""}`}
            onClick={() => setQuery({ folder: null })}
          >
            <Users size={16} />
            <span>전체 학생</span>
            <span className="folder-count">{students.length}</span>
          </button>

          <p className="nav-label">반</p>
          {CLASS_OPTIONS.map(([key, label]) => {
            const Icon = folder === key ? FolderOpen : Folder;
            return (
              <button
                key={key}
                type="button"
                className={`folder ${folder === key ? "is-active" : ""} ${dropTarget === key ? "is-drop-target" : ""}`}
                style={{ "--class-color": CLASS_COLORS[key] } as React.CSSProperties}
                onClick={() => setQuery({ folder: key })}
                onDragOver={(event) => {
                  if (!dragSlug) return;
                  event.preventDefault();
                  setDropTarget(key);
                }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDropTarget(null);
                  if (dragSlug) moveToClass(dragSlug, key);
                }}
              >
                <Icon size={16} className="folder-icon" fill="currentColor" fillOpacity={0.15} />
                <span>{label}</span>
                <span className="folder-count">{counts[key]}</span>
              </button>
            );
          })}
          {dragSlug ? <p className="drop-hint">폴더에 놓으면 반이 바뀌어요</p> : null}
        </nav>

        <div className="sidebar-bottom">
          <StoragePanel total={storage.total} files={storage.files} />
          <DummyPanel count={dummyCount} />
          <a className="site-link" href={clientUrl} target="_blank" rel="noreferrer">
            사이트 열기 <ArrowUpRight size={14} />
          </a>
        </div>
      </aside>

      <main className="main">
        <header className="toolbar">
          <div className="breadcrumb">
            <button type="button" onClick={() => setQuery({ folder: null })}>
              학생
            </button>
            {folder ? (
              <>
                <ChevronRight size={14} />
                <span>{folderTitle}</span>
              </>
            ) : null}
            <span className="toolbar-count">{visible.length}명</span>
          </div>

          <div className="toolbar-actions">
            <label className="search">
              <Search size={15} />
              <input
                id="explorer-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="이름이나 주소로 찾기"
              />
              {!search ? <kbd>/</kbd> : null}
            </label>
            <select
              className="select"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              aria-label="정렬"
            >
              <option value="recent">최근 추가순</option>
              <option value="name">이름순</option>
              <option value="works">작품 많은순</option>
            </select>
            <div className="segmented" role="radiogroup" aria-label="보기 방식">
              <button
                type="button"
                role="radio"
                aria-checked={view === "grid"}
                aria-label="아이콘 보기"
                onClick={() => changeView("grid")}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={view === "list"}
                aria-label="목록 보기"
                onClick={() => changeView("list")}
              >
                <List size={15} />
              </button>
            </div>
            <button type="button" className="button primary" onClick={() => setQuery({ new: "1" })}>
              <Plus size={16} /> 학생 추가
            </button>
          </div>
        </header>

        <div className="content">
          {students.length === 0 ? (
            <EmptyState
              title="아직 학생이 없어요"
              description="첫 학생의 스티커와 작품을 올려보세요."
              action={
                <button type="button" className="button primary" onClick={() => setQuery({ new: "1" })}>
                  <Plus size={16} /> 첫 학생 추가하기
                </button>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState
              title={search ? `‘${search}’ 검색 결과가 없어요` : `${folderTitle} 반에 학생이 없어요`}
              description={search ? "다른 이름이나 주소로 찾아보세요." : "다른 반의 학생을 왼쪽 폴더로 끌어다 놓으면 옮길 수 있어요."}
            />
          ) : view === "grid" ? (
            <ul className="icon-grid">
              {visible.map((student) => (
                <li key={student.slug}>
                  <button
                    type="button"
                    className={`icon-item ${dragSlug === student.slug ? "is-dragging" : ""}`}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", student.slug);
                      setDragSlug(student.slug);
                    }}
                    onDragEnd={() => {
                      setDragSlug(null);
                      setDropTarget(null);
                    }}
                    onClick={() => setQuery({ student: student.slug })}
                  >
                    <span className="icon-sticker">
                      <img src={student.sticker.src} alt="" draggable={false} loading="lazy" />
                    </span>
                    <span className="icon-name">{student.name}</span>
                    <span className="icon-meta">
                      <span className="class-dot" style={{ background: CLASS_COLORS[student.class] }} />
                      {CLASS_LABELS[student.class]} · {student.works.length}점
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="list-view" role="table">
              <div className="list-head" role="row">
                <span>이름</span>
                <span>반</span>
                <span>주소</span>
                <span className="num">작품</span>
                <span className="num">수정</span>
              </div>
              {visible.map((student) => (
                <button
                  key={student.slug}
                  type="button"
                  role="row"
                  className={`list-row ${dragSlug === student.slug ? "is-dragging" : ""}`}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", student.slug);
                    setDragSlug(student.slug);
                  }}
                  onDragEnd={() => {
                    setDragSlug(null);
                    setDropTarget(null);
                  }}
                  onClick={() => setQuery({ student: student.slug })}
                >
                  <span className="list-name">
                    <img src={student.sticker.src} alt="" draggable={false} loading="lazy" />
                    {student.name}
                  </span>
                  <span>
                    <ClassBadge value={student.class} label={CLASS_LABELS[student.class]} />
                  </span>
                  <span className="mono muted">/{student.slug}</span>
                  <span className="num">{student.works.length}</span>
                  <span className="num muted">{dateFormat.format(new Date(student.updatedAt))}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>

      <CreateStudentModal
        open={creating}
        onClose={() => setQuery({ new: null })}
        onCreated={(slug) => setQuery({ new: null, student: slug }, true)}
        takenSlugs={takenSlugs}
        defaultClass={folder}
      />
      <StudentDetailModal
        student={openStudent}
        clientUrl={clientUrl}
        takenSlugs={takenSlugs}
        onClose={() => setQuery({ student: null })}
        onSlugChange={(slug) => setQuery({ student: slug }, true)}
      />
    </div>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <FolderOpen size={30} strokeWidth={1.4} />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
      {action}
    </div>
  );
}
