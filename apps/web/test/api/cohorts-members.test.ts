import { afterEach, describe, expect, it, vi } from 'vitest';
import { listCohorts } from '../../src/api/cohorts';
import { getMemberProfile, listMembers } from '../../src/api/members';
import { json, stubFetch } from '../fetch-mock';
import { COHORTS, MEMBERS, PROFILE } from '../fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cohorts API', () => {
  it('GET /api/cohorts 결과를 sortOrder 순으로 정렬한다', async () => {
    const { calls } = stubFetch(() => json(200, COHORTS));
    const cohorts = await listCohorts();
    expect(cohorts.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(calls()[0]).toMatchObject({ url: '/api/cohorts', method: 'GET' });
  });
});

describe('members API', () => {
  it('GET /api/members로 명부 카드를 받는다', async () => {
    const { calls } = stubFetch(() => json(200, MEMBERS));
    await expect(listMembers()).resolves.toHaveLength(3);
    expect(calls()[0]?.url).toBe('/api/members');
  });

  it('프로필 상세는 회원 ID를 경로에 넣어 조회한다', async () => {
    const { calls } = stubFetch(() => json(200, PROFILE));
    await expect(getMemberProfile('m/1')).resolves.toMatchObject({ email: 'hong@example.test' });
    expect(calls()[0]?.url).toBe('/api/members/m%2F1');
  });
});
