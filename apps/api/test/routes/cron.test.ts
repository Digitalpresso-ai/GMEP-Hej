import { errorBodySchema } from '@gmep-hej/contracts';
import { describe, expect, it, vi } from 'vitest';
import { internalErrorMessage } from '../../src/middleware/errors';
import { isAuthorizedCronRequest } from '../../src/routes/cron';
import { createTestApi } from '../support';

// 테스트 값은 가짜다.
const secret = 'fake-cron-secret-0123456789';
const path = '/api/cron/keepalive';

function setup(cronSecret: string | undefined) {
  const t = createTestApi({ config: cronSecret === undefined ? {} : { cronSecret } });
  const list = vi.spyOn(t.deps.cohorts, 'list');
  const get = (authorization?: string) =>
    t.request('anon', 'GET', path, authorization === undefined ? {} : { headers: { authorization } });
  return { t, list, get };
}

async function expectUnauthenticated(res: Response) {
  expect(res.status).toBe(401);
  expect(errorBodySchema.parse(await res.json()).code).toBe('unauthenticated');
}

describe('GET /api/cron/keepalive', () => {
  it('CRON_SECRET이 설정되지 않았으면 어떤 헤더로도 401이고 DB를 조회하지 않는다', async () => {
    const { list, get } = setup(undefined);

    for (const authorization of [undefined, '', 'Bearer', 'Bearer ', 'Bearer undefined', `Bearer ${secret}`]) {
      await expectUnauthenticated(await get(authorization));
    }
    expect(list).not.toHaveBeenCalled();
  });

  it('Authorization 헤더가 없으면 401이고 DB를 조회하지 않는다', async () => {
    const { list, get } = setup(secret);

    await expectUnauthenticated(await get());
    expect(list).not.toHaveBeenCalled();
  });

  it('값이 틀리거나 형식이 다르면 401이고 DB를 조회하지 않는다', async () => {
    const { list, get } = setup(secret);

    for (const authorization of ['Bearer wrong-value', secret, `bearer ${secret}`, `Bearer  ${secret}`, `Basic ${secret}`]) {
      await expectUnauthenticated(await get(authorization));
    }
    expect(list).not.toHaveBeenCalled();
  });

  it('접두사만 같은 값(짧거나 긴 값)은 401이고 DB를 조회하지 않는다', async () => {
    const { list, get } = setup(secret);

    for (const authorization of [`Bearer ${secret.slice(0, -1)}`, `Bearer ${secret}x`, 'Bearer ']) {
      await expectUnauthenticated(await get(authorization));
    }
    expect(list).not.toHaveBeenCalled();
  });

  it('올바른 값이면 기수 목록을 한 번 조회하고 200 { status: "ok" }만 돌려준다', async () => {
    const { list, get } = setup(secret);

    const res = await get(`Bearer ${secret}`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('DB 조회가 실패하면 500이고 본문에 내부 메시지를 넣지 않는다', async () => {
    const { t, list, get } = setup(secret);
    list.mockRejectedValueOnce(new Error('connection refused to db.example.test'));

    const res = await get(`Bearer ${secret}`);

    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ code: 'internal', message: internalErrorMessage });
    expect(text).not.toContain('db.example.test');
    expect(t.logged).toHaveLength(1);
  });

  it('공개 경로로 선언하고 CRON_SECRET을 요구한다고 기록한다', () => {
    const { t } = setup(secret);

    expect(t.routes.find((route) => route.path === path)?.access).toMatchObject({
      kind: 'public',
      requiresSecret: 'CRON_SECRET',
    });
  });
});

describe('isAuthorizedCronRequest', () => {
  it('비밀값이 빈 문자열이면 빈 Bearer 헤더도 통과하지 못한다', () => {
    expect(isAuthorizedCronRequest('Bearer ', '')).toBe(false);
    expect(isAuthorizedCronRequest('', '')).toBe(false);
    expect(isAuthorizedCronRequest(undefined, undefined)).toBe(false);
  });

  it('정확히 같은 값만 통과한다', () => {
    expect(isAuthorizedCronRequest(`Bearer ${secret}`, secret)).toBe(true);
    expect(isAuthorizedCronRequest(`Bearer ${secret} `, secret)).toBe(false);
  });
});
