import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cohortOptions, filterMembers } from '../../src/views/members/member-filter';
import { MembersView } from '../../src/views/members/members-view';
import { json, stubFetch } from '../fetch-mock';
import { COHORTS, MEMBERS, PROFILE } from '../fixtures';
import { ME, renderWithSession } from '../support';

function stubServer(members: unknown = MEMBERS) {
  return stubFetch((url) => {
    if (url === '/api/members') return json(200, members);
    if (url === '/api/cohorts') return json(200, COHORTS);
    if (url === '/api/members/m1') return json(200, PROFILE);
    return json(404, { code: 'not_found', message: '동문을 찾을 수 없습니다.' });
  });
}

const cardNames = () =>
  within(screen.getByRole('list'))
    .getAllByRole('button')
    .map((b) => b.querySelector('b')?.textContent);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('동문수첩', () => {
  it('승인 대기 회원에게는 명부를 요청하지 않고 대기 안내를 보여 준다', async () => {
    const { fn } = stubServer();
    renderWithSession(<MembersView />, ME.pending, '/members');
    expect(await screen.findByRole('heading', { name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(fn).not.toHaveBeenCalled();
  });

  it('승인 동문에게 카드 목록과 기수 칩을 보여 준다', async () => {
    stubServer();
    renderWithSession(<MembersView />, ME.approved, '/members');
    await screen.findByRole('list');
    expect(cardNames()).toEqual(['홍길동', '김영수', '이수진']);
    const chips = within(screen.getByRole('group', { name: '기수' })).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual(['전체', 'Hej 1기 (2026)', 'Hej 2기 (2027)']);
    expect(screen.getByText('동문 3명')).toBeTruthy();
    const card = screen.getByRole('button', { name: /홍길동/ });
    expect(within(card).getByText('가나다로보틱스 · 대표')).toBeTruthy();
    expect(within(card).getByText('스마트팩토리 실증 현장 연결')).toBeTruthy();
    expect(card.textContent).not.toContain('hong@example.test');
  });

  it('검색어와 기수 칩으로 거른다', async () => {
    stubServer();
    renderWithSession(<MembersView />, ME.approved, '/members');
    const search = await screen.findByRole('searchbox', { name: '동문 검색' });
    await userEvent.type(search, '바이오');
    expect(cardNames()).toEqual(['김영수']);
    await userEvent.clear(search);
    await userEvent.click(screen.getByRole('button', { name: 'Hej 1기 (2026)' }));
    expect(screen.getByRole('button', { name: 'Hej 1기 (2026)' }).getAttribute('aria-pressed')).toBe('true');
    expect(cardNames()).toEqual(['홍길동', '이수진']);
    expect(screen.getByText('2명 찾음')).toBeTruthy();
  });

  it('맞는 동문이 없으면 안내하고 조건을 지울 수 있다', async () => {
    stubServer();
    renderWithSession(<MembersView />, ME.approved, '/members');
    await userEvent.type(await screen.findByRole('searchbox', { name: '동문 검색' }), '없는사람');
    expect(screen.getByText(/조건에 맞는 동문이 없습니다/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '조건 지우기' }));
    expect(cardNames()).toHaveLength(3);
  });

  it('명부가 비어 있으면 빈 안내를 보여 준다', async () => {
    stubServer([]);
    renderWithSession(<MembersView />, ME.admin, '/members');
    expect(await screen.findByText('아직 승인된 동문이 없습니다.')).toBeTruthy();
  });

  it('카드를 누르면 프로필 상세와 연락처를 불러와 보여 준다', async () => {
    const { calls } = stubServer();
    renderWithSession(<MembersView />, ME.approved, '/members');
    await userEvent.click(await screen.findByRole('button', { name: /홍길동/ }));
    const dialog = screen.getByRole('dialog', { name: '홍길동' });
    expect(await within(dialog).findByRole('link', { name: 'hong@example.test' })).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'hong@example.test' }).getAttribute('href')).toBe('mailto:hong@example.test');
    expect(within(dialog).getByRole('link', { name: '010-0000-0000' }).getAttribute('href')).toBe('tel:01000000000');
    const link = within(dialog).getByRole('link', { name: 'https://hong.example.test' });
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(within(dialog).getByText('현장을 바꾸는 로봇을 만듭니다.')).toBeTruthy();
    expect(within(dialog).getByText('협동로봇 기반 조립 자동화 솔루션')).toBeTruthy();
    expect(calls().some((c) => c.url === '/api/members/m1')).toBe(true);

    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('연락처 복사 버튼은 클립보드에 쓰고 알림을 띄운다', async () => {
    stubServer();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    renderWithSession(<MembersView />, ME.approved, '/members');
    await user.click(await screen.findByRole('button', { name: /홍길동/ }));
    await user.click(await screen.findByRole('button', { name: '이메일 복사' }));
    expect(writeText).toHaveBeenCalledWith('hong@example.test');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('이메일을 복사했습니다'));
  });

  it('프로필을 불러오지 못하면 대화상자에 안내한다', async () => {
    stubServer();
    renderWithSession(<MembersView />, ME.approved, '/members');
    await userEvent.click(await screen.findByRole('button', { name: /김영수/ }));
    expect(await within(screen.getByRole('dialog')).findByText('동문을 찾을 수 없습니다.')).toBeTruthy();
  });

  it('명부를 불러오지 못하면 다시 불러오기 버튼을 보여 준다', async () => {
    let fail = true;
    stubFetch((url) => {
      if (url === '/api/cohorts') return json(200, COHORTS);
      return fail ? json(500, { code: 'internal', message: 'x' }) : json(200, MEMBERS);
    });
    renderWithSession(<MembersView />, ME.approved, '/members');
    expect(await screen.findByRole('alert')).toBeTruthy();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: '다시 불러오기' }));
    expect(await screen.findByRole('list')).toBeTruthy();
  });
});

describe('명부 거르기', () => {
  it('여러 낱말은 모두 포함해야 하고 대소문자를 가리지 않는다', () => {
    expect(filterMembers(MEMBERS, { query: '서울 로봇', cohortId: 'all' }).map((m) => m.id)).toEqual(['m1']);
    expect(filterMembers(MEMBERS, { query: '대표', cohortId: 'c2' })).toEqual([]);
  });

  it('기수 목록에 없는 기수도 칩으로 만든다', () => {
    expect(cohortOptions([], MEMBERS).map((o) => o.label)).toEqual(['전체', 'Hej 1기 (2026)', 'Hej 2기 (2027)']);
  });
});
