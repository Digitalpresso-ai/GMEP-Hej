import { roles, type Role } from '@gmep-hej/core';
import type { RouteDeclaration } from '../../src/routes/registrar';
import type { TestApi } from './test-api';

export interface RoleMatrixCell {
  readonly status: number;
  /** 401·403이 아니면 허용으로 본다(입력이 없어 422가 나와도 허용). */
  readonly allowed: boolean;
  /** 권한 정책 표에 따른 기대값. 공개 선언이면 모두 허용, 비밀값을 요구하는 공개 선언이면 모두 거부(표는 비밀값 없이 요청한다) */
  readonly expected: boolean;
  /** 응답 본문(JSON). 거부 응답에 오류 본문 외의 데이터가 없는지 확인할 때 쓴다. */
  readonly body: unknown;
}

export interface RoleMatrixRow {
  readonly route: RouteDeclaration;
  readonly cells: Readonly<Record<Role, RoleMatrixCell>>;
}

/**
 * Hono에 등록됐지만 선언 목록에 없는 라우트("METHOD path")와, use()가 아닌 방법으로 등록된 ALL 라우트.
 * use()로 등록한 미들웨어는 메서드가 ALL이고 경로가 *로 끝난다.
 */
export function undeclaredRoutes(api: Pick<TestApi, 'app' | 'routes'>): string[] {
  const declared = new Set(api.routes.map((r) => `${r.method} ${r.path}`));
  const found = new Set<string>();
  for (const r of api.app.routes) {
    const key = `${r.method} ${r.path}`;
    if (r.method === 'ALL' ? !r.path.endsWith('*') : !declared.has(key)) found.add(key);
  }
  return [...found].sort();
}

/** ':id' 같은 경로 변수를 없는 대상의 ID로 채운다. */
export function samplePath(path: string): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, 'sample-$1');
}

export function expectedAllowed(route: RouteDeclaration, role: Role): boolean {
  if (route.access.kind === 'public') return route.access.requiresSecret === undefined;
  return route.access.allowedRoles.includes(role);
}

/** 거부될 때의 상태. 비밀값을 요구하는 경로는 세션이 아니라 비밀값으로 판정하므로 역할과 관계없이 401이다. */
export function expectedDeniedStatus(route: RouteDeclaration, role: Role): 401 | 403 {
  if (route.access.kind === 'public' && route.access.requiresSecret !== undefined) return 401;
  return role === 'anon' ? 401 : 403;
}

/**
 * 등록된 모든 라우트 × 역할 4종으로 입력 없이 요청을 보낸다.
 * 로그아웃처럼 세션을 바꾸는 라우트가 다음 요청에 영향을 주지 않도록 요청마다 새 앱을 만든다.
 */
export async function runRoleMatrix(createApi: () => TestApi): Promise<RoleMatrixRow[]> {
  const rows: RoleMatrixRow[] = [];
  for (const route of createApi().routes) {
    const cells = {} as Record<Role, RoleMatrixCell>;
    for (const role of roles) {
      const res = await createApi().request(role, route.method, samplePath(route.path));
      const text = await res.text();
      let body: unknown = text;
      try {
        body = text === '' ? null : JSON.parse(text);
      } catch {
        // JSON이 아니면 문자열 그대로 둔다.
      }
      cells[role] = {
        status: res.status,
        allowed: res.status !== 401 && res.status !== 403,
        expected: expectedAllowed(route, role),
        body,
      };
    }
    rows.push({ route, cells });
  }
  return rows;
}

function accessLabel(route: RouteDeclaration): string {
  if (route.access.kind === 'action') return route.access.action;
  return route.access.requiresSecret === undefined ? '공개' : `공개(${route.access.requiresSecret})`;
}

function cellLabel(cell: RoleMatrixCell): string {
  const mark = cell.allowed ? 'O' : 'X';
  return cell.allowed === cell.expected ? `${mark} ${cell.status}` : `${mark} ${cell.status} (불일치)`;
}

/** "메서드 경로 × 역할 4종" 표. O는 허용, X는 거부, 숫자는 입력 없이 보낸 요청의 응답 상태다. */
export function formatRoleMatrix(rows: readonly RoleMatrixRow[]): string {
  const header = ['route', 'access', ...roles];
  const body = rows.map(({ route, cells }) => [
    `${route.method} ${route.path}`,
    accessLabel(route),
    ...roles.map((role) => cellLabel(cells[role])),
  ]);
  const all = [header, ...body];
  const widths = header.map((_, column) => Math.max(...all.map((row) => displayWidth(row[column]!))));
  const line = (row: readonly string[]) =>
    `| ${row.map((cell, column) => cell + ' '.repeat(widths[column]! - displayWidth(cell))).join(' | ')} |`;
  const divider = `|${widths.map((width) => '-'.repeat(width + 2)).join('|')}|`;
  return [line(header), divider, ...body.map(line)].join('\n');
}

// 한글은 고정폭 글꼴에서 두 칸을 차지한다.
function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[ᄀ-ᇿ㄰-㆏가-힣]/u.test(char) ? 2 : 1;
  return width;
}
