import { describe, expect, it } from 'vitest';
import { Conflict, Unauthenticated } from '../../src/domain/errors';
import { createInMemoryDependencies } from './dependencies';
import {
  FakeAuthGateway,
  FakeFileStorage,
  FixedClock,
  PassThroughUnitOfWork,
  RecordingMailer,
  SequentialIdGenerator,
} from './fake-ports';
import { InMemoryMemberRepository } from './in-memory-repositories';

const credentials = { email: 'member1@example.test', password: 'test-password-1' };

describe('FakeAuthGateway', () => {
  it('가입 → 로그인 → 세션 확인 → 로그아웃', async () => {
    const auth = new FakeAuthGateway();
    const { accountId } = await auth.signUp(credentials);
    const signedIn = await auth.signIn({ ...credentials, email: 'Member1@Example.test' });
    expect(signedIn.accountId).toBe(accountId);
    expect(await auth.verifySession(signedIn.session)).toEqual(signedIn);
    await auth.signOut(signedIn.session);
    expect(await auth.verifySession(signedIn.session)).toBeNull();
  });

  it('같은 이메일 가입은 Conflict, 틀린 비밀번호는 Unauthenticated', async () => {
    const auth = new FakeAuthGateway();
    await auth.signUp(credentials);
    await expect(auth.signUp(credentials)).rejects.toBeInstanceOf(Conflict);
    await expect(auth.signIn({ ...credentials, password: 'wrong' })).rejects.toBeInstanceOf(Unauthenticated);
    await expect(auth.signIn({ email: 'nobody@example.test', password: 'x' })).rejects.toBeInstanceOf(
      Unauthenticated,
    );
  });

  it('재설정 토큰으로 비밀번호를 바꾸고 토큰은 한 번만 쓴다', async () => {
    const auth = new FakeAuthGateway();
    const { accountId } = await auth.signUp(credentials);
    await auth.requestPasswordReset('nobody@example.test');
    await auth.requestPasswordReset(credentials.email);
    expect(auth.passwordResetRequests).toEqual(['nobody@example.test', credentials.email]);
    const token = auth.lastResetToken(credentials.email)!;
    await auth.resetPassword({ token, newPassword: 'test-password-2' });
    expect(auth.passwordOf(accountId)).toBe('test-password-2');
    await expect(auth.resetPassword({ token, newPassword: 'x' })).rejects.toBeInstanceOf(Unauthenticated);
  });

  it('계정을 삭제하면 세션도 무효가 되고, 다시 삭제해도 성공한다', async () => {
    const auth = new FakeAuthGateway();
    const accountId = auth.addAccount({ ...credentials, id: 'member-1' });
    const session = auth.createSession(accountId);
    const otherDevice = auth.createSession(accountId);
    await auth.changePassword(session, 'test-password-3');
    expect(auth.passwordOf(accountId)).toBe('test-password-3');
    expect(await auth.verifySession(session)).not.toBeNull();
    expect(await auth.verifySession(otherDevice)).toBeNull();
    await expect(auth.changePassword({ token: 'ended' }, 'x')).rejects.toBeInstanceOf(Unauthenticated);
    await auth.deleteAccount(accountId);
    await auth.deleteAccount(accountId);
    expect(auth.hasAccount(accountId)).toBe(false);
    expect(await auth.verifySession(session)).toBeNull();
    expect(await auth.verifySession({})).toBeNull();
  });
});

describe('FakeFileStorage', () => {
  it('발급한 주소와 삭제 요청을 기록한다', async () => {
    const storage = new FakeFileStorage();
    const upload = await storage.createUploadUrl('members/member-1/profile.jpg', { contentType: 'image/jpeg' });
    expect(upload.path).toBe('members/member-1/profile.jpg');
    const urls = await storage.createViewUrls(['a.jpg', 'b.jpg']);
    expect([...urls.keys()]).toEqual(['a.jpg', 'b.jpg']);
    await storage.delete(['a.jpg']);
    expect(storage.uploads).toEqual([{ path: 'members/member-1/profile.jpg', contentType: 'image/jpeg' }]);
    expect(storage.viewRequests).toEqual([['a.jpg', 'b.jpg']]);
    expect(storage.deleted).toEqual(['a.jpg']);
  });
});

describe('RecordingMailer', () => {
  it('보낸 메일을 보관하고 failWith 이후 발송을 실패시킨다', async () => {
    const mailer = new RecordingMailer();
    const mail = { to: 'member1@example.test', subject: '승인 안내', text: '본문' };
    await mailer.send(mail);
    mailer.failWith();
    await expect(mailer.send(mail)).rejects.toThrow('메일 발송 실패');
    mailer.failWith(null);
    await mailer.send(mail);
    expect(mailer.sent).toEqual([mail, mail]);
  });
});

describe('FixedClock, SequentialIdGenerator, PassThroughUnitOfWork', () => {
  it('고정 시각을 돌려주고 옮길 수 있다', () => {
    const clock = new FixedClock(new Date('2026-05-01T00:00:00.000Z'));
    const first = clock.now();
    first.setFullYear(2000);
    expect(clock.now().toISOString()).toBe('2026-05-01T00:00:00.000Z');
    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe('2026-05-01T00:01:00.000Z');
  });

  it('순번 ID를 발급한다', () => {
    const ids = new SequentialIdGenerator('post');
    expect([ids.next(), ids.next()]).toEqual(['post-1', 'post-2']);
  });

  it('받은 저장소로 work를 실행하고 결과를 돌려준다', async () => {
    const members = new InMemoryMemberRepository();
    const unitOfWork = new PassThroughUnitOfWork({ ...createInMemoryDependencies(), members });
    const result = await unitOfWork.run(async (repos) => {
      expect(repos.members).toBe(members);
      return 42;
    });
    expect(result).toBe(42);
    expect(unitOfWork.runs).toBe(1);
  });
});

describe('createInMemoryDependencies', () => {
  it('기본 기수 두 개를 넣고 unitOfWork가 같은 저장소를 쓴다', async () => {
    const deps = createInMemoryDependencies();
    expect((await deps.cohorts.list()).map((c) => c.label)).toEqual(['Hej 1기 (2026)', 'Hej 2기 (2027)']);
    await deps.unitOfWork.run(async (repos) => {
      expect(repos.members).toBe(deps.members);
      expect(repos.cohorts).toBe(deps.cohorts);
      for (const name of ['news', 'coups', 'coupInterests', 'photos', 'bylaws', 'dues'] as const) {
        expect(repos[name], name).toBe(deps[name]);
      }
    });
  });
});
