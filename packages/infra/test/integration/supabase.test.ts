import { randomUUID } from 'node:crypto';
import { Unauthenticated } from '@gmep-hej/core';
import { describe, expect, it } from 'vitest';
import { createServerClient, defaultStorageBucket, SupabaseAuthGateway, SupabaseFileStorage } from '../../src/supabase';

// Supabase 로컬 스택(supabase start)이 실행 중일 때 `pnpm test:integration`으로 실행한다.
// SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY를 환경변수로 주지 않으면 건너뛴다.
// 만든 계정과 파일은 테스트가 끝날 때 지운다.

const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const configured = Boolean(url && publishableKey && secretKey);
const connection = { url: url ?? '', publishableKey: publishableKey ?? '', secretKey: secretKey ?? '' };
const bucket = process.env.SUPABASE_STORAGE_BUCKET || defaultStorageBucket;

describe.skipIf(!configured)('Supabase 로컬 스택', () => {
  it('가입 → 로그인 → 세션 확인 → 이 세션만 로그아웃 → 계정 삭제', async () => {
    const gateway = new SupabaseAuthGateway({ ...connection, appOrigin: 'http://localhost:5173' });
    const credentials = { email: `it-${randomUUID()}@example.test`, password: `pw-${randomUUID()}` };
    const { accountId } = await gateway.signUp(credentials);
    try {
      const first = await gateway.signIn(credentials);
      const second = await gateway.signIn(credentials);
      expect(first.accountId).toBe(accountId);
      expect(await gateway.verifySession(first.session)).toMatchObject({ accountId });

      await gateway.signOut(first.session);
      expect(await gateway.verifySession(first.session)).toBeNull();
      expect(await gateway.verifySession(second.session)).toMatchObject({ accountId });
    } finally {
      await gateway.deleteAccount(accountId);
    }
  });

  it('비밀번호를 바꾸면 요청한 세션은 유지되고 같은 계정의 다른 세션은 끝난다', async () => {
    const gateway = new SupabaseAuthGateway({ ...connection, appOrigin: 'http://localhost:5173' });
    const credentials = { email: `it-${randomUUID()}@example.test`, password: `pw-${randomUUID()}` };
    const { accountId } = await gateway.signUp(credentials);
    try {
      const current = await gateway.signIn(credentials);
      const otherDevice = await gateway.signIn(credentials);
      const newPassword = `pw-${randomUUID()}`;

      await gateway.changePassword(current.session, newPassword);

      expect(await gateway.verifySession(current.session)).toEqual({ accountId, session: current.session });
      expect(await gateway.verifySession(otherDevice.session)).toBeNull();
      await expect(gateway.signIn(credentials)).rejects.toBeInstanceOf(Unauthenticated);
      await expect(gateway.signIn({ ...credentials, password: newPassword })).resolves.toMatchObject({ accountId });
    } finally {
      await gateway.deleteAccount(accountId);
    }
  });

  it('서명 주소로 올리고, 조회 주소를 받고, 지운다', async (context) => {
    const { error } = await createServerClient(connection, connection.secretKey).storage.getBucket(bucket);
    if (error) context.skip(`버킷 ${bucket}이 없습니다.`);

    const storage = new SupabaseFileStorage({ ...connection, bucket });
    const path = `members/it-${randomUUID()}/profile-${randomUUID()}.png`;
    const upload = await storage.createUploadUrl(path, { contentType: 'image/png' });
    try {
      const put = await fetch(upload.url, {
        method: 'PUT',
        headers: { 'content-type': 'image/png' },
        body: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      });
      expect(put.ok).toBe(true);
      const urls = await storage.createViewUrls([path, `${path}.missing`]);
      expect([...urls.keys()]).toEqual([path]);
    } finally {
      await storage.delete([path]);
    }
    expect((await storage.createViewUrls([path])).size).toBe(0);
  });
});
