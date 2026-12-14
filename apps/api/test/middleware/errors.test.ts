import { errorBodySchema } from '@gmep-hej/contracts';
import { Conflict, Forbidden, NotFound, Unauthenticated, Validation } from '@gmep-hej/core';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import type { AppLogger } from '../../src/deps';
import { createErrorHandler, internalErrorMessage, notFoundHandler } from '../../src/middleware/errors';

function appThrowing(error: unknown) {
  const logged: Record<string, unknown>[] = [];
  const logger: AppLogger = { error: (entry) => logged.push({ ...entry }) };
  const app = new Hono()
    .get('/boom', () => {
      throw error;
    })
    .onError(createErrorHandler(logger))
    .notFound(notFoundHandler);
  return { app, logged };
}

describe('오류 변환', () => {
  it.each([
    [new Unauthenticated(), 401, 'unauthenticated'],
    [new Forbidden('승인 대기 중입니다.'), 403, 'forbidden'],
    [new NotFound(), 404, 'not_found'],
    [new Validation(), 422, 'validation'],
    [new Conflict('이미 가입한 이메일입니다.'), 409, 'conflict'],
  ] as const)('%s → %i', async (error, status, code) => {
    const { app, logged } = appThrowing(error);

    const res = await app.request('/boom');
    const body = await res.json();

    expect(res.status).toBe(status);
    expect(body).toEqual({ code, message: error.message });
    expect(errorBodySchema.parse(body)).toEqual(body);
    expect(logged).toEqual([]);
  });

  it('Validation의 issues는 칸 이름별 첫 문구로 fields에 넣는다', async () => {
    const { app } = appThrowing(
      new Validation('입력 값을 확인해 주세요.', [
        { path: 'email', message: '이메일 형식이 아닙니다.' },
        { path: 'email', message: '두 번째 문구' },
        { path: 'password', message: '8자 이상 입력해 주세요.' },
      ]),
    );

    const res = await app.request('/boom');

    expect(await res.json()).toEqual({
      code: 'validation',
      message: '입력 값을 확인해 주세요.',
      fields: { email: '이메일 형식이 아닙니다.', password: '8자 이상 입력해 주세요.' },
    });
  });

  it('그 밖의 오류는 500과 고정 문구로 응답하고 내부 메시지는 로그에만 기록한다', async () => {
    const { app, logged } = appThrowing(new Error('connection refused: db-host:5432 secret-detail'));

    const res = await app.request('/boom?email=member1@example.test', {
      headers: { cookie: 'hej_session=secret-cookie-value', authorization: 'Bearer secret-token' },
    });
    const text = await res.text();

    expect(res.status).toBe(500);
    expect(JSON.parse(text)).toEqual({ code: 'internal', message: internalErrorMessage });
    expect(text).not.toContain('secret-detail');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ method: 'GET', path: '/boom', message: expect.stringContaining('secret-detail') });
    const log = JSON.stringify(logged);
    expect(log).not.toContain('secret-cookie-value');
    expect(log).not.toContain('secret-token');
    expect(log).not.toContain('member1@example.test');
  });

  it('Error가 아닌 값을 던져도 500 고정 문구로 응답한다', async () => {
    const { app } = appThrowing('plain string');

    const res = await app.request('/boom');

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: 'internal', message: internalErrorMessage });
  });

  it('없는 경로는 오류 본문 형식의 404', async () => {
    const { app } = appThrowing(new Error('unused'));

    const res = await app.request('/nowhere');

    expect(res.status).toBe(404);
    expect(errorBodySchema.parse(await res.json())).toMatchObject({ code: 'not_found' });
  });
});
