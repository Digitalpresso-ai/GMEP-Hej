import {
  Forbidden,
  Unauthenticated,
  Validation,
  allowedRoles,
  type Action,
  type AuthSession,
  type MemberStatus,
  type Role,
  type Viewer,
  type ValidationIssue,
} from '@gmep-hej/core';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../app-env';
import type { AppDeps } from '../deps';
import { clearSessionCookie, writeSessionCookie } from '../middleware/session-cookie';

// 라우트는 이 파일의 RouteRegistrar로만 등록한다. 등록할 때 "메서드, 경로, 접근 선언"을 목록에 기록하고,
// 역할 표 테스트가 Hono에 실제로 등록된 경로와 이 목록을 비교한다.

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface SchemaIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

/**
 * contracts의 Zod 스키마가 만족하는 최소 형태. api는 zod를 직접 의존하지 않는다.
 * parse 결과(data)만 내보내므로 스키마에 없는 필드는 빠진다.
 */
export interface ParseSchema<T> {
  safeParse(
    input: unknown,
  ): { readonly success: true; readonly data: T } | { readonly success: false; readonly error: { readonly issues: readonly SchemaIssue[] } };
}

const noContentMarker = Symbol('noContent');

/** 본문 없는 204 응답. 핸들러는 값을 돌려주지 않는다. */
export const noContent: ParseSchema<void> & { readonly [noContentMarker]: true } = {
  [noContentMarker]: true,
  safeParse: () => ({ success: true, data: undefined }),
};

const textBodyMarker = Symbol('textBody');

export interface TextBodySchema extends ParseSchema<string> {
  readonly [textBodyMarker]: string;
}

/**
 * JSON이 아닌 문자열 본문(CSV 등). 핸들러는 문자열을 돌려주고 응답의 Content-Type은 contentType이다.
 * 파일 이름 같은 응답 헤더는 핸들러가 hono.header로 추가한다.
 */
export function textBody(contentType: string): TextBodySchema {
  return {
    [textBodyMarker]: contentType,
    safeParse: (input) =>
      typeof input === 'string'
        ? { success: true, data: input }
        : { success: false, error: { issues: [{ path: [], message: '문자열 본문이 아닙니다.' }] } },
  };
}

function textBodyContentType(schema: ParseSchema<unknown>): string | undefined {
  return (schema as Partial<TextBodySchema>)[textBodyMarker];
}

export interface SessionControl {
  /** 요청 쿠키에서 확인한 세션(갱신됐으면 갱신된 값). 비로그인이면 null. */
  readonly current: AuthSession | null;
  /** 로그인 성공 후 세션 쿠키를 설정한다. */
  set(session: AuthSession): void;
  /** 로그아웃·탈퇴 후 세션 쿠키를 삭제한다. */
  clear(): void;
}

export interface RouteContext<B, Q, P> {
  readonly viewer: Viewer;
  readonly memberStatus: MemberStatus | null;
  readonly deps: AppDeps;
  readonly body: B;
  readonly query: Q;
  readonly params: P;
  readonly session: SessionControl;
  /** 위 값으로 처리할 수 없는 경우에만 쓴다(예: 응답 헤더 추가). */
  readonly hono: Context<AppEnv>;
}

interface RouteSpecBase<B, Q, P, O> {
  readonly method: HttpMethod;
  /** '/api' 뒤의 경로. 예: '/members/:id' */
  readonly path: string;
  /** JSON 본문 스키마. 생략하면 본문을 읽지 않는다. */
  readonly body?: ParseSchema<B>;
  readonly query?: ParseSchema<Q>;
  readonly params?: ParseSchema<P>;
  /** 응답 스키마. 핸들러 반환 값을 이 스키마로 parse한 결과만 내보낸다. 본문이 없으면 noContent, JSON이 아닌 문자열이면 textBody. */
  readonly response: ParseSchema<O>;
  /** 기본 200 */
  readonly status?: 200 | 201;
  readonly handler: (ctx: RouteContext<B, Q, P>) => O | Promise<O>;
}

export interface ActionRouteSpec<B, Q, P, O> extends RouteSpecBase<B, Q, P, O> {
  /** 권한 정책 표의 행동. 허용 역할은 allowedRoles(action)에서 가져온다. 소유 조건은 유스케이스가 판정한다. */
  readonly action: Action;
}

export interface PublicRouteSpec<B, Q, P, O> extends RouteSpecBase<B, Q, P, O> {
  readonly action?: never;
  /** 정책 표에 행동이 없는데도 공개하는 이유. 역할 표 출력에 함께 기록한다. */
  readonly reason: string;
  /**
   * 세션 대신 확인하는 비밀값의 설정 이름(예: 'CRON_SECRET'). 확인은 핸들러가 한다.
   * 선언해 두면 역할 표 테스트가 "비밀값 없는 요청은 역할과 관계없이 401"을 기대값으로 쓴다.
   */
  readonly requiresSecret?: string;
}

export type RouteAccess =
  | { readonly kind: 'action'; readonly action: Action; readonly allowedRoles: readonly Role[] }
  | { readonly kind: 'public'; readonly reason: string; readonly requiresSecret?: string };

export interface RouteDeclaration {
  readonly method: HttpMethod;
  /** '/api'를 포함한 전체 경로 */
  readonly path: string;
  readonly access: RouteAccess;
}

export interface RouteRegistrar {
  route<B = undefined, Q = undefined, P = Record<string, string>, O = unknown>(spec: ActionRouteSpec<B, Q, P, O>): void;
  publicRoute<B = undefined, Q = undefined, P = Record<string, string>, O = unknown>(
    spec: PublicRouteSpec<B, Q, P, O>,
  ): void;
}

/** 라우트 파일이 내보내는 형태: export const memberRoutes: RouteModule = (r) => { r.route({...}) } */
export type RouteModule = (registrar: RouteRegistrar) => void;

function issuesToValidation(issues: readonly SchemaIssue[]): Validation {
  const mapped: ValidationIssue[] = issues.map((issue) => ({
    path: issue.path.map(String).join('.') || '_',
    message: issue.message,
  }));
  return new Validation('입력 값을 확인해 주세요.', mapped);
}

function parseInput<T>(schema: ParseSchema<T> | undefined, input: unknown): T {
  if (schema === undefined) return undefined as T;
  const result = schema.safeParse(input);
  if (!result.success) throw issuesToValidation(result.error.issues);
  return result.data;
}

async function readJsonBody(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (text === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new Validation('요청 본문을 JSON으로 읽지 못했습니다.');
  }
}

function denyUnlessAllowed(viewer: Viewer, roles: readonly Role[]): void {
  if (roles.includes(viewer.role)) return;
  if (viewer.role === 'anon') throw new Unauthenticated();
  throw new Forbidden();
}

/**
 * basePath가 '/api'인 Hono 앱에 라우트를 등록하는 registrar와 선언 목록을 만든다.
 * 요청 처리 순서: 역할 확인 → 입력 검증 → 핸들러 → 응답 스키마 parse.
 * 역할 확인을 입력 검증보다 먼저 해, 거부된 요청에는 입력 형식 정보도 돌려주지 않는다.
 */
export function createRegistrar(api: Pick<Hono<AppEnv>, 'on'>, deps: AppDeps, basePath = '/api') {
  const declarations: RouteDeclaration[] = [];

  function register<B, Q, P, O>(spec: RouteSpecBase<B, Q, P, O>, access: RouteAccess): void {
    const fullPath = `${basePath}${spec.path}`;
    if (declarations.some((d) => d.method === spec.method && d.path === fullPath)) {
      throw new Error(`라우트가 두 번 선언되었습니다: ${spec.method} ${fullPath}`);
    }
    declarations.push({ method: spec.method, path: fullPath, access });

    api.on(spec.method, spec.path, async (c) => {
      const viewer = c.get('viewer');
      if (access.kind === 'action') denyUnlessAllowed(viewer, access.allowedRoles);

      const body = spec.body === undefined ? undefined : parseInput(spec.body, await readJsonBody(c));
      const query = parseInput(spec.query, c.req.query());
      const params = spec.params === undefined ? (c.req.param() as P) : parseInput(spec.params, c.req.param());

      const session: SessionControl = {
        current: c.get('session'),
        set: (value) => writeSessionCookie(c, deps.config, value),
        clear: () => clearSessionCookie(c, deps.config),
      };
      const output = await spec.handler({
        viewer,
        memberStatus: c.get('memberStatus'),
        deps,
        body: body as B,
        query,
        params,
        session,
        hono: c,
      });

      if (spec.response === (noContent as unknown)) return c.body(null, 204);
      const parsed = spec.response.safeParse(output);
      if (!parsed.success) {
        // 값은 넣지 않고 어긋난 필드 경로만 기록한다.
        const paths = parsed.error.issues.map((issue) => issue.path.map(String).join('.')).join(', ');
        throw new Error(`응답이 스키마와 맞지 않습니다: ${spec.method} ${fullPath} [${paths}]`);
      }
      const textType = textBodyContentType(spec.response);
      if (textType !== undefined) return c.body(parsed.data as string, spec.status ?? 200, { 'Content-Type': textType });
      return c.json(parsed.data as object, spec.status ?? 200);
    });
  }

  const registrar: RouteRegistrar = {
    route: (spec) => register(spec, { kind: 'action', action: spec.action, allowedRoles: allowedRoles(spec.action) }),
    publicRoute: (spec) =>
      register(spec, {
        kind: 'public',
        reason: spec.reason,
        ...(spec.requiresSecret === undefined ? {} : { requiresSecret: spec.requiresSecret }),
      }),
  };

  return { registrar, declarations: declarations as readonly RouteDeclaration[] };
}
