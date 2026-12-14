import { describe, expect, it } from 'vitest';
import {
  adminFlagChangeResponseSchema,
  adminPostListResponseSchema,
  adminPostParamsSchema,
  adminPostVisibilityResponseSchema,
  applicationListResponseSchema,
  approveMemberResponseSchema,
  memberStatusChangeResponseSchema,
  pendingCountResponseSchema,
} from '../src/admin';

const item = {
  id: 'm1',
  name: '회원1',
  cohortId: 'c1',
  cohortLabel: '테스트 1기',
  company: null,
  title: null,
  email: 'member1@example.test',
  status: 'pending',
  isAdmin: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  approvedAt: null,
};

const approvedAdmin = {
  ...item,
  id: 'm2',
  email: 'member2@example.test',
  status: 'approved',
  isAdmin: true,
  approvedAt: '2026-01-02T00:00:00.000Z',
};

describe('applicationListResponseSchema', () => {
  it('가입 이메일을 포함한 신청과 승인 동문 항목을 통과시킨다', () => {
    expect(applicationListResponseSchema.parse([item, approvedAdmin])).toEqual([item, approvedAdmin]);
  });
  it('관리자 여부와 승인 시각(없으면 null)이 필요하다', () => {
    expect(applicationListResponseSchema.safeParse([{ ...item, isAdmin: undefined }]).success).toBe(false);
    expect(applicationListResponseSchema.safeParse([{ ...item, isAdmin: 'no' }]).success).toBe(false);
    expect(applicationListResponseSchema.safeParse([{ ...item, approvedAt: undefined }]).success).toBe(false);
    expect(applicationListResponseSchema.safeParse([{ ...approvedAdmin, approvedAt: '어제' }]).success).toBe(false);
  });
  it('전화·링크·사진 경로·비밀번호는 제외한다', () => {
    const parsed = applicationListResponseSchema.parse([
      { ...item, phone: '010', link: 'https://example.test', photoPath: 'p', password: 'x' },
    ]);
    for (const key of ['phone', 'link', 'photoPath', 'password']) {
      expect(parsed[0]).not.toHaveProperty(key);
    }
  });
});

describe('pendingCountResponseSchema', () => {
  it('음수와 소수를 거부한다', () => {
    expect(pendingCountResponseSchema.parse({ pendingCount: 3 })).toEqual({ pendingCount: 3 });
    expect(pendingCountResponseSchema.safeParse({ pendingCount: -1 }).success).toBe(false);
    expect(pendingCountResponseSchema.safeParse({ pendingCount: 1.5 }).success).toBe(false);
  });
});

describe('승인·상태·관리자 결과 응답', () => {
  it('승인 결과에 mailSent가 필요하다', () => {
    const ok = { memberId: 'm1', status: 'approved', approvedAt: '2026-01-02T00:00:00.000Z', mailSent: false };
    expect(approveMemberResponseSchema.parse(ok)).toEqual(ok);
    expect(approveMemberResponseSchema.safeParse({ ...ok, mailSent: undefined }).success).toBe(false);
  });
  it('반려·승인 취소 결과를 통과시킨다', () => {
    expect(memberStatusChangeResponseSchema.parse({ memberId: 'm1', status: 'rejected' })).toEqual({
      memberId: 'm1',
      status: 'rejected',
    });
  });
  it('관리자 지정·해제 결과를 통과시킨다', () => {
    expect(adminFlagChangeResponseSchema.parse({ memberId: 'm1', isAdmin: true })).toEqual({
      memberId: 'm1',
      isAdmin: true,
    });
    expect(adminFlagChangeResponseSchema.safeParse({ memberId: 'm1', isAdmin: 'yes' }).success).toBe(false);
  });
});

describe('adminPostParamsSchema', () => {
  it('종류 세 가지와 게시물 ID를 받는다', () => {
    for (const kind of ['news', 'coup', 'photo']) {
      expect(adminPostParamsSchema.parse({ kind, postId: 'p1' })).toEqual({ kind, postId: 'p1' });
    }
  });
  it('목록에 없는 종류와 빈 ID는 한국어 문구로 거부한다', () => {
    const result = adminPostParamsSchema.safeParse({ kind: 'bylaws', postId: '' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([
      ['kind', '게시물 종류를 확인해 주세요.'],
      ['postId', '값을 입력해 주세요.'],
    ]);
  });
});

describe('adminPostListResponseSchema', () => {
  const post = {
    kind: 'photo',
    id: 'photo-1',
    typeLabel: '활동사진',
    title: '2026 테스트 송년회',
    authorName: null,
    createdAt: '2026-03-01T00:00:00.000Z',
    hiddenAt: '2026-03-02T00:00:00.000Z',
  };
  it('탈퇴한 작성자(null)와 숨김 시각을 통과시킨다', () => {
    expect(adminPostListResponseSchema.parse([post])).toEqual([post]);
    expect(adminPostListResponseSchema.parse([{ ...post, authorName: '회원1', hiddenAt: null }])[0]).toMatchObject({
      authorName: '회원1',
      hiddenAt: null,
    });
  });
  it('저장소 경로와 본문은 내보내지 않는다', () => {
    const [parsed] = adminPostListResponseSchema.parse([
      { ...post, path: 'activity-photos/x.jpg', thumbnailPath: 'activity-photos/y.jpg', summary: '본문', authorId: 'm1' },
    ]);
    for (const key of ['path', 'thumbnailPath', 'summary', 'authorId']) expect(parsed).not.toHaveProperty(key);
  });
  it('숨김 시각 형식이 틀리면 거부한다', () => {
    expect(adminPostListResponseSchema.safeParse([{ ...post, hiddenAt: '어제' }]).success).toBe(false);
    expect(adminPostListResponseSchema.safeParse([{ ...post, kind: 'bylaws' }]).success).toBe(false);
  });
});

describe('adminPostVisibilityResponseSchema', () => {
  it('숨김 해제 결과는 hiddenAt이 null이다', () => {
    expect(adminPostVisibilityResponseSchema.parse({ kind: 'news', postId: 'n1', hiddenAt: null })).toEqual({
      kind: 'news',
      postId: 'n1',
      hiddenAt: null,
    });
  });
});
