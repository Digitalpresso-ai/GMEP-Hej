---
title: GMEP Hej 동문회 웹앱 구현 설계서
decisions:
  - architecture-monorepo-clean
  - app-structure-single-project-three-tier
  - tools-vite-hono-drizzle
  - ui-tailwind-keep-existing-style
  - ports-repositories-in-domain
  - tests-separate-directory-per-package
  - db-access-server-only
  - auth-supabase-auth
  - signup-email-confirmation-off
  - security-api-default-deny
  - security-rls-enabled-no-policies
  - photos-approved-members-only
  - withdrawal-delete-personal-keep-posts-anonymous
  - mail-gmail-app-password-smtp
  - notify-approval-email
  - admin-login-password-only-known-issue
  - env-preview-production-separated
  - ops-free-plan-keepalive-and-backup
  - policy-defer-external-services
  - rollout-order-resend-in-stage-2
  - docs-no-tech-doc-specs-live-in-code
  - docs-public-without-personal-info
---

# GMEP Hej 동문회 웹앱 구현 설계서

코드를 어디에 두고 어떤 규칙으로 작성하는지 정한 문서다. API 엔드포인트와 DB 테이블은 문서로 관리하지 않는다. 엔드포인트는 `apps/api`의 라우트와 `packages/contracts`의 스키마가 기준이고, 테이블은 `packages/infra`의 Drizzle 스키마와 migration이 기준이다.

## 1. 패키지 구조

pnpm workspace 하나에 앱 2개와 패키지 3개를 둔다. Vercel 프로젝트는 하나이고, 배포 한 번에 정적 web과 API 함수가 함께 배포된다. 패키지마다 운영 코드는 `src`, 테스트 코드는 `test`에 둔다.

```
apps/
  web/                  Vite + React + Tailwind
    src/api/            contracts 스키마로 타입을 정한 fetch 클라이언트
    src/views/          시안의 화면 8개와 가입·로그인 화면
    src/components/     버튼, 카드, 칩, 입력 칸처럼 반복 사용하는 화면 요소
    src/styles/         Tailwind 진입 CSS와 테마 토큰(시안의 색 변수)
    test/
  api/                  Hono
    src/app.ts          저장소·포트 구현 객체를 인자로 받아 Hono 앱을 만든다
    src/container.ts    운영용 저장소·포트 구현을 만든다
    src/middleware/     viewer 판정, Origin 검사, 오류 변환
    src/routes/         영역별 라우트
    test/               라우트 테스트, 역할 표 테스트
packages/
  core/
    src/domain/         엔티티, 값, 권한 정책 표, 저장소 인터페이스
    src/application/
      ports/            외부 시스템 인터페이스
      usecases/         영역별 유스케이스
    test/
      domain/
      application/
      support/          인메모리 구현, 테스트 데이터 생성 함수, 저장소 계약 테스트
  infra/
    src/db/             Drizzle 스키마, migration, 저장소 구현
    src/supabase/       AuthGateway, FileStorage 구현
    src/mail/           SMTP Mailer 구현
    test/
      db/               PGlite에서 저장소 계약 테스트 실행
      integration/      Supabase 로컬 스택이 필요한 테스트
  contracts/            Zod 요청·응답 스키마
supabase/               로컬 스택 설정
docs/requirements/      개발 요청서, 정관 초안
```

## 2. 의존 방향

| 패키지 | import할 수 있는 대상 |
|---|---|
| `web` | `contracts` |
| `api` | `core`, `infra`, `contracts` |
| `infra` | `core` |
| `core` | 없음 |
| `contracts` | 없음 (Zod만 사용) |

- `core`의 `package.json`에는 Hono, Drizzle, Supabase 클라이언트를 넣지 않는다. 유스케이스가 이들을 import하면 설치되지 않은 모듈이라 타입 검사가 실패한다.
- `core` 안에서 `domain`은 `application`을 import하지 않는다. ESLint 규칙으로 검사한다.
- `web`은 `core`와 `infra`를 import하지 않는다. 서버 코드와 비밀값이 브라우저 번들에 포함되지 않는다.
- `core/test/support`는 `core`, `infra`, `api`의 테스트 코드만 import한다. `src` 아래 코드는 `test` 아래 코드를 import하지 않는다.

## 3. 계층별 책임

| 계층 | 위치 | 하는 일 | 하지 않는 일 |
|---|---|---|---|
| domain | `core/src/domain` | 회원 상태, 역할, 게시물 소유 같은 업무 규칙, 권한 정책 표, 저장소 인터페이스 정의 | DB 조회, HTTP 처리, 현재 시각 조회 |
| application | `core/src/application` | 유스케이스 한 건의 실행 순서: 권한 검사 → 저장소·포트 호출 → 역할에 맞는 결과 반환. 외부 시스템 포트 정의 | SQL, HTTP 상태 코드, 쿠키 처리 |
| infra | `packages/infra` | 저장소 인터페이스와 포트를 Drizzle, Supabase Auth·Storage, SMTP로 구현 | 권한 판단, 업무 규칙 |
| HTTP | `apps/api` | 요청 검증, viewer 판정, 유스케이스 호출, 응답 변환, 오류를 상태 코드로 변환 | 업무 규칙, DB 직접 접근 |
| web | `apps/web` | 화면 표시, 입력 수집, API 호출 | 권한 판정. 화면에서 메뉴를 숨기는 것은 편의 기능이고 차단은 API가 한다 |
| contracts | `packages/contracts` | 요청·응답 형식 정의 | 로직 |

## 4. 작성 규칙

### 유스케이스

- 파일 하나에 유스케이스 하나를 둔다. 저장소·포트 구현 객체를 받아 `execute(viewer, input)` 함수를 반환하는 형태로 만든다.
- 첫 단계에서 권한 정책 표로 허용 여부를 검사한다. 거부면 `Forbidden` 또는 `Unauthenticated` 오류를 발생시킨다.
- 반환 값에는 viewer의 역할이 볼 수 있는 필드만 넣는다. 예: 승인 대기자의 홈 요약에는 동문 이름과 사진 경로를 넣지 않는다.
- 현재 시각과 ID 생성은 `Clock`, `IdGenerator` 포트로 받는다. 테스트에서 값을 고정할 수 있다.
- 여러 저장소를 함께 변경하는 유스케이스는 `UnitOfWork` 포트 안에서 실행한다.

### 저장소 인터페이스와 포트

- 저장소 인터페이스는 `core/src/domain`에 영역별로 둔다. 종류: 회원, 기수, 소식, Co-up, 사진, 정관, 회비.
- 외부 시스템 포트는 `core/src/application/ports`에 둔다. 종류: `AuthGateway`, `FileStorage`, `Mailer`, `Clock`, `IdGenerator`, `UnitOfWork`.
- 메서드 이름은 유스케이스가 필요로 하는 동작으로 짓는다(예: `findApprovedMembers`). SQL이나 Supabase 용어를 쓰지 않는다.
- 저장소 인터페이스나 포트를 추가하면 `core/test/support`에 인메모리 구현을 함께 추가한다.

### 라우트

- 순서: contracts 스키마로 입력 검증 → 유스케이스 호출 → contracts 응답 스키마로 변환해 반환. 응답 스키마에 없는 필드는 응답에서 제외된다.
- 라우트마다 허용 역할을 선언한다. 선언이 없는 라우트가 있으면 테스트가 실패한다.
- 라우트에 업무 규칙과 DB 접근 코드를 쓰지 않는다.

### 저장소·포트 구현 연결

- `apps/api/src/container.ts` 한 곳에서 환경변수를 읽고 저장소·포트 구현을 만든다. 다른 파일은 환경변수를 직접 읽지 않는다.
- `app.ts`는 저장소·포트 구현 객체를 인자로 받는다. 운영은 container가 만든 구현을, 테스트는 인메모리 구현을 전달한다.

### web

- API 호출은 `src/api`의 클라이언트만 사용한다. 요청·응답 타입은 contracts에서 가져온다.
- 스타일은 Tailwind 유틸리티 클래스로 작성한다. 시안의 색 변수 8개를 Tailwind 테마 토큰으로 등록하고 `light-dark()` 정의를 유지한다.
- 반복되는 클래스 조합(버튼, 카드, 칩, 입력 칸)은 `src/components`의 React 컴포넌트로 만든다.
- 화면 모양은 시안과 같게 유지한다. 화면별로 라이트·다크 테마, 390px 폭과 데스크톱 폭에서 시안과 대조한다.
- Supabase 주소와 키를 web 코드와 web 빌드 환경변수에 넣지 않는다.

## 5. 권한 검사 위치

역할은 `anon`(비로그인), `pending`(승인 대기), `approved`(승인 동문), `admin`(관리자) 네 가지다.

1. **API 미들웨어**: 세션 쿠키를 `AuthGateway`로 확인하고 회원 상태를 조회해 viewer를 만든다. 쿠키는 httpOnly, Secure, SameSite=Lax로 설정한다. 변경 요청(POST, PUT, PATCH, DELETE)은 Origin 헤더가 서비스 주소와 다르면 거부한다.
2. **라우트 선언**: 허용 역할에 없는 viewer의 요청은 유스케이스를 호출하기 전에 거부한다.
3. **유스케이스**: `core/src/domain`의 권한 정책 표를 다시 검사한다. 본인 소유 여부(내 게시물 수정, 내 신청서 수정)처럼 대상에 따라 달라지는 조건은 여기서 판정한다.
4. **응답 변환**: 응답 스키마에 정의된 필드만 내보낸다.
5. **DB**: 모든 테이블에 RLS를 켜고 정책을 두지 않는다. Supabase Data API로 들어오는 요청은 전부 거부되고 API의 DB 연결만 데이터를 읽고 쓴다. RLS로 권한을 판정하지 않는다.
6. **사진**: 버킷은 비공개다. 업로드와 조회 주소는 `FileStorage` 포트가 만료 시간이 있는 서명 주소로 발급하고, 승인 동문과 관리자의 요청에만 발급한다.

권한 정책 표는 한 파일에 두고 개발 요청서 3-2의 권한 표와 같은 내용을 유지한다.

## 6. 오류 처리

| 오류 | 발생 조건 | HTTP 상태 | web 표시 |
|---|---|---|---|
| `Unauthenticated` | 로그인이 필요한 요청에 세션 없음 | 401 | 로그인 화면으로 이동 |
| `Forbidden` | 역할 또는 소유 조건 불충족 | 403 | 시안의 안내 문구(예: 승인 대기 중) |
| `NotFound` | 대상 없음, 숨김 처리된 게시물 | 404 | 안내 문구 |
| `Validation` | 입력 형식 오류 | 422 | 입력 칸 아래 오류 문구 |
| `Conflict` | 이미 가입한 이메일, 중복 관심 표시 | 409 | 안내 문구 |
| 그 밖의 오류 | 저장소·외부 서비스 실패 | 500 | "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." |

- 유스케이스는 위 오류 종류를 발생시키고, API 미들웨어 한 곳에서 상태 코드와 `{ code, message }` 본문으로 변환한다.
- 거부 응답 본문에는 대상 데이터를 넣지 않는다.
- 500 응답에는 내부 오류 메시지를 넣지 않고 서버 로그에만 기록한다. 로그에 비밀번호, 세션 값, 연락처를 기록하지 않는다.
- 승인 메일: 승인 처리를 저장한 뒤 발송한다. 발송이 실패해도 승인은 유지하고, 응답에 발송 실패 여부를 넣어 관리자 화면에 표시한다.
- 사진 여러 장 업로드: 한 장씩 처리한다. 일부가 실패하면 성공한 장수와 실패 사실을 함께 표시한다(시안 동작 유지).
- 탈퇴: 프로필 사진 삭제 → 인증 계정 삭제 → 회원 행 삭제 순서로 실행한다. 게시물과 회비 기록의 작성자 참조는 DB 외래키 규칙으로 NULL이 된다. 각 단계는 대상이 이미 없으면 성공으로 처리해, 중간에 실패한 탈퇴를 다시 실행할 수 있게 한다.

## 7. 테스트 전략

### 배치

- 패키지마다 `src`와 나란한 `test` 폴더를 두고, `src`와 같은 경로 구조로 테스트 파일을 둔다. 예: `src/application/usecases/members/approve-member.ts`의 테스트는 `test/application/usecases/members/approve-member.test.ts`다.
- `src` 안에는 테스트 파일과 테스트용 구현을 두지 않는다.
- `core/test/support`에 인메모리 구현, 테스트 데이터 생성 함수, 저장소 계약 테스트를 둔다. `infra`와 `api`의 테스트가 가져다 쓰고, 운영 빌드에는 포함하지 않는다.
- Supabase 로컬 스택이 필요한 테스트는 `test/integration`에 둔다.

### 대상과 방법

| 대상 | 위치 | 방법 | Docker |
|---|---|---|---|
| 권한 정책, 유스케이스 | `core/test` | 인메모리 구현으로 단위 테스트 | 불필요 |
| Drizzle 저장소 | `infra/test/db` | 저장소 계약 테스트를 PGlite에서 실행. 같은 계약 테스트를 `core/test`에서 인메모리 구현에도 실행해 두 구현의 동작을 일치시킨다 | 불필요 |
| API | `api/test` | Hono의 `app.request`에 인메모리 구현을 전달해 요청·응답 확인 | 불필요 |
| migration | `infra/test/db` | PGlite에 적용한 뒤 모든 테이블의 RLS 활성 여부 확인 | 불필요 |
| Supabase 어댑터, SMTP | `infra/test/integration` | 로컬 스택 대상 통합 테스트 | 필요 |

- `pnpm test`: Docker와 비밀값 없이 위 표의 앞 네 종류를 실행한다. 공개 저장소의 CI에서 실행한다.
- `pnpm test:integration`: Supabase 로컬 스택이 실행 중일 때만 실행한다.
- 역할 표 테스트: 등록된 전체 라우트에 네 역할로 요청을 보내 허용·거부 결과를 표로 출력한다. 이 출력이 완료 기준 "승인 전 사용자가 명부·연락처를 API로도 조회 불가"의 증빙이다. 허용 역할 선언이 없는 라우트가 있으면 실패한다.
- 필드 노출 테스트: `anon`과 `pending`이 받는 응답에 이름, 연락처, 사진 주소가 없는지 확인한다.
- 테스트 데이터는 가짜 이름과 가짜 연락처만 사용한다.

## 8. 구현 순서

1. 작업 공간 구성: pnpm workspace, 앱 2개와 패키지 3개, 패키지별 `src`·`test` 폴더, 의존 방향 lint, Tailwind 설정과 테마 토큰, `pnpm test` 실행.
2. `core`: viewer, 권한 정책 표, 저장소 인터페이스, 인메모리 구현, 역할 표 테스트.
3. 가입 → 로그인 → 관리자 승인 → 명부 조회. `core` → `infra` → `api` → `web` 순서로 만들고 로컬 스택에서 확인한다. 화면은 시안과 대조한다.
4. 동문 소식, Co-up.
5. 활동사진과 프로필 사진(서명 주소 업로드).
6. 정관, 회비.
7. 관리자 기능(관리자 지정, 게시물 숨김·삭제, CSV 내보내기)과 탈퇴.
8. 메일: SMTP `Mailer`, 비밀번호 재설정, 승인 메일.
9. 첫 배포: GitHub 저장소, Vercel, Supabase 클라우드 프로젝트, Preview·Production 환경변수 분리, 프로젝트 정지 방지용 일 1회 DB 조회.

## 9. 구현 시 확인할 항목

- Vercel 프로젝트 하나에서 모노레포의 정적 web과 Hono 함수를 함께 배포하는 설정. 첫 배포에서 실제로 확인한다.
- PGlite에서 Drizzle migration과 RLS 구문이 Supabase Postgres와 같게 동작하는지. 다르면 저장소 계약 테스트 대상을 로컬 스택의 Postgres로 바꾼다.
- Supabase 로컬 스택에서 제외할 서비스 목록.
- 서명 주소의 만료 시간과 브라우저 이미지 캐시 동작.
- 발신 도메인에 SPF 레코드가 없는 상태에서 Gmail SMTP로 보낸 메일이 수신 측에서 스팸으로 분류되는지.
- Tailwind 테마 토큰으로 옮긴 `light-dark()` 색이 라이트·다크 테마에서 시안과 같은 값으로 표시되는지.

## 10. 알려진 이슈와 보류 항목

- 관리자 로그인에 OTP 2단계 인증이 없다. 관리자 계정은 전체 명부 조회와 CSV 내보내기가 가능하다.
- 관리자 행위 감사 로그를 만들지 않는다.
- DB 백업과 운영 계정 2단계 인증은 1차 완료 후 도입을 검토한다. 실제 동문이 가입하기 전에 백업 여부를 다시 확인한다.
- 봇 차단(Turnstile)은 보류한다.
- 메일 앱 비밀번호가 Supabase 인증 메일 설정과 API 환경변수 두 곳에 저장된다.

## 11. 열린 질문

- 가입 신청이 들어왔을 때 관리자에게 알림 메일을 보낼지. 확정된 것은 승인 시 메일 발송이고, 관리 탭 배지는 개발 요청서 3-3의 최소 요구다.
- Preview 배포가 사용할 DB를 따로 둘지.
- 가입 동의문의 운영 주체와 처리 위탁 업체 표기.
