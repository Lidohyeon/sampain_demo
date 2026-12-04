# Favelt 활동 명함

QR이나 링크 하나로 보드게임·e스포츠·전시회 중 하나를 고르고, 명함을 만들거나 같은 활동의 명함을 둘러보는 모바일 웹 데모입니다. React, TypeScript, Vite를 사용합니다.

## 로컬 실행

Node.js 24에서 실행합니다.

```sh
npm ci
npm run dev
```

기본 주소는 샘플이 있는 로컬 데모입니다. 행사에서는 운영자가 배포한 `/?event=행사ID` 링크를 QR로 공유합니다. 이 링크를 연 참가자는 가입 화면 없이 Supabase 익명 세션을 받고 같은 활동의 실제 명함을 볼 수 있습니다. 작성자 본인의 세션에만 ‘내 명함’이 표시됩니다. 다른 브라우저로 이동하거나 브라우저 데이터를 지우면 새 참가자로 인식합니다. 같은 Wi-Fi를 쓰는 경우 새 익명 세션은 공인 IP당 시간당 30회까지 생성할 수 있습니다.

## 운영자용 엑셀 저장

이 Mac의 프로젝트 폴더에서 실험 마감 후 실행합니다.

```sh
npm run event:export
```

운영 명령은 Git에서 제외된 `.env.operator`의 행사 ID를 사용합니다. 다른 행사를 선택할 때는 `npm run event:export -- --event <행사ID>` 또는 `npm run event:export -- <행사ID>`로 지정합니다. 다운로드 폴더에 `Favelt-명함-날짜-고유번호.xlsx`를 저장하고 경로와 명함 수를 출력합니다. 활동·닉네임·대화 주제·질문·답변·세 가지 취향·인스타그램 ID·한국시간이 한 행에 들어갑니다. 필요하면 `-- --directory "/원하는/폴더"`를 붙이세요.

마감 시각부터 참가자의 새 조회와 등록이 차단됩니다. 파일 내용을 다시 읽어 전 행을 대조하고 로컬 파일을 확정한 뒤 해당 행사의 서버 원본을 삭제합니다. 파일 저장에 실패하면 같은 명령으로 재시도할 수 있습니다. 마감 전에는 내보내기가 종료를 앞당기지 않습니다. 실제로 조기 종료할 때만 `-- --close-now`를 붙이세요. 운영자는 실험 종료 후 7일 이내에 내려받은 엑셀과 그 복사본을 삭제합니다.

## 다른 행사 열기

같은 프로젝트에서 `npm run event:open -- 2026-12-05T23:59:00+09:00`처럼 미래 종료 시각을 지정하면 새 행사 ID가 출력됩니다. 운영자 설정의 `FAVELT_EVENT_ID`를 새 값으로 지정하고 행사 링크만 참가자에게 공유합니다. 새 Supabase 프로젝트에 설치할 때는 익명 로그인을 켜고 `supabase/migrations`의 SQL을 파일명 순서로 적용합니다. `src/project.json`에는 프로젝트 URL과 publishable key만 둡니다. 운영자 전용 `.env.operator`에는 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `FAVELT_EVENT_ID`를 보관합니다.

공개 빌드는 운영자 비밀 키를 사용하지 않습니다. 서버는 행사·활동·익명 작성자 조합 하나에 명함 한 장을 허용합니다. QR을 전달받은 사람도 마감 전에는 해당 행사에 입장할 수 있습니다.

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

같은 방식으로 로컬에서 Vercel 빌드를 확인할 때도 먼저 `npm run build`로 `dist/`를 만들어야 합니다. 해시 경로를 사용하므로 모임 방이나 명함 상세 링크를 직접 열 수 있습니다. 행사 명함 상세를 공유할 때는 주소의 행사 쿼리와 해시 경로를 함께 복사합니다.
