import { beforeEach, describe, expect, it } from 'vitest';
import type { Cohort } from '../../src/domain/cohort';
import type { CohortRepository } from '../../src/domain/cohort-repository';
import { Conflict } from '../../src/domain/errors';
import type { MemberRepository } from '../../src/domain/member-repository';
import {
  fixtureCohorts,
  makeAdminMember,
  makeApprovedMember,
  makeMember,
  makeMinimalMember,
} from './fixtures';

// 구현마다 같은 테스트를 실행해 동작을 일치시킨다. 이번에는 인메모리 구현, 다음 단계에서 Drizzle 구현에 실행한다.

export interface RepositoryContractSeed {
  /** 계약 테스트의 회원이 cohortId로 참조하는 기수. 외래키가 있는 구현은 먼저 저장해 둔다. */
  readonly cohorts: readonly Cohort[];
}

type Factory<T> = (seed: RepositoryContractSeed) => T | Promise<T>;

const memberSeed: RepositoryContractSeed = { cohorts: fixtureCohorts };
const cohortSeed: RepositoryContractSeed = { cohorts: [] };

const at = (day: number) => new Date(Date.UTC(2026, 0, day));

/** 매 테스트 전에 create를 호출한다. create는 비어 있는 저장소를 돌려줘야 한다. */
export function defineMemberRepositoryContract(name: string, create: Factory<MemberRepository>): void {
  describe(`MemberRepository 계약: ${name}`, () => {
    let repo: MemberRepository;

    beforeEach(async () => {
      repo = await create(memberSeed);
    });

    it('저장한 회원을 id로 찾는다. 모든 필드가 그대로 돌아온다', async () => {
      const member = makeApprovedMember(1, { cohortId: 'cohort-2', approvedAt: at(5) });
      await repo.save(member);
      expect(await repo.findById('member-1')).toEqual(member);
    });

    it('선택 항목이 없는 회원은 해당 속성 없이 돌아온다', async () => {
      await repo.save(makeMinimalMember(1));
      const found = await repo.findById('member-1');
      expect(found).toEqual(makeMinimalMember(1));
      for (const key of ['company', 'phone', 'bio'] as const) expect(found?.[key]).toBeUndefined();
    });

    it('없는 id와 이메일은 null', async () => {
      expect(await repo.findById('member-x')).toBeNull();
      expect(await repo.findByEmail('nobody@example.test')).toBeNull();
    });

    it('이메일로 찾는다', async () => {
      await repo.save(makeMember(1));
      await repo.save(makeMember(2));
      expect((await repo.findByEmail('member2@example.test'))?.id).toBe('member-2');
    });

    it('같은 id로 저장하면 덮어쓴다', async () => {
      await repo.save(makeMember(1));
      await repo.save(makeMember(1, { name: '회원1수정', status: 'approved', approvedAt: at(3), approvedBy: 'member-9' }));
      expect(await repo.findById('member-1')).toMatchObject({ name: '회원1수정', status: 'approved' });
      expect(await repo.countApproved()).toBe(1);
    });

    it('선택 항목을 지운 값으로 덮어쓰면 그 항목이 없어진다', async () => {
      await repo.save(makeMember(1));
      await repo.save(makeMinimalMember(1));
      expect((await repo.findById('member-1'))?.company).toBeUndefined();
    });

    it('다른 회원이 쓰는 이메일로 저장하면 Conflict', async () => {
      await repo.save(makeMember(1));
      await expect(repo.save(makeMember(2, { email: 'member1@example.test' }))).rejects.toBeInstanceOf(Conflict);
      expect(await repo.findById('member-2')).toBeNull();
    });

    it('돌려받은 객체를 고쳐도 저장된 값은 바뀌지 않는다', async () => {
      await repo.save(makeMember(1));
      const found = await repo.findById('member-1');
      found!.name = '바뀐이름';
      expect((await repo.findById('member-1'))?.name).toBe('회원1');
    });

    it('listApproved는 승인 회원(관리자 포함)만 createdAt, id 순으로 돌려준다', async () => {
      await repo.save(makeApprovedMember(3, { createdAt: at(2) }));
      await repo.save(makeMember(1, { createdAt: at(1) }));
      await repo.save(makeAdminMember(2, { createdAt: at(2) }));
      await repo.save(makeApprovedMember(4, { createdAt: at(1) }));
      await repo.save(makeMember(5, { status: 'rejected' }));
      expect((await repo.listApproved()).map((m) => m.id)).toEqual(['member-4', 'member-2', 'member-3']);
    });

    it('listApplications는 승인 대기와 반려만 createdAt, id 순으로 돌려준다', async () => {
      await repo.save(makeMember(2, { createdAt: at(2) }));
      await repo.save(makeMember(1, { createdAt: at(3), status: 'rejected' }));
      await repo.save(makeApprovedMember(3, { createdAt: at(1) }));
      await repo.save(makeMember(4, { createdAt: at(2) }));
      expect((await repo.listApplications()).map((m) => m.id)).toEqual(['member-2', 'member-4', 'member-1']);
    });

    it('승인·대기·관리자 수를 센다', async () => {
      await repo.save(makeMember(1));
      await repo.save(makeMember(2, { status: 'rejected' }));
      await repo.save(makeMember(3, { isAdmin: true }));
      await repo.save(makeApprovedMember(4));
      await repo.save(makeAdminMember(5));
      expect(await repo.countPending()).toBe(2);
      expect(await repo.countApproved()).toBe(2);
      expect(await repo.countAdmins()).toBe(1);
    });

    it('빈 저장소의 목록과 수', async () => {
      expect(await repo.listApproved()).toEqual([]);
      expect(await repo.listApplications()).toEqual([]);
      expect(await repo.countApproved()).toBe(0);
      expect(await repo.countPending()).toBe(0);
      expect(await repo.countAdmins()).toBe(0);
    });

    it('삭제한 회원은 찾을 수 없고, 없는 회원 삭제도 성공한다', async () => {
      await repo.save(makeMember(1));
      await repo.delete('member-1');
      expect(await repo.findById('member-1')).toBeNull();
      await expect(repo.delete('member-1')).resolves.toBeUndefined();
    });

    it('삭제한 회원의 이메일로 다른 회원이 가입할 수 있다', async () => {
      await repo.save(makeMember(1));
      await repo.delete('member-1');
      await repo.save(makeMember(2, { email: 'member1@example.test' }));
      expect((await repo.findByEmail('member1@example.test'))?.id).toBe('member-2');
    });
  });
}

/** 매 테스트 전에 create를 호출한다. seed.cohorts는 빈 배열이며 create는 기수가 하나도 없는 저장소를 돌려줘야 한다. */
export function defineCohortRepositoryContract(name: string, create: Factory<CohortRepository>): void {
  describe(`CohortRepository 계약: ${name}`, () => {
    let repo: CohortRepository;

    beforeEach(async () => {
      repo = await create(cohortSeed);
    });

    it('빈 저장소는 빈 목록', async () => {
      expect(await repo.list()).toEqual([]);
      expect(await repo.findById('cohort-1')).toBeNull();
    });

    it('sortOrder 오름차순, 같으면 id 오름차순으로 돌려준다', async () => {
      await repo.save({ id: 'cohort-b', label: 'B', sortOrder: 2 });
      await repo.save({ id: 'cohort-c', label: 'C', sortOrder: 1 });
      await repo.save({ id: 'cohort-a', label: 'A', sortOrder: 2 });
      expect((await repo.list()).map((c) => c.id)).toEqual(['cohort-c', 'cohort-a', 'cohort-b']);
    });

    it('저장한 기수를 id로 찾고, 같은 id로 저장하면 덮어쓴다', async () => {
      await repo.save({ id: 'cohort-1', label: 'Hej 1기 (2026)', sortOrder: 1 });
      await repo.save({ id: 'cohort-1', label: 'Hej 1기', sortOrder: 5 });
      expect(await repo.findById('cohort-1')).toEqual({ id: 'cohort-1', label: 'Hej 1기', sortOrder: 5 });
      expect(await repo.list()).toHaveLength(1);
    });

    it('삭제한 기수는 찾을 수 없고, 없는 기수 삭제도 성공한다', async () => {
      await repo.save({ id: 'cohort-1', label: 'Hej 1기 (2026)', sortOrder: 1 });
      await repo.delete('cohort-1');
      expect(await repo.findById('cohort-1')).toBeNull();
      await expect(repo.delete('cohort-1')).resolves.toBeUndefined();
    });
  });
}
