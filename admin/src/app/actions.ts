"use server";

import { revalidatePath } from "next/cache";
import { stat } from "node:fs/promises";
import type { AlphaMask, Student, StudentClass, WorkEdit } from "@client/types/student";
import { assets } from "@/lib/asset-storage";
import {
  processSticker,
  STICKER_MODES,
  type StickerMode,
} from "@/lib/background-removal";
import { isStudentClass } from "@/lib/classes";
import { clearDummies, generateDummies } from "@/lib/dummy";
import type { Result } from "@/lib/result";
import { students } from "@/lib/student-repository";
import {
  isIdentityEdit,
  QUALITY_OPTIONS,
  resolveEdit,
  resolveImageSettings,
  type ImageKind,
  type ImageSettings,
} from "@/lib/image-options";
import { readImageSettings, writeImageSettings } from "@/lib/image-settings";
import { encodeAt, prepareForEncode } from "@/lib/image-utils";
import { buildStorageReport, removeOrphans, type StorageReport } from "@/lib/storage-report";

import { slugProblem } from "@/lib/slug";
import { cleanWorkInfo, withWorkInfo, WORK_STORY_MAX, WORK_TITLE_MAX, type WorkInfo } from "@/lib/work-info";

export type StudentInfo = { name: string; slug: string; class: StudentClass };

function validateInfo(input: StudentInfo): StudentInfo {
  const name = String(input.name ?? "").trim();
  const slug = String(input.slug ?? "").trim();
  if (!name) throw new Error("이름을 입력해주세요.");
  const problem = slugProblem(slug);
  if (problem) throw new Error(`주소(slug): ${problem}. 예: kim-minji`);
  if (!isStudentClass(input.class)) throw new Error("반을 선택해주세요.");
  return { name, slug, class: input.class };
}

function readFiles(formData: FormData, key: string) {
  // 파일을 고르지 않으면 브라우저가 이름 없는 빈 파일을 보냅니다.
  return formData
    .getAll(key)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

const toBuffer = async (file: File) => Buffer.from(await file.arrayBuffer());

async function findOrThrow(slug: string) {
  const student = await students.find(slug);
  if (!student) throw new Error(`학생을 찾을 수 없어요: ${slug}`);
  return student;
}

function fail(error: unknown): { ok: false; error: string } {
  console.error(error);
  return {
    ok: false,
    error: error instanceof Error ? error.message : "작업을 완료하지 못했어요.",
  };
}

function refresh() {
  revalidatePath("/", "layout");
}

async function saveWorks(slug: string, files: File[]) {
  const works = [];
  // sharp 메모리 사용량을 줄이기 위해 한 장씩 처리합니다.
  for (const file of files) works.push(await assets.saveWork(slug, await toBuffer(file)));
  return works;
}

/* ───────────── 스티커 배경 처리 미리보기 ───────────── */

export async function previewSticker(
  formData: FormData,
): Promise<Result<{ dataUrl: string; width: number; height: number }>> {
  try {
    const [file] = readFiles(formData, "file");
    const mode = formData.get("mode") as StickerMode;
    if (!file) throw new Error("이미지를 선택해주세요.");
    if (!STICKER_MODES.includes(mode)) throw new Error("처리 방식을 선택해주세요.");

    const { png, width, height } = await processSticker(await toBuffer(file), mode);
    return {
      ok: true,
      dataUrl: `data:image/png;base64,${png.toString("base64")}`,
      width,
      height,
    };
  } catch (error) {
    return fail(error);
  }
}

/* ───────────── 학생 ───────────── */

/** formData: name, slug, class, sticker(배경 처리가 끝난 PNG), works[] */
export async function createStudent(formData: FormData): Promise<Result<{ slug: string }>> {
  try {
    const info = validateInfo({
      name: formData.get("name") as string,
      slug: formData.get("slug") as string,
      class: formData.get("class") as StudentClass,
    });
    if (await students.find(info.slug)) {
      throw new Error(`이미 사용 중인 slug예요: ${info.slug}`);
    }
    const [stickerFile] = readFiles(formData, "sticker");
    if (!stickerFile) throw new Error("스티커 이미지를 넣어주세요.");

    try {
      const sticker = await assets.saveSticker(info.slug, await toBuffer(stickerFile));
      const works = await saveWorks(info.slug, readFiles(formData, "works"));
      const now = new Date().toISOString();
      await students.insert({ ...info, sticker, works, createdAt: now, updatedAt: now });
    } catch (error) {
      await assets.removeStudent(info.slug); // 중간에 실패하면 올린 이미지를 정리
      throw error;
    }
    refresh();
    return { ok: true, slug: info.slug };
  } catch (error) {
    return fail(error);
  }
}

export async function updateStudentInfo(
  slug: string,
  input: StudentInfo,
): Promise<Result<{ slug: string }>> {
  try {
    const current = await findOrThrow(slug);
    const info = validateInfo(input);
    let next: Student = {
      ...current,
      name: info.name,
      class: info.class,
      updatedAt: new Date().toISOString(),
    };

    if (info.slug !== slug) {
      if (await students.find(info.slug)) {
        throw new Error(`이미 사용 중인 slug예요: ${info.slug}`);
      }
      next = await assets.renameStudent(next, info.slug);
      try {
        await students.update(slug, next);
      } catch (error) {
        await assets.renameStudent(next, slug); // 데이터 저장 실패 시 이미지 폴더 되돌리기
        throw error;
      }
    } else {
      await students.update(slug, next);
    }
    refresh();
    return { ok: true, slug: info.slug };
  } catch (error) {
    return fail(error);
  }
}

export async function setStudentClass(
  slug: string,
  studentClass: StudentClass,
): Promise<Result> {
  try {
    if (!isStudentClass(studentClass)) throw new Error("알 수 없는 반이에요.");
    const current = await findOrThrow(slug);
    await students.update(slug, {
      ...current,
      class: studentClass,
      updatedAt: new Date().toISOString(),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function replaceSticker(slug: string, formData: FormData): Promise<Result> {
  try {
    const current = await findOrThrow(slug);
    const [file] = readFiles(formData, "sticker");
    if (!file) throw new Error("스티커 이미지를 넣어주세요.");

    const sticker = await assets.saveSticker(slug, await toBuffer(file));
    await students.update(slug, { ...current, sticker, updatedAt: new Date().toISOString() });
    await assets.remove(current.sticker);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** admin 모양 편집기에서 손으로 고친 스티커 마스크를 저장합니다. 크기(칸 수)는 그대로여야 합니다. */
export async function updateStickerMask(slug: string, mask: AlphaMask): Promise<Result> {
  try {
    const current = await findOrThrow(slug);
    const { width, height } = current.sticker.mask;
    if (mask?.width !== width || mask?.height !== height) {
      throw new Error("마스크 크기가 스티커와 맞지 않아요. 새로고침 후 다시 시도해주세요.");
    }
    const bytes = Buffer.from(String(mask.data ?? ""), "base64");
    if (bytes.length !== Math.ceil((width * height) / 8)) throw new Error("마스크 데이터가 올바르지 않아요.");
    if (!bytes.some((byte) => byte !== 0)) throw new Error("모양이 비어 있어요. 한 칸 이상 칠해주세요.");

    await students.update(slug, {
      ...current,
      sticker: { ...current.sticker, mask: { width, height, data: bytes.toString("base64") } },
      updatedAt: new Date().toISOString(),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function addWorks(slug: string, formData: FormData): Promise<Result<{ count: number }>> {
  try {
    const current = await findOrThrow(slug);
    const files = readFiles(formData, "works");
    if (files.length === 0) throw new Error("작품 이미지를 선택해주세요.");

    const works = await saveWorks(slug, files);
    try {
      await students.update(slug, {
        ...current,
        works: [...current.works, ...works],
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      await Promise.all(works.map((work) => assets.removeWork(slug, work)));
      throw error;
    }
    refresh();
    return { ok: true, count: works.length };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderWorks(slug: string, ids: string[]): Promise<Result> {
  try {
    const current = await findOrThrow(slug);
    const byId = new Map(current.works.map((work) => [work.id, work]));
    const works = ids.map((id) => byId.get(id)).filter((work) => work !== undefined);
    if (works.length !== current.works.length) {
      throw new Error("작품 목록이 바뀌었어요. 새로고침 후 다시 시도해주세요.");
    }
    await students.update(slug, { ...current, works, updatedAt: new Date().toISOString() });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteWork(slug: string, workId: string): Promise<Result> {
  try {
    const current = await findOrThrow(slug);
    const work = current.works.find((item) => item.id === workId);
    if (work) {
      await students.update(slug, {
        ...current,
        works: current.works.filter((item) => item.id !== workId),
        updatedAt: new Date().toISOString(),
      });
      await assets.removeWork(slug, work);
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** 작품 사진 편집(자르기·회전·밝기 등). edit가 null이면 원본으로 되돌립니다. */
export async function editWork(slug: string, workId: string, input: WorkEdit | null): Promise<Result> {
  try {
    const current = await findOrThrow(slug);
    const work = current.works.find((item) => item.id === workId);
    if (!work) throw new Error("작품을 찾을 수 없어요. 새로고침 후 다시 시도해주세요.");
    const resolved = input ? resolveEdit(input) : null;
    const edit = resolved && !isIdentityEdit(resolved) ? resolved : undefined;
    // 사진만 새로 만들고 작품명·이야기는 그대로
    const next = withWorkInfo(await assets.editWork(slug, work, edit), work);
    await students.update(slug, {
      ...current,
      works: current.works.map((item) => (item.id === workId ? next : item)),
      updatedAt: new Date().toISOString(),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** 작품명·작품 이야기 저장. 둘 다 비우면 사이트에서 사진만 보입니다. */
export async function updateWorkInfo(slug: string, workId: string, input: WorkInfo): Promise<Result> {
  try {
    const current = await findOrThrow(slug);
    const work = current.works.find((item) => item.id === workId);
    if (!work) throw new Error("작품을 찾을 수 없어요. 새로고침 후 다시 시도해주세요.");
    const info = cleanWorkInfo(input);
    if (info.title.length > WORK_TITLE_MAX) throw new Error(`작품명은 ${WORK_TITLE_MAX}자까지 쓸 수 있어요.`);
    if (info.story.length > WORK_STORY_MAX) throw new Error(`작품 이야기는 ${WORK_STORY_MAX}자까지 쓸 수 있어요.`);
    await students.update(slug, {
      ...current,
      works: current.works.map((item) => (item.id === workId ? withWorkInfo(item, info) : item)),
      updatedAt: new Date().toISOString(),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteStudent(slug: string): Promise<Result> {
  try {
    await findOrThrow(slug);
    await students.remove(slug);
    await assets.removeStudent(slug);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/* ───────────── 더미 데이터 ───────────── */

export async function setDummies(count: number): Promise<Result<{ count: number }>> {
  try {
    const n = Math.max(0, Math.min(300, Math.round(Number(count) || 0)));
    if (n === 0) await clearDummies();
    else await generateDummies(n);
    refresh();
    return { ok: true, count: n };
  } catch (error) {
    return fail(error);
  }
}

/* ───────────── 이미지 용량·화질 ───────────── */

export async function getStorageReport(): Promise<Result<{ report: StorageReport }>> {
  try {
    return { ok: true, report: await buildStorageReport() };
  } catch (error) {
    return fail(error);
  }
}

export type QualityEstimate = {
  quality: number;
  /** 샘플 비율로 추정한 전체 용량 */
  estimate: number;
};

/**
 * 화질별 예상 용량. 고르게 뽑은 샘플을 원본에서 각 화질로 실제 인코딩해 보고,
 * "샘플의 지금 용량 대비 비율"을 전체에 곱해 추정합니다.
 */
export async function estimateQuality(
  kind: ImageKind,
  maxSize: number,
): Promise<Result<{ rows: QualityEstimate[]; sampleCount: number; currentTotal: number }>> {
  try {
    const report = await buildStorageReport();
    const pool = report.images.filter((image) => image.kind === kind && image.bytes > 0);
    const currentTotal = pool.reduce((sum, image) => sum + image.bytes, 0);
    if (pool.length === 0) return { ok: true, rows: [], sampleCount: 0, currentTotal };

    const SAMPLES = 10;
    const step = Math.max(1, pool.length / SAMPLES);
    const sample = Array.from({ length: Math.min(SAMPLES, pool.length) }, (_, i) => pool[Math.floor(i * step)]!);
    const all = await students.list();
    const sums = new Map<number, number>(QUALITY_OPTIONS.map((quality) => [quality, 0]));
    let sampleCurrent = 0;

    for (const image of sample) {
      const student = all.find((item) => item.slug === image.slug);
      if (!student) continue;
      const work = kind === "works" ? student.works.find((item) => item.id === image.target) : undefined;
      const source =
        kind === "stickers"
          ? await assets.readStickerSource(student.slug, student.sticker)
          : work
            ? await assets.readWorkSource(student.slug, work)
            : null;
      if (!source) continue;
      const prepared = await prepareForEncode(kind, source.data, maxSize, work?.edit);
      const sizes = await Promise.all(QUALITY_OPTIONS.map((quality) => encodeAt(kind, prepared, quality)));
      sizes.forEach((output, i) => {
        // 원본이 없는 이미지는 지금 파일보다 커질 수 없음(그대로 둠)
        const bytes = source.original || !!work?.edit ? output.data.length : Math.min(output.data.length, source.data.length);
        sums.set(QUALITY_OPTIONS[i]!, sums.get(QUALITY_OPTIONS[i]!)! + bytes);
      });
      sampleCurrent += image.bytes;
    }

    const ratio = (bytes: number) => (sampleCurrent > 0 ? bytes / sampleCurrent : 1);
    return {
      ok: true,
      sampleCount: sample.length,
      currentTotal,
      rows: QUALITY_OPTIONS.map((quality) => ({
        quality,
        estimate: Math.round(currentTotal * ratio(sums.get(quality)!)),
      })),
    };
  } catch (error) {
    return fail(error);
  }
}

/** 새로 올리는 이미지에 쓸 화질·크기 설정을 저장합니다. */
export async function saveImageSettings(input: ImageSettings): Promise<Result<{ settings: ImageSettings }>> {
  try {
    const settings = await writeImageSettings(resolveImageSettings(input));
    refresh();
    return { ok: true, settings };
  } catch (error) {
    return fail(error);
  }
}

const sizeOnDisk = async (src: string) => {
  try {
    return (await stat(assets.toFilePath(src))).size;
  } catch {
    return 0;
  }
};

/** 한 학생의 이미지를 지금 설정으로 다시 만듭니다. (화면에서 학생마다 불러 진행률을 보여 줌) */
export async function optimizeStudent(
  slug: string,
  kinds: ImageKind[],
): Promise<Result<{ before: number; after: number; changed: number }>> {
  try {
    const current = await findOrThrow(slug);
    const settings = await readImageSettings();
    let before = 0;
    let after = 0;
    let changed = 0;
    let next: Student = current;

    if (kinds.includes("stickers")) {
      const size = await sizeOnDisk(current.sticker.src);
      before += size;
      const sticker = await assets.reencodeSticker(slug, current.sticker, settings.stickers);
      if (sticker) {
        next = { ...next, sticker };
        changed++;
        after += await sizeOnDisk(sticker.src);
      } else after += size;
    }
    if (kinds.includes("works")) {
      const works = [];
      for (const work of current.works) {
        const size = await sizeOnDisk(work.src);
        before += size;
        const updated = await assets.reencodeWork(slug, work, settings.works);
        if (updated) {
          works.push(updated);
          changed++;
          after += await sizeOnDisk(updated.src);
        } else {
          works.push(work);
          after += size;
        }
      }
      next = { ...next, works };
    }
    if (changed > 0) await students.update(slug, { ...next, updatedAt: new Date().toISOString() });
    return { ok: true, before, after, changed };
  } catch (error) {
    return fail(error);
  }
}

/** 다시 압축을 모두 마친 뒤 화면을 새로 고칩니다. */
export async function finishOptimize(): Promise<Result> {
  refresh();
  return { ok: true };
}

export async function cleanOrphanImages(): Promise<Result<{ count: number; bytes: number }>> {
  try {
    const result = await removeOrphans();
    refresh();
    return { ok: true, ...result };
  } catch (error) {
    return fail(error);
  }
}
