import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import handler, { app, createVercelApp } from '../src/vercel';

describe('Vercel 진입 파일', () => {
  let server: Server | undefined;

  afterEach(async () => {
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    server = undefined;
  });

  it('환경변수 없이 만든 앱에서 /api/health가 200', async () => {
    const res = await createVercelApp({}).fetch(new Request('https://app.example.test/api/health'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('CRON_SECRET 없이 만든 앱에서 /api/cron/keepalive는 비밀값 헤더가 있어도 401', async () => {
    const res = await createVercelApp({}).fetch(
      new Request('https://app.example.test/api/cron/keepalive', { headers: { authorization: 'Bearer ' } }),
    );

    expect(res.status).toBe(401);
  });

  it('모듈이 만든 앱도 /api/health에 200으로 응답한다', async () => {
    const res = await app.fetch(new Request('https://app.example.test/api/health'));

    expect(res.status).toBe(200);
  });

  it('default export는 Node.js (req, res) 처리 함수로 동작한다', async () => {
    server = createServer(handler);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    const res = await fetch(`http://127.0.0.1:${port}/api/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });
});
