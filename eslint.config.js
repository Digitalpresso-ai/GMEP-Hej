import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// ---------------------------------------------------------------------------
// 의존 방향 (.devharness/04-architecture/architecture.md 2절)
//   web → contracts / api → core·infra·contracts / infra → core / core → 없음 / contracts → zod만
//   core 안에서 domain은 application을 import하지 않는다.
//   src 코드는 test 코드를 import하지 않는다.
// no-restricted-imports는 같은 파일에 여러 설정이 겹치면 마지막 설정만 적용되므로,
// 파일 범위마다 적용할 패턴 전체를 모아 한 번에 지정한다.
// ---------------------------------------------------------------------------

const packages = {
  web: { dir: 'apps/web', allowed: ['contracts'] },
  api: { dir: 'apps/api', allowed: ['core', 'infra', 'contracts'] },
  core: { dir: 'packages/core', allowed: [] },
  infra: { dir: 'packages/infra', allowed: ['core'] },
  contracts: { dir: 'packages/contracts', allowed: [] },
};

const sourceFiles = '**/*.{ts,tsx,js,jsx,mts,cts}';

// 상대 경로로 다른 앱·패키지 폴더에 접근하는 import. 패키지 이름 규칙을 우회하지 못하게 한다.
const noCrossPackageRelative = {
  regex: String.raw`^\.{1,2}/(.*/)?(apps|packages)/`,
  message: '다른 앱·패키지는 상대 경로가 아니라 @gmep-hej/* 패키지 이름으로 import합니다.',
};

const noTestFromSrc = [
  {
    regex: String.raw`^\.{1,2}/(.*/)?test(/|$)`,
    message: 'src 코드는 test 코드를 import하지 않습니다.',
  },
  {
    group: ['@gmep-hej/*/test-support', '@gmep-hej/*/test-support/*'],
    message: 'src 코드는 test-support를 import하지 않습니다. 테스트 코드에서만 사용합니다.',
  },
];

const coreSrcNoExternal = {
  regex: String.raw`^(?!\.)`,
  message: 'core는 외부 패키지를 import하지 않습니다(런타임 의존성 없음).',
};

const contractsSrcOnlyZod = {
  regex: String.raw`^(?!zod(/|$)|\.)`,
  message: 'contracts는 zod 외의 패키지를 import하지 않습니다.',
};

const domainNoApplication = {
  regex: String.raw`(^|/)application(/|$)`,
  message: 'core의 domain은 application을 import하지 않습니다.',
};

function internalPackagePattern(name) {
  const { allowed } = packages[name];
  const forbidden = Object.keys(packages).filter((other) => other !== name && !allowed.includes(other));
  const allowedText = allowed.length > 0 ? allowed.join(', ') : '없음';
  return {
    group: forbidden.flatMap((other) => [`@gmep-hej/${other}`, `@gmep-hej/${other}/*`]),
    message: `${name}가 import할 수 있는 내부 패키지: ${allowedText}`,
  };
}

function restrict(files, patterns) {
  return { files, rules: { 'no-restricted-imports': ['error', { patterns }] } };
}

const dependencyRules = Object.entries(packages).flatMap(([name, { dir }]) => {
  const base = [noCrossPackageRelative, internalPackagePattern(name)];
  const src = [...base, ...noTestFromSrc];
  if (name === 'core') src.push(coreSrcNoExternal);
  if (name === 'contracts') src.push(contractsSrcOnlyZod);

  const configs = [restrict([`${dir}/${sourceFiles}`], base), restrict([`${dir}/src/${sourceFiles}`], src)];
  if (name === 'core') {
    configs.push(restrict([`${dir}/src/domain/${sourceFiles}`], [...src, domainNoApplication]));
  }
  return configs;
});

export default defineConfig([
  globalIgnores(['**/node_modules/', '**/dist/', '**/coverage/', 'docs/', '.devharness/']),

  js.configs.recommended,
  tseslint.configs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: { ...globals.browser },
    },
  },

  ...dependencyRules,
]);
