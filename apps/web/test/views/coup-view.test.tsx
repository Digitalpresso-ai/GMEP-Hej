import { PHOTO_MESSAGES } from '@gmep-hej/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoupView } from '../../src/views/coup/coup-view';
import { json, stubFetch } from '../fetch-mock';
import { MEMBERS } from '../fixtures';
import { ME, renderWithSession } from '../support';
import { ACHIEVEMENTS, OPPORTUNITIES } from './news-coup-fixtures';

const INTERESTED = [{ memberId: 'm1', name: '회원5', company: '테스트회사5', title: '대표', interestedAt: '2026-03-03T00:00:00.000Z' }];

function stubServer(overrides: (url: string, init?: RequestInit) => Response | undefined = () => undefined) {
  return stubFetch((url, init) => {
    const custom = overrides(url, init);
    if (custom) return custom;
    const method = init?.method ?? 'GET';
    if (url === '/api/coups/opportunities') return json(200, OPPORTUNITIES);
    if (url === '/api/coups/achievements') return json(200, ACHIEVEMENTS);
    if (url === '/api/coups/c1/interest' && method === 'PUT') return json(200, { interested: true, interestCount: 2 });
    if (url === '/api/coups/c1/interest' && method === 'DELETE') return json(200, { interested: false, interestCount: 1 });
    if (url === '/api/coups/c2/interests') return json(200, INTERESTED);
    if (url === '/api/coups' && method === 'POST') return json(201, ACHIEVEMENTS[0]);
    if (url === '/api/members') return json(200, [...MEMBERS, { ...MEMBERS[2]!, id: 'm-approved', name: '회원1' }]);
    return json(404, { code: 'not_found', message: '찾을 수 없습니다.' });
  });
}

const cardTitles = () =>
  within(screen.getAllByRole('list')[0]!)
    .getAllByRole('heading', { level: 4 })
    .map((h) => h.textContent);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Co-up', () => {
  it('비로그인에게는 목록을 요청하지 않고 로그인 안내를 보여 준다', async () => {
    const { fn } = stubServer();
    renderWithSession(<CoupView />, ME.anon, '/coup');
    expect(await screen.findByRole('heading', { name: 'Co-up은 승인된 동문에게만 열립니다' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '파트너 찾기 올리기' })).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it('기회 목록: 운영 원칙, 사업 유형 칩, D-day, 글쓴이, 관심 표시 버튼을 보여 준다', async () => {
    stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    expect(await screen.findByText(/단순 홍보·영업 글은 올리지 않습니다/)).toBeTruthy();
    await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
    expect(cardTitles()).toEqual(OPPORTUNITIES.map((o) => o.title));

    const first = screen.getByRole('heading', { name: OPPORTUNITIES[0]!.title }).closest('article')!;
    expect(within(first).getByText('D-2')).toBeTruthy();
    expect(within(first).getByText('마감 2026.04.12')).toBeTruthy();
    expect(within(first).getByText('모집 중')).toBeTruthy();
    expect(within(first).getByRole('button', { name: /회원2/ })).toBeTruthy();
    expect(within(first).getByText('관심 1명')).toBeTruthy();
    expect(within(first).queryByRole('button', { name: '명단 보기' })).toBeNull();

    // 본인 글에는 관심 표시 버튼이 없고, 마감된 기회는 버튼이 비활성이며 D-day를 표시하지 않는다.
    const mine = screen.getByRole('heading', { name: OPPORTUNITIES[1]!.title }).closest('article')!;
    expect(within(mine).queryByRole('button', { name: /함께하고 싶어요/ })).toBeNull();
    const closed = screen.getByRole('heading', { name: OPPORTUNITIES[2]!.title }).closest('article')!;
    expect((within(closed).getByRole('button', { name: '함께하고 싶어요' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(closed).queryByText('마감일 지남')).toBeNull();
    expect(within(closed).getByText('탈퇴한 동문')).toBeTruthy();

    const chips = within(screen.getByRole('group', { name: '사업 유형' })).getAllByRole('button');
    expect(chips[0]?.textContent).toBe('전체 3');
    await userEvent.click(screen.getByRole('button', { name: '전시회 공동 참가 1' }));
    expect(cardTitles()).toEqual([OPPORTUNITIES[1]!.title]);
  });

  it('수정 버튼은 작성자·관리자가 고칠 수 있는 글에만 보인다', async () => {
    stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
    expect(screen.queryByRole('button', { name: `${OPPORTUNITIES[0]!.title} 수정` })).toBeNull();
    expect(screen.getByRole('button', { name: `${OPPORTUNITIES[1]!.title} 수정` })).toBeTruthy();
  });

  it('관심 표시를 켜고 끄면 버튼 상태와 관심 수가 바뀐다', async () => {
    const { calls } = stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
    const first = () => screen.getByRole('heading', { name: OPPORTUNITIES[0]!.title }).closest('article')!;

    await userEvent.click(within(first()).getByRole('button', { name: '함께하고 싶어요' }));
    const on = await within(first()).findByRole('button', { name: '함께하고 싶어요 ✓' });
    expect(on.getAttribute('aria-pressed')).toBe('true');
    expect(within(first()).getByText('관심 2명')).toBeTruthy();
    expect(await screen.findByText('관심을 표시했습니다. 글쓴이가 연락할 수 있습니다.')).toBeTruthy();

    await userEvent.click(on);
    expect((await within(first()).findByRole('button', { name: '함께하고 싶어요' })).getAttribute('aria-pressed')).toBe('false');
    expect(calls().filter((c) => c.url === '/api/coups/c1/interest').map((c) => c.method)).toEqual(['PUT', 'DELETE']);
  });

  it('작성자는 관심자 명단을 연다', async () => {
    stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    const mine = (await screen.findByRole('heading', { name: OPPORTUNITIES[1]!.title })).closest('article')!;
    await userEvent.click(within(mine).getByRole('button', { name: '명단 보기' }));
    const dialog = screen.getByRole('dialog', { name: '관심 표시한 동문' });
    expect(await within(dialog).findByText('회원5')).toBeTruthy();
    expect(within(dialog).getByText('테스트회사5 · 대표')).toBeTruthy();
  });

  it('성과로 바꾸면 성과 카드와 함께한 동문을 보여 주고 올리기 버튼 문구가 바뀐다', async () => {
    stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
    await userEvent.click(screen.getByRole('button', { name: '함께 해낸 성과' }));
    expect(await screen.findByRole('heading', { name: ACHIEVEMENTS[0]!.title })).toBeTruthy();
    expect(screen.getByText('컨소시엄 선정')).toBeTruthy();
    expect(screen.getByText('회원1(테스트회사1), 회원2 · 테스트대학교')).toBeTruthy();
    expect(screen.getByRole('button', { name: '성과 공유하기' })).toBeTruthy();
  });

  it('빈 목록 안내를 보여 준다', async () => {
    stubServer((url) => (url.startsWith('/api/coups/') ? json(200, []) : undefined));
    renderWithSession(<CoupView />, ME.admin, '/coup');
    expect(await screen.findByText(/아직 올라온 기회가 없습니다/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '함께 해낸 성과' }));
    expect(await screen.findByText(/동문과 함께 선정·수주한 사업이 생기면/)).toBeTruthy();
  });

  it('등록 폼: 기회의 필수 항목을 칸 아래에 알리고, 성과는 함께한 동문을 골라 보낸다', async () => {
    const { calls } = stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
    await userEvent.click(screen.getByRole('button', { name: '파트너 찾기 올리기' }));
    let dialog = screen.getByRole('dialog', { name: '파트너 찾기 올리기' });
    expect(within(dialog).getByText(/‘함께하고 싶어요’를 누르면/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(within(dialog).getAllByText('값을 입력해 주세요.')).toHaveLength(2);

    await userEvent.click(within(dialog).getByRole('button', { name: '함께 해낸 성과' }));
    dialog = screen.getByRole('dialog', { name: '함께 해낸 성과 공유하기' });
    await userEvent.type(within(dialog).getByLabelText('무엇을 함께 했나요*'), '테스트 공동 수주');
    await userEvent.type(within(dialog).getByLabelText('성과 한 줄*'), '공동 수주');
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: /홍길동/ }));
    expect((within(dialog).getByRole('checkbox', { name: /회원1/ }) as HTMLInputElement).checked).toBe(true);
    expect(within(dialog).getByText('2명 선택')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(calls().some((c) => c.url === '/api/coups' && c.method === 'POST')).toBe(true));
    expect(calls().find((c) => c.url === '/api/coups' && c.method === 'POST')?.body).toMatchObject({
      kind: 'achievement',
      title: '테스트 공동 수주',
      result: '공동 수주',
      partnerMemberIds: ['m-approved', 'm1'],
    });
    expect(await screen.findByText('올렸습니다')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: ACHIEVEMENTS[0]!.title })).toBeTruthy();
  });

  it('함께한 동문을 모두 빼면 칸 아래에 알린다', async () => {
    stubServer();
    renderWithSession(<CoupView />, ME.approved, '/coup');
    await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
    await userEvent.click(screen.getByRole('button', { name: '함께 해낸 성과' }));
    await userEvent.click(screen.getByRole('button', { name: '성과 공유하기' }));
    const dialog = screen.getByRole('dialog', { name: '함께 해낸 성과 공유하기' });
    await userEvent.type(within(dialog).getByLabelText('무엇을 함께 했나요*'), '제목');
    await userEvent.type(within(dialog).getByLabelText('성과 한 줄*'), '성과');
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: /회원1/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(within(dialog).getByText('함께한 동문을 한 명 이상 골라 주세요.')).toBeTruthy();
  });

  describe('성과 대표 사진', () => {
    const UPLOAD_URL = 'https://storage.example.test/upload/coup?token=t';

    beforeEach(() => {
      // jsdom에는 이미지 디코딩과 캔버스가 없다. 3200×2400 사진을 읽고, 줄인 결과는 1000바이트 JPEG로 만든다.
      vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3200, height: 2400, close: vi.fn() })));
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback, type) {
        callback(new Blob([new Uint8Array(1000)], { type: type ?? 'image/png' }));
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    function stubWithUpload() {
      return stubServer((url) => {
        if (url === '/api/coups/photo/upload-url') return json(200, { path: 'coup-photos/m-approved/f1.jpg', url: UPLOAD_URL });
        if (url === UPLOAD_URL) return new Response(null, { status: 200 });
        return undefined;
      });
    }

    async function openAchievementForm() {
      renderWithSession(<CoupView />, ME.approved, '/coup');
      await screen.findByRole('heading', { name: OPPORTUNITIES[0]!.title });
      await userEvent.click(screen.getByRole('button', { name: '함께 해낸 성과' }));
      await userEvent.click(screen.getByRole('button', { name: '성과 공유하기' }));
      const dialog = screen.getByRole('dialog', { name: '함께 해낸 성과 공유하기' });
      await userEvent.type(within(dialog).getByLabelText('무엇을 함께 했나요*'), '테스트 공동 수주');
      await userEvent.type(within(dialog).getByLabelText('성과 한 줄*'), '공동 수주');
      await userEvent.click(await within(dialog).findByRole('checkbox', { name: /홍길동/ }));
      return dialog;
    }

    it('긴 변 1600px JPEG로 줄여 올리고, 올린 경로를 성과와 함께 보낸다', async () => {
      const { calls } = stubWithUpload();
      const dialog = await openAchievementForm();
      await userEvent.upload(within(dialog).getByLabelText('대표 사진'), new File([new Uint8Array(10)], 'big.png', { type: 'image/png' }));
      await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

      await waitFor(() => expect(calls().some((c) => c.url === '/api/coups' && c.method === 'POST')).toBe(true));
      const canvas = vi.mocked(HTMLCanvasElement.prototype.toBlob).mock.contexts[0] as HTMLCanvasElement;
      expect([canvas.width, canvas.height]).toEqual([1600, 1200]);
      expect(calls().find((c) => c.url === '/api/coups/photo/upload-url')?.body).toEqual({ contentType: 'image/jpeg' });
      const put = calls().find((c) => c.url === UPLOAD_URL);
      expect((put?.body as Blob).size).toBe(1000);
      expect(calls().find((c) => c.url === '/api/coups' && c.method === 'POST')?.body).toMatchObject({
        photoPath: 'coup-photos/m-approved/f1.jpg',
      });
    });

    it('허용하지 않는 형식이면 올리기 전에 칸 아래에 알리고 요청하지 않는다', async () => {
      const { calls } = stubWithUpload();
      const dialog = await openAchievementForm();
      await userEvent.upload(within(dialog).getByLabelText('대표 사진'), new File(['x'], 'a.gif', { type: 'image/gif' }), {
        applyAccept: false,
      });
      await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

      expect(await within(dialog).findByText(PHOTO_MESSAGES.fileRule)).toBeTruthy();
      expect(calls().some((c) => c.url === '/api/coups/photo/upload-url' || c.url === '/api/coups')).toBe(false);
    });

    it('줄인 뒤에도 5MB를 넘으면 올리기 전에 알린다', async () => {
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
        callback(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: type ?? 'image/png' }));
      });
      const { calls } = stubWithUpload();
      const dialog = await openAchievementForm();
      await userEvent.upload(within(dialog).getByLabelText('대표 사진'), new File([new Uint8Array(10)], 'big.jpg', { type: 'image/jpeg' }));
      await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

      expect(await within(dialog).findByText(PHOTO_MESSAGES.fileRule)).toBeTruthy();
      expect(calls().some((c) => c.url === '/api/coups/photo/upload-url')).toBe(false);
    });
  });
});
