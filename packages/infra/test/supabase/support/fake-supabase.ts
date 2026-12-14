// supabase-js가 보내는 HTTP 요청에 답하는 가짜 Supabase(Auth·Storage). 실제 서버에 접속하지 않는다.
// createClient의 global.fetch로 넣는다. 응답 형식은 Supabase Auth(GoTrue)와 Storage API를 따른다.

export interface RecordedRequest {
  readonly method: string;
  /** 예: '/auth/v1/token' */
  readonly path: string;
  readonly query: URLSearchParams;
  readonly apikey: string | null;
  /** Bearer 뒤의 값 */
  readonly bearer: string | null;
  readonly body: unknown;
}

interface FakeUser {
  readonly id: string;
  readonly email: string;
  password: string;
  emailConfirmed: boolean;
}

interface FakeSessionRow {
  readonly userId: string;
  ended: boolean;
}

interface AccessTokenRow {
  readonly sessionId: string;
  expiresAt: number;
}

// interface가 아닌 type이라 AuthSession(문자열 값의 레코드)에 바로 넘길 수 있다.
export type IssuedSession = {
  readonly access_token: string;
  readonly refresh_token: string;
};

const apiVersionHeader = { 'x-supabase-api-version': '2024-01-01' };

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...apiVersionHeader },
  });
}

function authError(status: number, code: string, extra: Record<string, unknown> = {}): Response {
  return json(status, { code, msg: `fake error: ${code}`, ...extra });
}

export class FakeSupabase {
  readonly url = 'https://project-ref.supabase.example.test';
  readonly publishableKey = 'sb_publishable_fake-key';
  readonly secretKey = 'sb_secret_fake-key';

  readonly requests: RecordedRequest[] = [];
  /** true면 모든 요청에 503으로 답한다. */
  unavailable = false;
  /** true면 가입한 이메일의 재설정 요청에 429로 답한다(Supabase의 발송 간격 제한). */
  rateLimitRecovery = false;

  private readonly users = new Map<string, FakeUser>();
  private readonly sessions = new Map<string, FakeSessionRow>();
  private readonly accessTokens = new Map<string, AccessTokenRow>();
  private readonly refreshTokens = new Map<string, { sessionId: string; used: boolean }>();
  private readonly recoveryTokens = new Map<string, string>();
  private readonly objects = new Set<string>();
  private sequence = 0;

  /** 테스트 준비용. 계정을 바로 만든다. */
  addUser(email: string, password: string): string {
    const id = `00000000-0000-4000-8000-${String(this.next()).padStart(12, '0')}`;
    this.users.set(id, { id, email, password, emailConfirmed: true });
    return id;
  }

  /** 테스트 준비용. 로그인 절차 없이 세션을 만든다. 음수면 이미 만료된 access token이다. */
  issueSession(userId: string, expiresInSeconds = 3600): IssuedSession {
    const sessionId = `session-${this.next()}`;
    this.sessions.set(sessionId, { userId, ended: false });
    return this.issueTokens(sessionId, expiresInSeconds);
  }

  /** 토큰 안의 exp는 그대로 두고 서버에서만 만료시킨다(시계 차이 등). */
  expireOnServer(accessToken: string): void {
    const row = this.accessTokens.get(accessToken);
    if (row) row.expiresAt = 0;
  }

  user(id: string): Readonly<FakeUser> | undefined {
    return this.users.get(id);
  }

  passwordOf(userId: string): string | undefined {
    return this.users.get(userId)?.password;
  }

  /** access token의 세션이 살아 있는지 */
  isSessionActive(accessToken: string): boolean {
    const row = this.accessTokens.get(accessToken);
    return row !== undefined && this.sessions.get(row.sessionId)?.ended === false;
  }

  lastRecoveryToken(email: string): string | undefined {
    const userId = [...this.users.values()].find((user) => user.email === email)?.id;
    return [...this.recoveryTokens].filter(([, id]) => id === userId).at(-1)?.[0];
  }

  addObject(bucket: string, path: string): void {
    this.objects.add(`${bucket}/${path}`);
  }

  hasObject(bucket: string, path: string): boolean {
    return this.objects.has(`${bucket}/${path}`);
  }

  requestsTo(method: string, path: string): RecordedRequest[] {
    return this.requests.filter((request) => request.method === method && request.path === path);
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text();
    const authorization = request.headers.get('authorization');
    const recorded: RecordedRequest = {
      method: request.method,
      path: url.pathname,
      query: url.searchParams,
      apikey: request.headers.get('apikey'),
      bearer: authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : null,
      body: text === '' ? undefined : (JSON.parse(text) as unknown),
    };
    this.requests.push(recorded);
    if (!url.origin.startsWith(this.url)) return json(404, { message: 'unknown host' });
    if (this.unavailable) return json(503, { message: 'service unavailable' });
    return this.route(recorded);
  };

  private route(request: RecordedRequest): Response {
    const { method, path } = request;
    const body = (request.body ?? {}) as Record<string, string>;

    if (path.startsWith('/auth/v1/admin/') || path.startsWith('/storage/v1/')) {
      if (request.apikey !== this.secretKey || request.bearer !== this.secretKey) return authError(401, 'no_authorization');
    } else if (request.apikey !== this.publishableKey) {
      return authError(401, 'no_api_key');
    }

    if (method === 'POST' && path === '/auth/v1/admin/users') return this.createUser(body);
    const adminUser = /^\/auth\/v1\/admin\/users\/([^/]+)$/.exec(path)?.[1];
    if (adminUser !== undefined && method === 'GET') {
      return this.users.has(adminUser) ? json(200, this.userJson(adminUser)) : authError(404, 'user_not_found');
    }
    if (adminUser !== undefined && method === 'PUT') return this.adminUpdateUser(adminUser, body);
    if (adminUser !== undefined && method === 'DELETE') return this.adminDeleteUser(adminUser);

    if (method === 'POST' && path === '/auth/v1/token') {
      const grantType = request.query.get('grant_type');
      if (grantType === 'password') return this.passwordGrant(body);
      if (grantType === 'refresh_token') return this.refreshGrant(body);
    }
    if (method === 'GET' && path === '/auth/v1/user') return this.getUser(request.bearer);
    if (method === 'PUT' && path === '/auth/v1/user') return this.updateUser(request.bearer, body);
    if (method === 'POST' && path === '/auth/v1/logout') return this.logout(request.bearer, request.query.get('scope'));
    if (method === 'POST' && path === '/auth/v1/recover') return this.recover(body);
    if (method === 'POST' && path === '/auth/v1/verify') return this.verify(body);

    const uploadSign = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(path);
    if (method === 'POST' && uploadSign) {
      const [, bucket, objectPath] = uploadSign;
      return json(200, { url: `/object/upload/sign/${bucket}/${objectPath}?token=upload-${this.next()}` });
    }
    const viewSign = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(path)?.[1];
    if (method === 'POST' && viewSign !== undefined) return this.signViewUrls(viewSign, request.body);
    const removeBucket = /^\/storage\/v1\/object\/([^/]+)$/.exec(path)?.[1];
    if (method === 'DELETE' && removeBucket !== undefined) return this.removeObjects(removeBucket, request.body);

    return json(404, { message: `no fake route: ${method} ${path}` });
  }

  private createUser(body: Record<string, unknown>): Response {
    const email = String(body.email ?? '');
    const password = String(body.password ?? '');
    if (!email.includes('@')) return authError(400, 'email_address_invalid');
    if ([...this.users.values()].some((user) => user.email === email)) return authError(422, 'email_exists');
    if (password.length < 6) return this.weakPassword();
    const id = this.addUser(email, password);
    this.users.get(id)!.emailConfirmed = body.email_confirm === true;
    return json(200, this.userJson(id));
  }

  private adminUpdateUser(id: string, body: Record<string, string>): Response {
    const user = this.users.get(id);
    if (!user) return authError(404, 'user_not_found');
    if (body.password !== undefined) {
      if (body.password.length < 6) return this.weakPassword();
      user.password = body.password;
      // Supabase Auth는 관리자 API로 비밀번호를 바꾸면 그 계정의 세션을 모두 끝낸다(로컬 스택에서 확인).
      this.endSessions(id, null);
    }
    return json(200, this.userJson(id));
  }

  private adminDeleteUser(id: string): Response {
    if (!this.users.delete(id)) return authError(404, 'user_not_found');
    for (const session of this.sessions.values()) if (session.userId === id) session.ended = true;
    return json(200, {});
  }

  private passwordGrant(body: Record<string, string>): Response {
    const user = [...this.users.values()].find((candidate) => candidate.email === body.email);
    if (!user || user.password !== body.password) return authError(400, 'invalid_credentials');
    return json(200, this.sessionJson(this.issueSession(user.id), user.id));
  }

  private refreshGrant(body: Record<string, string>): Response {
    const row = this.refreshTokens.get(body.refresh_token ?? '');
    if (!row) return authError(400, 'refresh_token_not_found');
    if (row.used) return authError(400, 'refresh_token_already_used');
    const session = this.sessions.get(row.sessionId);
    if (!session || session.ended || !this.users.has(session.userId)) return authError(400, 'session_expired');
    row.used = true;
    return json(200, this.sessionJson(this.issueTokens(row.sessionId, 3600), session.userId));
  }

  /** 토큰을 확인하고 세션을 돌려준다. 실패하면 Supabase Auth와 같은 오류 응답. */
  private authenticate(token: string | null): { userId: string; sessionId: string } | Response {
    const row = token === null ? undefined : this.accessTokens.get(token);
    if (!row || row.expiresAt <= Date.now()) return authError(403, 'bad_jwt');
    const session = this.sessions.get(row.sessionId);
    if (!session || session.ended) return authError(403, 'session_not_found');
    if (!this.users.has(session.userId)) return authError(403, 'user_not_found');
    return { userId: session.userId, sessionId: row.sessionId };
  }

  private getUser(token: string | null): Response {
    const auth = this.authenticate(token);
    if (auth instanceof Response) return auth;
    return json(200, this.userJson(auth.userId));
  }

  private updateUser(token: string | null, body: Record<string, string>): Response {
    const auth = this.authenticate(token);
    if (auth instanceof Response) return auth;
    const user = this.users.get(auth.userId)!;
    if (body.password !== undefined) {
      if (body.password.length < 6) return this.weakPassword();
      if (body.password === user.password) return authError(422, 'same_password');
      user.password = body.password;
      // 사용자 세션으로 바꾸면 요청한 세션만 남기고 같은 계정의 다른 세션을 끝낸다(로컬 스택에서 확인).
      this.endSessions(user.id, auth.sessionId);
    }
    return json(200, this.userJson(user.id));
  }

  private logout(token: string | null, scope: string | null): Response {
    const auth = this.authenticate(token);
    if (auth instanceof Response) return auth;
    for (const [id, session] of this.sessions) {
      const sameSession = id === auth.sessionId;
      const sameUser = session.userId === auth.userId;
      if (scope === 'local' ? sameSession : scope === 'others' ? sameUser && !sameSession : sameUser) session.ended = true;
    }
    return new Response(null, { status: 204, headers: apiVersionHeader });
  }

  private recover(body: Record<string, string>): Response {
    const user = [...this.users.values()].find((candidate) => candidate.email === body.email);
    if (user) {
      if (this.rateLimitRecovery) return authError(429, 'over_email_send_rate_limit');
      this.recoveryTokens.set(`recovery-hash-${this.next()}`, user.id);
    }
    return json(200, {});
  }

  private verify(body: Record<string, string>): Response {
    const userId = body.type === 'recovery' ? this.recoveryTokens.get(body.token_hash ?? '') : undefined;
    if (userId === undefined || !this.users.has(userId)) return authError(403, 'otp_expired');
    this.recoveryTokens.delete(body.token_hash!);
    return json(200, this.sessionJson(this.issueSession(userId), userId));
  }

  private signViewUrls(bucket: string, body: unknown): Response {
    const { paths } = body as { expiresIn: number; paths: string[] };
    return json(
      200,
      paths.map((path) =>
        this.objects.has(`${bucket}/${path}`)
          ? { error: null, path, signedURL: `/object/sign/${bucket}/${path}?token=view-${this.next()}` }
          : { error: 'Either the object does not exist or you do not have access to it', path, signedURL: null },
      ),
    );
  }

  private removeObjects(bucket: string, body: unknown): Response {
    const { prefixes } = body as { prefixes: string[] };
    const removed = prefixes.filter((path) => this.objects.delete(`${bucket}/${path}`));
    return json(200, removed.map((name) => ({ name, bucket_id: bucket })));
  }

  private endSessions(userId: string, keepSessionId: string | null): void {
    for (const [id, session] of this.sessions) if (session.userId === userId && id !== keepSessionId) session.ended = true;
  }

  private weakPassword(): Response {
    return authError(422, 'weak_password', {
      weak_password: { reasons: ['length'], message: 'Password should be at least 6 characters.' },
    });
  }

  private issueTokens(sessionId: string, expiresInSeconds: number): IssuedSession {
    const userId = this.sessions.get(sessionId)!.userId;
    const n = this.next();
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    const header = base64url({ alg: 'HS256', typ: 'JWT' });
    const payload = base64url({ sub: userId, session_id: sessionId, exp: Math.floor(expiresAt / 1000), n });
    const accessToken = `${header}.${payload}.fake-signature-${n}`;
    const refreshToken = `refresh-${n}`;
    this.accessTokens.set(accessToken, { sessionId, expiresAt });
    this.refreshTokens.set(refreshToken, { sessionId, used: false });
    return { access_token: accessToken, refresh_token: refreshToken };
  }

  private sessionJson(tokens: IssuedSession, userId: string) {
    return { ...tokens, token_type: 'bearer', expires_in: 3600, user: this.userJson(userId) };
  }

  private userJson(id: string) {
    const user = this.users.get(id)!;
    return {
      id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      email_confirmed_at: user.emailConfirmed ? '2026-01-01T00:00:00Z' : null,
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    };
  }

  private next(): number {
    this.sequence += 1;
    return this.sequence;
  }
}
