// 학생 데이터 스키마. admin 앱도 이 파일의 타입을 그대로 가져다 씁니다.

export const STUDENT_CLASSES = [
  "drawing",
  "woodworking",
  "fabric",
  "printmaking",
] as const;

export type StudentClass = (typeof STUDENT_CLASSES)[number];

export const STUDENT_CLASS_LABELS: Record<StudentClass, string> = {
  drawing: "드로잉",
  woodworking: "목공",
  fabric: "패브릭",
  printmaking: "판화",
};

/** 반을 구분하는 색 (컬러칩). admin의 CLASS_COLORS와 같은 색 */
export const STUDENT_CLASS_COLORS: Record<StudentClass, string> = {
  drawing: "#3b82f6",
  woodworking: "#c2410c",
  fabric: "#db2777",
  printmaking: "#059669",
};

/** public 폴더 기준 경로와 원본 크기. 예: /students/minji/sticker-1a2b3c4d.webp */
export type ImageAsset = {
  src: string;
  width: number;
  height: number;
};

/**
 * 스티커의 불투명 영역을 저해상도(긴 변 64칸) 1비트 격자로 저장한 것.
 * client 메인에서 스티커를 모양대로 맞물려 배치하고, 테두리 텍스트 경로를 만들 때 씁니다.
 * data: 행 우선(row-major), 상위 비트부터 채운 비트열의 base64
 */
export type AlphaMask = {
  width: number;
  height: number;
  data: string;
};

export type StickerAsset = ImageAsset & {
  mask: AlphaMask;
};

/**
 * admin에서 작품 사진에 준 편집. 원본에 이 순서로 적용합니다:
 * 90° 회전 → 좌우 반전 → 미세 회전(기울기) → 자르기 → 밝기·대비
 */
export type WorkEdit = {
  /** 시계 방향 90° 단위 회전 */
  rotate: 0 | 90 | 180 | 270;
  flip: boolean;
  /** 미세 회전(도, 시계 방향 +) */
  angle: number;
  /** 회전까지 적용한 이미지 기준 자르기 영역 (0~1 비율) */
  crop: { x: number; y: number; width: number; height: number };
  /** -100~100 (%) */
  brightness: number;
  contrast: number;
};

export type Artwork = ImageAsset & {
  id: string;
  /** 작품명 (있는 작품만. 없으면 아무것도 표시하지 않음) */
  title?: string;
  /** 작품 이야기: 아이들이 쓴 짧은 글 (있는 작품만). 줄바꿈은 그대로 보임 */
  story?: string;
  /** 편집했다면 그 값 (원본은 admin/.sources에 보관, 배포 안 됨) */
  edit?: WorkEdit;
};

export type Student = {
  /** URL에 쓰이는 영문 식별자: 사이트 루트의 /<slug> */
  slug: string;
  name: string;
  class: StudentClass;
  sticker: StickerAsset;
  works: Artwork[];
  createdAt: string;
  updatedAt: string;
};
