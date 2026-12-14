import { actions, policy, type Action } from '../../src/domain/policy';
import { roles, type Role } from '../../src/domain/viewer';

/** O: 허용, X: 거부, 소유: 본인 소유 대상만(관리자는 모든 대상) */
export type PolicyCell = 'O' | 'X' | '소유';

export function policyCell(action: Action, role: Role): PolicyCell {
  const rule = policy[action];
  if (!(rule.roles as readonly Role[]).includes(role)) return 'X';
  if (rule.ownerOnly && role !== 'admin') return '소유';
  return 'O';
}

export function policyMatrix(): { action: Action; cells: Record<Role, PolicyCell> }[] {
  return actions.map((action) => ({
    action,
    cells: Object.fromEntries(roles.map((role) => [role, policyCell(action, role)])) as Record<Role, PolicyCell>,
  }));
}

/** "행동 × 역할 4종" 표를 열 너비를 맞춘 Markdown 표 문자열로 만든다. */
export function formatPolicyTable(): string {
  const header = ['action', ...roles];
  const rows = policyMatrix().map(({ action, cells }) => [action, ...roles.map((role) => cells[role])]);
  const all = [header, ...rows];
  const widths = header.map((_, column) => Math.max(...all.map((row) => displayWidth(row[column]!))));
  const line = (row: readonly string[]) =>
    `| ${row.map((cell, column) => cell + ' '.repeat(widths[column]! - displayWidth(cell))).join(' | ')} |`;
  const divider = `|${widths.map((width) => '-'.repeat(width + 2)).join('|')}|`;
  return [line(header), divider, ...rows.map(line)].join('\n');
}

// 한글은 고정폭 글꼴에서 두 칸을 차지한다.
function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[ᄀ-ᇿ㄰-㆏가-힣]/u.test(char) ? 2 : 1;
  return width;
}
