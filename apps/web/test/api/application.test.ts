import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PHOTO_TYPE_MESSAGE,
  PHOTO_UPLOAD_FAILED,
  getMyApplication,
  removeProfilePhoto,
  updateMyApplication,
  uploadProfilePhoto,
} from '../../src/api/application';
import { ApiError } from '../../src/api/client';
import { json, stubFetch } from '../fetch-mock';
import { MY_APPLICATION } from '../fixtures';

const UPLOAD_URL = 'https://storage.example.test/upload/m-pending.jpg?token=t';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('application API', () => {
  it('내 신청서를 조회하고 PUT으로 고친다', async () => {
    const { calls } = stubFetch(() => json(200, MY_APPLICATION));
    await expect(getMyApplication()).resolves.toMatchObject({ status: 'pending' });
    await updateMyApplication({ name: '홍길동', cohortId: 'c1', company: '새회사' });
    expect(calls().map(({ url, method }) => `${method} ${url}`)).toEqual(['GET /api/me/application', 'PUT /api/me/application']);
    expect(calls()[1]?.body).toEqual({ name: '홍길동', cohortId: 'c1', company: '새회사' });
  });

  it('사진은 업로드 주소 요청 → 파일 PUT → 사진 지정 순서로 올린다', async () => {
    const { calls } = stubFetch((url) => {
      if (url === '/api/me/photo/upload-url') return json(200, { path: 'members/m-pending.jpg', url: UPLOAD_URL });
      if (url === UPLOAD_URL) return new Response(null, { status: 200 });
      return json(200, { photoUrl: 'https://storage.example.test/view/m-pending.jpg' });
    });
    const file = new File(['x'], 'me.jpg', { type: 'image/jpeg' });
    await expect(uploadProfilePhoto(file)).resolves.toBe('https://storage.example.test/view/m-pending.jpg');
    const [first, second, third] = calls();
    expect(first).toMatchObject({ url: '/api/me/photo/upload-url', method: 'POST', body: { contentType: 'image/jpeg' } });
    expect(second).toMatchObject({ url: UPLOAD_URL, method: 'PUT', body: file });
    expect(second?.init?.credentials).toBe('omit');
    expect(third).toMatchObject({ url: '/api/me/photo', method: 'PUT', body: { path: 'members/m-pending.jpg' } });
  });

  it('지원하지 않는 형식은 요청 없이 오류를 낸다', async () => {
    const { fn } = stubFetch(() => json(200, {}));
    const error = await uploadProfilePhoto(new File(['x'], 'a.gif', { type: 'image/gif' })).catch((e: unknown) => e);
    expect((error as ApiError).message).toBe(PHOTO_TYPE_MESSAGE);
    expect(fn).not.toHaveBeenCalled();
  });

  it('저장소 업로드가 실패하면 사진 지정을 하지 않고 오류를 낸다', async () => {
    const { calls } = stubFetch((url) =>
      url === '/api/me/photo/upload-url' ? json(200, { path: 'p', url: UPLOAD_URL }) : new Response(null, { status: 400 }),
    );
    const error = await uploadProfilePhoto(new File(['x'], 'a.png', { type: 'image/png' })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe(PHOTO_UPLOAD_FAILED);
    expect(calls()).toHaveLength(2);
  });

  it('사진 지우기는 path null을 보낸다', async () => {
    const { calls } = stubFetch(() => json(200, { photoUrl: null }));
    await removeProfilePhoto();
    expect(calls()[0]).toMatchObject({ url: '/api/me/photo', method: 'PUT', body: { path: null } });
  });
});
