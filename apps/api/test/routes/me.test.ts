import {
  MESSAGES,
  errorBodySchema,
  meResponseSchema,
  myApplicationResponseSchema,
  photoUploadResponseSchema,
  setPhotoResponseSchema,
} from '@gmep-hej/contracts';
import { makeAdminMember, makeMember, makeNewsPost } from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { sessionCookieName } from '../../src/middleware/session-cookie';
import { createTestApi, roleMembers, testConfig, testPassword } from '../support';

describe('GET /api/me', () => {
  it('비로그인은 role만 받는다', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'GET', '/api/me');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ role: 'anon' });
  });

  it.each([
    ['pending', 'pending'],
    ['approved', 'approved'],
    ['admin', 'approved'],
  ] as const)('%s는 회원 ID, 회원 상태, 이름을 받고 그 밖의 필드는 받지 않는다', async (role, status) => {
    const t = createTestApi();
    const member = roleMembers[role];

    const res = await t.request(role, 'GET', '/api/me');
    const body = meResponseSchema.parse(await res.json());

    expect(res.status).toBe(200);
    expect(body).toEqual({ role, memberId: member.id, status, name: member.name });
  });

  it('반려된 회원은 role pending, status rejected', async () => {
    const rejected = makeMember(9, { status: 'rejected' });
    const t = createTestApi({ members: [rejected] });

    const res = await t.request({ memberId: rejected.id }, 'GET', '/api/me');

    expect(await res.json()).toEqual({ role: 'pending', memberId: rejected.id, status: 'rejected', name: rejected.name });
  });

  it('무효 세션 쿠키로 요청하면 비로그인 응답과 함께 쿠키를 삭제한다', async () => {
    const t = createTestApi();
    const cookie = t.cookieFor('approved')!;
    await t.deps.auth.deleteAccount(roleMembers.approved.id);

    const res = await t.app.request('/api/me', { headers: { cookie } });

    expect(await res.json()).toEqual({ role: 'anon' });
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  });
});

const applicationBody = {
  name: '  새이름  ',
  cohortId: 'cohort-2',
  company: '새회사',
  title: '',
  link: 'https://example.test/new',
  // 신청서 수정으로 바꿀 수 없는 필드는 무시한다.
  email: 'changed@example.test',
  status: 'approved',
  isAdmin: true,
};

describe('GET /api/me/application', () => {
  it('승인 대기 회원은 본인 신청서를 받지만 사진 조회 주소는 받지 않는다', async () => {
    const t = createTestApi();
    const member = roleMembers.pending;

    const res = await t.request('pending', 'GET', '/api/me/application');
    const body = myApplicationResponseSchema.parse(await res.json());

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      id: member.id,
      name: member.name,
      email: member.email,
      phone: member.phone,
      status: 'pending',
      isAdmin: false,
      createdAt: member.createdAt.toISOString(),
      approvedAt: null,
      photoUrl: null,
    });
    expect(t.deps.storage.viewRequests).toEqual([]);
  });

  it('승인 회원은 사진 조회 주소와 승인 시각을 받는다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'GET', '/api/me/application');
    const body = myApplicationResponseSchema.parse(await res.json());

    expect(body).toMatchObject({
      status: 'approved',
      isAdmin: true,
      approvedAt: roleMembers.admin.approvedAt!.toISOString(),
      photoUrl: expect.stringContaining(roleMembers.admin.photoPath!),
    });
  });

  it('반려 회원은 status rejected로 본인 신청서를 받는다', async () => {
    const rejected = makeMember(9, { status: 'rejected' });
    const t = createTestApi({ members: [rejected] });

    const res = await t.request({ memberId: rejected.id }, 'GET', '/api/me/application');

    expect(myApplicationResponseSchema.parse(await res.json()).status).toBe('rejected');
  });

  it('비로그인은 401', async () => {
    const t = createTestApi();

    expect((await t.request('anon', 'GET', '/api/me/application')).status).toBe(401);
  });
});

describe('PUT /api/me/application', () => {
  it('이름·기수·선택 항목을 전체 교체하고, 생략하거나 비운 항목은 null로 돌려준다', async () => {
    const t = createTestApi();
    const member = roleMembers.pending;

    const res = await t.request('pending', 'PUT', '/api/me/application', { body: applicationBody });
    const body = myApplicationResponseSchema.parse(await res.json());

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      name: '새이름',
      cohortId: 'cohort-2',
      cohortLabel: 'Hej 2기 (2027)',
      company: '새회사',
      title: null,
      phone: null,
      link: 'https://example.test/new',
      email: member.email,
      status: 'pending',
      isAdmin: false,
    });
    const saved = await t.deps.members.findById(member.id);
    expect(saved).toMatchObject({ name: '새이름', email: member.email, status: 'pending', isAdmin: false });
    expect(saved).not.toHaveProperty('phone');
  });

  it('입력 오류는 칸별 한국어 문구와 함께 422이고 저장하지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'PUT', '/api/me/application', {
      body: { name: 'a'.repeat(51), cohortId: '', link: 'http://example.test/plain', phone: 1 },
    });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({
      name: MESSAGES.tooLong(50),
      cohortId: '기수를 선택해 주세요.',
      link: MESSAGES.httpsUrl,
      phone: MESSAGES.invalid,
    });
    expect(await t.deps.members.findById(roleMembers.approved.id)).toEqual(roleMembers.approved);
  });

  it('없는 기수는 cohortId 칸 오류로 422', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'PUT', '/api/me/application', {
      body: { ...applicationBody, cohortId: 'cohort-x' },
    });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ cohortId: '기수를 다시 선택해 주세요.' });
  });

  it('비로그인은 입력을 보기 전에 401', async () => {
    const t = createTestApi();

    expect((await t.request('anon', 'PUT', '/api/me/application', { body: {} })).status).toBe(401);
  });
});

describe('POST /api/me/photo/upload-url', () => {
  it.each(['pending', 'approved'] as const)('%s는 본인 폴더의 서명된 업로드 주소를 받는다', async (role) => {
    const t = createTestApi();
    const member = roleMembers[role];

    const res = await t.request(role, 'POST', '/api/me/photo/upload-url', { body: { contentType: 'image/png' } });
    const body = photoUploadResponseSchema.parse(await res.json());

    expect(res.status).toBe(200);
    expect(body.path).toMatch(new RegExp(`^members/${member.id}/profile-[A-Za-z0-9_-]+\\.png$`));
    expect(body.url).toContain(body.path);
    expect(t.deps.storage.uploads).toEqual([{ path: body.path, contentType: 'image/png' }]);
  });

  it('허용하지 않은 형식은 contentType 칸 오류로 422이고 주소를 발급하지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/me/photo/upload-url', { body: { contentType: 'image/gif' } });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ contentType: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.' });
    expect(t.deps.storage.uploads).toEqual([]);
  });

  it('비로그인은 401', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/me/photo/upload-url', { body: { contentType: 'image/png' } });

    expect(res.status).toBe(401);
  });
});

describe('PUT /api/me/photo', () => {
  async function upload(t: ReturnType<typeof createTestApi>, role: 'pending' | 'approved'): Promise<string> {
    const res = await t.request(role, 'POST', '/api/me/photo/upload-url', { body: { contentType: 'image/jpeg' } });
    return photoUploadResponseSchema.parse(await res.json()).path;
  }

  it('승인 회원은 올린 사진을 지정하면 조회 주소를 받고 이전 사진 파일은 삭제된다', async () => {
    const t = createTestApi();
    const member = roleMembers.approved;
    const path = await upload(t, 'approved');

    const res = await t.request('approved', 'PUT', '/api/me/photo', { body: { path } });

    expect(res.status).toBe(200);
    expect(setPhotoResponseSchema.parse(await res.json()).photoUrl).toContain(path);
    expect((await t.deps.members.findById(member.id))?.photoPath).toBe(path);
    expect(t.deps.storage.deleted).toEqual([member.photoPath]);
  });

  it('승인 대기 회원도 지정할 수 있지만 조회 주소는 받지 않는다', async () => {
    const t = createTestApi();
    const path = await upload(t, 'pending');

    const res = await t.request('pending', 'PUT', '/api/me/photo', { body: { path } });

    expect(await res.json()).toEqual({ photoUrl: null });
    expect((await t.deps.members.findById(roleMembers.pending.id))?.photoPath).toBe(path);
  });

  it('null이면 사진을 지운다', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'PUT', '/api/me/photo', { body: { path: null } });

    expect(await res.json()).toEqual({ photoUrl: null });
    expect((await t.deps.members.findById(roleMembers.approved.id))?.photoPath).toBeNull();
  });

  it('다른 회원 폴더의 경로는 path 칸 오류로 422이고 저장하지 않는다', async () => {
    const t = createTestApi();
    const others = await upload(t, 'pending');

    const res = await t.request('approved', 'PUT', '/api/me/photo', { body: { path: others } });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ path: '사진을 다시 올려 주세요.' });
    expect((await t.deps.members.findById(roleMembers.approved.id))?.photoPath).toBe(roleMembers.approved.photoPath);
  });

  it('path가 없으면 422', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'PUT', '/api/me/photo', { body: {} });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ path: MESSAGES.invalid });
  });

  it('비로그인은 401', async () => {
    const t = createTestApi();

    expect((await t.request('anon', 'PUT', '/api/me/photo', { body: { path: null } })).status).toBe(401);
  });
});

describe('POST /api/me/withdraw', () => {
  const cookieName = sessionCookieName(testConfig);

  /** 응답의 세션 쿠키 값. 설정하지 않았으면 undefined, 삭제했으면 ''. */
  function sessionCookieOf(res: Response): string | undefined {
    const header = res.headers.getSetCookie().findLast((line) => line.startsWith(`${cookieName}=`));
    return header?.slice(cookieName.length + 1).split(';')[0];
  }

  it.each(['pending', 'approved'] as const)('%s는 현재 비밀번호를 확인한 뒤 탈퇴하고, 204와 함께 세션 쿠키를 삭제한다', async (role) => {
    const t = createTestApi();
    const member = roleMembers[role];

    const res = await t.request(role, 'POST', '/api/me/withdraw', { body: { currentPassword: testPassword } });

    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(sessionCookieOf(res)).toBe('');
    expect(await t.deps.members.findById(member.id)).toBeNull();
    expect(t.deps.auth.hasAccount(member.id)).toBe(false);
    if (member.photoPath !== null) expect(t.deps.storage.deleted).toEqual([member.photoPath]);
    const me = await t.request(role, 'GET', '/api/me');
    expect(await me.json()).toEqual({ role: 'anon' });
  });

  it('탈퇴자가 올린 소식은 작성자 없이 남는다', async () => {
    const t = createTestApi();
    await t.deps.news.save(makeNewsPost(1, { authorId: roleMembers.approved.id }));

    await t.request('approved', 'POST', '/api/me/withdraw', { body: { currentPassword: testPassword } });

    expect(t.deps.news.all().map((post) => post.authorId)).toEqual([null]);
  });

  it('현재 비밀번호가 틀리면 currentPassword 칸 오류로 422이고 쿠키와 회원을 그대로 둔다', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/me/withdraw', { body: { currentPassword: 'wrong-password' } });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ currentPassword: '현재 비밀번호가 맞지 않습니다.' });
    expect(sessionCookieOf(res)).toBeUndefined();
    expect(await t.deps.members.findById(roleMembers.approved.id)).not.toBeNull();
  });

  it('마지막 관리자는 409이고 탈퇴하지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', '/api/me/withdraw', { body: { currentPassword: testPassword } });

    expect(res.status).toBe(409);
    expect(errorBodySchema.parse(await res.json()).message).toBe(
      '마지막 관리자는 탈퇴할 수 없습니다. 다른 동문을 관리자로 지정한 뒤 탈퇴해 주세요.',
    );
    expect(sessionCookieOf(res)).toBeUndefined();
    expect(t.deps.auth.hasAccount(roleMembers.admin.id)).toBe(true);
  });

  it('다른 관리자가 있으면 관리자도 탈퇴할 수 있다', async () => {
    const t = createTestApi({ members: [makeAdminMember(8)] });

    const res = await t.request('admin', 'POST', '/api/me/withdraw', { body: { currentPassword: testPassword } });

    expect(res.status).toBe(204);
    expect(await t.deps.members.findById(roleMembers.admin.id)).toBeNull();
  });

  it('비밀번호가 없으면 422', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/me/withdraw', { body: {} });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toHaveProperty('currentPassword');
  });

  it('비로그인은 입력을 보기 전에 401', async () => {
    const t = createTestApi();

    expect((await t.request('anon', 'POST', '/api/me/withdraw', { body: {} })).status).toBe(401);
  });
});
