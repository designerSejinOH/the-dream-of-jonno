# 꿈의 스튜디오 종로

Next.js App Router, React, TypeScript, Tailwind CSS 기반 웹사이트입니다.
패키지 관리는 npm을 사용하며, 모든 명령은 `client` 디렉터리에서 실행합니다.

```bash
cd client
npm ci
npm run dev
```

개발 서버: http://localhost:3000

```bash
npm run lint
npm run typecheck
npm run build
npm start
```

- `src/app`: 페이지, 루트 레이아웃, 메타데이터, manifest
- `src/config/index.ts`: 사이트 기본 정보
- `src/styles/globals.css`: Tailwind 및 공통 스타일
- `public/icons`: 사이트 아이콘과 공유 이미지

배포 전에 `src/config/index.ts`의 `APP_INFO.url`에 실제 도메인을 입력합니다.
Google 사이트 소유권 확인이 필요하면 `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` 환경 변수를 설정합니다.
