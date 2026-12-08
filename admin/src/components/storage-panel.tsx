"use client";

import { Gauge, HardDrive, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  cleanOrphanImages,
  estimateQuality,
  finishOptimize,
  getStorageReport,
  optimizeStudent,
  saveImageSettings,
  type QualityEstimate,
} from "@/app/actions";
import {
  formatBytes,
  KIND_LABELS,
  QUALITY_OPTIONS,
  SIZE_OPTIONS,
  type ImageKind,
  type ImageSettings,
} from "@/lib/image-options";
import type { ImageRef, StorageReport } from "@/lib/storage-report";
import { Modal } from "./modal";
import { useToast } from "./toast";

/** 사이드바 아래: 지금 이미지 총 용량 + 관리 열기 */
export function StoragePanel({ total, files }: { total: number; files: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="storage-panel" onClick={() => setOpen(true)}>
        <HardDrive size={15} />
        <span>
          <strong>이미지 {formatBytes(total)}</strong>
          <small>{files}개 · 용량·화질 관리</small>
        </span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} size="lg" label="이미지 용량과 화질">
        {open ? <StorageManager onClose={() => setOpen(false)} /> : null}
      </Modal>
    </>
  );
}

function StorageManager({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [report, setReport] = useState<StorageReport | null>(null);

  const load = useCallback(async () => {
    const result = await getStorageReport();
    if (!result.ok) return toast(result.error, "error");
    setReport(result.report);
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="modal-form">
      <header className="modal-header">
        <div>
          <h2>이미지 용량 · 화질</h2>
          <p className="muted">사이트에 올라가는 이미지(client/public/students)의 용량을 보고, 화질을 비교해 다시 압축할 수 있어요.</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="닫기">
          <X size={18} />
        </button>
      </header>
      <div className="modal-body storage-body">
        {report ? (
          <>
            <Summary report={report} onCleaned={load} />
            <QualitySection report={report} onChanged={load} />
            <StudentTable report={report} />
          </>
        ) : (
          <div className="storage-loading">
            <span className="spinner" />
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────── 요약 ───────────── */

function Summary({ report, onCleaned }: { report: StorageReport; onCleaned: () => void }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const parts = [
    { key: "works", label: "작품 사진", bytes: report.works.bytes, count: `${report.works.count}장` },
    { key: "stickers", label: "스티커", bytes: report.stickers.bytes, count: `${report.stickers.count}개` },
    { key: "orphans", label: "안 쓰는 파일", bytes: report.orphans.bytes, count: `${report.orphans.count}개` },
  ];

  const clean = () =>
    startTransition(async () => {
      const result = await cleanOrphanImages();
      if (!result.ok) return toast(result.error, "error");
      toast(`안 쓰는 파일 ${result.count}개(${formatBytes(result.bytes)})를 지웠어요`);
      onCleaned();
    });

  return (
    <section className="storage-summary">
      <div className="storage-total">
        <span className="section-label">사이트에 배포되는 이미지</span>
        <strong>{formatBytes(report.total)}</strong>
        <span className="muted">파일 {report.files}개</span>
      </div>
      <div className="storage-bar" aria-hidden>
        {parts.map((part) =>
          part.bytes > 0 ? (
            <span key={part.key} className={`is-${part.key}`} style={{ flexGrow: part.bytes }} />
          ) : null,
        )}
      </div>
      <ul className="storage-legend">
        {parts.map((part) => (
          <li key={part.key} className={`is-${part.key}`}>
            <i />
            {part.label}
            <b>{formatBytes(part.bytes)}</b>
            <small>{part.count}</small>
          </li>
        ))}
      </ul>
      <div className="storage-notes">
        {report.orphans.count > 0 ? (
          <p>
            학생 데이터가 쓰지 않는 파일이 {report.orphans.count}개 있어요.{" "}
            <button type="button" className="button small" disabled={pending} onClick={clean}>
              {pending ? <span className="spinner small" /> : null} 정리하기
            </button>
          </p>
        ) : null}
        <p className="muted">
          원본 보관함(admin/.sources, 배포 안 됨) {formatBytes(report.sources.bytes)} · 원본 {report.sources.originals}개
          {report.sources.legacy > 0 ? ` · 원본 대신 보관한 예전 파일 ${report.sources.legacy}개` : ""}
        </p>
      </div>
    </section>
  );
}

/* ───────────── 화질 ───────────── */

function QualitySection({ report, onChanged }: { report: StorageReport; onChanged: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<ImageKind>("works");
  const saved = report.settings[kind];
  const [maxSize, setMaxSize] = useState(saved.maxSize);
  const [quality, setQuality] = useState(saved.quality);
  const [rows, setRows] = useState<QualityEstimate[] | null>(null);
  const [sampleCount, setSampleCount] = useState(0);
  const [estimating, startEstimate] = useTransition();
  const [saving, startSaving] = useTransition();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastRun, setLastRun] = useState<{ before: number; after: number; changed: number } | null>(null);
  const currentTotal = kind === "works" ? report.works.bytes : report.stickers.bytes;

  // 종류를 바꾸면 그 종류의 저장된 설정에서 시작
  useEffect(() => {
    setMaxSize(report.settings[kind].maxSize);
    setQuality(report.settings[kind].quality);
    setRows(null);
    setLastRun(null);
  }, [kind, report.settings]);

  const estimate = () =>
    startEstimate(async () => {
      const result = await estimateQuality(kind, maxSize);
      if (!result.ok) return toast(result.error, "error");
      setRows(result.rows);
      setSampleCount(result.sampleCount);
    });

  // 크기를 바꾸면 예상치가 달라지므로 지움
  useEffect(() => setRows(null), [maxSize]);

  const changed = maxSize !== saved.maxSize || quality !== saved.quality;
  const nextSettings: ImageSettings = { ...report.settings, [kind]: { maxSize, quality } };

  const saveOnly = () =>
    startSaving(async () => {
      const result = await saveImageSettings(nextSettings);
      if (!result.ok) return toast(result.error, "error");
      toast(`${KIND_LABELS[kind]}: 앞으로 올리는 이미지는 긴 변 ${maxSize}px · 화질 ${quality}로 저장돼요`);
      onChanged();
    });

  const applyAll = async () => {
    const targets = report.students.filter((student) => (kind === "works" ? student.workCount > 0 : true));
    const ok = window.confirm(
      `${KIND_LABELS[kind]} 전체(${kind === "works" ? report.works.count : report.stickers.count}개)를 ` +
        `긴 변 ${maxSize}px · 화질 ${quality}로 다시 만들어요.\n원본(또는 보관본)에서 새로 만들기 때문에 여러 번 해도 화질이 깎이지 않아요. 진행할까요?`,
    );
    if (!ok) return;
    const saveResult = await saveImageSettings(nextSettings);
    if (!saveResult.ok) return toast(saveResult.error, "error");
    setProgress({ done: 0, total: targets.length });
    setLastRun(null);
    let before = 0;
    let after = 0;
    let count = 0;
    for (const [i, student] of targets.entries()) {
      const result = await optimizeStudent(student.slug, [kind]);
      if (!result.ok) {
        toast(`${student.name}: ${result.error}`, "error");
      } else {
        before += result.before;
        after += result.after;
        count += result.changed;
      }
      setProgress({ done: i + 1, total: targets.length });
    }
    await finishOptimize();
    setProgress(null);
    setLastRun({ before, after, changed: count });
    toast(`${count}개를 다시 만들었어요: ${formatBytes(before)} → ${formatBytes(after)}`);
    onChanged();
  };

  const maxEstimate = rows ? Math.max(currentTotal, ...rows.map((row) => row.estimate)) : 1;

  return (
    <section className="storage-quality">
      <div className="section-head">
        <h3 className="section-label">
          <Gauge size={14} /> 화질 설정과 다시 압축
        </h3>
        <div className="segmented" role="radiogroup" aria-label="이미지 종류">
          {(["works", "stickers"] as const).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)}>
              {KIND_LABELS[value]}
            </button>
          ))}
        </div>
      </div>

      <p className="muted small-text">
        지금 설정: 긴 변 {saved.maxSize}px · 화질 {saved.quality} · 현재 {formatBytes(currentTotal)}
      </p>

      <div className="quality-controls">
        <div className="quality-field">
          <span>긴 변 최대 크기</span>
          <div className="segmented" role="radiogroup" aria-label="최대 크기">
            {SIZE_OPTIONS[kind].map((size) => (
              <button key={size} type="button" role="radio" aria-checked={maxSize === size} onClick={() => setMaxSize(size)}>
                {size}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="button small" onClick={estimate} disabled={estimating || progress !== null}>
          {estimating ? <span className="spinner small" /> : null} 화질별 예상 용량 확인
        </button>
      </div>

      <div className="quality-table" role="radiogroup" aria-label="화질">
        {QUALITY_OPTIONS.map((value) => {
          const row = rows?.find((item) => item.quality === value);
          const diff = row && currentTotal > 0 ? (row.estimate - currentTotal) / currentTotal : null;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={quality === value}
              className="quality-row"
              onClick={() => setQuality(value)}
            >
              <span className="quality-name">
                화질 {value}
                {value === saved.quality ? <small>현재</small> : null}
              </span>
              <span className="quality-bar">
                {row ? <i style={{ width: `${(row.estimate / maxEstimate) * 100}%` }} /> : null}
              </span>
              <span className="quality-size">{row ? formatBytes(row.estimate) : estimating ? "…" : "—"}</span>
              <span className={`quality-diff ${diff !== null && diff < 0 ? "is-down" : ""}`}>
                {diff === null ? "" : `${diff > 0 ? "+" : ""}${Math.round(diff * 100)}%`}
              </span>
            </button>
          );
        })}
      </div>
      {rows ? (
        <p className="tool-hint">
          {sampleCount}개 샘플을 실제로 인코딩해 본 비율로 추정했어요. 화질 75~85가 보통 눈으로는 차이가 거의 없으면서 가벼워요.
        </p>
      ) : (
        <p className="tool-hint">&ldquo;화질별 예상 용량 확인&rdquo;을 누르면 각 화질의 예상 총 용량이 나와요. 아래에서 실제 이미지로 비교해 보세요.</p>
      )}

      <CompareViewer images={report.images.filter((image) => image.kind === kind)} kind={kind} quality={quality} maxSize={maxSize} />

      <div className="quality-actions">
        {progress ? (
          <div className="optimize-progress">
            <span>
              다시 만드는 중… {progress.done}/{progress.total}명
            </span>
            <span className="progress-track">
              <i style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
            </span>
          </div>
        ) : lastRun ? (
          <p className="muted">
            {lastRun.changed}개 다시 만듦 · {formatBytes(lastRun.before)} → <b>{formatBytes(lastRun.after)}</b>
          </p>
        ) : (
          <span />
        )}
        <div className="footer-actions">
          <button type="button" className="button" disabled={!changed || saving || progress !== null} onClick={saveOnly}>
            새로 올릴 때만 적용
          </button>
          <button type="button" className="button primary" disabled={progress !== null} onClick={applyAll}>
            <Sparkles size={14} /> 이 설정으로 전체 다시 압축
          </button>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 비교 보기 ───────────── */

function CompareViewer({
  images,
  kind,
  quality,
  maxSize,
}: {
  images: ImageRef[];
  kind: ImageKind;
  quality: number;
  maxSize: number;
}) {
  const [index, setIndex] = useState(0);
  const [split, setSplit] = useState(0.5);
  const [zoom, setZoom] = useState(false);
  const [preview, setPreview] = useState<{ url: string; bytes: number; size: string; original: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const image = images[Math.min(index, images.length - 1)];
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => setIndex(0), [kind]);

  useEffect(() => {
    if (!image) return;
    let cancelled = false;
    let url = "";
    setLoading(true);
    const timer = setTimeout(async () => {
      const response = await fetch(
        `/api/image?mode=preview&slug=${image.slug}&target=${image.target}&quality=${quality}&maxSize=${maxSize}&v=${encodeURIComponent(image.src)}`,
      );
      if (!response.ok || cancelled) return;
      url = URL.createObjectURL(await response.blob());
      if (cancelled) return URL.revokeObjectURL(url);
      setPreview((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return {
          url,
          bytes: Number(response.headers.get("X-Image-Bytes")),
          size: response.headers.get("X-Image-Size") ?? "",
          original: response.headers.get("X-Source-Original") === "true",
        };
      });
      setLoading(false);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [image, quality, maxSize]);

  const label = useMemo(() => {
    if (!image) return "";
    if (image.kind === "stickers") return `${image.name} · 스티커`;
    const order = images.filter((item) => item.slug === image.slug).findIndex((item) => item.target === image.target);
    return `${image.name} · 작품 ${order + 1}`;
  }, [image, images]);

  if (!image) return null;

  const moveSplit = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && event.buttons === 0 && event.type !== "pointermove") return;
    const rect = frameRef.current!.getBoundingClientRect();
    setSplit(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
  };

  return (
    <div className="compare">
      <div className="compare-head">
        <select value={index} onChange={(event) => setIndex(Number(event.target.value))} aria-label="비교할 이미지">
          {images.map((item, i) => (
            <option key={`${item.slug}-${item.target}`} value={i}>
              {item.kind === "stickers" ? `${item.name} · 스티커` : `${item.name} · ${item.target}`} ({formatBytes(item.bytes)})
            </option>
          ))}
        </select>
        <div className="segmented" role="radiogroup" aria-label="확대">
          <button type="button" role="radio" aria-checked={!zoom} onClick={() => setZoom(false)}>
            맞춤
          </button>
          <button type="button" role="radio" aria-checked={zoom} onClick={() => setZoom(true)}>
            100%
          </button>
        </div>
      </div>

      <div className={`compare-frame ${kind === "stickers" ? "checker" : ""} ${zoom ? "is-zoom" : ""}`}>
        <div
          ref={frameRef}
          className="compare-canvas"
          style={zoom && preview ? { width: Number(preview.size.split("x")[0]) || undefined } : undefined}
          onPointerMove={moveSplit}
          onPointerDown={moveSplit}
        >
          {/* 왼쪽: 지금 사이트 파일 / 오른쪽: 고른 화질로 새로 만든 결과 */}
          <img src={image.src} alt="" className="compare-image" draggable={false} />
          {preview ? (
            <img
              src={preview.url}
              alt=""
              className="compare-image is-after"
              draggable={false}
              style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}
            />
          ) : null}
          <span className="compare-divider" style={{ left: `${split * 100}%` }} />
        </div>
      </div>
      <div className="compare-labels">
        <span>
          ◀ 지금 <b>{formatBytes(image.bytes)}</b> · {image.width}×{image.height}
        </span>
        <span className="muted">{label} · 마우스로 좌우 비교</span>
        <span>
          화질 {quality} · {maxSize}px <b>{preview ? formatBytes(preview.bytes) : "…"}</b>
          {preview?.size ? ` · ${preview.size.replace("x", "×")}` : ""} ▶{loading ? " …" : ""}
        </span>
      </div>
      {preview && !preview.original ? (
        <p className="tool-hint">이 이미지는 원본이 없어 지금 파일을 기준으로 만들었어요. 지금보다 높은 화질은 용량만 늘어서, 실제로는 지금 파일을 그대로 둬요.</p>
      ) : null}
    </div>
  );
}

/* ───────────── 학생별 ───────────── */

function StudentTable({ report }: { report: StorageReport }) {
  const [all, setAll] = useState(false);
  const list = all ? report.students : report.students.slice(0, 8);
  const top = report.students[0]?.total ?? 1;
  return (
    <section className="storage-students">
      <h3 className="section-label">학생별 용량</h3>
      <div className="usage-table">
        <div className="usage-row is-head">
          <span>이름</span>
          <span>작품</span>
          <span />
          <span>작품 사진</span>
          <span>스티커</span>
          <span>합계</span>
        </div>
        {list.map((student) => (
          <div key={student.slug} className="usage-row">
            <span className="usage-name">{student.name}</span>
            <span>
              {student.workCount}점{student.editedCount ? <small> · 편집 {student.editedCount}</small> : null}
            </span>
            <span className="usage-bar">
              <i style={{ width: `${(student.total / top) * 100}%` }} />
            </span>
            <span>{formatBytes(student.worksBytes)}</span>
            <span>{formatBytes(student.stickerBytes)}</span>
            <b>{formatBytes(student.total)}</b>
          </div>
        ))}
      </div>
      {report.students.length > 8 ? (
        <button type="button" className="ghost-button small" onClick={() => setAll(!all)}>
          {all ? "접기" : `${report.students.length}명 모두 보기`}
        </button>
      ) : null}
    </section>
  );
}
