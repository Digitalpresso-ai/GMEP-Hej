import { errorBodySchema, loginRequestSchema } from '@gmep-hej/contracts';
import { roles, Unauthenticated } from '@gmep-hej/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { noContent, type RouteModule } from '../src/routes/registrar';
import {
  createTestApi,
  expectedDeniedStatus,
  formatRoleMatrix,
  runRoleMatrix,
  undeclaredRoutes,
  type RoleMatrixRow,
} from './support';

// 완료 기준 "승인 전 사용자가 명부·연락처를 API로도 조회 불가"의 증빙. 앱에 라우트를 추가하면 수정 없이 포함된다.

describe('역할 표: 등록된 모든 라우트 × 역할 4종', () => {
  let rows: RoleMatrixRow[];

  beforeAll(async () => {
    rows = await runRoleMatrix(() => createTestApi());
    console.log(`\n${formatRoleMatrix(rows)}\n`);
  });

  it('Hono에 등록된 경로와 선언 목록이 같다(선언 없이 등록된 라우트가 없다)', () => {
    const api = createTestApi();
    const registered = new Set(api.app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path}`));

    expect(undeclaredRoutes(api)).toEqual([]);
    expect([...registered].sort()).toEqual(api.routes.map((r) => `${r.method} ${r.path}`).sort());
    expect(api.routes.length).toBeGreaterThan(0);
  });

  it('선언 없이 Hono에 직접 등록한 라우트를 찾아낸다', () => {
    const api = createTestApi();
    api.app.get('/api/raw', (c) => c.json({ leaked: true }));
    api.app.all('/api/raw-all', (c) => c.json({ leaked: true }));

    expect(undeclaredRoutes(api)).toEqual(['ALL /api/raw-all', 'GET /api/raw']);
  });

  it('허용·거부가 권한 정책 표와 일치한다', () => {
    const mismatches = rows.flatMap(({ route, cells }) =>
      roles
        .filter((role) => cells[role].allowed !== cells[role].expected)
        .map((role) => `${route.method} ${route.path} ${role}: ${cells[role].status}`),
    );

    expect(mismatches).toEqual([]);
  });

  it('거부는 비로그인 401, 그 밖의 역할 403(비밀값을 요구하는 공개 경로는 모두 401)이고 본문에는 오류 본문만 있다', () => {
    for (const { route, cells } of rows) {
      for (const role of roles) {
        const cell = cells[role];
        if (cell.allowed) continue;
        const where = `${route.method} ${route.path} ${role}`;
        expect(cell.status, where).toBe(expectedDeniedStatus(route, role));
        expect(Object.keys(errorBodySchema.parse(cell.body)).sort(), where).toEqual(['code', 'message']);
      }
    }
  });

  it('허용된 요청은 500으로 끝나지 않는다', () => {
    const failures = rows.flatMap(({ route, cells }) =>
      roles.filter((role) => cells[role].status >= 500).map((role) => `${route.method} ${route.path} ${role}`),
    );

    expect(failures).toEqual([]);
  });
});

describe('runRoleMatrix / formatRoleMatrix', () => {
  it('거부와 422를 구분해 표에 적는다', async () => {
    const modules: RouteModule[] = [
      (r) =>
        r.route({
          method: 'POST',
          path: '/members/:id/probe',
          action: 'admin.approveMember',
          body: loginRequestSchema,
          response: noContent,
          handler: () => {},
        }),
    ];

    const rows = await runRoleMatrix(() => createTestApi({ modules }));

    expect(formatRoleMatrix(rows).split('\n')).toEqual([
      '| route                       | access              | anon  | pending | approved | admin |',
      '|-----------------------------|---------------------|-------|---------|----------|-------|',
      '| POST /api/members/:id/probe | admin.approveMember | X 401 | X 403   | X 403    | O 422 |',
    ]);
  });

  it('비밀값을 요구하는 공개 경로는 비밀값 없이 모든 역할이 401이어야 일치로 적는다', async () => {
    const modules: RouteModule[] = [
      (r) =>
        r.publicRoute({
          method: 'GET',
          path: '/probe-secret',
          reason: '테스트용',
          requiresSecret: 'PROBE_SECRET',
          response: noContent,
          handler: () => {
            throw new Unauthenticated();
          },
        }),
    ];

    const rows = await runRoleMatrix(() => createTestApi({ modules }));

    expect(formatRoleMatrix(rows).split('\n')[2]).toBe(
      '| GET /api/probe-secret | 공개(PROBE_SECRET) | X 401 | X 401   | X 401    | X 401 |',
    );
    expect(rows[0]!.route.access).toEqual({ kind: 'public', reason: '테스트용', requiresSecret: 'PROBE_SECRET' });
  });

  it('비밀값을 요구하는 공개 경로가 비밀값 없이 허용되면 불일치로 적는다', async () => {
    const modules: RouteModule[] = [
      (r) =>
        r.publicRoute({
          method: 'GET',
          path: '/probe-open',
          reason: '테스트용',
          requiresSecret: 'PROBE_SECRET',
          response: noContent,
          handler: () => {},
        }),
    ];

    const rows = await runRoleMatrix(() => createTestApi({ modules }));

    expect(rows[0]!.cells.anon).toMatchObject({ status: 204, allowed: true, expected: false });
    expect(formatRoleMatrix(rows)).toContain('O 204 (불일치)');
  });
});
