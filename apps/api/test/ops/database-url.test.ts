import { describe, expect, it } from 'vitest';
import {
  confirmsHost,
  describeDatabaseFailure,
  describeTarget,
  isLocalHost,
  parseDatabaseUrl,
  redactConnectionSecrets,
  type DatabaseTarget,
} from '../../src/ops/database-url';

// 접속 주소는 모두 가짜 값이다.
const password = 'fake-Pass_w0rd';
const poolerUser = 'postgres.fakeprojectref';
const poolerUrl = `postgresql://${poolerUser}:${password}@pooler.db.example.test:5432/postgres`;

function target(raw: string): DatabaseTarget {
  const parsed = parseDatabaseUrl(raw);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed.target;
}

describe('parseDatabaseUrl', () => {
  it('호스트, DB 이름, 포트를 뽑고 원래 주소는 url에만 둔다', () => {
    expect(target(`  ${poolerUrl}\n`)).toEqual({
      url: poolerUrl,
      host: 'pooler.db.example.test',
      database: 'postgres',
      port: 5432,
    });
    expect(target('postgres://app:pw@DB.Example.Test/my%20db').host).toBe('db.example.test');
    expect(target('postgres://app:pw@db.example.test/my%20db')).toMatchObject({ database: 'my db', port: 5432 });
    expect(target('postgresql://app:pw@db.example.test:6543/postgres').port).toBe(6543);
  });

  it('표시용 값(describeTarget)에 비밀번호와 사용자 이름이 없다', () => {
    const lines = describeTarget(target(poolerUrl)).join('\n');

    expect(lines).toContain('pooler.db.example.test');
    expect(lines).toContain('postgres');
    expect(lines).not.toContain(password);
    expect(lines).not.toContain(poolerUser);
    expect(lines).not.toContain('5432');
  });

  it.each([
    ['', '입력하지 않았습니다'],
    ['   ', '입력하지 않았습니다'],
    ['not a url', '형식이 아닙니다'],
    ['https://user:pw@db.example.test/postgres', '형식이 아닙니다'],
    ['postgresql://user@db.example.test/postgres', '비밀번호가 없습니다'],
    ['postgresql://:pw@db.example.test/postgres', '사용자 이름이 없습니다'],
    ['postgresql://user:pw@db.example.test', 'DB 이름이 없습니다'],
    ['postgresql://user:pw@db.example.test/', 'DB 이름이 없습니다'],
    ['postgresql://user:[YOUR-PASSWORD]@db.example.test:5432/postgres', '[YOUR-PASSWORD]'],
  ])('잘못된 주소 %j를 거부한다', (raw, message) => {
    const parsed = parseDatabaseUrl(raw);

    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toContain(message);
  });

  it('거부 문구에 입력한 주소와 비밀번호를 넣지 않는다', () => {
    for (const raw of [`https://${poolerUser}:${password}@db.example.test/postgres`, `postgresql://${poolerUser}:${password}@db.example.test`]) {
      const parsed = parseDatabaseUrl(raw);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.message).not.toContain(password);
        expect(parsed.message).not.toContain(poolerUser);
      }
    }
  });
});

describe('isLocalHost', () => {
  it.each(['localhost', 'LOCALHOST', '127.0.0.1', '127.1.2.3', '::1', '[::1]', '0.0.0.0', 'app.localhost'])('%s는 로컬이다', (host) => {
    expect(isLocalHost(host)).toBe(true);
  });

  it.each(['db.example.test', 'pooler.db.example.test', '10.0.0.5', 'localhost.example.test', '128.0.0.1'])('%s는 로컬이 아니다', (host) => {
    expect(isLocalHost(host)).toBe(false);
  });

  it('로컬 스택 주소에서 뽑은 호스트를 로컬로 판정한다', () => {
    expect(isLocalHost(target('postgresql://postgres:postgres@127.0.0.1:54322/postgres').host)).toBe(true);
    expect(isLocalHost(target('postgresql://postgres:postgres@[::1]:54322/postgres').host)).toBe(true);
  });
});

describe('confirmsHost', () => {
  it('대소문자와 앞뒤 공백을 무시하고 호스트가 같을 때만 true', () => {
    const t = target(poolerUrl);

    expect(confirmsHost(' Pooler.DB.example.test \n', t)).toBe(true);
    expect(confirmsHost('pooler.db.example', t)).toBe(false);
    expect(confirmsHost('', t)).toBe(false);
  });
});

describe('redactConnectionSecrets', () => {
  it('주소, 비밀번호, pooler 사용자 이름을 가린다', () => {
    const text = [
      `connecting to ${poolerUrl}`,
      `password ${password} rejected`,
      `password authentication failed for user "${poolerUser}"`,
    ].join('\n');

    const redacted = redactConnectionSecrets(text, poolerUrl);

    expect(redacted).not.toContain(password);
    expect(redacted).not.toContain(poolerUser);
    expect(redacted).not.toContain(poolerUrl);
    expect(redacted).toContain('***');
  });

  it('퍼센트 인코딩된 비밀번호를 인코딩 전·후 모두 가린다', () => {
    const url = 'postgresql://app:p%40ss%2Fword@db.example.test:5432/postgres';

    const redacted = redactConnectionSecrets('a p%40ss%2Fword b p@ss/word c', url);

    expect(redacted).toBe('a *** b *** c');
  });

  it('입력과 다른 형태의 postgres 주소도 가린다', () => {
    expect(redactConnectionSecrets('url=postgres://other:secret@db2.example.test/x end', poolerUrl)).toBe('url=postgresql://*** end');
  });

  it('기본 사용자 이름 postgres는 일반 문구에서 지우지 않는다', () => {
    const url = 'postgresql://postgres:fake-secret@db.example.test:5432/postgres';

    expect(redactConnectionSecrets("Using 'postgres' driver; fake-secret", url)).toBe("Using 'postgres' driver; ***");
  });
});

describe('describeDatabaseFailure', () => {
  it('드라이버 오류 메시지에 들어간 주소와 비밀번호를 가린다', () => {
    const error = Object.assign(new Error(`could not connect ${poolerUrl} with ${password}`), { name: 'PostgresError' });

    const text = describeDatabaseFailure(error, poolerUrl);

    expect(text).toContain('PostgresError');
    expect(text).not.toContain(password);
    expect(text).not.toContain(poolerUrl);
  });

  it('알려진 코드는 안내 문구로 바꾸고 원래 메시지를 넣지 않는다', () => {
    const error = Object.assign(new Error(`password authentication failed for user "${poolerUser}"`), {
      name: 'PostgresError',
      code: '28P01',
    });

    const text = describeDatabaseFailure(error, poolerUrl);

    expect(text).toContain('28P01');
    expect(text).toContain('비밀번호가 맞지 않습니다');
    expect(text).not.toContain(poolerUser);
  });

  it('drizzle 쿼리 오류의 메시지(쿼리 값 포함)는 넣지 않고 원인 오류를 설명한다', () => {
    const cause = Object.assign(new Error('getaddrinfo ENOTFOUND pooler.db.example.test'), { code: 'ENOTFOUND' });
    const error = Object.assign(new Error('Failed query: select ... params: member1@example.test'), {
      name: 'DrizzleQueryError',
      query: 'select ...',
      params: ['member1@example.test'],
      cause,
    });

    const text = describeDatabaseFailure(error, poolerUrl);

    expect(text).toContain('ENOTFOUND');
    expect(text).not.toContain('member1@example.test');
  });

  it('원인이 쿼리 오류 자체이면 메시지를 넣지 않는다', () => {
    const error = Object.assign(new Error('Failed query: params: member1@example.test'), { query: 'select 1', params: [] });

    expect(describeDatabaseFailure(error, poolerUrl)).not.toContain('member1@example.test');
  });
});
