// client(3000)와 admin(3001) 개발 서버를 한 번에 실행합니다.
// 루트에 의존성을 두지 않기 위해 concurrently 대신 직접 작성했습니다.
// (루트에 lockfile이 생기면 Next.js가 workspace root를 잘못 추론할 수 있음)
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

// yarn이 넘겨주는 npm_config_* 값 때문에 npm이 경고를 쏟아내므로 빼고 전달합니다.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^npm_config_/i.test(key)),
);
env.FORCE_COLOR = "1";

const apps = [
  { name: "client", color: 36, url: "http://localhost:3000" },
  { name: "admin ", color: 35, url: "http://localhost:3001" },
];

let stopping = false;

const children = apps.map(({ name, color, url }) => {
  const dir = new URL(`../${name.trim()}/`, import.meta.url);
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;

  if (!existsSync(new URL("node_modules", dir))) {
    console.error(`${prefix}node_modules가 없습니다. 먼저 \`yarn setup\`을 실행하세요.`);
    process.exit(1);
  }

  console.log(`${prefix}${url}`);
  const child = spawn("npm", ["run", "dev"], {
    cwd: dir,
    env,
    // 자식 프로세스 그룹을 따로 만들어 종료 시 next까지 확실히 정리합니다.
    detached: true,
  });

  for (const stream of [child.stdout, child.stderr]) {
    let pending = "";
    stream.on("data", (chunk) => {
      pending += chunk;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) process.stdout.write(`${prefix}${line}\n`);
    });
  }

  child.on("exit", (code) => {
    if (!stopping) {
      console.log(`${prefix}종료됨 (code ${code}). 나머지 서버도 종료합니다.`);
      shutdown(code ?? 1);
    }
  });

  return child;
});

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // 이미 종료된 경우
    }
  }
  process.exitCode = code;
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => shutdown(0));
}
