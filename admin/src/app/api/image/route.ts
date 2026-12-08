import { assets } from "@/lib/asset-storage";
import { resolveEncode, DEFAULT_IMAGE_SETTINGS, type ImageKind } from "@/lib/image-options";
import { encodeAt, prepareForEncode, previewSource } from "@/lib/image-utils";
import { students } from "@/lib/student-repository";

/**
 * admin 화면용 이미지
 * - mode=source:  편집 화면에 띄울 원본 (편집 전, EXIF 회전 반영)
 * - mode=preview: 지정한 화질·크기로 실제 인코딩한 결과 (X-Image-Bytes에 용량)
 *   ?slug=kim-minji&target=sticker|<작품 id>&quality=80&maxSize=2400
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug") ?? "";
  const target = params.get("target") ?? "";
  const mode = params.get("mode") ?? "source";

  const student = await students.find(slug);
  if (!student) return new Response("Not found", { status: 404 });
  const kind: ImageKind = target === "sticker" ? "stickers" : "works";
  const work = kind === "works" ? student.works.find((item) => item.id === target) : undefined;
  if (kind === "works" && !work) return new Response("Not found", { status: 404 });

  try {
    const source = work
      ? await assets.readWorkSource(slug, work)
      : await assets.readStickerSource(slug, student.sticker);

    if (mode === "preview") {
      const { quality, maxSize } = resolveEncode(
        { quality: Number(params.get("quality")), maxSize: Number(params.get("maxSize")) },
        DEFAULT_IMAGE_SETTINGS[kind],
      );
      const prepared = await prepareForEncode(kind, source.data, maxSize, work?.edit);
      const output = await encodeAt(kind, prepared, quality);
      return new Response(new Uint8Array(output.data), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "no-store",
          "X-Image-Bytes": String(output.data.length),
          "X-Image-Size": `${output.info.width}x${output.info.height}`,
          "X-Source-Original": String(source.original),
        },
      });
    }

    const data = await previewSource(source.data);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "no-store",
        "X-Source-Original": String(source.original),
      },
    });
  } catch (error) {
    console.error(error);
    return new Response("이미지를 만들지 못했어요", { status: 500 });
  }
}
