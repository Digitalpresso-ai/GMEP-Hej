// Vercel Build Output API의 config.json(라우팅, 응답 헤더, cron)과 함수 설정을 만든다.
// 빌드 스크립트(build-vercel-output.mjs)가 쓰고, 값이 맞는지 확인할 때도 이 파일을 불러 쓴다.

/** 함수 리전. DB(Supabase)가 서울 리전이다. */
export const functionRegions = ['icn1'];

/** Build Output API의 Node.js 런타임 이름. 로컬·CI와 같은 Node 24를 쓴다. */
export const functionRuntime = 'nodejs24.x';

/** 함수 폴더 이름. .vercel/output/functions/api.func는 /api 경로가 된다. */
export const functionName = 'api';

/**
 * 프로젝트 정지 방지용 하루 1회 호출. 시각은 UTC이고 18시는 한국 시간 03시다.
 * Hobby 플랜은 하루 1회까지 허용하고 지정한 시(hour) 안의 임의 시각에 호출한다.
 */
export const crons = [{ path: '/api/cron/keepalive', schedule: '0 18 * * *' }];

/** apps/web/index.html이 불러오는 웹 폰트 CSS와 폰트 파일의 출처 */
const fontStyleOrigins = ['https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'];
const fontFileOrigins = ['https://cdn.jsdelivr.net', 'https://fonts.gstatic.com'];

/**
 * 사진 업로드(서명 업로드 주소로 PUT)와 조회(서명 조회 주소의 img)에 쓰는 Supabase Storage 출처.
 * 프로젝트마다 주소가 달라 빌드 시점의 SUPABASE_URL에서 origin만 꺼낸다. 와일드카드(*.supabase.co)를 쓰면
 * 다른 Supabase 프로젝트로도 요청을 보낼 수 있게 되므로 쓰지 않는다.
 * 값이 없거나 주소가 아니면 null을 돌려준다. 이때 CSP에 Storage 출처가 없어 사진이 표시되지 않는다.
 */
export function storageOriginFrom(env) {
  const raw = env.SUPABASE_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy(storageOrigin) {
  const storage = storageOrigin ? [storageOrigin] : [];
  const directives = {
    'default-src': ["'self'"],
    // 인라인 스크립트와 eval을 허용하지 않는다. Vite 빌드는 외부 모듈 파일 하나만 불러온다.
    'script-src': ["'self'"],
    'style-src': ["'self'", ...fontStyleOrigins],
    'font-src': ["'self'", ...fontFileOrigins],
    // data:와 blob:은 CSS의 data URI와 업로드 전 미리보기(createObjectURL)에 쓴다.
    'img-src': ["'self'", 'data:', 'blob:', ...storage],
    'connect-src': ["'self'", ...storage],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

export function securityHeaders(storageOrigin) {
  return {
    'Content-Security-Policy': contentSecurityPolicy(storageOrigin),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  };
}

// /api와 /api/...를 뜻한다. /apix 같은 web 경로는 포함하지 않는다.
const apiPath = String.raw`api(?:/.*)?`;

/**
 * 라우팅 순서:
 * 1. web 경로(/api 제외)의 응답에 보안 헤더를 붙인다. API 응답 헤더는 Hono 미들웨어가 붙인다.
 * 2. 해시가 붙은 빌드 파일(/assets/*)은 오래 캐시한다.
 * 3. filesystem: 정적 파일과 함수 경로가 정확히 맞으면 바로 응답한다.
 * 4. /api/*는 Hono 함수로 보낸다. 함수는 원래 요청 경로를 받으므로 Hono의 /api 라우트가 그대로 맞는다.
 * 5. 나머지 web 경로는 SPA이므로 index.html을 돌려준다. 없는 /assets/* 파일은 404로 둔다.
 */
export function buildConfig(env = process.env) {
  return {
    version: 3,
    routes: [
      { src: `^/(?!${apiPath}$).*$`, headers: securityHeaders(storageOriginFrom(env)), continue: true },
      { src: '^/assets/.+$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
      { handle: 'filesystem' },
      { src: `^/${apiPath}$`, dest: `/${functionName}` },
      { src: `^/(?!${apiPath}$|assets/).*$`, dest: '/index.html' },
    ],
    crons,
  };
}

export function functionConfig() {
  return {
    runtime: functionRuntime,
    handler: 'index.mjs',
    launcherType: 'Nodejs',
    shouldAddHelpers: false,
    shouldAddSourcemapSupport: true,
    regions: functionRegions,
  };
}
