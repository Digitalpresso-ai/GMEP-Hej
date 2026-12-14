import { errorBodySchema, loginRequestSchema, memberCardSchema } from '@gmep-hej/contracts';
import { roles, type Action, type Role } from '@gmep-hej/core';
import { describe, expect, it } from 'vitest';
import { withNulls } from '../../src/routes/nullable';
import { noContent, textBody, type RouteModule } from '../../src/routes/registrar';
import { createTestApi, roleMembers } from '../support';

// 역할 수준별 행동 하나씩. 소유 조건 행동은 역할만 확인하고 소유 판정은 유스케이스가 한다.
const levels: { label: string; action: Action; allowed: readonly Role[] }[] = [
  { label: '누구나', action: 'cohort.list', allowed: ['anon', 'pending', 'approved', 'admin'] },
  { label: '로그인 회원', action: 'auth.signOut', allowed: ['pending', 'approved', 'admin'] },
  { label: '승인 동문', action: 'member.list', allowed: ['approved', 'admin'] },
  { label: '관리자', action: 'admin.approveMember', allowed: ['admin'] },
  { label: '소유 조건(승인 동문 이상)', action: 'news.update', allowed: ['approved', 'admin'] },
];

describe('route: 핸들러 실행 전 역할 확인', () => {
  for (const level of levels) {
    describe(`${level.label} (${level.action})`, () => {
      it.each(roles)('%s', async (role) => {
        let calls = 0;
        const module: RouteModule = (r) =>
          r.route({
            method: 'POST',
            path: '/probe',
            action: level.action,
            body: loginRequestSchema,
            response: noContent,
            handler: () => {
              calls += 1;
            },
          });
        const t = createTestApi({ modules: [module] });

        const res = await t.request(role, 'POST', '/api/probe', {
          body: { email: 'probe@example.test', password: 'x' },
        });

        if (level.allowed.includes(role)) {
          expect(res.status).toBe(204);
          expect(calls).toBe(1);
        } else {
          expect(res.status).toBe(role === 'anon' ? 401 : 403);
          expect(calls).toBe(0);
          expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
        }
      });
    });
  }

  it('거부는 입력 검증보다 먼저 일어나 입력 오류 정보를 돌려주지 않는다', async () => {
    const t = createTestApi({
      modules: [
        (r) =>
          r.route({
            method: 'POST',
            path: '/probe',
            action: 'admin.approveMember',
            body: loginRequestSchema,
            response: noContent,
            handler: () => {},
          }),
      ],
    });

    const res = await t.request('approved', 'POST', '/api/probe', { body: { email: 'not-email' } });

    expect(res.status).toBe(403);
    expect(await res.json()).not.toHaveProperty('fields');
  });
});

describe('route: 입력 검증과 응답 변환', () => {
  function appWith(module: RouteModule) {
    return createTestApi({ modules: [module] });
  }

  it('본문이 스키마에 맞지 않으면 422와 칸 이름별 fields', async () => {
    const t = appWith((r) =>
      r.route({
        method: 'POST',
        path: '/login-like',
        action: 'auth.signIn',
        body: loginRequestSchema,
        response: noContent,
        handler: () => {},
      }),
    );

    const res = await t.request('anon', 'POST', '/api/login-like', { body: { email: 'not-email', password: '' } });
    const body = errorBodySchema.parse(await res.json());

    expect(res.status).toBe(422);
    expect(body.code).toBe('validation');
    expect(Object.keys(body.fields ?? {}).sort()).toEqual(['email', 'password']);
  });

  it('본문이 없거나 JSON이 아니면 422', async () => {
    const t = appWith((r) =>
      r.route({
        method: 'POST',
        path: '/login-like',
        action: 'auth.signIn',
        body: loginRequestSchema,
        response: noContent,
        handler: () => {},
      }),
    );

    const empty = await t.request('anon', 'POST', '/api/login-like');
    const broken = await t.app.request('/api/login-like', {
      method: 'POST',
      headers: { origin: t.deps.config.appOrigin, 'content-type': 'application/json' },
      body: '{broken',
    });

    expect(empty.status).toBe(422);
    expect(broken.status).toBe(422);
  });

  it('핸들러는 parse된 입력을 받는다(앞뒤 공백 제거, 소문자 변환)', async () => {
    let received: unknown;
    const t = appWith((r) =>
      r.route({
        method: 'POST',
        path: '/login-like',
        action: 'auth.signIn',
        body: loginRequestSchema,
        response: noContent,
        handler: ({ body }) => {
          received = body;
        },
      }),
    );

    await t.request('anon', 'POST', '/api/login-like', {
      body: { email: '  Member1@Example.TEST ', password: 'pw', extra: 'dropped' },
    });

    expect(received).toEqual({ email: 'member1@example.test', password: 'pw' });
  });

  it('응답 스키마에 없는 필드(연락처 등)는 응답에서 제외된다', async () => {
    const member = roleMembers.approved;
    const t = appWith((r) =>
      r.route({
        method: 'GET',
        path: '/card',
        action: 'member.list',
        response: memberCardSchema,
        handler: () => ({
          ...member,
          ...withNulls(member, ['company', 'title', 'field', 'city', 'offer']),
          cohortLabel: 'Hej 1기 (2026)',
          photoUrl: null,
        }),
      }),
    );

    const res = await t.request('approved', 'GET', '/api/card');
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(Object.keys(memberCardSchema.shape).sort());
    for (const hidden of ['email', 'phone', 'link', 'bio', 'promo', 'status', 'isAdmin', 'photoPath']) {
      expect(body).not.toHaveProperty(hidden);
    }
  });

  it('핸들러 반환 값이 응답 스키마와 맞지 않으면 값 없이 경로만 로그에 남기고 500', async () => {
    const t = appWith((r) =>
      r.route({
        method: 'GET',
        path: '/card',
        action: 'member.list',
        response: memberCardSchema,
        handler: () => ({ id: 'member-2', name: '회원2' }) as never,
      }),
    );

    const res = await t.request('approved', 'GET', '/api/card');

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual(expect.objectContaining({ code: 'internal' }));
    expect(String(t.logged[0]?.message)).toContain('GET /api/card');
    expect(JSON.stringify(t.logged)).not.toContain('회원2');
  });

  it('textBody 응답은 문자열을 지정한 Content-Type으로 보내고 핸들러가 추가한 헤더를 유지한다', async () => {
    const t = appWith((r) =>
      r.route({
        method: 'GET',
        path: '/export',
        action: 'member.list',
        response: textBody('text/csv; charset=utf-8'),
        handler: ({ hono }) => {
          hono.header('Content-Disposition', 'attachment; filename="probe.csv"');
          return 'a,b\r\n';
        },
      }),
    );

    const res = await t.request('approved', 'GET', '/api/export');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="probe.csv"');
    expect(await res.text()).toBe('a,b\r\n');
  });

  it('textBody 핸들러가 문자열이 아닌 값을 돌려주면 값 없이 500', async () => {
    const t = appWith((r) =>
      r.route({
        method: 'GET',
        path: '/export',
        action: 'member.list',
        response: textBody('text/csv; charset=utf-8'),
        handler: () => ({ name: '회원2' }) as never,
      }),
    );

    const res = await t.request('approved', 'GET', '/api/export');

    expect(res.status).toBe(500);
    expect(JSON.stringify(t.logged)).not.toContain('회원2');
  });

  it('status 201과 경로 변수, 쿼리 스키마를 지원한다', async () => {
    const t = appWith((r) =>
      r.route({
        method: 'POST',
        path: '/items/:id',
        action: 'news.create',
        response: memberCardSchema.pick({ id: true, name: true }),
        status: 201,
        handler: ({ params }) => ({ id: params.id, name: '새 항목' }),
      }),
    );

    const res = await t.request('approved', 'POST', '/api/items/item-7');

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: 'item-7', name: '새 항목' });
  });

  it('session.set과 session.clear는 세션 쿠키를 설정·삭제한다', async () => {
    const t = appWith((r) => {
      r.route({
        method: 'POST',
        path: '/sign-in',
        action: 'auth.signIn',
        response: noContent,
        handler: ({ session }) => session.set({ token: 'issued' }),
      });
      r.route({
        method: 'POST',
        path: '/sign-out',
        action: 'auth.signOut',
        response: noContent,
        handler: ({ session }) => {
          expect(session.current).not.toBeNull();
          session.clear();
        },
      });
    });

    const signIn = await t.request('anon', 'POST', '/api/sign-in');
    const signOut = await t.request('pending', 'POST', '/api/sign-out');

    expect(signIn.headers.get('set-cookie')).toMatch(/^__Host-hej_session=[A-Za-z0-9_-]+; Max-Age=3600/);
    expect(signOut.headers.get('set-cookie')).toMatch(/^__Host-hej_session=; Max-Age=0/);
  });

  it('같은 메서드·경로를 두 번 선언하면 앱을 만들 때 오류를 발생시킨다', () => {
    const route: RouteModule = (r) =>
      r.publicRoute({ method: 'GET', path: '/dup', reason: '테스트', response: noContent, handler: () => {} });

    expect(() => createTestApi({ modules: [route, route] })).toThrow('GET /api/dup');
  });

  it('action은 생략할 수 없고 공개 라우트에는 action을 넣을 수 없다(타입 검사)', () => {
    const module: RouteModule = (r) => {
      // @ts-expect-error action이 없다
      r.route({ method: 'GET', path: '/a', response: noContent, handler: () => {} });
      // @ts-expect-error 정책 표에 없는 행동이다
      r.route({ method: 'GET', path: '/b', action: 'member.unknown', response: noContent, handler: () => {} });
      // @ts-expect-error 공개 라우트는 action 대신 reason을 쓴다
      r.publicRoute({ method: 'GET', path: '/c', action: 'news.list', reason: 'x', response: noContent, handler: () => {} });
    };

    expect(module).toBeTypeOf('function');
  });

  it('선언 목록에 메서드, 전체 경로, 접근 선언을 기록한다', () => {
    const t = appWith((r) => {
      r.route({ method: 'GET', path: '/members', action: 'member.list', response: noContent, handler: () => {} });
      r.publicRoute({ method: 'GET', path: '/open', reason: '테스트용 공개', response: noContent, handler: () => {} });
    });

    expect(t.routes).toEqual([
      {
        method: 'GET',
        path: '/api/members',
        access: { kind: 'action', action: 'member.list', allowedRoles: ['approved', 'admin'] },
      },
      { method: 'GET', path: '/api/open', access: { kind: 'public', reason: '테스트용 공개' } },
    ]);
  });
});
