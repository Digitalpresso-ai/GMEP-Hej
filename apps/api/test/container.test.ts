import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DrizzleActivityPhotoRepository,
  DrizzleBylawsRepository,
  DrizzleCohortRepository,
  DrizzleCoupInterestRepository,
  DrizzleCoupRepository,
  DrizzleDuesRepository,
  DrizzleMemberRepository,
  DrizzleNewsRepository,
  DrizzleUnitOfWork,
  SmtpMailer,
  SupabaseAuthGateway,
  SupabaseFileStorage,
} from '@gmep-hej/infra';
import { afterEach, describe, expect, it } from 'vitest';
import { createContainer, envLocalPath, loadEnvLocal, readConfig, readMailConfig } from '../src/container';
import { defaultSessionMaxAgeSeconds } from '../src/deps';

describe('readConfig', () => {
  it('환경변수가 없으면 로컬 web 주소와 Secure 없는 쿠키를 쓴다', () => {
    expect(readConfig({})).toEqual({
      appOrigin: 'http://localhost:5173',
      cookieSecure: false,
      sessionMaxAgeSeconds: defaultSessionMaxAgeSeconds,
    });
  });

  it('서비스 주소를 origin으로 정규화하고 https이면 Secure를 켠다', () => {
    const config = readConfig({ APP_ORIGIN: 'https://app.example.test/some/path' });

    expect(config.appOrigin).toBe('https://app.example.test');
    expect(config.cookieSecure).toBe(true);
  });

  it('값이 빈 변수(.env.example을 복사한 .env.local)는 없는 것으로 본다', () => {
    expect(readConfig({ APP_ORIGIN: '', COOKIE_SECURE: '', SESSION_MAX_AGE_SECONDS: '' })).toEqual(readConfig({}));
    expect(createContainer({ PORT: '' }, { warn: () => {} }).port).toBe(8787);
  });

  it('CRON_SECRET이 있으면 config에 넣고, 없거나 비어 있으면 넣지 않는다', () => {
    expect(readConfig({ CRON_SECRET: 'fake-cron-secret' }).cronSecret).toBe('fake-cron-secret');
    expect(readConfig({ CRON_SECRET: '  ' })).not.toHaveProperty('cronSecret');
    expect(readConfig({})).not.toHaveProperty('cronSecret');
  });

  it('COOKIE_SECURE와 SESSION_MAX_AGE_SECONDS를 반영하고 잘못된 기간은 기본값으로 둔다', () => {
    expect(readConfig({ APP_ORIGIN: 'https://app.example.test', COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
    expect(readConfig({ COOKIE_SECURE: 'true' }).cookieSecure).toBe(true);
    expect(readConfig({ SESSION_MAX_AGE_SECONDS: '3600' }).sessionMaxAgeSeconds).toBe(3600);
    expect(readConfig({ SESSION_MAX_AGE_SECONDS: 'abc' }).sessionMaxAgeSeconds).toBe(defaultSessionMaxAgeSeconds);
  });
});

// 테스트 값은 모두 가짜다. 생성만 확인하고 접속하지 않는다(postgres.js와 supabase-js는 첫 호출 때 접속한다).
const databaseEnv = { DATABASE_URL: 'postgres://app:fake-password@db.example.test:6543/postgres' };
const supabaseEnv = {
  SUPABASE_URL: 'https://project-ref.supabase.example.test',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake-key',
  SUPABASE_SECRET_KEY: 'sb_secret_fake-key',
};
const gmailEnv = {
  MAIL_TRANSPORT: 'gmail',
  SMTP_USER: 'sender@example.test',
  SMTP_PASSWORD: 'fake-app-password',
  MAIL_FROM: 'GMEP Hej 동문회 <sender@example.test>',
};

function container(env: NodeJS.ProcessEnv) {
  const warnings: string[] = [];
  return { ...createContainer(env, { warn: (message) => warnings.push(message) }), warnings };
}

describe('createContainer', () => {
  it('PORT를 읽고, 연결되지 않은 저장소를 호출하면 오류를 발생시킨다', () => {
    const { port, deps } = container({ PORT: '8797' });

    expect(port).toBe(8797);
    expect(() => deps.members.findById('member-1')).toThrow('members 구현이 아직 연결되지 않았습니다');
  });

  it('환경변수가 없으면 DB·Supabase 자리는 notConnected이고 메일은 비밀값이 필요 없는 local이다', () => {
    const { deps, connections, warnings } = container({});

    expect(connections).toEqual({ database: false, supabase: false, mail: 'local' });
    expect(() => deps.members.findById('member-1')).toThrow('members 구현이 아직 연결되지 않았습니다');
    expect(() => deps.cohorts.list()).toThrow('cohorts 구현이 아직 연결되지 않았습니다');
    expect(() => deps.news.countByKind()).toThrow('news 구현이 아직 연결되지 않았습니다');
    expect(() => deps.coups.countByKind()).toThrow('coups 구현이 아직 연결되지 않았습니다');
    expect(() => deps.coupInterests.listByCoup('coup-1')).toThrow('coupInterests 구현이 아직 연결되지 않았습니다');
    expect(() => deps.photos.list({ includeHidden: false })).toThrow('photos 구현이 아직 연결되지 않았습니다');
    expect(() => deps.bylaws.findLatest()).toThrow('bylaws 구현이 아직 연결되지 않았습니다');
    expect(() => deps.dues.findSettings()).toThrow('dues 구현이 아직 연결되지 않았습니다');
    expect(() => deps.unitOfWork.run(async () => undefined)).toThrow('unitOfWork 구현이 아직 연결되지 않았습니다');
    expect(() => deps.auth.verifySession({})).toThrow('auth 구현이 아직 연결되지 않았습니다');
    expect(() => deps.storage.createViewUrls([])).toThrow('storage 구현이 아직 연결되지 않았습니다');
    expect(deps.mailer).toBeInstanceOf(SmtpMailer);
    expect(warnings).toEqual([]);
  });

  it('모든 환경변수가 있으면 실제 구현을 만든다(접속은 하지 않는다)', () => {
    const { deps, connections, warnings } = container({ ...databaseEnv, ...supabaseEnv, ...gmailEnv });

    expect(connections).toEqual({ database: true, supabase: true, mail: 'gmail' });
    expect(deps.members).toBeInstanceOf(DrizzleMemberRepository);
    expect(deps.cohorts).toBeInstanceOf(DrizzleCohortRepository);
    expect(deps.news).toBeInstanceOf(DrizzleNewsRepository);
    expect(deps.coups).toBeInstanceOf(DrizzleCoupRepository);
    expect(deps.coupInterests).toBeInstanceOf(DrizzleCoupInterestRepository);
    expect(deps.photos).toBeInstanceOf(DrizzleActivityPhotoRepository);
    expect(deps.bylaws).toBeInstanceOf(DrizzleBylawsRepository);
    expect(deps.dues).toBeInstanceOf(DrizzleDuesRepository);
    expect(deps.unitOfWork).toBeInstanceOf(DrizzleUnitOfWork);
    expect(deps.auth).toBeInstanceOf(SupabaseAuthGateway);
    expect(deps.storage).toBeInstanceOf(SupabaseFileStorage);
    expect(deps.mailer).toMatchObject({ transport: 'gmail' });
    expect(warnings).toEqual([]);
  });

  it('SUPABASE_STORAGE_BUCKET으로 버킷을 바꾸고, 없으면 member-photos를 쓴다', () => {
    expect(container(supabaseEnv).deps.storage).toMatchObject({ bucket: 'member-photos' });
    expect(container({ ...supabaseEnv, SUPABASE_STORAGE_BUCKET: 'photos-preview' }).deps.storage).toMatchObject({
      bucket: 'photos-preview',
    });
  });

  it('묶음마다 따로 연결한다. Supabase 값이 일부만 있으면 연결하지 않고 빠진 이름을 알린다', () => {
    const { connections, warnings } = container({ ...databaseEnv, SUPABASE_URL: supabaseEnv.SUPABASE_URL });

    expect(connections).toMatchObject({ database: true, supabase: false });
    expect(warnings).toEqual([expect.stringContaining('SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY')]);
    expect(warnings.join()).not.toContain(supabaseEnv.SUPABASE_URL);
  });

  it('DATABASE_URL을 해석하지 못하면 값을 기록하지 않고 연결하지 않는다', () => {
    for (const url of ['postgres://app:fake-password@[bad', 'https://app:fake-password@db.example.test']) {
      const { connections, warnings } = container({ DATABASE_URL: url });

      expect(connections.database).toBe(false);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).not.toContain('fake-password');
    }
  });

  describe('MAIL_TRANSPORT', () => {
    it('없거나 local이면 로컬 메일함으로 보내고, LOCAL_SMTP_HOST·LOCAL_SMTP_PORT만 쓰며 Gmail용 값은 쓰지 않는다', () => {
      const { SMTP_USER, SMTP_PASSWORD, MAIL_FROM } = gmailEnv;
      const env = { SMTP_USER, SMTP_PASSWORD, MAIL_FROM, SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587' };

      expect(readMailConfig(env)).toEqual({ transport: 'local', from: gmailEnv.MAIL_FROM });
      expect(readMailConfig({ ...env, MAIL_TRANSPORT: 'local', LOCAL_SMTP_HOST: 'mail.local.test', LOCAL_SMTP_PORT: '2500' })).toEqual({
        transport: 'local',
        from: gmailEnv.MAIL_FROM,
        host: 'mail.local.test',
        port: 2500,
      });
      expect(container({ MAIL_TRANSPORT: 'local' }).deps.mailer).toMatchObject({ transport: 'local' });
    });

    it('gmail은 SMTP_USER·SMTP_PASSWORD·MAIL_FROM과 선택 값 SMTP_HOST·SMTP_PORT를 쓴다', () => {
      expect(readMailConfig(gmailEnv)).toEqual({
        transport: 'gmail',
        from: gmailEnv.MAIL_FROM,
        user: gmailEnv.SMTP_USER,
        password: gmailEnv.SMTP_PASSWORD,
      });
      expect(readMailConfig({ ...gmailEnv, SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587' })).toMatchObject({
        host: 'smtp.example.test',
        port: 587,
      });
    });

    it('gmail인데 SMTP 비밀값이나 발신자가 없으면 시작은 하고 메일만 notConnected로 두며 빠진 이름을 알린다', () => {
      const { deps, connections, warnings } = container({ MAIL_TRANSPORT: 'gmail', SMTP_USER: 'sender@example.test' });

      expect(connections.mail).toBeNull();
      expect(() => deps.mailer.send({ to: 'member1@example.test', subject: '제목', text: '본문' })).toThrow(
        'mailer 구현이 아직 연결되지 않았습니다',
      );
      expect(warnings).toEqual([expect.stringContaining('SMTP_PASSWORD, MAIL_FROM')]);
    });

    it('알 수 없는 값이면 메일을 연결하지 않고 알린다', () => {
      const { connections, warnings } = container({ MAIL_TRANSPORT: 'smtp' });

      expect(connections.mail).toBeNull();
      expect(warnings).toEqual([expect.stringContaining('gmail 또는 local')]);
    });

    it('포트 값이 숫자가 아니면 기본 포트를 쓰고 알린다', () => {
      const { connections, warnings } = container({ ...gmailEnv, SMTP_PORT: 'abc' });

      expect(connections.mail).toBe('gmail');
      expect(warnings).toEqual([expect.stringContaining('SMTP_PORT')]);
    });
  });
});

describe('loadEnvLocal', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function envFile(content: string): string {
    const dir = mkdtempSync(join(tmpdir(), 'env-local-'));
    dirs.push(dir);
    const path = join(dir, '.env.local');
    writeFileSync(path, content);
    return path;
  }

  it('이미 있는 환경변수는 덮어쓰지 않고 없는 변수만 채운다', () => {
    const env: NodeJS.ProcessEnv = { DATABASE_URL: 'from-shell', MAIL_TRANSPORT: '' };
    const path = envFile('DATABASE_URL=from-file\nMAIL_TRANSPORT=gmail\nSMTP_USER=sender@example.test\n');

    expect(loadEnvLocal(env, path)).toBe(true);
    expect(env).toEqual({ DATABASE_URL: 'from-shell', MAIL_TRANSPORT: '', SMTP_USER: 'sender@example.test' });
  });

  it('파일이 없으면 아무것도 바꾸지 않는다', () => {
    const env: NodeJS.ProcessEnv = {};

    expect(loadEnvLocal(env, join(tmpdir(), 'no-such-dir-for-env-local', '.env.local'))).toBe(false);
    expect(env).toEqual({});
  });

  it('기본 경로는 저장소 루트의 .env.local이다', () => {
    // 이 테스트 파일(apps/api/test)도 저장소 루트에서 세 단계 아래에 있다.
    expect(envLocalPath).toBe(fileURLToPath(new URL('../../../.env.local', import.meta.url)));
    expect(envLocalPath).not.toContain(`${'apps'}/api/.env.local`);
  });

  it('createContainer는 .env.local을 읽지 않는다(테스트는 넘긴 env만 쓴다)', () => {
    expect(container({}).connections).toEqual({ database: false, supabase: false, mail: 'local' });
  });
});
