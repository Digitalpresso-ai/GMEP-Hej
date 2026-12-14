import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotosView } from '../../src/views/photos/photos-view';
import { json, noContent, stubFetch } from '../fetch-mock';
import { ME, renderWithSession } from '../support';

const photo = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  eventName: '2026 테스트 송년회',
  date: '2026-12-01',
  caption: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  url: `https://storage.example.test/view/${id}`,
  thumbnailUrl: `https://storage.example.test/view/${id}-thumb`,
  canManage: false,
  ...overrides,
});

const ALBUMS = [
  {
    eventName: '2026 테스트 송년회',
    date: '2026-12-02',
    photos: [photo('p1', { caption: '단체 사진', canManage: true }), photo('p2', { date: '2026-12-02' })],
  },
  { eventName: '가을 워크숍', date: '2026-10-01', photos: [photo('p3', { eventName: '가을 워크숍', date: '2026-10-01' })] },
];

const UPLOAD_ORIGIN = 'https://storage.example.test/upload/';

type Server = { albums?: unknown; failRegisterAfter?: number };

function stubServer({ albums = ALBUMS, failRegisterAfter }: Server = {}) {
  let uploads = 0;
  let registered = 0;
  return stubFetch((url, init) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/photos' && method === 'GET') return json(200, albums);
    if (url === '/api/photos/upload-url') {
      uploads += 1;
      const folder = `activity-photos/m-approved/f${uploads}`;
      return json(200, {
        original: { path: `${folder}/original.jpg`, url: `${UPLOAD_ORIGIN}${folder}/original` },
        thumbnail: { path: `${folder}/thumbnail.jpg`, url: `${UPLOAD_ORIGIN}${folder}/thumbnail` },
      });
    }
    if (url.startsWith(UPLOAD_ORIGIN)) return new Response(null, { status: 200 });
    if (url === '/api/photos' && method === 'POST') {
      if (failRegisterAfter !== undefined && registered >= failRegisterAfter) {
        return json(500, { code: 'internal', message: '내부 오류' });
      }
      registered += 1;
      return json(201, photo(`new-${registered}`, { canManage: true }));
    }
    if (method === 'DELETE') return noContent();
    return json(404, { code: 'not_found', message: '사진을 찾을 수 없습니다.' });
  });
}

// jsdom에는 이미지 읽기·캔버스·미리보기 주소가 없어서 대체한다. 줄인 사진의 크기는 encodedSize로 정한다.
let encodedSize = 1000;
beforeEach(() => {
  encodedSize = 1000;
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() })));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
    callback(new Blob([new Uint8Array(encodedSize)], { type: type ?? 'image/png' })),
  );
  let preview = 0;
  URL.createObjectURL = vi.fn(() => `blob:preview-${(preview += 1)}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const jpg = (name: string) => new File([new Uint8Array(10)], name, { type: 'image/jpeg' });

async function openUploadDialog() {
  await userEvent.click(await screen.findByRole('button', { name: '사진 올리기' }));
  return screen.getByRole('form', { name: '사진 올리기' });
}

async function fillDetails(form: HTMLElement) {
  await userEvent.type(within(form).getByLabelText('행사·모임 이름*'), '2026 테스트 송년회');
  fireEvent.change(within(form).getByLabelText('날짜*'), { target: { value: '2026-12-05' } });
  await userEvent.type(within(form).getByLabelText('설명'), '단체 사진');
}

const requests = (calls: () => { url: string; method: string }[]) =>
  calls()
    .filter((c) => !(c.method === 'GET' && c.url === '/api/photos'))
    .map(({ method, url }) => `${method} ${url.startsWith(UPLOAD_ORIGIN) ? url.slice(UPLOAD_ORIGIN.length) : url}`);

describe('활동사진', () => {
  it('승인 대기 회원에게는 사진을 요청하지 않고 대기 안내를 보여 주며 올리기 버튼이 없다', async () => {
    const { fn } = stubServer();
    renderWithSession(<PhotosView />, ME.pending, '/photos');
    expect(await screen.findByRole('heading', { name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '사진 올리기' })).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it('행사명 앨범을 날짜·장수와 함께 보여 주고 행사 칩으로 거른다', async () => {
    stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const album = await screen.findByRole('region', { name: '2026 테스트 송년회' });
    expect(within(album).getByRole('heading', { name: '2026 테스트 송년회' })).toBeTruthy();
    expect(within(album).getByText('2026.12.02 · 사진 2장')).toBeTruthy();
    const thumbs = within(album).getAllByRole('button');
    expect(thumbs.map((b) => b.getAttribute('aria-label'))).toEqual(['단체 사진', '2026 테스트 송년회']);
    expect(thumbs[0]!.querySelector('img')?.getAttribute('src')).toBe('https://storage.example.test/view/p1-thumb');

    const chips = within(screen.getByRole('group', { name: '행사' })).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual(['전체', '2026 테스트 송년회', '가을 워크숍']);
    await userEvent.click(chips[2]!);
    expect(chips[2]!.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('region', { name: '2026 테스트 송년회' })).toBeNull();
    expect(screen.getByRole('region', { name: '가을 워크숍' })).toBeTruthy();
  });

  it('사진이 없으면 첫 앨범을 만들어 달라는 안내를 보여 준다', async () => {
    stubServer({ albums: [] });
    renderWithSession(<PhotosView />, ME.admin, '/photos');
    expect(await screen.findByText('아직 올라온 사진이 없습니다. 첫 번째 활동 앨범을 만들어 주세요.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: '행사' })).toBeNull();
  });

  it('라이트박스는 같은 앨범 안에서 이전·다음 버튼과 좌우 화살표 키로 넘기고 끝에서 처음으로 돌아간다', async () => {
    stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    await userEvent.click(await screen.findByRole('button', { name: '단체 사진' }));
    const box = screen.getByRole('dialog', { name: '사진 보기' });
    const caption = () => box.querySelector('p')?.textContent;
    expect(caption()).toBe('2026 테스트 송년회 · 2026.12.01 — 단체 사진  (1/2)');
    expect(within(box).getByRole('img').getAttribute('src')).toBe('https://storage.example.test/view/p1');

    await userEvent.click(within(box).getByRole('button', { name: '다음 사진' }));
    expect(caption()).toBe('2026 테스트 송년회 · 2026.12.02  (2/2)');
    fireEvent.keyDown(box, { key: 'ArrowRight' });
    expect(caption()).toContain('(1/2)');
    fireEvent.keyDown(box, { key: 'ArrowLeft' });
    expect(caption()).toContain('(2/2)');
    await userEvent.click(within(box).getByRole('button', { name: '이전 사진' }));
    expect(caption()).toContain('(1/2)');

    await userEvent.click(within(box).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '사진 보기' })).toBeNull();
  });

  it('삭제 버튼은 수정·삭제할 수 있는 사진에만 보이고, 확인하면 DELETE 후 목록을 다시 불러온다', async () => {
    const { calls } = stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    await userEvent.click(await screen.findByRole('button', { name: '단체 사진' }));
    const box = screen.getByRole('dialog', { name: '사진 보기' });
    expect(within(box).getByRole('button', { name: '삭제' })).toBeTruthy();
    await userEvent.click(within(box).getByRole('button', { name: '다음 사진' }));
    expect(within(box).queryByRole('button', { name: '삭제' })).toBeNull();

    await userEvent.click(within(box).getByRole('button', { name: '이전 사진' }));
    await userEvent.click(within(box).getByRole('button', { name: '삭제' }));
    const confirm = screen.getByRole('dialog', { name: '사진을 삭제할까요?' });
    expect(within(confirm).getByText('2026 테스트 송년회 앨범에서 이 사진이 지워집니다.')).toBeTruthy();
    await userEvent.click(within(confirm).getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('삭제했습니다'));
    expect(requests(calls)).toEqual(['DELETE /api/photos/p1']);
    expect(calls().filter((c) => c.url === '/api/photos' && c.method === 'GET')).toHaveLength(2);
  });

  it('관리자에게는 서버가 허용한 사진마다 삭제 버튼이 보인다', async () => {
    stubServer({
      albums: [{ eventName: '가을 워크숍', date: '2026-10-01', photos: [photo('p3', { eventName: '가을 워크숍', canManage: true })] }],
    });
    renderWithSession(<PhotosView />, ME.admin, '/photos');
    await userEvent.click(await screen.findByRole('button', { name: '가을 워크숍' }));
    expect(within(screen.getByRole('dialog', { name: '사진 보기' })).getByRole('button', { name: '삭제' })).toBeTruthy();
  });

  it('여러 장을 골라 미리 보고, 한 장씩 주소 요청 → 업로드 → 등록한 뒤 장수를 알린다', async () => {
    const { calls } = stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const form = await openUploadDialog();
    await fillDetails(form);
    await userEvent.upload(within(form).getByLabelText('파일 선택'), [jpg('a.jpg'), jpg('b.jpg')]);
    expect(within(within(form).getByRole('list', { name: '고른 사진' })).getAllByRole('img')).toHaveLength(2);

    await userEvent.click(within(form).getByRole('button', { name: '올리기' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('사진 2장을 올렸습니다'));
    expect(requests(calls)).toEqual([
      'POST /api/photos/upload-url',
      'PUT activity-photos/m-approved/f1/original',
      'PUT activity-photos/m-approved/f1/thumbnail',
      'POST /api/photos',
      'POST /api/photos/upload-url',
      'PUT activity-photos/m-approved/f2/original',
      'PUT activity-photos/m-approved/f2/thumbnail',
      'POST /api/photos',
    ]);
    const register = calls().find((c) => c.url === '/api/photos' && c.method === 'POST');
    expect(register?.body).toEqual({
      path: 'activity-photos/m-approved/f1/original.jpg',
      thumbnailPath: 'activity-photos/m-approved/f1/thumbnail.jpg',
      eventName: '2026 테스트 송년회',
      date: '2026-12-05',
      caption: '단체 사진',
    });
    expect(screen.queryByRole('form', { name: '사진 올리기' })).toBeNull();
  });

  it('끌어다 놓은 사진도 고른 사진이 된다', async () => {
    stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const form = await openUploadDialog();
    fireEvent.drop(screen.getByTestId('photo-drop'), { dataTransfer: { files: [jpg('drop.jpg')] } });
    expect(within(form).getByRole('img', { name: 'drop.jpg' })).toBeTruthy();
  });

  it('올리는 동안 버튼에 진행 장수를 보여 준다', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const server = stubServer();
    const base = server.fn.getMockImplementation()!;
    server.fn.mockImplementation(async (input, init) => {
      if (String(input) === '/api/photos/upload-url') await gate;
      return base(input, init);
    });
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const form = await openUploadDialog();
    await fillDetails(form);
    await userEvent.upload(within(form).getByLabelText('파일 선택'), [jpg('a.jpg'), jpg('b.jpg'), jpg('c.jpg')]);
    await userEvent.click(within(form).getByRole('button', { name: '올리기' }));
    expect(await within(form).findByRole('button', { name: '올리는 중 1/3' })).toHaveProperty('disabled', true);
    release();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('사진 3장을 올렸습니다'));
  });

  it('중간에 실패하면 올린 장수와 실패 사실을 알리고, 다시 누르면 남은 사진만 올린다', async () => {
    const { calls } = stubServer({ failRegisterAfter: 1 });
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const form = await openUploadDialog();
    await fillDetails(form);
    await userEvent.upload(within(form).getByLabelText('파일 선택'), [jpg('a.jpg'), jpg('b.jpg'), jpg('c.jpg')]);
    await userEvent.click(within(form).getByRole('button', { name: '올리기' }));

    expect((await within(form).findByRole('alert')).textContent).toBe(
      '1장은 올렸지만 나머지는 실패했습니다. 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    );
    expect(within(within(form).getByRole('list', { name: '고른 사진' })).getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual([
      'b.jpg',
      'c.jpg',
    ]);
    expect(calls().filter((c) => c.url === '/api/photos' && c.method === 'POST')).toHaveLength(2);
    expect(screen.getByRole('form', { name: '사진 올리기' })).toBeTruthy();
  });

  it('허용하지 않는 형식은 고를 때 빼고, 줄인 뒤에도 5MB를 넘으면 올리기 전에 알린다', async () => {
    const { calls } = stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const form = await openUploadDialog();
    await fillDetails(form);
    const input = within(form).getByLabelText('파일 선택');

    await userEvent.upload(input, [jpg('a.jpg'), new File(['x'], 'anim.gif', { type: 'image/gif' })]);
    expect(within(form).getByRole('alert').textContent).toBe(
      '5MB 이하의 JPEG·PNG·WebP 사진만 올릴 수 있습니다. 제외한 파일: anim.gif',
    );
    expect(within(within(form).getByRole('list', { name: '고른 사진' })).getAllByRole('img')).toHaveLength(1);

    encodedSize = 5 * 1024 * 1024 + 1;
    await userEvent.click(within(form).getByRole('button', { name: '올리기' }));
    expect((await within(form).findByRole('alert')).textContent).toBe(
      '5MB 이하의 JPEG·PNG·WebP 사진만 올릴 수 있습니다. 확인할 사진: a.jpg',
    );
    expect(requests(calls)).toEqual([]);
  });

  it('행사명이 없거나 사진을 고르지 않으면 올리지 않는다', async () => {
    const { calls } = stubServer();
    renderWithSession(<PhotosView />, ME.approved, '/photos');
    const form = await openUploadDialog();
    await userEvent.click(within(form).getByRole('button', { name: '올리기' }));
    expect(within(form).getByText('행사·모임 이름을 입력해 주세요.')).toBeTruthy();

    await userEvent.type(within(form).getByLabelText('행사·모임 이름*'), '행사');
    await userEvent.click(within(form).getByRole('button', { name: '올리기' }));
    expect(within(form).getByRole('alert').textContent).toBe('사진을 한 장 이상 선택해 주세요.');
    expect(requests(calls)).toEqual([]);
  });
});
