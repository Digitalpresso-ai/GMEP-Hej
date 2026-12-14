import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewsView } from '../../src/views/news/news-view';
import { json, noContent, stubFetch } from '../fetch-mock';
import { ME, renderWithSession } from '../support';
import { NEWS } from './news-coup-fixtures';

function stubServer(overrides: (url: string, init?: RequestInit) => Response | undefined = () => undefined) {
  return stubFetch((url, init) => {
    const custom = overrides(url, init);
    if (custom) return custom;
    const method = init?.method ?? 'GET';
    if (url === '/api/news' && method === 'GET') return json(200, NEWS);
    if (url === '/api/news' && method === 'POST') return json(201, NEWS[0]);
    if (url === '/api/news/n1' && method === 'PUT') return json(200, NEWS[0]);
    if (url === '/api/news/n1' && method === 'DELETE') return noContent();
    return json(404, { code: 'not_found', message: '찾을 수 없습니다.' });
  });
}

const rowTitles = () =>
  within(screen.getByRole('list'))
    .getAllByRole('heading', { level: 4 })
    .map((h) => h.textContent);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('동문 소식', () => {
  it('승인 대기 회원에게는 소식을 요청하지 않고 대기 안내와 추가 버튼 없이 보여 준다', async () => {
    const { fn } = stubServer();
    renderWithSession(<NewsView />, ME.pending, '/news');
    expect(await screen.findByRole('heading', { name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '소식 추가' })).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it('목록을 날짜순으로 보여 주고, 종류 칩과 검색으로 거른다', async () => {
    stubServer();
    renderWithSession(<NewsView />, ME.approved, '/news');
    await screen.findByRole('list');
    expect(rowTitles()).toEqual([NEWS[0]!.title, NEWS[1]!.title]);
    expect(screen.getByText('2026.03.05')).toBeTruthy();
    expect(screen.getByRole('link', { name: NEWS[0]!.title }).getAttribute('href')).toBe('https://news.example.test/1');
    expect(screen.getByText(/테스트벤처스 · Pre-A 10억 원/)).toBeTruthy();

    const chips = within(screen.getByRole('group', { name: '소식 종류' })).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual(['전체 2', '언론보도 1', '투자유치 1']);
    await userEvent.click(screen.getByRole('button', { name: '언론보도 1' }));
    expect(rowTitles()).toEqual([NEWS[1]!.title]);

    await userEvent.click(screen.getByRole('button', { name: '전체 2' }));
    await userEvent.type(screen.getByRole('searchbox', { name: '소식 검색' }), '없는 검색어');
    expect(screen.getByText('해당하는 소식이 없습니다.')).toBeTruthy();
  });

  it('주소의 kind로 처음 고른 종류를 정한다', async () => {
    stubServer();
    renderWithSession(<NewsView />, ME.approved, '/news?kind=investment');
    await screen.findByRole('list');
    expect(rowTitles()).toEqual([NEWS[0]!.title]);
  });

  it('수정 버튼은 고칠 수 있는 소식에만 보인다', async () => {
    stubServer();
    renderWithSession(<NewsView />, ME.approved, '/news');
    await screen.findByRole('list');
    expect(screen.getByRole('button', { name: `${NEWS[0]!.title} 수정` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: `${NEWS[1]!.title} 수정` })).toBeNull();
  });

  it('빈 목록과 불러오기 실패를 알려 준다', async () => {
    stubServer((url) => (url === '/api/news' ? json(200, []) : undefined));
    renderWithSession(<NewsView />, ME.approved, '/news');
    expect(await screen.findByText(/아직 등록된 소식이 없습니다/)).toBeTruthy();
    vi.unstubAllGlobals();

    stubServer((url) => (url === '/api/news' ? json(500, { code: 'internal', message: 'x' }) : undefined));
    renderWithSession(<NewsView />, ME.admin, '/news');
    expect(await screen.findByRole('button', { name: '다시 불러오기' })).toBeTruthy();
  });

  it('등록 폼은 필수 항목을 입력 칸 아래에 알리고, 맞게 고치면 보낸다', async () => {
    const { calls } = stubServer();
    renderWithSession(<NewsView />, ME.approved, '/news');
    await screen.findByRole('list');
    await userEvent.click(screen.getByRole('button', { name: '소식 추가' }));
    const dialog = screen.getByRole('dialog', { name: '소식 추가' });

    expect(within(dialog).queryByLabelText('투자 단계·금액')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(within(dialog).getAllByText('값을 입력해 주세요.')).toHaveLength(2);
    expect(calls().filter((c) => c.method === 'POST')).toEqual([]);

    await userEvent.selectOptions(within(dialog).getByLabelText('종류*'), 'investment');
    await userEvent.type(within(dialog).getByLabelText('제목*'), '테스트회사3, 투자 유치');
    await userEvent.type(within(dialog).getByLabelText('투자사*'), '테스트벤처스');
    await userEvent.clear(within(dialog).getByLabelText('날짜*'));
    await userEvent.type(within(dialog).getByLabelText('날짜*'), '2026-04-01');
    await userEvent.type(within(dialog).getByLabelText('투자 단계·금액'), '시드 5억 원');
    await userEvent.type(within(dialog).getByLabelText('링크'), 'http://bad.example.test');
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(within(dialog).getByText('https:// 로 시작하는 주소만 입력할 수 있습니다.')).toBeTruthy();

    await userEvent.clear(within(dialog).getByLabelText('링크'));
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    await waitFor(() => expect(calls().filter((c) => c.method === 'POST')).toHaveLength(1));
    expect(calls().find((c) => c.method === 'POST')?.body).toEqual({
      kind: 'investment',
      title: '테스트회사3, 투자 유치',
      source: '테스트벤처스',
      date: '2026-04-01',
      amount: '시드 5억 원',
      relatedMembers: '',
      url: '',
      summary: '',
    });
    expect(await screen.findByText('저장했습니다')).toBeTruthy();
    await waitFor(() => expect(calls().filter((c) => c.url === '/api/news' && c.method === 'GET')).toHaveLength(2));
  });

  it('서버의 입력 오류는 칸 아래에, 그 밖의 실패는 알림으로 보여 준다', async () => {
    let status = 422;
    stubServer((url, init) =>
      url === '/api/news/n1' && init?.method === 'PUT'
        ? status === 422
          ? json(422, { code: 'validation', message: '입력 값을 확인해 주세요.', fields: { title: '160자 이하로 입력해 주세요.' } })
          : json(403, { code: 'forbidden', message: '권한이 없습니다.' })
        : undefined,
    );
    renderWithSession(<NewsView />, ME.approved, '/news');
    await userEvent.click(await screen.findByRole('button', { name: `${NEWS[0]!.title} 수정` }));
    const dialog = screen.getByRole('dialog', { name: '소식 수정' });
    expect((within(dialog).getByLabelText('투자 단계·금액') as HTMLInputElement).value).toBe('Pre-A 10억 원');
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(await within(dialog).findByText('160자 이하로 입력해 주세요.')).toBeTruthy();

    status = 403;
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(await screen.findByText('권한이 없습니다.')).toBeTruthy();
  });

  it('삭제는 확인한 뒤 요청한다', async () => {
    const { calls } = stubServer();
    renderWithSession(<NewsView />, ME.approved, '/news');
    await userEvent.click(await screen.findByRole('button', { name: `${NEWS[0]!.title} 수정` }));
    await userEvent.click(within(screen.getByRole('dialog', { name: '소식 수정' })).getByRole('button', { name: '삭제' }));
    const confirm = screen.getByRole('dialog', { name: '소식을 삭제할까요?' });
    await userEvent.click(within(confirm).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(calls().some((c) => c.url === '/api/news/n1' && c.method === 'DELETE')).toBe(true));
    expect(await screen.findByText('삭제했습니다')).toBeTruthy();
  });
});
