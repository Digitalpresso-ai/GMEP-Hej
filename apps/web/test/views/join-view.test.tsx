import type { MeResponse } from '@gmep-hej/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app';
import { DUPLICATE_EMAIL } from '../../src/views/join/signup-form';
import { json, stubFetch } from '../fetch-mock';
import { COHORTS, MY_APPLICATION } from '../fixtures';
import { ME } from '../support';

function renderJoin(fetchMe: () => Promise<MeResponse>) {
  return render(
    <MemoryRouter initialEntries={['/join']}>
      <App fetchMe={fetchMe} />
    </MemoryRouter>,
  );
}

/** 기수 목록과 신청서 조회는 늘 성공하고, 가입 요청은 signupResponse로 답하는 가짜 서버 */
function stubServer(signupResponse: () => Response) {
  return stubFetch((url) => {
    if (url === '/api/cohorts') return json(200, COHORTS);
    if (url === '/api/auth/signup') return signupResponse();
    if (url === '/api/me/application') return json(200, MY_APPLICATION);
    return json(200, []);
  });
}

async function fillRequired() {
  await userEvent.type(await screen.findByLabelText('이름*'), '홍길동');
  const cohort = screen.getByLabelText('기수*');
  await screen.findByRole('option', { name: 'Hej 1기 (2026)' });
  await userEvent.selectOptions(cohort, 'c1');
  await userEvent.type(screen.getByLabelText('이메일*'), 'hong@example.test');
  await userEvent.type(screen.getByLabelText('비밀번호*'), 'password1');
  await userEvent.click(screen.getByLabelText('개인정보 수집·이용에 동의합니다*'));
}

const submit = () => userEvent.click(screen.getByRole('button', { name: '가입 신청' }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('회원가입 화면', () => {
  it('기수 선택지를 순서대로 표시한다', async () => {
    stubServer(() => json(201, {}));
    renderJoin(async () => ME.anon);
    const select = await screen.findByLabelText('기수*');
    await screen.findByRole('option', { name: 'Hej 1기 (2026)' });
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      '기수를 선택해 주세요',
      'Hej 1기 (2026)',
      'Hej 2기 (2027)',
    ]);
  });

  it('동의문은 탈퇴 시 즉시 삭제되는 것, 작성자 없이 남는 것, 이름 없이 남는 것과 공개 범위를 구분해 안내한다', async () => {
    stubServer(() => json(201, {}));
    renderJoin(async () => ME.anon);
    const consent = await screen.findByLabelText('개인정보 수집·이용에 동의합니다*');
    const detail = document.getElementById(consent.getAttribute('aria-describedby') ?? '');
    const items = within(detail!).getAllByRole('listitem').map((item) => item.textContent?.replace(/\s+/g, ' ').trim());
    expect(items).toContain(
      '보유 기간: 탈퇴할 때까지. 탈퇴하면 계정, 프로필, 연락처, 프로필 사진, 관심 표시를 즉시 삭제합니다. ' +
        '올린 소식·Co-up·활동사진은 작성자 표시 없이 남고, 회비 납부 기록은 이름 없이 남습니다.',
    );
    expect(items).toContain('공개 범위: 연락처·프로필·게시물은 운영진이 승인한 동문에게만 보입니다.');
    expect(detail!.textContent).not.toContain('탈퇴하면 즉시 삭제합니다.');
  });

  it('필수 항목과 동의를 비우면 contracts와 같은 문구를 칸마다 보여 준다', async () => {
    const { calls } = stubServer(() => json(201, {}));
    renderJoin(async () => ME.anon);
    await userEvent.type(await screen.findByLabelText('링크'), 'http://insecure.example.test');
    await submit();
    expect(screen.getByLabelText('이름*').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('기수를 선택해 주세요.')).toBeTruthy();
    expect(screen.getByText('이메일 형식을 확인해 주세요.')).toBeTruthy();
    expect(screen.getByText('비밀번호는 8자 이상 72자 이하로 입력해 주세요.')).toBeTruthy();
    expect(screen.getByText('https:// 로 시작하는 주소만 입력할 수 있습니다.')).toBeTruthy();
    const consent = screen.getByLabelText('개인정보 수집·이용에 동의합니다*');
    expect(consent.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('개인정보 수집·이용에 동의해 주세요.')).toBeTruthy();
    expect(calls().some((c) => c.url === '/api/auth/signup')).toBe(false);
  });

  it('성공하면 다듬은 값을 보내고 세션을 다시 조회해 승인 대기 안내를 보여 준다', async () => {
    const { calls } = stubServer(() => json(201, { memberId: 'm-pending', status: 'pending' }));
    const fetchMe = vi.fn<() => Promise<MeResponse>>().mockResolvedValueOnce(ME.anon).mockResolvedValue(ME.pending);
    renderJoin(fetchMe);
    await fillRequired();
    await userEvent.type(screen.getByLabelText('회사'), '  가나다로보틱스  ');
    await submit();
    expect(await screen.findByText('가입 승인을 기다리고 있습니다')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: '신청 내용 수정' })).toBeTruthy();
    expect(calls().find((c) => c.url === '/api/auth/signup')?.body).toEqual({
      name: '홍길동',
      cohortId: 'c1',
      company: '가나다로보틱스',
      email: 'hong@example.test',
      password: 'password1',
      consent: true,
    });
    expect(fetchMe).toHaveBeenCalledTimes(2);
  });

  it('이미 가입한 이메일이면 이메일 칸 아래에 안내한다', async () => {
    stubServer(() => json(409, { code: 'conflict', message: '이미 가입한 이메일입니다.' }));
    renderJoin(async () => ME.anon);
    await fillRequired();
    await submit();
    expect(await screen.findByText(DUPLICATE_EMAIL)).toBeTruthy();
    expect(screen.getByLabelText('이메일*').getAttribute('aria-invalid')).toBe('true');
  });

  it('서버 검증 오류는 해당 칸 아래에 보여 준다', async () => {
    stubServer(() => json(422, { code: 'validation', message: '입력값을 확인해 주세요.', fields: { cohortId: '기수를 다시 선택해 주세요.' } }));
    renderJoin(async () => ME.anon);
    await fillRequired();
    await submit();
    expect(await screen.findByText('기수를 다시 선택해 주세요.')).toBeTruthy();
  });

  it('보내는 동안 버튼을 막아 두 번 신청하지 않는다', async () => {
    let release: (r: Response) => void = () => {};
    stubFetch((url) => {
      if (url === '/api/cohorts') return json(200, COHORTS);
      if (url === '/api/auth/signup') return new Promise<Response>((resolve) => (release = resolve));
      return json(200, []);
    });
    renderJoin(async () => ME.anon);
    await fillRequired();
    await submit();
    const busy = screen.getByRole('button', { name: '신청하는 중…' });
    expect(busy.hasAttribute('disabled')).toBe(true);
    release(json(500, { code: 'internal', message: 'x' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '가입 신청' }).hasAttribute('disabled')).toBe(false));
    expect(screen.getByRole('alert').textContent).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  });

  it('기수 목록을 불러오지 못하면 안내한다', async () => {
    stubFetch(() => json(500, { code: 'internal', message: 'x' }));
    renderJoin(async () => ME.anon);
    expect(await screen.findByText('기수 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeTruthy();
  });
});
