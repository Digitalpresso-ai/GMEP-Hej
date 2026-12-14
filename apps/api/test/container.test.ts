import { describe, expect, it } from 'vitest';
import { createContainer, readConfig } from '../src/container';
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

  it('COOKIE_SECURE와 SESSION_MAX_AGE_SECONDS를 반영하고 잘못된 기간은 기본값으로 둔다', () => {
    expect(readConfig({ APP_ORIGIN: 'https://app.example.test', COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
    expect(readConfig({ COOKIE_SECURE: 'true' }).cookieSecure).toBe(true);
    expect(readConfig({ SESSION_MAX_AGE_SECONDS: '3600' }).sessionMaxAgeSeconds).toBe(3600);
    expect(readConfig({ SESSION_MAX_AGE_SECONDS: 'abc' }).sessionMaxAgeSeconds).toBe(defaultSessionMaxAgeSeconds);
  });
});

describe('createContainer', () => {
  it('PORT를 읽고, 연결되지 않은 저장소를 호출하면 오류를 발생시킨다', () => {
    const { port, deps } = createContainer({ PORT: '8797' });

    expect(port).toBe(8797);
    expect(() => deps.members.findById('member-1')).toThrow('members 구현이 아직 연결되지 않았습니다');
  });
});
