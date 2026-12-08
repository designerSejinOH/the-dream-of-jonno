import { Suspense } from "react";
import { Explorer } from "@/components/explorer";
import type { AdminStudent } from "@/components/student-detail-modal";
import { countDummies } from "@/lib/dummy";
import { buildStorageReport } from "@/lib/storage-report";
import { CLIENT_URL } from "@/lib/paths";
import { students } from "@/lib/student-repository";

export default async function Home() {
  const [list, dummyCount, report] = await Promise.all([students.list(), countDummies(), buildStorageReport()]);
  // 마스크(학생당 0.7KB 정도)는 스티커 모양 편집기에서 씁니다.
  const adminStudents: AdminStudent[] = list;

  return (
    <Suspense>
      <Explorer
        students={adminStudents}
        dummyCount={dummyCount}
        clientUrl={CLIENT_URL}
        storage={{ total: report.total, files: report.files }}
      />
    </Suspense>
  );
}
