import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { resolveProfiles } from "@/lib/board-settings";

/**
 * 개발 서버 전용: "보기 옵션" 패널의 저장 버튼이 src/data/board-settings.json(기기별 설정)을 덮어씁니다.
 * 배포(프로덕션)에서는 항상 404입니다.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return new Response("Not found", { status: 404 });
  }
  const profiles = resolveProfiles(await request.json());
  const file = join(process.cwd(), "src/data/board-settings.json");
  await writeFile(file, JSON.stringify(profiles, null, 2) + "\n");
  return Response.json(profiles);
}
