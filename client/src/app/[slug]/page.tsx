import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SketchBook } from "@/components/SketchBook";
import { APP_INFO } from "@/config";
import { demoWorkInfo, SHOW_DEMO_WORK_INFO } from "@/data/work-info-demo";
import { getStudent, getStudents } from "@/lib/students";

// 학생 페이지는 사이트 루트에 바로 붙습니다: /kim-minji
// 빌드 시 등록된 학생 페이지를 모두 정적 HTML로 만듭니다. 없는 slug는 notFound()로 404.
// (dynamicParams = false는 쓰지 않습니다: dev 서버가 params를 캐시해서 admin에서 새로 추가한 학생이 404가 됨)
export function generateStaticParams() {
  return getStudents().map((student) => ({ slug: student.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const student = getStudent(slug);
  if (!student) return {};
  // 카카오톡 등으로 학생 페이지를 공유하면 "이름 - 꿈의 스튜디오 종로"로 보이게
  const title = `${student.name} - ${APP_INFO.title}`;
  const description = `${student.name} 학생의 작품 ${student.works.length}점을 꿈의 스튜디오 종로에서 만나보세요.`;
  return {
    title: student.name,
    description,
    alternates: { canonical: `/${student.slug}` },
    openGraph: {
      type: "website",
      siteName: APP_INFO.name,
      locale: "ko_KR",
      title,
      description,
      url: `/${student.slug}`,
      images: APP_INFO.ogImage,
    },
  };
}

export default async function StudentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const student = getStudent(slug);
  if (!student) notFound();

  // 화면에 필요한 값만 넘깁니다 (편집 정보 등은 빼고). 작품명·이야기는 있는 작품만
  const works = student.works.map(({ id, src, width, height, title, story }, i) => {
    // admin에서 작품명·이야기를 하나라도 넣은 작품은 예시를 섞지 않고 넣은 그대로
    const demo = SHOW_DEMO_WORK_INFO && !title && !story ? demoWorkInfo(i + 1) : undefined;
    const info = { title: title || demo?.title, story: story || demo?.story };
    return {
      id,
      src,
      width,
      height,
      ...(info.title ? { title: info.title } : {}),
      ...(info.story ? { story: info.story } : {}),
    };
  });
  return <SketchBook slug={student.slug} name={student.name} group={student.class} works={works} />;
}
