import type { Cohort, MemberCard } from '@gmep-hej/contracts';

export const ALL_COHORTS = 'all';

export type MemberFilter = { query: string; cohortId: string };

function searchableText(member: MemberCard): string {
  return [member.name, member.company, member.title, member.field, member.city, member.offer]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/** 검색어(이름·회사·직함·분야·지역·협업 역량)와 기수로 명부를 거른다. 검색어는 공백으로 나눈 낱말을 모두 포함해야 한다. */
export function filterMembers(members: readonly MemberCard[], { query, cohortId }: MemberFilter): MemberCard[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return members.filter((member) => {
    if (cohortId !== ALL_COHORTS && member.cohortId !== cohortId) return false;
    if (words.length === 0) return true;
    const text = searchableText(member);
    return words.every((word) => text.includes(word));
  });
}

/**
 * 기수 칩 선택지. 기수 목록 순서를 따르고, 명부에 있는데 목록에 없는 기수는 뒤에 붙인다.
 * 기수 목록을 불러오지 못해도 명부의 기수 이름으로 칩을 만든다.
 */
export function cohortOptions(cohorts: readonly Cohort[], members: readonly MemberCard[]): { value: string; label: string }[] {
  const options = cohorts.map((cohort) => ({ value: cohort.id, label: cohort.label }));
  const known = new Set(options.map((option) => option.value));
  for (const member of members) {
    if (known.has(member.cohortId)) continue;
    known.add(member.cohortId);
    options.push({ value: member.cohortId, label: member.cohortLabel });
  }
  return [{ value: ALL_COHORTS, label: '전체' }, ...options];
}
