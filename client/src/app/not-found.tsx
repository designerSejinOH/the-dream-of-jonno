import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import dreamJongno from "../../public/logo/dream-jongno.png";

export const metadata: Metadata = {
  title: "페이지를 찾을 수 없어요",
};

// 없는 주소(오타, 지워진 학생 등)로 들어왔을 때. 기본 영어 404 대신 보여 줍니다.
export default function NotFound() {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 py-16 text-center">
      <Image src={dreamJongno} alt="" sizes="96px" className="size-20 -rotate-12 sm:size-24" />
      <h1 className="mt-6 text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl">페이지를 찾을 수 없어요</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-500">
        주소가 바뀌었거나 잘못 입력되었을 수 있어요.
        <br />
        스티커 보관함에서 친구들 작품을 찾아보세요.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-full bg-zinc-900 px-6 py-3.5 text-[15px] font-bold text-white transition-colors hover:bg-zinc-700 active:scale-[0.97]"
      >
        아이들 작품 보러가기
      </Link>
    </div>
  );
}
