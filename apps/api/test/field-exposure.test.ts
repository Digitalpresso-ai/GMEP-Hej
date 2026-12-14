import type { Member } from '@gmep-hej/core';
import { makeApprovedMember } from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { createTestApi, roleMembers, samplePath, type As, type TestApi } from './support';
import type { HttpMethod } from '../src/routes/registrar';

// 완료 기준: 비로그인(anon)과 승인 대기(pending)는 API로도 다른 회원의 이름·연락처·사진 주소를 받지 못한다.
// 승인 대기 회원은 본인 신청서에서 본인 이름·연락처는 받지만, 본인 것이어도 사진 조회 주소는 받지 않는다.

const otherMembers: readonly Member[] = [roleMembers.approved, roleMembers.admin, makeApprovedMember(20)];

/** 응답 본문에 나오면 안 되는 값: 다른 회원의 이름·이메일·전화·링크와 사진 조회 주소 */
function forbiddenValues(): string[] {
  return otherMembers.flatMap((m) => [m.name, m.email, m.phone!, m.link!, m.photoPath!]);
}

const photoViewUrl = /\/view\//;

interface Probe {
  readonly method: HttpMethod;
  readonly path: string;
  readonly body?: unknown;
}

/** 등록된 모든 라우트를 입력 없이, 경로 변수는 실제 승인 회원 ID와 없는 ID로 채워 요청한다. */
function probesFor(t: TestApi): Probe[] {
  const probes: Probe[] = [];
  for (const route of t.routes) {
    const path = route.path;
    probes.push({ method: route.method, path: samplePath(path) });
    for (const member of otherMembers) {
      if (path.includes(':memberId')) probes.push({ method: route.method, path: path.replace(':memberId', member.id) });
    }
  }
  return probes;
}

/** 정상 입력으로 보내는 요청. 응답에 회원 정보가 담기는 경로를 골랐다. */
const validProbes: readonly Probe[] = [
  {
    method: 'PUT',
    path: '/api/me/application',
    body: { name: '대기회원', cohortId: 'cohort-1', company: '대기회사' },
  },
  { method: 'PUT', path: '/api/me/photo', body: { path: null } },
  { method: 'POST', path: '/api/me/photo/upload-url', body: { contentType: 'image/jpeg' } },
  { method: 'POST', path: '/api/auth/login', body: { email: roleMembers.approved.email, password: 'wrong-password' } },
  { method: 'POST', path: '/api/auth/password-reset/mail', body: { email: roleMembers.approved.email } },
];

async function collect(as: As): Promise<{ where: string; text: string }[]> {
  const results: { where: string; text: string }[] = [];
  const probes = [...probesFor(createTestApi({ members: [otherMembers[2]!] })), ...validProbes];
  for (const probe of probes) {
    // 요청마다 새 앱을 만들어 앞 요청(로그아웃, 신청서 수정)이 다음 요청에 영향을 주지 않게 한다.
    const t = createTestApi({ members: [otherMembers[2]!] });
    const res = await t.request(as, probe.method, probe.path, { body: probe.body });
    results.push({ where: `${probe.method} ${probe.path} → ${res.status}`, text: await res.text() });
  }
  return results;
}

describe('필드 노출: 비로그인과 승인 대기', () => {
  it.each(['anon', 'pending'] as const)('%s의 어떤 응답에도 다른 회원의 이름·연락처·사진 주소가 없다', async (role) => {
    const responses = await collect(role);
    const leaks = responses.flatMap(({ where, text }) => [
      ...forbiddenValues()
        .filter((value) => text.includes(value))
        .map((value) => `${where}: ${value}`),
      ...(photoViewUrl.test(text) ? [`${where}: 사진 조회 주소`] : []),
    ]);

    expect(responses.length).toBeGreaterThan(20);
    expect(leaks).toEqual([]);
  });

  it('반려 회원도 사진 조회 주소를 받지 않는다', async () => {
    const rejected = { ...roleMembers.pending, id: 'member-30', email: 'member30@example.test', status: 'rejected' as const };
    const t = createTestApi({ members: [rejected] });

    const res = await t.request({ memberId: rejected.id }, 'GET', '/api/me/application');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'rejected', photoUrl: null });
  });

  it('비교 기준: 승인 동문은 같은 요청으로 다른 회원 정보를 받는다', async () => {
    const responses = await collect('approved');
    const text = responses.map((r) => r.text).join('\n');

    expect(text).toContain(roleMembers.admin.phone!);
    expect(text).toMatch(photoViewUrl);
  });
});
