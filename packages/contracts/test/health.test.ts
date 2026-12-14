import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '../src/health';

describe('healthResponseSchema', () => {
  it('status가 ok인 응답을 통과시킨다', () => {
    expect(healthResponseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' });
  });

  it('스키마에 없는 필드를 결과에서 제외한다', () => {
    expect(healthResponseSchema.parse({ status: 'ok', secret: 'x' })).toEqual({ status: 'ok' });
  });

  it('status가 ok가 아니면 거부한다', () => {
    expect(healthResponseSchema.safeParse({ status: 'down' }).success).toBe(false);
  });
});
