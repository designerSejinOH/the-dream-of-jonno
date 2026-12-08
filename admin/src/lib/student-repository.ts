import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Student } from "@client/types/student";
import { DATA_FILE, DUMMY_DATA_FILE } from "./paths";

/**
 * 학생 데이터 저장소. 지금은 client의 JSON 파일에 저장하지만,
 * 나중에 DB를 쓰게 되면 이 인터페이스의 구현체만 교체합니다.
 */
export interface StudentRepository {
  list(): Promise<Student[]>;
  find(slug: string): Promise<Student | null>;
  insert(student: Student): Promise<void>;
  /** slug가 바뀌는 경우도 포함합니다. */
  update(slug: string, student: Student): Promise<void>;
  remove(slug: string): Promise<void>;
}

export class JsonStudentRepository implements StudentRepository {
  constructor(private readonly filePath: string) {}

  async list() {
    return this.read();
  }

  async find(slug: string) {
    return (await this.read()).find((s) => s.slug === slug) ?? null;
  }

  async insert(student: Student) {
    const students = await this.read();
    if (students.some((s) => s.slug === student.slug)) {
      throw new Error(`이미 사용 중인 slug입니다: ${student.slug}`);
    }
    await this.write([...students, student]);
  }

  async update(slug: string, student: Student) {
    const students = await this.read();
    const index = students.findIndex((s) => s.slug === slug);
    if (index === -1) throw new Error(`학생을 찾을 수 없습니다: ${slug}`);
    if (
      student.slug !== slug &&
      students.some((s) => s.slug === student.slug)
    ) {
      throw new Error(`이미 사용 중인 slug입니다: ${student.slug}`);
    }
    students[index] = student;
    await this.write(students);
  }

  async remove(slug: string) {
    const students = await this.read();
    await this.write(students.filter((s) => s.slug !== slug));
  }

  private async read(): Promise<Student[]> {
    try {
      return JSON.parse(await readFile(this.filePath, "utf8")) as Student[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  private async write(students: Student[]) {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    // 임시 파일에 쓴 뒤 교체해서, 저장 도중 문제가 생겨도 JSON이 깨지지 않게 합니다.
    const tmp = `${this.filePath}.tmp`;
    await writeFile(tmp, `${JSON.stringify(students, null, 2)}\n`, "utf8");
    await rename(tmp, this.filePath);
  }
}

export const students: StudentRepository = new JsonStudentRepository(
  DATA_FILE,
);

/** 더미 데이터 전용 저장소 */
export const dummyStudents: StudentRepository = new JsonStudentRepository(
  DUMMY_DATA_FILE,
);
