import type { AuthGateway, AuthSession, Credentials, SignedIn } from '../../src/application/ports/auth-gateway';
import type { Clock } from '../../src/application/ports/clock';
import type { FileStorage, SignedUpload } from '../../src/application/ports/file-storage';
import type { IdGenerator } from '../../src/application/ports/id-generator';
import type { Mail, Mailer } from '../../src/application/ports/mailer';
import type { TransactionRepositories, UnitOfWork } from '../../src/application/ports/unit-of-work';
import { Conflict, Unauthenticated } from '../../src/domain/errors';
import { fixtureDate } from './fixtures';

interface FakeAccount {
  readonly id: string;
  readonly email: string;
  password: string;
}

/** 계정과 세션을 메모리에 보관한다. 세션은 { token } 하나만 가진다. */
export class FakeAuthGateway implements AuthGateway {
  private readonly accounts = new Map<string, FakeAccount>();
  private readonly sessions = new Map<string, string>();
  private readonly resetTokens = new Map<string, string>();
  private sequence = 0;
  /** requestPasswordReset을 받은 이메일 목록(가입하지 않은 이메일 포함) */
  readonly passwordResetRequests: string[] = [];

  /** 테스트 준비용. id를 주면 회원 ID와 맞출 수 있다. */
  addAccount(input: Credentials & { id?: string }): string {
    const id = input.id ?? this.nextId('account');
    this.accounts.set(id, { id, email: input.email.toLowerCase(), password: input.password });
    return id;
  }

  /** 테스트 준비용. 로그인 절차 없이 세션을 만든다. */
  createSession(accountId: string): AuthSession {
    const token = this.nextId('session');
    this.sessions.set(token, accountId);
    return { token };
  }

  hasAccount(accountId: string): boolean {
    return this.accounts.has(accountId);
  }

  passwordOf(accountId: string): string | undefined {
    return this.accounts.get(accountId)?.password;
  }

  /** 마지막으로 발급한 재설정 토큰. 메일 링크를 연 것처럼 resetPassword에 넘긴다. */
  lastResetToken(email: string): string | undefined {
    const accountId = this.findByEmail(email)?.id;
    return [...this.resetTokens].filter(([, id]) => id === accountId).at(-1)?.[0];
  }

  async signUp(credentials: Credentials): Promise<{ accountId: string }> {
    if (this.findByEmail(credentials.email)) throw new Conflict('이미 가입한 이메일입니다.');
    return { accountId: this.addAccount(credentials) };
  }

  async signIn(credentials: Credentials): Promise<SignedIn> {
    const account = this.findByEmail(credentials.email);
    if (!account || account.password !== credentials.password) {
      throw new Unauthenticated('이메일 또는 비밀번호가 맞지 않습니다.');
    }
    return { accountId: account.id, session: this.createSession(account.id) };
  }

  async signOut(session: AuthSession): Promise<void> {
    if (session.token !== undefined) this.sessions.delete(session.token);
  }

  async verifySession(session: AuthSession): Promise<SignedIn | null> {
    const accountId = session.token === undefined ? undefined : this.sessions.get(session.token);
    if (accountId === undefined || !this.accounts.has(accountId)) return null;
    return { accountId, session };
  }

  async requestPasswordReset(email: string): Promise<void> {
    this.passwordResetRequests.push(email);
    const account = this.findByEmail(email);
    if (account) this.resetTokens.set(this.nextId('reset'), account.id);
  }

  async resetPassword(input: { token: string; newPassword: string }): Promise<void> {
    const accountId = this.resetTokens.get(input.token);
    const account = accountId === undefined ? undefined : this.accounts.get(accountId);
    if (!account) throw new Unauthenticated('재설정 링크가 만료되었습니다.');
    this.resetTokens.delete(input.token);
    account.password = input.newPassword;
  }

  /** Supabase Auth처럼 이 세션은 유지하고 같은 계정의 다른 세션을 끝낸다. */
  async changePassword(session: AuthSession, newPassword: string): Promise<void> {
    const signedIn = await this.verifySession(session);
    if (signedIn === null) throw new Unauthenticated();
    this.accounts.get(signedIn.accountId)!.password = newPassword;
    for (const [token, id] of this.sessions) if (id === signedIn.accountId && token !== session.token) this.sessions.delete(token);
  }

  async deleteAccount(accountId: string): Promise<void> {
    this.accounts.delete(accountId);
    for (const [token, id] of this.sessions) if (id === accountId) this.sessions.delete(token);
  }

  private findByEmail(email: string): FakeAccount | undefined {
    const normalized = email.trim().toLowerCase();
    return [...this.accounts.values()].find((account) => account.email === normalized);
  }

  private nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}-${this.sequence}`;
  }
}

const storageOrigin = 'https://storage.example.test';

/** 발급한 주소와 삭제 요청을 기록한다. 조회 주소는 요청한 모든 경로에 발급한다. */
export class FakeFileStorage implements FileStorage {
  readonly uploads: { path: string; contentType?: string }[] = [];
  readonly viewRequests: string[][] = [];
  readonly deleted: string[] = [];

  async createUploadUrl(path: string, options: { contentType?: string } = {}): Promise<SignedUpload> {
    this.uploads.push({ path, ...options });
    return { path, url: `${storageOrigin}/upload/${path}?signed=${this.uploads.length}` };
  }

  async createViewUrls(paths: readonly string[]): Promise<ReadonlyMap<string, string>> {
    this.viewRequests.push([...paths]);
    return new Map(paths.map((path) => [path, `${storageOrigin}/view/${path}?signed=1`]));
  }

  async delete(paths: readonly string[]): Promise<void> {
    this.deleted.push(...paths);
  }
}

/** 보낸 메일을 sent에 보관한다. failWith로 다음 발송들을 실패시킬 수 있다. */
export class RecordingMailer implements Mailer {
  readonly sent: Mail[] = [];
  private failure: Error | null = null;

  failWith(error: Error | null = new Error('메일 발송 실패')): void {
    this.failure = error;
  }

  async send(mail: Mail): Promise<void> {
    if (this.failure) throw this.failure;
    this.sent.push({ ...mail });
  }
}

export class FixedClock implements Clock {
  private current: Date;

  constructor(start: Date = fixtureDate) {
    this.current = new Date(start);
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }

  advance(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds);
  }
}

/** `${prefix}-1`, `${prefix}-2` 순서로 발급한다. */
export class SequentialIdGenerator implements IdGenerator {
  private sequence = 0;

  constructor(private readonly prefix = 'id') {}

  next(): string {
    this.sequence += 1;
    return `${this.prefix}-${this.sequence}`;
  }
}

/**
 * 받은 저장소를 그대로 work에 넘긴다. 실패해도 되돌리지 않으므로 롤백 동작은 infra 테스트에서 확인한다.
 */
export class PassThroughUnitOfWork implements UnitOfWork {
  runs = 0;

  constructor(private readonly repositories: TransactionRepositories) {}

  async run<T>(work: (repositories: TransactionRepositories) => Promise<T>): Promise<T> {
    this.runs += 1;
    return work(this.repositories);
  }
}
