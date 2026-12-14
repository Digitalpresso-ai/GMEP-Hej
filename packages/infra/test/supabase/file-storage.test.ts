import { beforeEach, describe, expect, it } from 'vitest';
import { defaultStorageBucket, defaultViewUrlExpiresInSeconds, SupabaseFileStorage } from '../../src/supabase';
import { FakeSupabase } from './support/fake-supabase';

const photo = 'members/member-1/profile-file-1.jpg';
const otherPhoto = 'members/member-2/profile-file-2.png';

let fake: FakeSupabase;

function storage(options: { bucket?: string; viewUrlExpiresInSeconds?: number } = {}): SupabaseFileStorage {
  return new SupabaseFileStorage({
    url: fake.url,
    publishableKey: fake.publishableKey,
    secretKey: fake.secretKey,
    fetch: fake.fetch,
    ...options,
  });
}

beforeEach(() => {
  fake = new FakeSupabase();
});

describe('SupabaseFileStorage', () => {
  it('기본 버킷은 비공개 member-photos이고 조회 주소는 1시간 동안 유효하다', () => {
    expect(defaultStorageBucket).toBe('member-photos');
    expect(defaultViewUrlExpiresInSeconds).toBe(3600);
    expect(storage()).toMatchObject({ bucket: 'member-photos', viewUrlExpiresInSeconds: 3600 });
  });

  it('createUploadUrl: secret key로 서명 업로드 주소를 받아 경로와 함께 돌려준다', async () => {
    const upload = await storage().createUploadUrl(photo, { contentType: 'image/jpeg' });

    expect(upload.path).toBe(photo);
    const url = new URL(upload.url);
    expect(url.origin + url.pathname).toBe(`${fake.url}/storage/v1/object/upload/sign/member-photos/${photo}`);
    expect(url.searchParams.get('token')).toMatch(/^upload-/);
    expect(fake.requests[0]).toMatchObject({ method: 'POST', apikey: fake.secretKey, bearer: fake.secretKey });
  });

  it('createViewUrls: 있는 파일만 서명 조회 주소를 돌려준다', async () => {
    fake.addObject('member-photos', photo);

    const urls = await storage().createViewUrls([photo, otherPhoto]);

    expect([...urls.keys()]).toEqual([photo]);
    expect(urls.get(photo)).toMatch(new RegExp(`^${fake.url}/storage/v1/object/sign/member-photos/${photo}\\?token=`));
    expect(fake.requestsTo('POST', '/storage/v1/object/sign/member-photos')[0]?.body).toEqual({
      expiresIn: 3600,
      paths: [photo, otherPhoto],
    });
  });

  it('버킷 이름과 조회 주소 유효 시간을 바꿀 수 있다', async () => {
    fake.addObject('photos-preview', photo);

    const urls = await storage({ bucket: 'photos-preview', viewUrlExpiresInSeconds: 600 }).createViewUrls([photo]);

    expect(urls.size).toBe(1);
    expect(fake.requestsTo('POST', '/storage/v1/object/sign/photos-preview')[0]?.body).toMatchObject({ expiresIn: 600 });
  });

  it('경로가 없으면 요청하지 않는다', async () => {
    expect((await storage().createViewUrls([])).size).toBe(0);
    await storage().delete([]);

    expect(fake.requests).toEqual([]);
  });

  it('delete: 파일을 지우고, 없는 경로가 섞여 있어도 성공한다', async () => {
    fake.addObject('member-photos', photo);

    await storage().delete([photo, otherPhoto]);

    expect(fake.hasObject('member-photos', photo)).toBe(false);
    expect(fake.requestsTo('DELETE', '/storage/v1/object/member-photos')[0]?.body).toEqual({ prefixes: [photo, otherPhoto] });
  });

  it('Storage에 닿지 못하면 오류를 발생시킨다', async () => {
    fake.unavailable = true;
    const files = storage();

    await expect(files.createUploadUrl(photo)).rejects.toBeInstanceOf(Error);
    await expect(files.createViewUrls([photo])).rejects.toBeInstanceOf(Error);
    await expect(files.delete([photo])).rejects.toBeInstanceOf(Error);
  });
});
