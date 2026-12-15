import type { Artwork } from "@client/types/student";

/** 작품명·작품 이야기 (사이트에서 사진 아래에 작품명, 이야기는 두 줄까지 보이고 누르면 전체) */
export type WorkInfo = { title: string; story: string };

export const WORK_TITLE_MAX = 60;
export const WORK_STORY_MAX = 1000;

/** 입력값 다듬기: 작품명은 한 줄, 이야기는 줄바꿈은 살리되 앞뒤 공백·3줄 이상 빈 줄 정리 */
export function cleanWorkInfo(input: Partial<WorkInfo>): WorkInfo {
  const title = String(input.title ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const story = String(input.story ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, story };
}

/** 작품에 작품명·이야기를 붙임 (빈 값은 필드를 아예 빼서 JSON을 깔끔하게) */
export function withWorkInfo(work: Artwork, info: Partial<WorkInfo>): Artwork {
  const { title, story } = cleanWorkInfo(info);
  const { title: _title, story: _story, ...rest } = work;
  void _title;
  void _story;
  return { ...rest, ...(title ? { title } : {}), ...(story ? { story } : {}) };
}
