import { describe, expect, it } from 'vitest';
import { useCases, type UseCaseEntry } from '../../../src/application/usecases';
import { Forbidden, Unauthenticated } from '../../../src/domain/errors';
import { actions, can } from '../../../src/domain/policy';
import { anonymousViewer, roles, type Role, type Viewer } from '../../../src/domain/viewer';
import { recordCalls } from '../../support/call-recorder';
import { createInMemoryDependencies } from '../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../support/fixtures';

const viewers: Record<Role, Viewer> = {
  anon: anonymousViewer,
  pending: { role: 'pending', memberId: 'member-1' },
  approved: { role: 'approved', memberId: 'member-2' },
  admin: { role: 'admin', memberId: 'member-3' },
};

const entries: readonly UseCaseEntry[] = useCases;

// 입력 검증보다 권한 검사가 먼저인지 확인하려고, 거부 조합에는 형식이 맞는 입력을 넘긴다.
const sampleInput = {
  memberId: 'member-4',
  email: 'member4@example.test',
  password: 'test-password-1',
  currentPassword: 'test-password-1',
  newPassword: 'test-password-2',
  token: 'reset-1',
  session: { token: 'session-1' },
  name: '회원4',
  cohortId: 'cohort-1',
  consent: true,
  contentType: 'image/png',
  path: 'members/member-4/profile-id-1.png',
};

function seededDependencies() {
  return createInMemoryDependencies({
    members: [makeMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4)],
  });
}

describe('유스케이스 목록', () => {
  it('이름이 겹치지 않고, 생성한 유스케이스의 action이 목록의 action과 같다', () => {
    expect(new Set(entries.map((entry) => entry.name)).size).toBe(entries.length);
    for (const entry of entries) {
      expect(actions).toContain(entry.action);
      expect(entry.create(seededDependencies()).action).toBe(entry.action);
    }
  });
});

describe('역할 표: 정책 표가 거부하는 조합', () => {
  const denied = entries.flatMap((entry) =>
    roles.filter((role) => !can(viewers[role], entry.action)).map((role) => [entry.name, role, entry] as const),
  );

  it('거부 조합은 목록 전체 × 역할 4종 중 정책 표가 허용하지 않는 것 전부다', () => {
    const table = entries.map((entry) => [entry.name, ...roles.map((role) => (can(viewers[role], entry.action) ? 'O' : 'X'))]);
    expect(table.flat().filter((cell) => cell === 'X')).toHaveLength(denied.length);
  });

  it.each(denied)('%s × %s 는 거부되고 저장소·포트를 호출하지 않는다', async (_name, role, entry) => {
    const { deps, calls } = recordCalls(seededDependencies());
    const useCase = entry.create(deps);
    const run = useCase.execute(viewers[role], sampleInput as never);
    await expect(run).rejects.toThrow(role === 'anon' ? Unauthenticated : Forbidden);
    expect(calls).toEqual([]);
  });
});
