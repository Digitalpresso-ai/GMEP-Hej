import { PHOTO_MESSAGES } from '@gmep-hej/contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JoinView } from '../../src/views/join/join-view';
import { json, noContent, stubFetch } from '../fetch-mock';
import { COHORTS, MY_APPLICATION } from '../fixtures';
import { ME, renderWithSession } from '../support';

const UPLOAD_URL = 'https://storage.example.test/upload?token=t';
const VIEW_URL = 'https://storage.example.test/view/me.jpg';

function stubServer(overrides: Partial<Record<string, (init?: RequestInit) => Response>> = {}) {
  return stubFetch((url, init) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const override = overrides[key];
    if (override) return override(init);
    if (url === '/api/cohorts') return json(200, COHORTS);
    if (key === 'GET /api/me/application') return json(200, MY_APPLICATION);
    if (key === 'PUT /api/me/application') return json(200, { ...MY_APPLICATION, ...JSON.parse(String(init?.body)) });
    if (url === '/api/me/photo/upload-url') return json(200, { path: 'members/m-pending.jpg', url: UPLOAD_URL });
    if (url === UPLOAD_URL) return new Response(null, { status: 200 });
    if (url === '/api/me/photo') return json(200, { photoUrl: VIEW_URL });
    if (url === '/api/auth/password') return noContent();
    return json(404, { code: 'not_found', message: '없음' });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('내 신청서', () => {
  it('승인 대기 회원에게 상태 안내와 저장된 신청 내용을 보여 준다', async () => {
    stubServer();
    renderWithSession(<JoinView />, ME.pending, '/join');
    expect(await screen.findByRole('heading', { level: 2, name: '신청 내용 수정' })).toBeTruthy();
    expect(screen.getByText('가입 승인을 기다리고 있습니다')).toBeTruthy();
    expect(((await screen.findByLabelText('이름*')) as HTMLInputElement).value).toBe('홍길동');
    expect((screen.getByLabelText('회사') as HTMLInputElement).value).toBe('가나다로보틱스');
    await waitFor(() => expect((screen.getByLabelText('기수*') as HTMLSelectElement).value).toBe('c1'));
    expect(screen.getByText(/hong@example.test/)).toBeTruthy();
  });

  it('승인 동문은 내 정보 수정 화면으로 보인다', async () => {
    stubServer({ 'GET /api/me/application': () => json(200, { ...MY_APPLICATION, status: 'approved' }) });
    renderWithSession(<JoinView />, ME.approved, '/join');
    expect(await screen.findByRole('heading', { level: 2, name: '내 정보 수정' })).toBeTruthy();
    expect(screen.getByText('승인된 동문입니다')).toBeTruthy();
  });

  it('고친 내용을 PUT으로 저장하고 알림을 띄운다', async () => {
    const { calls } = stubServer();
    renderWithSession(<JoinView />, ME.pending, '/join');
    const company = await screen.findByLabelText('회사');
    await userEvent.clear(company);
    await userEvent.type(screen.getByLabelText('직함'), '이사');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('저장했습니다'));
    const put = calls().find((c) => c.method === 'PUT' && c.url === '/api/me/application');
    expect(put?.body).toEqual({ name: '홍길동', cohortId: 'c1', title: '이사' });
  });

  it('잘못된 링크는 저장하지 않고 칸 아래에 알려 준다', async () => {
    const { calls } = stubServer();
    renderWithSession(<JoinView />, ME.pending, '/join');
    await userEvent.type(await screen.findByLabelText('링크'), 'ftp://files.example.test');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(screen.getByText('https:// 로 시작하는 주소만 입력할 수 있습니다.')).toBeTruthy();
    expect(calls().some((c) => c.method === 'PUT')).toBe(false);
  });

  it('프로필 사진을 올리면 새 사진을 보여 준다', async () => {
    const { calls } = stubServer({ 'GET /api/me/application': () => json(200, { ...MY_APPLICATION, status: 'approved' }) });
    renderWithSession(<JoinView />, ME.approved, '/join');
    const input = await screen.findByLabelText('사진 올리기');
    await userEvent.upload(input, new File(['x'], 'me.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('사진 바꾸기')).toBeTruthy();
    expect(document.querySelector(`img[src="${VIEW_URL}"]`)).toBeTruthy();
    expect(calls().map((c) => `${c.method} ${c.url}`)).toEqual(
      expect.arrayContaining(['POST /api/me/photo/upload-url', `PUT ${UPLOAD_URL}`, 'PUT /api/me/photo']),
    );
    expect(screen.getByRole('button', { name: '사진 지우기' })).toBeTruthy();
  });

  it('지원하지 않는 사진 형식은 올리기 전에 안내한다', async () => {
    const { calls } = stubServer();
    renderWithSession(<JoinView />, ME.pending, '/join');
    const input = await screen.findByLabelText('사진 올리기');
    await userEvent.upload(input, new File(['x'], 'me.gif', { type: 'image/gif' }), { applyAccept: false });
    expect(await screen.findByText(PHOTO_MESSAGES.fileRule)).toBeTruthy();
    expect(calls().some((c) => c.url === '/api/me/photo/upload-url')).toBe(false);
  });

  describe('프로필 사진 줄이기', () => {
    let encodedSize = 1000;

    beforeEach(() => {
      // jsdom에는 이미지 디코딩과 캔버스가 없다. 3200×2400 사진을 읽고, 줄인 결과는 정한 크기의 JPEG로 만든다.
      vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3200, height: 2400, close: vi.fn() })));
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
        callback(new Blob([new Uint8Array(encodedSize)], { type: type ?? 'image/png' }));
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
      encodedSize = 1000;
    });

    it('긴 변 800px JPEG로 줄여 올린다', async () => {
      const { calls } = stubServer({ 'GET /api/me/application': () => json(200, { ...MY_APPLICATION, status: 'approved' }) });
      renderWithSession(<JoinView />, ME.approved, '/join');
      await userEvent.upload(await screen.findByLabelText('사진 올리기'), new File([new Uint8Array(10)], 'me.png', { type: 'image/png' }));
      expect(await screen.findByText('사진 바꾸기')).toBeTruthy();
      const canvas = vi.mocked(HTMLCanvasElement.prototype.toBlob).mock.contexts[0] as HTMLCanvasElement;
      expect([canvas.width, canvas.height]).toEqual([800, 600]);
      expect(calls().find((c) => c.url === '/api/me/photo/upload-url')?.body).toEqual({ contentType: 'image/jpeg' });
      expect((calls().find((c) => c.url === UPLOAD_URL)?.body as Blob).size).toBe(1000);
    });

    it('줄인 뒤에도 5MB를 넘으면 올리기 전에 알린다', async () => {
      encodedSize = 5 * 1024 * 1024 + 1;
      const { calls } = stubServer();
      renderWithSession(<JoinView />, ME.pending, '/join');
      await userEvent.upload(await screen.findByLabelText('사진 올리기'), new File([new Uint8Array(10)], 'me.jpg', { type: 'image/jpeg' }));
      expect(await screen.findByText(PHOTO_MESSAGES.fileRule)).toBeTruthy();
      expect(calls().some((c) => c.url === '/api/me/photo/upload-url')).toBe(false);
    });
  });

  it('비밀번호 변경: 현재 비밀번호가 틀리면 서버 문구를 칸 아래에 보여 준다', async () => {
    stubServer({
      'POST /api/auth/password': () =>
        json(422, { code: 'validation', message: '입력값을 확인해 주세요.', fields: { currentPassword: '현재 비밀번호가 맞지 않습니다.' } }),
    });
    renderWithSession(<JoinView />, ME.pending, '/join');
    await userEvent.type(await screen.findByLabelText('현재 비밀번호*'), 'oldpassword');
    await userEvent.type(screen.getByLabelText('새 비밀번호*'), 'newpassword1');
    await userEvent.type(screen.getByLabelText('새 비밀번호 확인*'), 'newpassword1');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }));
    expect(await screen.findByText('현재 비밀번호가 맞지 않습니다.')).toBeTruthy();
  });

  it('비밀번호 변경에 성공하면 칸을 비우고 알림을 띄운다', async () => {
    const { calls } = stubServer();
    renderWithSession(<JoinView />, ME.pending, '/join');
    await userEvent.type(await screen.findByLabelText('현재 비밀번호*'), 'oldpassword');
    await userEvent.type(screen.getByLabelText('새 비밀번호*'), 'newpassword1');
    await userEvent.type(screen.getByLabelText('새 비밀번호 확인*'), 'newpassword1');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('비밀번호를 바꿨습니다'));
    expect((screen.getByLabelText('현재 비밀번호*') as HTMLInputElement).value).toBe('');
    expect(calls().find((c) => c.url === '/api/auth/password')?.body).toEqual({
      currentPassword: 'oldpassword',
      newPassword: 'newpassword1',
    });
  });

  it('신청서를 불러오지 못하면 다시 불러오기 버튼을 보여 준다', async () => {
    let fail = true;
    stubServer({
      'GET /api/me/application': () => (fail ? json(500, { code: 'internal', message: 'x' }) : json(200, MY_APPLICATION)),
    });
    renderWithSession(<JoinView />, ME.pending, '/join');
    expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: '다시 불러오기' }));
    expect(await screen.findByLabelText('이름*')).toBeTruthy();
  });
});
