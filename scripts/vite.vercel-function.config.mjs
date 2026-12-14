// API 함수 번들 설정. build-vercel-output.mjs가 apps/web의 vite로 이 파일을 실행한다.
// 내부 패키지는 확장자 없는 상대 import를 쓰는 TypeScript 소스를 그대로 exports로 노출한다.
// Node.js가 이 소스를 직접 불러올 수 없으므로 함수 진입 파일과 모든 의존성을 ESM 파일 하나로 묶는다.
// vite 패키지는 루트에 설치돼 있지 않아 이 파일은 vite를 import하지 않고 설정 객체만 내보낸다.
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const outDir = process.env.VERCEL_FUNCTION_OUT_DIR;
if (!outDir) throw new Error('VERCEL_FUNCTION_OUT_DIR가 없습니다. build-vercel-output.mjs로 실행합니다.');

export default {
  root: repoRoot,
  publicDir: false,
  logLevel: 'warn',
  ssr: {
    target: 'node',
    // node_modules가 함수 폴더에 들어가지 않으므로 Node 내장 모듈 외에는 모두 번들에 포함한다.
    noExternal: true,
  },
  build: {
    ssr: fileURLToPath(new URL('../apps/api/src/vercel.ts', import.meta.url)),
    outDir,
    emptyOutDir: true,
    target: 'node24',
    minify: false,
    sourcemap: true,
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        format: 'esm',
        entryFileNames: 'index.mjs',
        codeSplitting: false,
      },
    },
  },
};
