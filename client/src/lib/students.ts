import { readFileSync } from "node:fs";
import path from "node:path";
import data from "@/data/students.json";
import type { Student } from "@/types/student";

// admin 앱이 src/data/students.json을 갱신합니다.
// JSON을 정적으로 import하므로 빌드 시점에 페이지에 포함되고, 배포 환경에서는 파일을 읽지 않습니다.
const students = data as Student[];

/**
 * admin의 "더미 데이터"로 만든 학생들. public/dummy/ 에 있고 git에서 제외됩니다.
 * 개발 서버에서만 읽으므로 배포(프로덕션 빌드)에는 절대 포함되지 않습니다.
 */
function readDummyStudents(): Student[] {
  if (process.env.NODE_ENV === "production") return [];
  try {
    const file = path.join(process.cwd(), "public/dummy/students.json");
    return JSON.parse(readFileSync(file, "utf8")) as Student[];
  } catch {
    return [];
  }
}

export function getStudents(): Student[] {
  return [...students, ...readDummyStudents()];
}

export function getStudent(slug: string): Student | null {
  return getStudents().find((student) => student.slug === slug) ?? null;
}
