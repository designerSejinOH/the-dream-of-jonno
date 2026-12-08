import path from "node:path";

// admin은 client 폴더의 데이터와 이미지를 직접 수정합니다.
// `npm run dev`를 admin 폴더에서 실행한다는 전제입니다. (루트의 `yarn dev`도 admin 폴더에서 실행함)
export const CLIENT_DIR = path.resolve(process.cwd(), "../client");
export const DATA_FILE = path.join(CLIENT_DIR, "src/data/students.json");
export const STUDENTS_PUBLIC_DIR = path.join(CLIENT_DIR, "public/students");

// 더미 데이터: 개발용. client는 개발 서버에서만 이 데이터를 읽습니다.
export const DUMMY_PUBLIC_DIR = path.join(CLIENT_DIR, "public/dummy");
export const DUMMY_DATA_FILE = path.join(DUMMY_PUBLIC_DIR, "students.json");

// 관리 화면에서 "사이트에서 보기" 링크에 씁니다.
export const CLIENT_URL = process.env.CLIENT_URL ?? "http://localhost:3000";

// 원본 이미지 보관함(admin 전용, git·배포 제외). 편집과 화질 변경은 항상 이 원본에서 새로 만듭니다.
export const SOURCES_DIR = path.resolve(process.cwd(), ".sources");
// 이미지 저장 화질·크기 설정 (admin 전용)
export const IMAGE_SETTINGS_FILE = path.resolve(process.cwd(), "image-settings.json");
