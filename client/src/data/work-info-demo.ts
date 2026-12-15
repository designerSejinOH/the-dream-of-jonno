/**
 * 작품명·작품 이야기가 화면에 어떻게 보이는지 보여 주기 위한 "예시" 데이터 (모든 학생·모든 작품).
 * 사진 비율마다 어떻게 보이는지 확인용: 3번째 작품마다 작품명만, 나머지는 작품명 + 이야기.
 * 실제 작품 정보가 오면 admin에서 작품마다 넣고(students.json에 저장), 이 파일은 지웁니다.
 * 끄려면 SHOW_DEMO_WORK_INFO = false
 */
export const SHOW_DEMO_WORK_INFO = true;

const STORY_EXAMPLE = `이곳에는 아이들이 직접 구성한 작품 이야기가 들어갑니다.
디오라마 속 인물과 장소, 그리고 그 안에서 일어나는 일을 짧은 글로 적어 작품 이미지와 함께 읽을 수 있습니다.
(예시 문장입니다. 실제 작품 정보로 바뀝니다.)`;

/** n: 사진 순서(1부터) */
export function demoWorkInfo(n: number): { title: string; story?: string } {
  return n % 3 === 0 ? { title: "작품명 예시" } : { title: "작품명 예시", story: STORY_EXAMPLE };
}
