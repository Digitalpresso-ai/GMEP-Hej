import type { Cohort, Member, Role } from '@gmep-hej/core';
import {
  createInMemoryDependencies,
  makeAdminMember,
  makeApprovedMember,
  makeMember,
  type InMemoryDependencies,
} from '@gmep-hej/core/test-support';
import { createApi } from '../../src/app';
import type { AppConfig, AppDeps } from '../../src/deps';
import { encodeSession, sessionCookieName } from '../../src/middleware/session-cookie';
import type { HttpMethod, RouteModule } from '../../src/routes/registrar';

export const testConfig: AppConfig = {
  appOrigin: 'https://app.example.test',
  cookieSecure: true,
  sessionMaxAgeSeconds: 3600,
};

/** 역할별 로그인 회원. anon은 회원이 없다. 테스트 데이터는 모두 가짜 값이다. */
export const roleMembers = {
  pending: makeMember(1),
  approved: makeApprovedMember(2),
  admin: makeAdminMember(3),
} as const satisfies Record<Exclude<Role, 'anon'>, Member>;

export const testPassword = 'test-password-1';

export type TestDeps = InMemoryDependencies & { readonly config: AppConfig; readonly logger: NonNullable<AppDeps['logger']> };

/** 요청 주체: 역할 이름(roleMembers의 회원) 또는 임의 회원 ID */
export type As = Role | { readonly memberId: string };

export interface TestRequestOptions {
  /** 지정하면 JSON으로 보낸다. */
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  /** 변경 요청의 Origin. 기본은 testConfig.appOrigin, null이면 보내지 않는다. */
  readonly origin?: string | null;
}

export interface TestApiOptions {
  /** roleMembers에 더해 넣을 회원. 인증 계정도 함께 만든다. */
  readonly members?: readonly Member[];
  readonly cohorts?: readonly Cohort[];
  /** 생략하면 앱의 실제 라우트 전체. 선언 방식 테스트에서 임시 라우트만 등록할 때 쓴다. */
  readonly modules?: readonly RouteModule[];
  readonly config?: Partial<AppConfig>;
}

/**
 * 인메모리 저장소·포트로 앱을 만들고, 회원마다 인증 계정과 세션을 미리 만든다.
 * 예: const t = createTestApi(); const res = await t.request('approved', 'GET', '/api/members');
 */
export function createTestApi(options: TestApiOptions = {}) {
  const members = [...Object.values(roleMembers), ...(options.members ?? [])];
  const logged: Record<string, unknown>[] = [];
  const deps: TestDeps = {
    ...createInMemoryDependencies({ members, cohorts: options.cohorts }),
    config: { ...testConfig, ...options.config },
    logger: { error: (entry) => logged.push({ ...entry }) },
  };
  for (const member of members) deps.auth.addAccount({ id: member.id, email: member.email, password: testPassword });
  const sessions = new Map(members.map((member) => [member.id, deps.auth.createSession(member.id)]));

  const { app, routes } = createApi(deps, options.modules);

  function memberIdOf(as: As): string | null {
    if (typeof as === 'object') return as.memberId;
    return as === 'anon' ? null : roleMembers[as].id;
  }

  /** Cookie 헤더 값. anon이면 undefined. */
  function cookieFor(as: As): string | undefined {
    const memberId = memberIdOf(as);
    if (memberId === null) return undefined;
    const session = sessions.get(memberId) ?? deps.auth.createSession(memberId);
    sessions.set(memberId, session);
    return `${sessionCookieName(deps.config)}=${encodeSession(session)}`;
  }

  function request(as: As, method: HttpMethod, path: string, init: TestRequestOptions = {}): Promise<Response> {
    const headers: Record<string, string> = { ...init.headers };
    const cookie = cookieFor(as);
    if (cookie !== undefined) headers.cookie = cookie;
    const origin = init.origin === undefined ? deps.config.appOrigin : init.origin;
    if (method !== 'GET' && origin !== null) headers.origin = origin;
    let body: string | undefined;
    if (init.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(init.body);
    }
    return Promise.resolve(app.request(path, { method, headers, body }));
  }

  return { app, routes, deps, logged, cookieFor, request };
}

export type TestApi = ReturnType<typeof createTestApi>;
