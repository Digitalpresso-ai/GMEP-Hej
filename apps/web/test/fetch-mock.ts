import { vi } from 'vitest';

export type FetchCall = { url: string; method: string; body: unknown; init: RequestInit | undefined };

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const noContent = () => new Response(null, { status: 204 });

/** 전역 fetch를 바꾸고, 호출을 주소·메서드·JSON 본문으로 읽기 쉽게 돌려준다. */
export function stubFetch(impl: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => impl(String(input), init));
  vi.stubGlobal('fetch', fn);
  const calls = (): FetchCall[] =>
    fn.mock.calls.map(([input, init]) => ({
      url: String(input),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body,
      init,
    }));
  return { fn, calls };
}
