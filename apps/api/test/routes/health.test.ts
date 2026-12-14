import { healthResponseSchema } from '@gmep-hej/contracts';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';

describe('GET /api/health', () => {
  it('200과 health 응답 스키마에 맞는 본문을 반환한다', async () => {
    const app = createApp({});

    const res = await app.request('/api/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(await res.json())).toEqual({ status: 'ok' });
  });
});
