import type { Metadata } from "next";
import { StickerBoard } from "@/components/StickerBoard";
import { getStudents } from "@/lib/students";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function Home() {
  // 메인에는 작품 목록이 필요 없으므로 스티커 정보만 넘깁니다.
  const students = getStudents().map(({ slug, name, class: group, sticker }) => ({ slug, name, group, sticker }));

  if (students.length === 0) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-sm text-zinc-500">
        아직 등록된 학생이 없습니다.
      </div>
    );
  }

  return (
    // 가장자리 스티커의 투명한 박스 여백이 화면 밖으로 걸칠 수 있어 가로로 잘라 둡니다 (휴대폰에서 좌우로 흔들리지 않게)
    <div className="sticker-page px-4 pt-8 pb-5 sm:px-6 sm:pt-10 sm:pb-7">
      <StickerBoard students={students} />
    </div>
  );
}
