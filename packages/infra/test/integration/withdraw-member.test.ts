import { randomUUID } from 'node:crypto';
import {
  activityPhotoPath,
  coupPhotoPath,
  createWithdrawMember,
  profilePhotoPath,
  Unauthenticated,
  type AuthGateway,
} from '@gmep-hej/core';
import {
  fixtureCohorts,
  makeActivityPhoto,
  makeApprovedMember,
  makeCoupAchievement,
  makeCoupInterest,
  makeCoupOpportunity,
  makeDuesPayment,
  makeNewsPost,
} from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDrizzleRepositories } from '../../src/db/unit-of-work';
import { createServerClient, defaultStorageBucket, SupabaseAuthGateway, SupabaseFileStorage } from '../../src/supabase';
import { createPostgresTestDatabase, type PostgresTestDatabase } from './support/postgres-database';

// 탈퇴 유스케이스를 실제 PostgreSQL 외래키, Supabase Auth, Storage로 실행한다.
// DATABASE_URL과 Supabase 접속 값을 주지 않으면 건너뛴다. pnpm test:integration:local이 넘긴다.
// DB는 테스트용 데이터베이스를 따로 만들어 쓰고 끝나면 지운다. 만든 계정과 파일도 테스트가 끝날 때 지운다.

const databaseUrl = process.env.DATABASE_URL;
const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const configured = Boolean(databaseUrl && url && publishableKey && secretKey);
const connection = { url: url ?? '', publishableKey: publishableKey ?? '', secretKey: secretKey ?? '' };
const bucket = process.env.SUPABASE_STORAGE_BUCKET || defaultStorageBucket;

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

describe.skipIf(!configured)('탈퇴(로컬 스택)', () => {
  let testDb: PostgresTestDatabase;
  const gateway = new SupabaseAuthGateway({ ...connection, appOrigin: 'http://localhost:5173' });
  const storage = new SupabaseFileStorage({ ...connection, bucket });
  const accounts: string[] = [];
  const files: string[] = [];

  beforeAll(async () => {
    testDb = await createPostgresTestDatabase(databaseUrl!);
  });

  afterAll(async () => {
    for (const accountId of accounts) await gateway.deleteAccount(accountId);
    if (files.length > 0) await storage.delete(files);
    await testDb?.close();
  });

  async function signUp() {
    const credentials = { email: `it-${randomUUID()}@example.test`, password: `pw-${randomUUID()}` };
    const { accountId } = await gateway.signUp(credentials);
    accounts.push(accountId);
    return { ...credentials, accountId };
  }

  async function upload(path: string) {
    files.push(path);
    const { url: uploadUrl } = await storage.createUploadUrl(path, { contentType: 'image/png' });
    const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: pngBytes });
    expect(put.ok).toBe(true);
  }

  async function exists(path: string): Promise<boolean> {
    return (await storage.createViewUrls([path])).has(path);
  }

  it('사진 파일·계정·회원 행을 지우고, 게시물·회비 기록은 외래키 규칙대로 남긴다. 계정 삭제가 한 번 실패해도 다시 실행하면 끝난다', async (context) => {
    const { error } = await createServerClient(connection, connection.secretKey).storage.getBucket(bucket);
    if (error) context.skip(`버킷 ${bucket}이 없습니다.`);

    await testDb.reset();
    const repositories = createDrizzleRepositories(testDb.db);
    for (const cohort of fixtureCohorts) await repositories.cohorts.save(cohort);

    const leaving = await signUp();
    const staying = await signUp();
    const id = leaving.accountId;
    const other = staying.accountId;
    const profile = profilePhotoPath(id, randomUUID(), 'image/png');
    const achievementPhoto = coupPhotoPath(id, randomUUID(), 'image/png');
    const activityOriginal = activityPhotoPath({ memberId: id, fileId: randomUUID(), variant: 'original', contentType: 'image/png' });
    for (const path of [profile, achievementPhoto, activityOriginal]) await upload(path);

    await repositories.members.save(makeApprovedMember(1, { id, email: leaving.email, photoPath: profile }));
    await repositories.members.save(makeApprovedMember(2, { id: other, email: staying.email, photoPath: null }));
    await repositories.news.save(makeNewsPost(1, { authorId: id }));
    await repositories.coups.save(makeCoupOpportunity(1, { id: 'coup-1', authorId: id }));
    await repositories.coups.save(makeCoupOpportunity(2, { id: 'coup-2', authorId: other }));
    await repositories.coups.save(
      makeCoupAchievement(3, { id: 'coup-3', authorId: id, partnerMemberIds: [other], photoPath: achievementPhoto }),
    );
    await repositories.coups.save(makeCoupAchievement(4, { id: 'coup-4', authorId: other, partnerMemberIds: [id] }));
    await repositories.coupInterests.add(makeCoupInterest('coup-2', id));
    await repositories.coupInterests.add(makeCoupInterest('coup-1', other));
    await repositories.photos.save(makeActivityPhoto(1, { authorId: id, path: activityOriginal, thumbnailPath: null }));
    await repositories.dues.markPaid(makeDuesPayment(1, { memberId: id, markedBy: other }));

    // 첫 실행은 계정 삭제에서 실패시킨다. 사진 파일은 이미 지워졌고 회원 행은 남는다.
    let failNext = true;
    const flakyAuth: AuthGateway = {
      signUp: (credentials) => gateway.signUp(credentials),
      signIn: (credentials) => gateway.signIn(credentials),
      signOut: (session) => gateway.signOut(session),
      verifySession: (session) => gateway.verifySession(session),
      requestPasswordReset: (email) => gateway.requestPasswordReset(email),
      resetPassword: (input) => gateway.resetPassword(input),
      changePassword: (session, newPassword) => gateway.changePassword(session, newPassword),
      async deleteAccount(accountId) {
        if (failNext) {
          failNext = false;
          throw new Error('계정 삭제 실패');
        }
        await gateway.deleteAccount(accountId);
      },
    };
    const withdraw = createWithdrawMember({ members: repositories.members, auth: flakyAuth, storage });
    const viewer = { role: 'approved', memberId: id } as const;

    await expect(withdraw.execute(viewer, { currentPassword: leaving.password })).rejects.toThrow('계정 삭제 실패');
    expect(await exists(profile)).toBe(false);
    expect(await repositories.members.findById(id)).not.toBeNull();
    await expect(gateway.signIn(leaving)).resolves.toMatchObject({ accountId: id });

    await withdraw.execute(viewer, { currentPassword: leaving.password });

    expect(await repositories.members.findById(id)).toBeNull();
    await expect(gateway.signIn(leaving)).rejects.toBeInstanceOf(Unauthenticated);
    expect(await exists(achievementPhoto)).toBe(true);
    expect(await exists(activityOriginal)).toBe(true);

    expect((await repositories.news.findById('news-1', { includeHidden: true }))?.authorId).toBeNull();
    expect((await repositories.coups.findById('coup-1', { includeHidden: true }))?.authorId).toBeNull();
    expect(await repositories.coups.findById('coup-3', { includeHidden: true })).toMatchObject({
      authorId: null,
      photoPath: achievementPhoto,
      partnerMemberIds: [other],
    });
    expect(await repositories.coups.findById('coup-4', { includeHidden: true })).toMatchObject({ partnerMemberIds: [] });
    expect(await repositories.coupInterests.exists('coup-2', id)).toBe(false);
    expect(await repositories.coupInterests.exists('coup-1', other)).toBe(true);
    expect((await repositories.photos.findById('photo-1', { includeHidden: true }))?.authorId).toBeNull();
    expect(await repositories.dues.listPayments('2026-01')).toEqual([
      expect.objectContaining({ id: 'dues-1', memberId: null, markedBy: other }),
    ]);
    expect(await repositories.members.findById(other)).not.toBeNull();
  });
});
