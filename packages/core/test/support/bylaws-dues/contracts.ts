import { beforeEach, describe, expect, it } from 'vitest';
import type { BylawsRepository } from '../../../src/domain/bylaws-dues/bylaws-repository';
import type { DuesRepository } from '../../../src/domain/bylaws-dues/dues-repository';
import { Conflict } from '../../../src/domain/errors';
import type { MemberRepository } from '../../../src/domain/member-repository';
import { contentContractSeed, type ContentContractFactory } from '../content-contract-seed';
import { makeBylawsRevision, makeDuesPayment, makeDuesSettings, makeMinimalDuesSettings } from './fixtures';

// 구현마다 같은 테스트를 실행해 동작을 일치시킨다. 인메모리 구현(core)과 Drizzle 구현(infra)에 실행한다.
// create는 비어 있는 저장소(초기값으로 넣는 정관 판도 없는 상태)를 만들고 seed의 기수·회원을 저장한 뒤 돌려준다.

const at = (day: number) => new Date(Date.UTC(2026, 0, day));

export interface BylawsContractSubject {
  readonly bylaws: BylawsRepository;
  readonly members: MemberRepository;
}

export function defineBylawsRepositoryContract(name: string, create: ContentContractFactory<BylawsContractSubject>): void {
  describe(`BylawsRepository 계약: ${name}`, () => {
    let repo: BylawsRepository;
    let members: MemberRepository;

    beforeEach(async () => {
      ({ bylaws: repo, members } = await create(contentContractSeed));
    });

    it('판이 없으면 최신 판은 null, 목록은 빈 배열', async () => {
      expect(await repo.findLatest()).toBeNull();
      expect(await repo.listRevisions()).toEqual([]);
      expect(await repo.findByVersion(1)).toBeNull();
    });

    it('추가한 판을 그대로 돌려주고, 최신 판은 version이 가장 큰 판이다', async () => {
      await repo.add(makeBylawsRevision(1, { revisedBy: null }));
      await repo.add(makeBylawsRevision(3));
      await repo.add(makeBylawsRevision(2));
      expect(await repo.findLatest()).toEqual(makeBylawsRevision(3));
      expect(await repo.findByVersion(1)).toEqual(makeBylawsRevision(1, { revisedBy: null }));
      expect((await repo.listRevisions()).map((r) => r.version)).toEqual([3, 2, 1]);
    });

    it('개정 내역 표기가 없으면 속성이 없다', async () => {
      await repo.add(makeBylawsRevision(1, { revisionNote: undefined }));
      const found = await repo.findByVersion(1);
      expect(found && 'revisionNote' in found).toBe(false);
    });

    it('같은 version을 다시 추가하면 Conflict이고 기존 판은 바뀌지 않는다', async () => {
      await repo.add(makeBylawsRevision(1));
      await expect(repo.add(makeBylawsRevision(1, { text: '다른 본문' }))).rejects.toBeInstanceOf(Conflict);
      expect(await repo.findByVersion(1)).toEqual(makeBylawsRevision(1));
      expect(await repo.listRevisions()).toHaveLength(1);
    });

    it('개정한 관리자를 삭제하면 판은 남고 revisedBy만 null이 된다', async () => {
      await repo.add(makeBylawsRevision(1, { revisedBy: 'member-3' }));
      await repo.add(makeBylawsRevision(2, { revisedBy: 'member-1' }));
      await members.delete('member-3');
      expect(await repo.findByVersion(1)).toEqual(makeBylawsRevision(1, { revisedBy: null }));
      expect((await repo.findByVersion(2))?.revisedBy).toBe('member-1');
    });
  });
}

export interface DuesContractSubject {
  readonly dues: DuesRepository;
  readonly members: MemberRepository;
}

export function defineDuesRepositoryContract(name: string, create: ContentContractFactory<DuesContractSubject>): void {
  describe(`DuesRepository 계약: ${name}`, () => {
    let repo: DuesRepository;
    let members: MemberRepository;

    beforeEach(async () => {
      ({ dues: repo, members } = await create(contentContractSeed));
    });

    describe('회비 안내 설정', () => {
      it('저장한 적이 없으면 null', async () => {
        expect(await repo.findSettings()).toBeNull();
      });

      it('저장한 설정을 그대로 돌려준다', async () => {
        await repo.saveSettings(makeDuesSettings());
        expect(await repo.findSettings()).toEqual(makeDuesSettings());
      });

      it('다시 저장하면 덮어쓰고, 없는 선택 항목은 지워진다', async () => {
        await repo.saveSettings(makeDuesSettings());
        await repo.saveSettings(makeMinimalDuesSettings({ monthlyAmountWon: 30_000, updatedAt: at(2) }));
        const found = await repo.findSettings();
        expect(found).toEqual(makeMinimalDuesSettings({ monthlyAmountWon: 30_000, updatedAt: at(2) }));
        for (const key of ['bankName', 'accountNumber', 'notice'] as const) expect(found && key in found, key).toBe(false);
      });

      it('저장한 관리자를 삭제하면 설정은 남고 updatedBy만 null이 된다', async () => {
        await repo.saveSettings(makeDuesSettings({ updatedBy: 'member-3' }));
        await members.delete('member-3');
        expect(await repo.findSettings()).toEqual(makeDuesSettings({ updatedBy: null }));
      });
    });

    describe('월별 납부 기록', () => {
      it('표시한 기록을 월로 나눠 돌려준다. paidAt 오름차순, 같으면 id 순', async () => {
        await repo.markPaid(makeDuesPayment(2, { id: 'dues-b', paidAt: at(3) }));
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-c', paidAt: at(2) }));
        await repo.markPaid(makeDuesPayment(3, { id: 'dues-a', paidAt: at(3) }));
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-d', month: '2026-02' }));
        expect((await repo.listPayments('2026-01')).map((p) => p.id)).toEqual(['dues-c', 'dues-a', 'dues-b']);
        expect(await repo.listPayments('2026-02')).toEqual([makeDuesPayment(1, { id: 'dues-d', month: '2026-02' })]);
        expect(await repo.listPayments('2026-03')).toEqual([]);
      });

      it('월과 회원으로 기록을 찾는다', async () => {
        await repo.markPaid(makeDuesPayment(1));
        expect(await repo.findPayment('2026-01', 'member-1')).toEqual(makeDuesPayment(1));
        expect(await repo.findPayment('2026-02', 'member-1')).toBeNull();
        expect(await repo.findPayment('2026-01', 'member-2')).toBeNull();
      });

      it('같은 달·같은 회원을 다시 표시하면 기존 기록을 그대로 둔다', async () => {
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-first', paidAt: at(1) }));
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-second', paidAt: at(5) }));
        expect(await repo.listPayments('2026-01')).toEqual([makeDuesPayment(1, { id: 'dues-first', paidAt: at(1) })]);
      });

      it('표시를 해제하면 그 달 기록만 지워지고, 기록이 없어도 성공한다', async () => {
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-1' }));
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-2', month: '2026-02' }));
        await repo.unmarkPaid('2026-01', 'member-1');
        expect(await repo.findPayment('2026-01', 'member-1')).toBeNull();
        expect(await repo.findPayment('2026-02', 'member-1')).not.toBeNull();
        await expect(repo.unmarkPaid('2026-01', 'member-1')).resolves.toBeUndefined();
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-3' }));
        expect((await repo.findPayment('2026-01', 'member-1'))?.id).toBe('dues-3');
      });

      it('회원을 삭제하면 기록은 남고 회원 참조만 null이 된다. 표시한 관리자를 삭제하면 markedBy가 null이 된다', async () => {
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-1' }));
        await repo.markPaid(makeDuesPayment(2, { id: 'dues-2' }));
        await repo.markPaid(makeDuesPayment(1, { id: 'dues-3', month: '2026-02' }));
        await members.delete('member-1');
        expect(await repo.listPayments('2026-01')).toEqual([
          makeDuesPayment(1, { id: 'dues-1', memberId: null }),
          makeDuesPayment(2, { id: 'dues-2' }),
        ]);
        expect(await repo.listPayments('2026-02')).toEqual([makeDuesPayment(1, { id: 'dues-3', month: '2026-02', memberId: null })]);

        await members.delete('member-3');
        expect((await repo.listPayments('2026-01')).map((p) => p.markedBy)).toEqual([null, null]);
      });
    });
  });
}
