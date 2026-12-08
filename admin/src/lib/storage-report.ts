import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { Student } from "@client/types/student";
import { assets } from "./asset-storage";
import type { ImageKind, ImageSettings } from "./image-options";
import { readImageSettings } from "./image-settings";
import { SOURCES_DIR, STUDENTS_PUBLIC_DIR } from "./paths";
import { students as repository } from "./student-repository";

export type StudentUsage = {
  slug: string;
  name: string;
  workCount: number;
  editedCount: number;
  worksBytes: number;
  stickerBytes: number;
  total: number;
};

/** 화질 비교에 쓸 이미지 하나 */
export type ImageRef = {
  kind: ImageKind;
  slug: string;
  name: string;
  /** "sticker" 또는 작품 id */
  target: string;
  src: string;
  bytes: number;
  width: number;
  height: number;
};

export type StorageReport = {
  /** 배포되는 이미지 (client/public/students) */
  total: number;
  files: number;
  works: { bytes: number; count: number };
  stickers: { bytes: number; count: number };
  /** 학생 데이터가 가리키지 않는 파일 (지워도 되는 것) */
  orphans: { bytes: number; count: number };
  /** admin/.sources 원본 보관함 (배포 안 됨) */
  sources: { bytes: number; originals: number; legacy: number };
  students: StudentUsage[];
  settings: ImageSettings;
  images: ImageRef[];
};

async function walk(dir: string): Promise<{ file: string; bytes: number }[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      if (!entry.isFile() || entry.name === ".DS_Store") return [];
      return [{ file: full, bytes: (await stat(full)).size }];
    }),
  );
  return nested.flat();
}

const IMAGE_EXTENSIONS = new Set([".webp", ".png", ".jpg", ".jpeg", ".gif", ".avif"]);
const isImage = (file: string) => IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase());

const fileOf = (src: string) => {
  try {
    return assets.toFilePath(src);
  } catch {
    return null;
  }
};

export async function buildStorageReport(): Promise<StorageReport> {
  const [list, files, sourceFiles, settings] = await Promise.all([
    repository.list(),
    walk(STUDENTS_PUBLIC_DIR),
    walk(SOURCES_DIR),
    readImageSettings(),
  ]);
  const sizeOf = new Map(files.map(({ file, bytes }) => [file, bytes]));
  const referenced = new Set<string>();
  const images: ImageRef[] = [];
  const usage: StudentUsage[] = [];
  const works = { bytes: 0, count: 0 };
  const stickers = { bytes: 0, count: 0 };

  for (const student of list) {
    const stickerFile = fileOf(student.sticker.src);
    const stickerBytes = (stickerFile && sizeOf.get(stickerFile)) || 0;
    if (stickerFile) referenced.add(stickerFile);
    stickers.bytes += stickerBytes;
    stickers.count += 1;
    images.push({
      kind: "stickers",
      slug: student.slug,
      name: student.name,
      target: "sticker",
      src: student.sticker.src,
      bytes: stickerBytes,
      width: student.sticker.width,
      height: student.sticker.height,
    });

    let worksBytes = 0;
    for (const work of student.works) {
      const file = fileOf(work.src);
      const bytes = (file && sizeOf.get(file)) || 0;
      if (file) referenced.add(file);
      worksBytes += bytes;
      images.push({
        kind: "works",
        slug: student.slug,
        name: student.name,
        target: work.id,
        src: work.src,
        bytes,
        width: work.width,
        height: work.height,
      });
    }
    works.bytes += worksBytes;
    works.count += student.works.length;
    usage.push({
      slug: student.slug,
      name: student.name,
      workCount: student.works.length,
      editedCount: student.works.filter((work) => work.edit).length,
      worksBytes,
      stickerBytes,
      total: worksBytes + stickerBytes,
    });
  }

  const orphanFiles = files.filter(({ file }) => isImage(file) && !referenced.has(file));
  return {
    total: files.reduce((sum, { bytes }) => sum + bytes, 0),
    files: files.length,
    works,
    stickers,
    orphans: { bytes: orphanFiles.reduce((sum, { bytes }) => sum + bytes, 0), count: orphanFiles.length },
    sources: {
      bytes: sourceFiles.reduce((sum, { bytes }) => sum + bytes, 0),
      originals: sourceFiles.filter(({ file }) => !file.endsWith(".legacy")).length,
      legacy: sourceFiles.filter(({ file }) => file.endsWith(".legacy")).length,
    },
    students: usage.sort((a, b) => b.total - a.total),
    settings,
    images,
  };
}

/** 학생 데이터가 가리키지 않는 배포 이미지 파일을 지웁니다. */
export async function removeOrphans() {
  const [list, files] = await Promise.all([repository.list(), walk(STUDENTS_PUBLIC_DIR)]);
  const referenced = new Set(
    list.flatMap((student: Student) => [student.sticker.src, ...student.works.map((work) => work.src)]).map(fileOf),
  );
  const orphans = files.filter(({ file }) => isImage(file) && !referenced.has(file));
  await Promise.all(orphans.map(({ file }) => rm(file, { force: true })));
  return { count: orphans.length, bytes: orphans.reduce((sum, { bytes }) => sum + bytes, 0) };
}
