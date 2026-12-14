import type { BylawsResponse } from '@gmep-hej/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BylawsView } from '../../src/views/bylaws/bylaws-view';
import { json, stubFetch } from '../fetch-mock';
import { ME, renderWithSession } from '../support';

const BYLAWS: BylawsResponse = {
  version: 1,
  text: '제1장 총칙\n제1조(명칭) 본 모임은 테스트 동문회라 칭한다.\n제2장 재정\n제3조(회비) 회비는 월 단위로 낸다.\n부칙\n1. 공포한 날부터 시행한다.',
  revisionNote: '2026.12.14 제정',
  revisedAt: '2026-12-14T01:00:00.000Z',
  articleCount: 2,
  blocks: [
    { type: 'chapter', number: 1, title: '총칙' },
    { type: 'article', number: 1, subNumber: null, heading: '제1조', title: '명칭', body: '본 모임은 테스트 동문회라 칭한다.' },
    { type: 'chapter', number: 2, title: '재정' },
    { type: 'article', number: 3, subNumber: null, heading: '제3조', title: '회비', body: '회비는 월 단위로 낸다.\n<b>태그</b>는 글자로 보인다.' },
    { type: 'chapter', number: null, title: '부칙' },
    { type: 'paragraph', body: '1. 공포한 날부터 시행한다.' },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const toc = () => screen.getByRole('navigation', { name: '정관 목차' });

describe('정관 화면', () => {
  it('승인 대기 회원에게는 접근 안내를 보여 주고 정관을 요청하지 않는다', async () => {
    const { fn } = stubFetch(() => json(200, BYLAWS));
    renderWithSession(<BylawsView />, ME.pending, '/bylaws');
    expect(await screen.findByRole('heading', { name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(fn).not.toHaveBeenCalled();
  });

  it('장·조와 목차, 개정 내역·최종 수정일·조항 수를 보여 준다', async () => {
    stubFetch(() => json(200, BYLAWS));
    renderWithSession(<BylawsView />, ME.approved, '/bylaws');
    expect(await screen.findByRole('heading', { name: '제1장 총칙' })).toBeTruthy();
    expect(within(toc()).getAllByRole('link').map((a) => a.textContent)).toEqual([
      '제1장 총칙',
      '제1조 명칭',
      '제2장 재정',
      '제3조 회비',
      '부칙',
    ]);
    expect(screen.getByText('2026.12.14 제정')).toBeTruthy();
    expect(screen.getByText('최종 수정 2026-12-14')).toBeTruthy();
    expect(screen.getByText('2개 조항')).toBeTruthy();
    // 본문은 HTML로 넣지 않는다.
    const article = screen.getByRole('region', { name: '제3조' });
    expect(article.querySelector('b b')).toBeNull();
    expect(within(article).getByText(/<b>태그<\/b>는 글자로 보인다/)).toBeTruthy();
  });

  it('목차를 누르면 그 조항으로 이동한다', async () => {
    stubFetch(() => json(200, BYLAWS));
    renderWithSession(<BylawsView />, ME.approved, '/bylaws');
    await screen.findByRole('heading', { name: '제1장 총칙' });
    const scroll = vi.fn();
    screen.getByRole('region', { name: '제3조' }).scrollIntoView = scroll;
    await userEvent.click(within(toc()).getByRole('link', { name: '제3조 회비' }));
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('검색어가 든 조항만 남기고 맞는 부분을 강조한다', async () => {
    stubFetch(() => json(200, BYLAWS));
    renderWithSession(<BylawsView />, ME.approved, '/bylaws');
    await screen.findByRole('heading', { name: '제1장 총칙' });
    await userEvent.type(screen.getByRole('searchbox', { name: '정관 검색' }), '회비');

    expect(within(toc()).getAllByRole('link').map((a) => a.textContent)).toEqual(['제2장 재정', '제3조 회비']);
    expect(screen.queryByRole('region', { name: '제1조' })).toBeNull();
    const marks = [...screen.getByRole('region', { name: '제3조' }).querySelectorAll('mark')].map((m) => m.textContent);
    expect(marks).toEqual(['회비', '회비']);

    await userEvent.clear(screen.getByRole('searchbox', { name: '정관 검색' }));
    await userEvent.type(screen.getByRole('searchbox', { name: '정관 검색' }), '없는말');
    expect(screen.getByText('검색 결과가 없습니다.')).toBeTruthy();
  });

  it('개정 버튼은 관리자에게만 보인다', async () => {
    stubFetch(() => json(200, BYLAWS));
    renderWithSession(<BylawsView />, ME.approved, '/bylaws');
    await screen.findByRole('heading', { name: '제1장 총칙' });
    expect(screen.queryByRole('button', { name: '정관 입력·개정' })).toBeNull();
  });

  it('관리자가 개정하면 본 판 번호와 함께 보내고 새 판을 보여 준다', async () => {
    const revised: BylawsResponse = {
      ...BYLAWS,
      version: 2,
      revisionNote: '2026.12.20 개정',
      text: '제1장 총칙\n제1조(명칭) 개정된 명칭',
      articleCount: 1,
      blocks: [
        { type: 'chapter', number: 1, title: '총칙' },
        { type: 'article', number: 1, subNumber: null, heading: '제1조', title: '명칭', body: '개정된 명칭' },
      ],
    };
    const { calls } = stubFetch((_url, init) => json(init?.method === 'POST' ? 201 : 200, init?.method === 'POST' ? revised : BYLAWS));
    renderWithSession(<BylawsView />, ME.admin, '/bylaws');
    await screen.findByRole('heading', { name: '제1장 총칙' });
    await userEvent.click(screen.getByRole('button', { name: '정관 입력·개정' }));
    const dialog = screen.getByRole('dialog', { name: '정관 입력·개정' });
    const text = within(dialog).getByRole('textbox', { name: '정관 전문' });
    expect((text as HTMLTextAreaElement).value).toBe(BYLAWS.text);
    await userEvent.clear(text);
    await userEvent.type(text, revised.text);
    const note = within(dialog).getByRole('textbox', { name: '제정 개정 내역' });
    await userEvent.clear(note);
    await userEvent.type(note, '2026.12.20 개정');
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('정관을 저장했습니다'));
    expect(calls().find((c) => c.method === 'POST')).toMatchObject({
      url: '/api/bylaws/revisions',
      body: { text: revised.text, revisionNote: '2026.12.20 개정', baseVersion: 1 },
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('개정된 명칭')).toBeTruthy();
  });

  it('다른 관리자가 먼저 개정했으면 대화상자에 서버 문구를 보여 준다', async () => {
    stubFetch((_url, init) =>
      init?.method === 'POST'
        ? json(409, { code: 'conflict', message: '다른 관리자가 먼저 정관을 개정했습니다. 새로 불러온 뒤 다시 개정해 주세요.' })
        : json(200, BYLAWS),
    );
    renderWithSession(<BylawsView />, ME.admin, '/bylaws');
    await screen.findByRole('heading', { name: '제1장 총칙' });
    await userEvent.click(screen.getByRole('button', { name: '정관 입력·개정' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '저장' }));
    expect((await within(screen.getByRole('dialog')).findByRole('alert')).textContent).toBe(
      '다른 관리자가 먼저 정관을 개정했습니다. 새로 불러온 뒤 다시 개정해 주세요.',
    );
  });

  it('본문을 비우면 요청하지 않고 입력 칸 아래에 알린다', async () => {
    const { calls } = stubFetch(() => json(200, BYLAWS));
    renderWithSession(<BylawsView />, ME.admin, '/bylaws');
    await screen.findByRole('heading', { name: '제1장 총칙' });
    await userEvent.click(screen.getByRole('button', { name: '정관 입력·개정' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.clear(within(dialog).getByRole('textbox', { name: '정관 전문' }));
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(within(dialog).getByText('정관 전문을 입력해 주세요.')).toBeTruthy();
    expect(calls().some((c) => c.method === 'POST')).toBe(false);
  });

  it('판이 없으면 역할에 맞는 안내를 보여 준다', async () => {
    stubFetch(() => json(404, { code: 'not_found', message: '아직 게시된 정관이 없습니다.' }));
    renderWithSession(<BylawsView />, ME.approved, '/bylaws');
    expect(await screen.findByText('아직 정관이 게시되지 않았습니다. 동문회 운영진이 곧 올릴 예정입니다.')).toBeTruthy();
  });
});
