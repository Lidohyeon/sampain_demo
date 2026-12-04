# Favelt 활동 명함

QR이나 링크 하나로 보드게임·e스포츠·전시회 중 하나를 고르고, 명함을 만들거나 같은 활동의 명함을 둘러보는 모바일 웹 데모입니다. React, TypeScript, Vite를 사용합니다.

## 로컬 실행

Node.js 24에서 실행합니다.

```sh
npm ci
npm run dev
```

명함은 활동마다 한 장씩 현재 브라우저의 로컬 저장소에 보관합니다. 다음 한국 날짜에 앱을 다시 열면 이전 명함을 정리합니다. 예시 명함은 별도로 표시합니다. 여러 기기의 참가자 데이터를 모으는 Supabase 연동과 운영자 엑셀 내보내기는 후속 작업입니다.

## 빌드와 브라우저 테스트

```sh
npm run build
npx playwright install chromium
npm test
```

테스트는 빌드한 앱을 로컬에서 띄워 활동 선택, 작성 없이 둘러보기, 필수 동의, 명함 작성·복원, 활동 분리, 보관 기간 만료를 확인합니다.

## GitHub Actions와 Vercel

1. Vercel에 데모용 프로젝트를 만들고 프로젝트 설정에서 Project ID와 Team ID를 확인합니다.
2. GitHub 저장소의 Settings → Secrets and variables → Actions에 `VERCEL_TOKEN`, `VERCEL_ORG_ID`(Team ID), `VERCEL_PROJECT_ID`를 등록합니다. Vercel 토큰에는 해당 프로젝트의 배포 권한이 필요합니다.
3. `main` 대상 PR에서 타입 검사, 프로덕션 빌드, Chromium 테스트가 실행됩니다. 검증된 `dist/`는 Actions 아티팩트로 저장됩니다.
4. `main`에 푸시하거나 Actions에서 `main`을 선택해 수동 실행하면 검증이 끝난 뒤 `production` 작업이 같은 아티팩트를 받습니다. Vercel CLI가 프로젝트 설정을 불러오고 정적 파일을 패키징해 `--prebuilt --prod`로 배포합니다. Vercel의 Git 자동 배포는 중복 실행을 막기 위해 꺼 두었습니다.

같은 방식으로 로컬에서 Vercel 빌드를 확인할 때도 먼저 `npm run build`로 `dist/`를 만들어야 합니다. 해시 경로를 사용하므로 모임 방이나 명함 상세 링크를 직접 열 수 있습니다. 개인 명함 링크는 작성한 브라우저에서만 유효합니다.
