import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  approveMember,
  deletePost,
  downloadMembersCsv,
  getPendingCount,
  grantAdmin,
  hidePost,
  listAdminPosts,
  listApplications,
  rejectMember,
  revokeAdmin,
  revokeApproval,
  unhidePost,
} from '../../src/api/admin';
import { ApiError } from '../../src/api/client';
import { json, noContent, stubFetch } from '../fetch-mock';
import { APPLICATIONS } from '../fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin API', () => {
  it('신청·승인 동문 목록과 승인 대기 수를 조회한다', async () => {
    const { calls } = stubFetch((url) => (url.endsWith('pending-count') ? json(200, { pendingCount: 3 }) : json(200, APPLICATIONS)));
    await expect(listApplications()).resolves.toEqual(APPLICATIONS);
    await expect(getPendingCount()).resolves.toBe(3);
    expect(calls().map((c) => c.url)).toEqual(['/api/admin/applications', '/api/admin/applications/pending-count']);
  });

  it('회원 상태·관리자 변경은 POST /api/admin/members/:id/동작 으로 보낸다', async () => {
    const { calls } = stubFetch((url) => {
      if (url.endsWith('/approve'))
        return json(200, { memberId: 'a1', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: false });
      if (url.endsWith('-admin')) return json(200, { memberId: 'a1', isAdmin: url.endsWith('grant-admin') });
      return json(200, { memberId: 'a1', status: url.endsWith('/reject') ? 'rejected' : 'pending' });
    });
    await expect(approveMember('a1')).resolves.toMatchObject({ mailSent: false });
    await expect(rejectMember('a1')).resolves.toMatchObject({ status: 'rejected' });
    await expect(revokeApproval('a1')).resolves.toMatchObject({ status: 'pending' });
    await expect(grantAdmin('a1')).resolves.toMatchObject({ isAdmin: true });
    await expect(revokeAdmin('a1')).resolves.toMatchObject({ isAdmin: false });
    expect(calls().map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST /api/admin/members/a1/approve',
      'POST /api/admin/members/a1/reject',
      'POST /api/admin/members/a1/revoke-approval',
      'POST /api/admin/members/a1/grant-admin',
      'POST /api/admin/members/a1/revoke-admin',
    ]);
  });
});

describe('admin 게시물·CSV API', () => {
  const post = {
    kind: 'coup',
    id: 'c1',
    typeLabel: '함께 해낸 성과',
    title: '테스트 컨소시엄 선정',
    authorName: null,
    createdAt: '2026-03-01T00:00:00.000Z',
    hiddenAt: null,
  } as const;

  it('게시물 목록·숨김·해제·삭제는 /api/admin/posts 아래 종류와 ID 경로로 보낸다', async () => {
    const { calls } = stubFetch((url, init) => {
      if (url === '/api/admin/posts') return json(200, [post]);
      if (init?.method === 'DELETE') return noContent();
      const hiddenAt = url.endsWith('/hide') ? '2026-03-02T00:00:00.000Z' : null;
      return json(200, { kind: 'coup', postId: 'c 1', hiddenAt });
    });
    await expect(listAdminPosts()).resolves.toEqual([post]);
    await expect(hidePost('coup', 'c 1')).resolves.toEqual({ kind: 'coup', postId: 'c 1', hiddenAt: '2026-03-02T00:00:00.000Z' });
    await expect(unhidePost('coup', 'c 1')).resolves.toMatchObject({ hiddenAt: null });
    await expect(deletePost('photo', 'p1')).resolves.toBeUndefined();
    expect(calls().map((c) => [c.method, c.url])).toEqual([
      ['GET', '/api/admin/posts'],
      ['POST', '/api/admin/posts/coup/c%201/hide'],
      ['POST', '/api/admin/posts/coup/c%201/unhide'],
      ['DELETE', '/api/admin/posts/photo/p1'],
    ]);
  });

  it('회원 목록 CSV를 쿠키 인증으로 받아 파일 이름과 함께 돌려준다', async () => {
    const { calls } = stubFetch(
      () =>
        new Response('\uFEFF이름\r\n회원1\r\n', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="gmep-hej-members-2026-12-14.csv"',
          },
        }),
    );
    const { blob, fileName } = await downloadMembersCsv();
    expect(fileName).toBe('gmep-hej-members-2026-12-14.csv');
    expect(await blob.text()).toContain('회원1');
    expect(calls()[0]).toMatchObject({ url: '/api/admin/members.csv', method: 'GET' });
    expect(calls()[0]?.init?.credentials).toBe('same-origin');
  });

  it('CSV 요청이 거부되면 서버 문구의 ApiError', async () => {
    stubFetch(() => json(403, { code: 'forbidden', message: '권한이 없습니다.' }));
    const failure = downloadMembersCsv();
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ code: 'forbidden', message: '권한이 없습니다.' });
  });
});
