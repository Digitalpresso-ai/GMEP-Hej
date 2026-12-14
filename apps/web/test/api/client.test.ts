import { meResponseSchema } from '@gmep-hej/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, FALLBACK_MESSAGE, apiRequest, apiSend } from '../../src/api/client';
import { getMe } from '../../src/api/me';

function stubFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function catchError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('오류가 발생하지 않았습니다.');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('같은 출처로 쿠키를 보내고 성공 응답을 스키마로 parse한다', async () => {
    const fetchMock = stubFetch(async () => json(200, { role: 'approved', memberId: 'm1', status: 'approved', name: '홍길동' }));
    const me = await getMe();
    expect(me).toEqual({ role: 'approved', memberId: 'm1', status: 'approved', name: '홍길동' });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/me');
    expect(init?.credentials).toBe('same-origin');
    expect(init?.method).toBe('GET');
  });

  it('본문을 JSON으로 보낸다', async () => {
    const fetchMock = stubFetch(async () => new Response(null, { status: 204 }));
    await apiSend('/api/auth/logout', { method: 'POST', body: { a: 1 } });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe('{"a":1}');
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('오류 본문을 code·message·fields·status로 옮긴다', async () => {
    stubFetch(async () =>
      json(422, { code: 'validation', message: '입력을 확인해 주세요.', fields: { email: '이메일 형식이 아닙니다.' } }),
    );
    const error = await catchError(apiRequest('/api/me', meResponseSchema));
    expect(error.code).toBe('validation');
    expect(error.message).toBe('입력을 확인해 주세요.');
    expect(error.status).toBe(422);
    expect(error.fields).toEqual({ email: '이메일 형식이 아닙니다.' });
  });

  it('403 오류 문구를 그대로 전달한다', async () => {
    stubFetch(async () => json(403, { code: 'forbidden', message: '승인된 동문만 볼 수 있습니다.' }));
    const error = await catchError(getMe());
    expect(error.code).toBe('forbidden');
    expect(error.message).toBe('승인된 동문만 볼 수 있습니다.');
  });

  it('500 오류는 시안의 저장 실패 문구로 바꾼다', async () => {
    stubFetch(async () => json(500, { code: 'internal', message: 'db down' }));
    const error = await catchError(getMe());
    expect(error.code).toBe('internal');
    expect(error.status).toBe(500);
    expect(error.message).toBe(FALLBACK_MESSAGE);
  });

  it('형식에 맞지 않는 오류 본문은 저장 실패 문구로 바꾼다', async () => {
    stubFetch(async () => new Response('<html>Bad Gateway</html>', { status: 502 }));
    const error = await catchError(getMe());
    expect(error.code).toBe('internal');
    expect(error.status).toBe(502);
    expect(error.message).toBe(FALLBACK_MESSAGE);
  });

  it('성공 응답이 스키마에 맞지 않으면 저장 실패 문구로 바꾼다', async () => {
    stubFetch(async () => json(200, { role: 'owner' }));
    const error = await catchError(getMe());
    expect(error.code).toBe('internal');
    expect(error.message).toBe(FALLBACK_MESSAGE);
  });

  it('성공 응답 본문이 JSON이 아니면 저장 실패 문구로 바꾼다', async () => {
    stubFetch(async () => new Response('ok', { status: 200 }));
    const error = await catchError(getMe());
    expect(error.message).toBe(FALLBACK_MESSAGE);
  });

  it('네트워크 실패는 code network, status 0이다', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    const error = await catchError(getMe());
    expect(error.code).toBe('network');
    expect(error.status).toBe(0);
    expect(error.message).toBe(FALLBACK_MESSAGE);
  });

  it('호출한 쪽이 취소한 요청은 취소 오류를 그대로 전달한다', async () => {
    const controller = new AbortController();
    stubFetch(async () => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(getMe(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('/api/로 시작하지 않는 경로는 거부한다', async () => {
    await expect(apiRequest('https://example.com/x', meResponseSchema)).rejects.toThrow('/api/');
  });
});
