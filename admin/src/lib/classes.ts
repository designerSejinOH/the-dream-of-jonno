import type { StudentClass } from "@client/types/student";

// client의 STUDENT_CLASS_LABELS와 같은 내용입니다.
// 타입은 client에서 가져오므로 반이 추가되면 여기서 타입 에러가 나서 빠뜨릴 수 없습니다.
export const CLASS_LABELS: Record<StudentClass, string> = {
  drawing: "드로잉",
  woodworking: "목공",
  fabric: "패브릭",
  printmaking: "판화",
};

/** 관리 화면에서 반을 구분하는 색 */
export const CLASS_COLORS: Record<StudentClass, string> = {
  drawing: "#3b82f6",
  woodworking: "#c2410c",
  fabric: "#db2777",
  printmaking: "#059669",
};

export const CLASS_OPTIONS = Object.entries(CLASS_LABELS) as [
  StudentClass,
  string,
][];

export function isStudentClass(value: unknown): value is StudentClass {
  return typeof value === "string" && value in CLASS_LABELS;
}
