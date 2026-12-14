import { cohortListResponseSchema } from '@gmep-hej/contracts';
import { fixtureCohorts, makeCohort } from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { createTestApi } from '../support';

describe('GET /api/cohorts', () => {
  it.each(['anon', 'pending', 'approved', 'admin'] as const)('%s도 가입 화면의 기수 선택지를 받는다', async (role) => {
    const t = createTestApi();

    const res = await t.request(role, 'GET', '/api/cohorts');

    expect(res.status).toBe(200);
    expect(cohortListResponseSchema.parse(await res.json())).toEqual(fixtureCohorts);
  });

  it('sortOrder 순서로 돌려준다', async () => {
    const t = createTestApi({ cohorts: [makeCohort(3, { sortOrder: 9 }), makeCohort(4, { sortOrder: 1 })] });

    const res = await t.request('anon', 'GET', '/api/cohorts');

    expect(cohortListResponseSchema.parse(await res.json()).map((c) => c.id)).toEqual(['cohort-4', 'cohort-3']);
  });
});
