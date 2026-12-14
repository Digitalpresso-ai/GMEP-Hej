import { describe, expect, it } from 'vitest';
import { actions } from '../../src/domain/policy';
import { formatPolicyTable, policyCell } from './policy-table';

describe('formatPolicyTable', () => {
  it('머리글, 구분선, 행동마다 한 줄을 만든다', () => {
    const lines = formatPolicyTable().split('\n');
    expect(lines).toHaveLength(actions.length + 2);
    expect(lines[0]).toMatch(/^\| action +\| anon +\| pending +\| approved +\| admin +\|$/);
    expect(lines[1]).toMatch(/^\|-+\|-+\|-+\|-+\|-+\|$/);
    expect(lines).toContainEqual(expect.stringMatching(/^\| member\.list +\| X +\| X +\| O +\| O +\|$/));
    expect(lines).toContainEqual(expect.stringMatching(/^\| news\.update +\| X +\| X +\| 소유 +\| O +\|$/));
  });

  it('policyCell은 소유 조건을 관리자에게는 O로 표시한다', () => {
    expect(policyCell('photo.delete', 'approved')).toBe('소유');
    expect(policyCell('photo.delete', 'admin')).toBe('O');
    expect(policyCell('photo.delete', 'pending')).toBe('X');
  });
});
