import { describe, expect, it } from 'vitest';
import { createExportMembersCsv } from '../../../../src/application/usecases/admin/export-members-csv';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember, makeMinimalMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-3' } as const;

const header = '이름,기수,회사,직함,분야,지역,이메일,전화,링크,관리자 여부,가입일,승인일';

function lines(csv: string): string[] {
  return csv.slice(1).split('\r\n').slice(0, -1);
}

describe('회원 목록 CSV 내보내기', () => {
  it('승인 동문만 가입 순으로 넣고 승인 대기·반려 회원은 빼며, 소개 글은 넣지 않는다', async () => {
    const deps = createInMemoryDependencies({
      members: [
        makeApprovedMember(1, { createdAt: new Date('2026-01-01T16:00:00.000Z'), approvedAt: new Date('2026-01-02T00:00:00.000Z') }),
        makeMember(2),
        makeMember(4, { status: 'rejected' }),
        makeAdminMember(3, { cohortId: 'cohort-2', createdAt: new Date('2026-01-05T00:00:00.000Z') }),
      ],
      now: new Date('2026-12-13T15:30:00.000Z'),
    });

    const { csv, exportedOn } = await createExportMembersCsv(deps).execute(admin);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(exportedOn).toBe('2026-12-14');
    expect(lines(csv)).toEqual([
      header,
      '회원1,Hej 1기 (2026),테스트회사1,대표,제조,서울,member1@example.test,010-0000-0001,https://example.test/member1,아니오,2026-01-02,2026-01-02',
      '회원3,Hej 2기 (2027),테스트회사3,대표,제조,서울,member3@example.test,010-0000-0003,https://example.test/member3,예,2026-01-05,2026-01-01',
    ]);
    for (const text of ['한 줄 소개', '제품 소개', '협업 역량', 'profile.jpg']) expect(csv).not.toContain(text);
  });

  it('값이 없는 항목은 빈 칸이고, 수식으로 시작하는 값은 실행되지 않게 바꾼다', async () => {
    const deps = createInMemoryDependencies({
      members: [
        makeMinimalMember(1, { status: 'approved', approvedAt: new Date('2026-01-01T00:00:00.000Z'), name: '=1+1', cohortId: 'cohort-x' }),
        makeApprovedMember(2, { company: '+테스트, 회사', title: '@대표', field: '-제조' }),
      ],
    });

    const [, first, second] = lines((await createExportMembersCsv(deps).execute(admin)).csv);
    expect(first).toBe("'=1+1,,,,,,member1@example.test,,,아니오,2026-01-01,2026-01-01");
    expect(second).toMatch(/^회원2,Hej 1기 \(2026\),"'\+테스트, 회사",'@대표,'-제조,/);
  });

  it('승인 동문이 없으면 머리줄만 있다', async () => {
    const { deps, calls } = recordCalls(createInMemoryDependencies({ members: [makeMember(1)] }));
    expect(lines((await createExportMembersCsv(deps).execute(admin)).csv)).toEqual([header]);
    expect(calls.sort()).toEqual(['clock.now', 'cohorts.list', 'members.listApproved']);
  });
});
