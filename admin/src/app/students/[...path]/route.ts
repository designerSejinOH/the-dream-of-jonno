import { readFile } from "node:fs/promises";
import path from "node:path";
import { STUDENTS_PUBLIC_DIR } from "@/lib/paths";

// client/public/students 의 이미지를 admin에서도 같은 경로(/students/...)로 보여줍니다.
const CONTENT_TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await params;
  const file = path.resolve(STUDENTS_PUBLIC_DIR, ...segments);
  if (!file.startsWith(STUDENTS_PUBLIC_DIR + path.sep)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type":
          CONTENT_TYPES[path.extname(file).toLowerCase()] ??
          "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
