import {
  coupAchievementListResponseSchema,
  coupInterestedListResponseSchema,
  coupOpportunityListResponseSchema,
  coupPostSchema,
  errorBodySchema,
  homeSummaryResponseSchema,
  newsItemSchema,
  newsListResponseSchema,
} from '@gmep-hej/contracts';
import type { HttpMethod } from '../../src/routes/registrar';
import {
  makeApprovedMember,
  makeCoupAchievement,
  makeCoupInterest,
  makeCoupOpportunity,
  makeNewsPost,
} from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { createTestApi, roleMembers, type As } from '../support';

// roleMembers: pending=member-1, approved=member-2, admin=member-3. 다른 승인 동문은 member-20이다.
const approvedId = roleMembers.approved.id;
const otherMember = makeApprovedMember(20);

const seededApi = () => createTestApi({ members: [otherMember] });

const newsBody = { kind: 'press', title: '테스트회사2, 수출 계약', source: '테스트매체', date: '2026-04-02', url: '' };
const opportunityBody = { kind: 'opportunity', title: '테스트 R&D 컨소시엄', category: 'rnd', partnerWanted: '센서 제작 기업' };
const achievementBody = {
  kind: 'achievement',
  title: '공동 선정',
  result: '컨소시엄 선정',
  date: '2026-03-01',
  partnerMemberIds: [approvedId, otherMember.id],
};

/** 응답 본문에 나오면 안 되는 값: 회원 연락처와 저장소 경로 */
function leakedValues(text: string): string[] {
  const members = [roleMembers.approved, roleMembers.admin, otherMember];
  const values = members.flatMap((m) => [m.email, m.phone!, m.link!, `"${m.photoPath!}"`]);
  return [...values, '"coup-photos/', 'photoPath', 'partnerMemberIds', 'authorId'].filter((value) => text.includes(value));
}

async function send(t: ReturnType<typeof seededApi>, as: As, method: HttpMethod, path: string, body?: unknown) {
  const res = await t.request(as, method, path, { body });
  const text = await res.text();
  return { status: res.status, text, json: text === '' ? null : (JSON.parse(text) as unknown) };
}

describe('소식 라우트', () => {
  it.each(['approved', 'admin'] as const)('%s는 목록을 보고 등록한다. 응답에 작성자 ID 외 연락처가 없다', async (role) => {
    const t = seededApi();
    await t.deps.news.save(makeNewsPost(1, { authorId: otherMember.id }));

    const created = await send(t, role, 'POST', '/api/news', newsBody);
    expect(created.status).toBe(201);
    expect(newsItemSchema.parse(created.json)).toMatchObject({ title: newsBody.title, url: null, canEdit: true });

    const list = await send(t, role, 'GET', '/api/news');
    const items = newsListResponseSchema.parse(list.json);
    expect(items.map((item) => item.title)).toEqual([newsBody.title, makeNewsPost(1).title]);
    expect(items[1]).toMatchObject({ author: { id: otherMember.id, name: otherMember.name, company: otherMember.company } });
    expect(leakedValues(list.text)).toEqual([]);
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 목록·등록이 %i이고 저장하지 않는다', async (role, status) => {
    const t = seededApi();
    expect((await send(t, role, 'GET', '/api/news')).status).toBe(status);
    expect((await send(t, role, 'POST', '/api/news', newsBody)).status).toBe(status);
    expect(t.deps.news.all()).toEqual([]);
  });

  it('입력 오류는 422이고 칸별 한국어 문구를 준다', async () => {
    const t = seededApi();
    const res = await send(t, 'approved', 'POST', '/api/news', { ...newsBody, title: '', url: 'http://x.example.test' });
    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(res.json).fields).toEqual({
      title: '값을 입력해 주세요.',
      url: 'https:// 로 시작하는 주소만 입력할 수 있습니다.',
    });
  });

  it('남의 소식 수정·삭제는 403, 관리자는 할 수 있다', async () => {
    const t = seededApi();
    await t.deps.news.save(makeNewsPost(1, { authorId: otherMember.id }));
    expect((await send(t, 'approved', 'PUT', '/api/news/news-1', newsBody)).status).toBe(403);
    expect((await send(t, 'approved', 'DELETE', '/api/news/news-1')).status).toBe(403);

    const updated = await send(t, 'admin', 'PUT', '/api/news/news-1', newsBody);
    expect(updated.status).toBe(200);
    expect(newsItemSchema.parse(updated.json)).toMatchObject({ title: newsBody.title, author: { id: otherMember.id } });
    expect((await send(t, 'admin', 'DELETE', '/api/news/news-1')).status).toBe(204);
    expect(t.deps.news.all()).toEqual([]);
  });

  it('작성자는 본인 소식을 고치고 지운다. 없는 소식은 404', async () => {
    const t = seededApi();
    await t.deps.news.save(makeNewsPost(1, { authorId: approvedId }));
    expect((await send(t, 'approved', 'PUT', '/api/news/news-1', newsBody)).status).toBe(200);
    expect((await send(t, 'approved', 'DELETE', '/api/news/news-1')).status).toBe(204);
    expect((await send(t, 'approved', 'DELETE', '/api/news/news-1')).status).toBe(404);
  });
});

describe('Co-up 라우트', () => {
  it('기회 목록은 관심 수와 내 관심, 본인 글 여부를 주고 연락처가 없다', async () => {
    const t = seededApi();
    await t.deps.coups.save(makeCoupOpportunity(1, { authorId: otherMember.id }));
    await t.deps.coupInterests.add(makeCoupInterest('coup-1', approvedId));

    const res = await send(t, 'approved', 'GET', '/api/coups/opportunities');
    const [item] = coupOpportunityListResponseSchema.parse(res.json);
    expect(item).toMatchObject({ interestCount: 1, interestedByMe: true, isMine: false, canEdit: false });
    expect(item?.author).toEqual({
      id: otherMember.id,
      name: otherMember.name,
      company: otherMember.company,
      photoUrl: expect.stringContaining('/view/'),
    });
    expect(leakedValues(res.text)).toEqual([]);
  });

  it('성과 목록은 사진 조회 주소만 주고 저장소 경로를 주지 않는다', async () => {
    const t = seededApi();
    await t.deps.coups.save(
      makeCoupAchievement(1, { authorId: approvedId, partnerMemberIds: [approvedId, otherMember.id], photoPath: 'coup-photos/member-2/f-1.jpg' }),
    );
    const res = await send(t, 'admin', 'GET', '/api/coups/achievements');
    const [item] = coupAchievementListResponseSchema.parse(res.json);
    expect(item?.photoUrl).toContain('/view/coup-photos/member-2/f-1.jpg');
    expect(item?.partners.map((p) => p.id)).toEqual([approvedId, otherMember.id]);
    expect(res.text).not.toContain('"photoPath"');
    expect(leakedValues(res.text.replace(/https:\/\/storage\.example\.test\/view\/[^"]+/g, ''))).toEqual([]);
  });

  it('기회·성과를 등록하고, 성과 사진은 업로드 주소로 받은 본인 경로만 저장한다', async () => {
    const t = seededApi();
    const created = await send(t, 'approved', 'POST', '/api/coups', opportunityBody);
    expect(created.status).toBe(201);
    expect(coupPostSchema.parse(created.json)).toMatchObject({ kind: 'opportunity', recruitStatus: 'open', isMine: true });

    const upload = await send(t, 'approved', 'POST', '/api/coups/photo/upload-url', { contentType: 'image/jpeg' });
    const { path } = upload.json as { path: string };
    expect(path).toMatch(/^coup-photos\/member-2\//);

    const achievement = await send(t, 'approved', 'POST', '/api/coups', { ...achievementBody, photoPath: path });
    expect(achievement.status).toBe(201);
    expect(achievement.text).not.toContain('"photoPath"');

    const saved = coupPostSchema.parse(achievement.json);
    const edited = await send(t, 'approved', 'PUT', `/api/coups/${saved.id}`, { ...achievementBody, result: '바뀐 성과' });
    expect(edited.status).toBe(200);
    expect(t.deps.coups.all().find((post) => post.id === saved.id)).toMatchObject({ photoPath: path, result: '바뀐 성과' });

    const foreign = await send(t, 'approved', 'POST', '/api/coups', { ...achievementBody, photoPath: 'coup-photos/member-20/f.jpg' });
    expect(foreign.status).toBe(422);
    expect(errorBodySchema.parse(foreign.json).fields).toEqual({ photoPath: '사진을 다시 올려 주세요.' });
  });

  it('입력 오류는 422: 함께한 동문 없음, 필수 항목 누락, 허용하지 않는 사진 형식', async () => {
    const t = seededApi();
    const noPartner = await send(t, 'approved', 'POST', '/api/coups', { ...achievementBody, partnerMemberIds: [] });
    expect(errorBodySchema.parse(noPartner.json).fields).toEqual({ partnerMemberIds: '함께한 동문을 한 명 이상 골라 주세요.' });
    const missing = await send(t, 'approved', 'POST', '/api/coups', { kind: 'opportunity' });
    expect(missing.status).toBe(422);
    expect(Object.keys(errorBodySchema.parse(missing.json).fields ?? {}).sort()).toEqual(['category', 'partnerWanted', 'title']);
    const gif = await send(t, 'approved', 'POST', '/api/coups/photo/upload-url', { contentType: 'image/gif' });
    expect(gif.status).toBe(422);
  });

  it('남의 글 수정·삭제·관심자 명단은 403, 관리자와 작성자는 할 수 있다', async () => {
    const t = seededApi();
    await t.deps.coups.save(makeCoupOpportunity(1, { authorId: otherMember.id }));
    await t.deps.coupInterests.add(makeCoupInterest('coup-1', approvedId));

    expect((await send(t, 'approved', 'PUT', '/api/coups/coup-1', opportunityBody)).status).toBe(403);
    expect((await send(t, 'approved', 'GET', '/api/coups/coup-1/interests')).status).toBe(403);
    expect((await send(t, 'approved', 'DELETE', '/api/coups/coup-1')).status).toBe(403);

    const owner = { memberId: otherMember.id };
    const interested = await send(t, owner, 'GET', '/api/coups/coup-1/interests');
    expect(coupInterestedListResponseSchema.parse(interested.json)).toEqual([
      {
        memberId: approvedId,
        name: roleMembers.approved.name,
        company: roleMembers.approved.company,
        title: roleMembers.approved.title,
        interestedAt: expect.any(String),
      },
    ]);
    expect(leakedValues(interested.text)).toEqual([]);

    expect((await send(t, 'admin', 'GET', '/api/coups/coup-1/interests')).status).toBe(200);
    expect((await send(t, 'admin', 'PUT', '/api/coups/coup-1', opportunityBody)).status).toBe(200);
    expect((await send(t, owner, 'DELETE', '/api/coups/coup-1')).status).toBe(204);
  });

  it('관심 표시를 켜고 끈다. 본인 글은 409', async () => {
    const t = seededApi();
    await t.deps.coups.save(makeCoupOpportunity(1, { authorId: otherMember.id }));
    expect((await send(t, 'approved', 'PUT', '/api/coups/coup-1/interest')).json).toEqual({ interested: true, interestCount: 1 });
    expect((await send(t, 'approved', 'DELETE', '/api/coups/coup-1/interest')).json).toEqual({ interested: false, interestCount: 0 });
    expect((await send(t, { memberId: otherMember.id }, 'PUT', '/api/coups/coup-1/interest')).status).toBe(409);
    expect((await send(t, 'pending', 'PUT', '/api/coups/coup-1/interest')).status).toBe(403);
    expect((await send(t, 'anon', 'PUT', '/api/coups/coup-1/interest')).status).toBe(401);
  });
});

describe('GET /api/home', () => {
  it('승인 동문은 숫자와 목록을 받고, 새 동문 카드에는 연락처가 없다', async () => {
    const t = seededApi();
    await t.deps.news.save(makeNewsPost(1));
    await t.deps.coups.save(makeCoupOpportunity(2));
    const res = await send(t, 'approved', 'GET', '/api/home');
    const summary = homeSummaryResponseSchema.parse(res.json);
    expect(summary.counts).toEqual({ members: 3, press: 1, investment: 0, coup: 1 });
    expect(summary.recentNews.map((n) => n.id)).toEqual(['news-1']);
    expect(summary.openOpportunities.map((c) => c.id)).toEqual(['coup-2']);
    expect(summary.recentMembers).toHaveLength(3);
    expect(leakedValues(res.text)).toEqual([]);
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 %i이고 본문에 오류 정보만 있다', async (role, status) => {
    const res = await send(seededApi(), role, 'GET', '/api/home');
    expect(res.status).toBe(status);
    expect(Object.keys(errorBodySchema.parse(res.json)).sort()).toEqual(['code', 'message']);
  });
});
