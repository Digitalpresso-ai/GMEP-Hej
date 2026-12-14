import { describe, expect, it, vi } from 'vitest';
import {
  createWithdrawMember,
  lastAdminWithdrawMessage,
} from '../../../../src/application/usecases/members/withdraw-member';
import { Conflict, NotFound,Unauthenticated, Validation } from '../../../../src/domain/errors';
import { anonymousViewer, type Viewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import { makeDuesPayment } from '../../../support/bylaws-dues/fixtures';
import { makeCoupAchievement, makeCoupInterest, makeCoupOpportunity, makeNewsPost } from '../../../support/news-coup/fixtures';
import { makeActivityPhoto } from '../../../support/photos/fixtures';

const password = 'test-password-1';
const approved: Viewer = { role: 'approved', memberId: 'member-1' };
const profilePhoto = 'members/member-1/profile-file-1.jpg';
const achievementPhoto = 'coups/member-1/achievement-1.jpg';

function setup() {
  const deps = createInMemoryDependencies({
    members: [makeApprovedMember(1, { photoPath: profilePhoto }), makeApprovedMember(2), makeAdminMember(3)],
  });
  for (const n of [1, 2, 3]) deps.auth.addAccount({ id: `member-${n}`, email: `member${n}@example.test`, password });
  return deps;
}

async function seedContent(deps: ReturnType<typeof setup>) {
  await deps.news.save(makeNewsPost(1, { authorId: 'member-1' }));
  await deps.coups.save(makeCoupOpportunity(1, { id: 'coup-1', authorId: 'member-1' }));
  await deps.coups.save(makeCoupOpportunity(2, { id: 'coup-2', authorId: 'member-2' }));
  await deps.coups.save(
    makeCoupAchievement(3, { id: 'coup-3', authorId: 'member-1', partnerMemberIds: ['member-2'], photoPath: achievementPhoto }),
  );
  await deps.coups.save(makeCoupAchievement(4, { id: 'coup-4', authorId: 'member-2', partnerMemberIds: ['member-1', 'member-3'] }));
  await deps.coupInterests.add(makeCoupInterest('coup-2', 'member-1'));
  await deps.coupInterests.add(makeCoupInterest('coup-1', 'member-2'));
  await deps.photos.save(makeActivityPhoto(1, { authorId: 'member-1' }));
  await deps.dues.markPaid(makeDuesPayment(1));
  await deps.dues.markPaid(makeDuesPayment(2, { markedBy: 'member-1' }));
}

describe('회원 탈퇴', () => {
  it('프로필 사진 파일 → 인증 계정 → 회원 행 순서로 삭제한다', async () => {
    const deps = setup();
    const order: string[] = [];
    vi.spyOn(deps.storage, 'delete').mockImplementation(async (paths) => void order.push(`storage:${paths.join(',')}`));
    const deleteAccount = deps.auth.deleteAccount.bind(deps.auth);
    vi.spyOn(deps.auth, 'deleteAccount').mockImplementation(async (id) => {
      order.push(`auth:${id}`);
      await deleteAccount(id);
    });
    const deleteMember = deps.members.delete.bind(deps.members);
    vi.spyOn(deps.members, 'delete').mockImplementation(async (id) => {
      order.push(`member:${id}`);
      await deleteMember(id);
    });

    await createWithdrawMember(deps).execute(approved, { currentPassword: password });

    expect(order).toEqual([`storage:${profilePhoto}`, 'auth:member-1', 'member:member-1']);
    expect(await deps.members.findById('member-1')).toBeNull();
    expect(deps.auth.hasAccount('member-1')).toBe(false);
  });

  it('탈퇴 전의 세션은 모두 끝나고, 확인용으로 만든 세션도 남지 않는다', async () => {
    const deps = setup();
    const current = deps.auth.createSession('member-1');
    const signOut = vi.spyOn(deps.auth, 'signOut');
    await createWithdrawMember(deps).execute(approved, { currentPassword: password });
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(await deps.auth.verifySession(current)).toBeNull();
    expect(await deps.auth.verifySession(signOut.mock.calls[0]![0])).toBeNull();
  });

  it('게시물은 작성자만 비워 남기고, 관심 표시·함께한 동문 연결은 삭제하고, 회비 기록은 회원 참조만 비운다', async () => {
    const deps = setup();
    await seedContent(deps);

    await createWithdrawMember(deps).execute(approved, { currentPassword: password });

    expect(deps.news.all().map((post) => [post.id, post.authorId])).toEqual([['news-1', null]]);
    const coups = new Map(deps.coups.all().map((post) => [post.id, post]));
    expect(coups.get('coup-1')?.authorId).toBeNull();
    expect(coups.get('coup-3')).toMatchObject({ authorId: null, photoPath: achievementPhoto });
    expect(coups.get('coup-4')).toMatchObject({ authorId: 'member-2', partnerMemberIds: ['member-3'] });
    expect(deps.coupInterests.all().map((interest) => [interest.coupId, interest.memberId])).toEqual([['coup-1', 'member-2']]);
    expect(deps.photos.all().map((photo) => photo.authorId)).toEqual([null]);
    expect(deps.dues.allPayments().map((payment) => [payment.id, payment.memberId, payment.markedBy])).toEqual([
      ['dues-1', null, 'member-3'],
      ['dues-2', 'member-2', null],
    ]);
  });

  it('탈퇴자가 올린 활동사진·성과 사진 파일은 지우지 않는다', async () => {
    const deps = setup();
    await seedContent(deps);
    await createWithdrawMember(deps).execute(approved, { currentPassword: password });
    expect(deps.storage.deleted).toEqual([profilePhoto]);
  });

  it('프로필 사진이 없으면 파일 삭제를 요청하지 않는다', async () => {
    const deps = setup();
    await deps.members.save(makeApprovedMember(1, { photoPath: null }));
    const storageDelete = vi.spyOn(deps.storage, 'delete');
    await createWithdrawMember(deps).execute(approved, { currentPassword: password });
    expect(storageDelete).not.toHaveBeenCalled();
    expect(await deps.members.findById('member-1')).toBeNull();
  });

  it('승인 대기·반려 회원도 탈퇴할 수 있다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1), makeMember(2, { status: 'rejected' })] });
    deps.auth.addAccount({ id: 'member-1', email: 'member1@example.test', password });
    deps.auth.addAccount({ id: 'member-2', email: 'member2@example.test', password });
    await createWithdrawMember(deps).execute({ role: 'pending', memberId: 'member-1' }, { currentPassword: password });
    await createWithdrawMember(deps).execute({ role: 'pending', memberId: 'member-2' }, { currentPassword: password });
    expect(await deps.members.findById('member-1')).toBeNull();
    expect(await deps.members.findById('member-2')).toBeNull();
  });

  it('현재 비밀번호가 틀리면 currentPassword 입력 오류이고 아무것도 지우지 않는다', async () => {
    const deps = setup();
    const run = createWithdrawMember(deps).execute(approved, { currentPassword: 'wrong-password' });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path: 'currentPassword' }] });
    expect(deps.storage.deleted).toEqual([]);
    expect(deps.auth.hasAccount('member-1')).toBe(true);
    expect(await deps.members.findById('member-1')).not.toBeNull();
  });

  it('인증 공급자의 다른 오류는 그대로 발생시킨다', async () => {
    const deps = setup();
    const outage = new Error('인증 서버 오류');
    vi.spyOn(deps.auth, 'signIn').mockRejectedValueOnce(outage);
    await expect(createWithdrawMember(deps).execute(approved, { currentPassword: password })).rejects.toBe(outage);
    expect(await deps.members.findById('member-1')).not.toBeNull();
  });

  describe('마지막 관리자', () => {
    it('관리자가 한 명뿐이면 Conflict이고 비밀번호 확인과 삭제를 하지 않는다', async () => {
      const deps = setup();
      const signIn = vi.spyOn(deps.auth, 'signIn');
      const run = createWithdrawMember(deps).execute({ role: 'admin', memberId: 'member-3' }, { currentPassword: password });
      await expect(run).rejects.toBeInstanceOf(Conflict);
      await expect(run).rejects.toMatchObject({ message: lastAdminWithdrawMessage });
      expect(signIn).not.toHaveBeenCalled();
      expect(deps.auth.hasAccount('member-3')).toBe(true);
      expect(await deps.members.findById('member-3')).not.toBeNull();
    });

    it('다른 관리자가 있으면 탈퇴할 수 있다', async () => {
      const deps = setup();
      await deps.members.save(makeAdminMember(2));
      await createWithdrawMember(deps).execute({ role: 'admin', memberId: 'member-3' }, { currentPassword: password });
      expect(await deps.members.findById('member-3')).toBeNull();
      expect(await deps.members.countAdmins()).toBe(1);
    });
  });

  describe('중간에 실패한 탈퇴를 다시 실행', () => {
    it('사진 파일 삭제가 실패하면 계정과 회원 행이 남고, 다시 실행하면 끝까지 삭제한다', async () => {
      const deps = setup();
      vi.spyOn(deps.storage, 'delete').mockRejectedValueOnce(new Error('저장소 오류'));
      await expect(createWithdrawMember(deps).execute(approved, { currentPassword: password })).rejects.toThrow('저장소 오류');
      expect(deps.auth.hasAccount('member-1')).toBe(true);
      expect(await deps.members.findById('member-1')).not.toBeNull();

      await createWithdrawMember(deps).execute(approved, { currentPassword: password });
      expect(deps.storage.deleted).toEqual([profilePhoto]);
      expect(deps.auth.hasAccount('member-1')).toBe(false);
      expect(await deps.members.findById('member-1')).toBeNull();
    });

    it('계정 삭제가 실패하면 회원 행이 남고, 다시 실행하면 이미 지운 사진 경로를 다시 넘겨도 끝까지 삭제한다', async () => {
      const deps = setup();
      vi.spyOn(deps.auth, 'deleteAccount').mockRejectedValueOnce(new Error('인증 서버 오류'));
      await expect(createWithdrawMember(deps).execute(approved, { currentPassword: password })).rejects.toThrow('인증 서버 오류');
      expect(deps.storage.deleted).toEqual([profilePhoto]);
      expect(await deps.members.findById('member-1')).not.toBeNull();

      await createWithdrawMember(deps).execute(approved, { currentPassword: password });
      expect(deps.storage.deleted).toEqual([profilePhoto, profilePhoto]);
      expect(deps.auth.hasAccount('member-1')).toBe(false);
      expect(await deps.members.findById('member-1')).toBeNull();
    });

    it('회원 행 삭제가 실패하면 회원 행만 남고, 계정이 이미 없어 본인 확인을 통과할 수 없다', async () => {
      const deps = setup();
      vi.spyOn(deps.members, 'delete').mockRejectedValueOnce(new Error('DB 오류'));
      await expect(createWithdrawMember(deps).execute(approved, { currentPassword: password })).rejects.toThrow('DB 오류');
      expect(deps.auth.hasAccount('member-1')).toBe(false);
      expect(await deps.members.findById('member-1')).not.toBeNull();

      // 계정이 없으면 세션도 없어 API에서는 비로그인으로 판정된다. 유스케이스를 직접 다시 실행해도 비밀번호 확인에서 멈춘다.
      await expect(createWithdrawMember(deps).execute(approved, { currentPassword: password })).rejects.toBeInstanceOf(Validation);
      // 남은 단계(계정·회원 행 삭제)는 대상이 이미 없어도 성공한다.
      await deps.auth.deleteAccount('member-1');
      await deps.members.delete('member-1');
      await deps.members.delete('member-1');
      expect(await deps.members.findById('member-1')).toBeNull();
    });
  });

  it('회원 행이 없으면 NotFound', async () => {
    const deps = setup();
    await expect(
      createWithdrawMember(deps).execute({ role: 'approved', memberId: 'member-x' }, { currentPassword: password }),
    ).rejects.toBeInstanceOf(NotFound);
  });

  it('비로그인은 Unauthenticated이고 저장소·포트를 호출하지 않는다', async () => {
    const deps = setup();
    const findById = vi.spyOn(deps.members, 'findById');
    await expect(createWithdrawMember(deps).execute(anonymousViewer, { currentPassword: password })).rejects.toBeInstanceOf(
      Unauthenticated,
    );
    expect(findById).not.toHaveBeenCalled();
  });
});
