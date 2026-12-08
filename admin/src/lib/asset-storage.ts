import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { Artwork, ImageAsset, StickerAsset, Student, WorkEdit } from "@client/types/student";
import type { EncodeSettings } from "./image-options";
import { readImageSettings } from "./image-settings";
import { computeMask, renderSticker, renderWork } from "./image-utils";
import { DUMMY_PUBLIC_DIR, SOURCES_DIR, STUDENTS_PUBLIC_DIR } from "./paths";

/**
 * 이미지 저장소. 지금은 client/public 아래에 저장하고,
 * 나중에 R2·S3 같은 외부 스토리지로 옮기면 이 인터페이스의 구현체만 교체합니다.
 *
 * 원본 보관: 올린 원본은 admin/.sources/<slug>/ 에 그대로 둡니다(git·배포 제외).
 * 배포용 파일은 언제나 "원본 → (편집) → 화질 설정"으로 새로 만들기 때문에
 * 편집이나 화질 변경을 여러 번 해도 화질이 깎이지 않습니다.
 * 원본 보관 기능 전에 올린 이미지는, 처음 바꿀 때 그 시점의 배포 파일을 원본 대신 보관합니다(.legacy).
 */
export interface AssetStorage {
  /** 투명 배경 이미지를 받아 여백을 자르고 마스크까지 계산해 저장합니다. */
  saveSticker(slug: string, image: Buffer): Promise<StickerAsset>;
  saveWork(slug: string, image: Buffer): Promise<Artwork>;
  /** 원본에 편집을 적용해 작품 파일을 새로 만듭니다. edit가 없으면 원본 그대로 되돌립니다. */
  editWork(slug: string, work: Artwork, edit: WorkEdit | undefined): Promise<Artwork>;
  /** 화질 설정으로 다시 만듭니다. 바뀐 게 없으면(이미 같은 파일) null */
  reencodeWork(slug: string, work: Artwork, settings: EncodeSettings): Promise<Artwork | null>;
  reencodeSticker(slug: string, sticker: StickerAsset, settings: EncodeSettings): Promise<StickerAsset | null>;
  /** 편집·미리보기의 기준이 되는 원본. original=false면 원본 대신 보관한 배포 파일 */
  readWorkSource(slug: string, work: Artwork): Promise<{ data: Buffer; original: boolean }>;
  readStickerSource(slug: string, sticker: StickerAsset): Promise<{ data: Buffer; original: boolean }>;
  /** 배포 파일만 지웁니다. */
  remove(asset: ImageAsset): Promise<void>;
  /** 작품의 배포 파일과 원본을 함께 지웁니다. */
  removeWork(slug: string, work: Artwork): Promise<void>;
  /** 이미지 위치를 새 slug로 옮기고, 경로가 바뀐 학생 데이터를 돌려줍니다. */
  renameStudent(student: Student, nextSlug: string): Promise<Student>;
  removeStudent(slug: string): Promise<void>;
  removeAll(): Promise<void>;
}

async function exists(target: string) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

const shortId = (length = 8) => randomUUID().replaceAll("-", "").slice(0, length);

type SourceKey = { kind: "work"; id: string } | { kind: "sticker" };

export class LocalAssetStorage implements AssetStorage {
  constructor(
    private readonly rootDir: string,
    private readonly publicPrefix: string,
    /** null이면 원본을 보관하지 않습니다(더미 데이터). */
    private readonly sourcesDir: string | null,
  ) {}

  /* ── 저장 ── */

  async saveSticker(slug: string, image: Buffer): Promise<StickerAsset> {
    const { stickers } = await readImageSettings();
    const output = await renderSticker(image, stickers);
    await this.writeSource(slug, { kind: "sticker" }, image);
    const { src } = await this.write(slug, `sticker-${shortId()}.webp`, output.data);
    return {
      src,
      width: output.info.width,
      height: output.info.height,
      mask: await computeMask(output.trimmed),
    };
  }

  async saveWork(slug: string, image: Buffer): Promise<Artwork> {
    const { works } = await readImageSettings();
    const output = await renderWork(image, works);
    const id = shortId();
    await this.writeSource(slug, { kind: "work", id }, image);
    const { src } = await this.write(slug, `works/${id}.webp`, output.data);
    return { id, src, width: output.info.width, height: output.info.height };
  }

  async editWork(slug: string, work: Artwork, edit: WorkEdit | undefined): Promise<Artwork> {
    const { works } = await readImageSettings();
    const source = await this.readWorkSource(slug, work);
    await this.keepSource(slug, { kind: "work", id: work.id }, work);
    if (!edit && !source.original) {
      // 원본 대신 보관한 배포 파일로 되돌릴 때는 다시 압축하지 않고 그대로 복원
      const { width = work.width, height = work.height } = await sharp(source.data).metadata();
      const { src } = await this.write(slug, `works/${work.id}-${shortId(6)}.webp`, source.data);
      await this.removeIfReplaced(work, src);
      return { id: work.id, src, width, height };
    }
    const output = await renderWork(source.data, works, edit);
    const { src } = await this.write(slug, `works/${work.id}-${shortId(6)}.webp`, output.data);
    await this.removeIfReplaced(work, src);
    const next: Artwork = { id: work.id, src, width: output.info.width, height: output.info.height };
    return edit ? { ...next, edit } : next;
  }

  async reencodeWork(slug: string, work: Artwork, settings: EncodeSettings): Promise<Artwork | null> {
    const source = await this.readWorkSource(slug, work);
    await this.keepSource(slug, { kind: "work", id: work.id }, work);
    const output = await renderWork(source.data, settings, work.edit);
    const data = await this.bestOf(source, output.data, !work.edit, work);
    if (data === null) return null;
    const { src } = await this.write(slug, `works/${work.id}-${shortId(6)}.webp`, data.bytes);
    await this.removeIfReplaced(work, src);
    return { ...work, src, width: data.useSource ? work.width : output.info.width, height: data.useSource ? work.height : output.info.height };
  }

  async reencodeSticker(slug: string, sticker: StickerAsset, settings: EncodeSettings): Promise<StickerAsset | null> {
    const source = await this.readStickerSource(slug, sticker);
    await this.keepSource(slug, { kind: "sticker" }, sticker);
    const output = await renderSticker(source.data, settings);
    const data = await this.bestOf(source, output.data, true, sticker);
    if (data === null) return null;
    const { src } = await this.write(slug, `sticker-${shortId()}.webp`, data.bytes);
    await this.removeIfReplaced(sticker, src);
    // 모양(마스크)은 그대로: 손으로 고친 마스크를 지키기 위해 다시 계산하지 않습니다.
    return {
      ...sticker,
      src,
      width: data.useSource ? sticker.width : output.info.width,
      height: data.useSource ? sticker.height : output.info.height,
    };
  }

  /**
   * 진짜 원본이 없으면(=보관한 배포 파일이 기준) 그보다 커지는 건 화질 이득 없이 용량만 늘어나므로
   * 보관 파일을 그대로 씁니다. 결과가 지금 배포 파일과 똑같으면 null(바꿀 필요 없음).
   */
  private async bestOf(
    source: { data: Buffer; original: boolean },
    output: Buffer,
    sameShape: boolean,
    published: ImageAsset,
  ) {
    const useSource = !source.original && sameShape && output.length >= source.data.length;
    const bytes = useSource ? source.data : output;
    const current = await readFile(this.toFilePath(published.src)).catch(() => null);
    if (current && current.equals(bytes)) return null;
    return { bytes, useSource };
  }

  /* ── 원본 ── */

  async readWorkSource(slug: string, work: Artwork) {
    return this.readSource(slug, { kind: "work", id: work.id }, work);
  }

  async readStickerSource(slug: string, sticker: StickerAsset) {
    return this.readSource(slug, { kind: "sticker" }, sticker);
  }

  private sourcePath(slug: string, key: SourceKey) {
    if (!this.sourcesDir) return null;
    const base = key.kind === "sticker" ? "sticker" : path.join("works", key.id);
    return path.join(this.sourcesDir, slug, base);
  }

  private async readSource(slug: string, key: SourceKey, published: ImageAsset) {
    const base = this.sourcePath(slug, key);
    if (base) {
      if (await exists(base)) return { data: await readFile(base), original: true };
      if (await exists(`${base}.legacy`)) return { data: await readFile(`${base}.legacy`), original: false };
    }
    return { data: await readFile(this.toFilePath(published.src)), original: false };
  }

  private async writeSource(slug: string, key: SourceKey, data: Buffer) {
    const base = this.sourcePath(slug, key);
    if (!base) return;
    await mkdir(path.dirname(base), { recursive: true });
    await writeFile(base, data);
    await rm(`${base}.legacy`, { force: true });
  }

  /** 배포 파일을 바꾸기 전에, 원본이 없으면 지금 배포 파일을 원본 대신 보관합니다. */
  private async keepSource(slug: string, key: SourceKey, published: ImageAsset) {
    const base = this.sourcePath(slug, key);
    if (!base || (await exists(base)) || (await exists(`${base}.legacy`))) return;
    await mkdir(path.dirname(base), { recursive: true });
    await copyFile(this.toFilePath(published.src), `${base}.legacy`);
  }

  /* ── 지우기·옮기기 ── */

  async remove(asset: ImageAsset) {
    await rm(this.toFilePath(asset.src), { force: true });
  }

  async removeWork(slug: string, work: Artwork) {
    await this.remove(work);
    const base = this.sourcePath(slug, { kind: "work", id: work.id });
    if (base) await Promise.all([rm(base, { force: true }), rm(`${base}.legacy`, { force: true })]);
  }

  private async removeIfReplaced(previous: ImageAsset, nextSrc: string) {
    if (previous.src !== nextSrc) await this.remove(previous);
  }

  async renameStudent(student: Student, nextSlug: string) {
    const from = path.join(this.rootDir, student.slug);
    const to = path.join(this.rootDir, nextSlug);
    if (await exists(to)) {
      throw new Error(`이미지 폴더가 이미 있습니다: ${nextSlug}`);
    }
    if (await exists(from)) await rename(from, to);
    if (this.sourcesDir) {
      const sourceFrom = path.join(this.sourcesDir, student.slug);
      const sourceTo = path.join(this.sourcesDir, nextSlug);
      if ((await exists(sourceFrom)) && !(await exists(sourceTo))) await rename(sourceFrom, sourceTo);
    }

    const oldPrefix = `${this.publicPrefix}/${student.slug}/`;
    const newPrefix = `${this.publicPrefix}/${nextSlug}/`;
    const move = <T extends ImageAsset>(asset: T): T => ({
      ...asset,
      src: asset.src.replace(oldPrefix, newPrefix),
    });

    return {
      ...student,
      slug: nextSlug,
      sticker: move(student.sticker),
      works: student.works.map(move),
    };
  }

  async removeStudent(slug: string) {
    await rm(path.join(this.rootDir, slug), { recursive: true, force: true });
    if (this.sourcesDir) await rm(path.join(this.sourcesDir, slug), { recursive: true, force: true });
  }

  async removeAll() {
    await rm(this.rootDir, { recursive: true, force: true });
  }

  private async write(slug: string, relative: string, data: Buffer) {
    const target = path.join(this.rootDir, slug, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
    return { src: `${this.publicPrefix}/${slug}/${relative}` };
  }

  toFilePath(src: string) {
    if (!src.startsWith(`${this.publicPrefix}/`)) {
      throw new Error(`알 수 없는 이미지 경로입니다: ${src}`);
    }
    const target = path.resolve(this.rootDir, src.slice(this.publicPrefix.length + 1));
    if (!target.startsWith(this.rootDir + path.sep)) {
      throw new Error(`허용되지 않은 이미지 경로입니다: ${src}`);
    }
    return target;
  }
}

export const assets = new LocalAssetStorage(STUDENTS_PUBLIC_DIR, "/students", SOURCES_DIR);

/** 더미 데이터 전용 저장소 (client/public/dummy, git 제외). 원본은 보관하지 않음 */
export const dummyAssets: AssetStorage = new LocalAssetStorage(DUMMY_PUBLIC_DIR, "/dummy", null);
