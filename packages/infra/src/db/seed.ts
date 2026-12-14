import type { Cohort } from '@gmep-hej/core';
import type { Database } from './database';
import { cohorts } from './schema';

/** migration 0001_seed_initial_cohorts.sql과 같은 값이다. 한쪽을 바꾸면 다른 쪽도 바꾼다. */
export const initialCohorts: readonly Cohort[] = [
  { id: 'hej-1', label: 'Hej 1기 (2026)', sortOrder: 1 },
  { id: 'hej-2', label: 'Hej 2기 (2027)', sortOrder: 2 },
];

/**
 * 초기 기수를 넣는다. 여러 번 실행해도 결과가 같다.
 * 이미 있는 id는 건너뛰므로 관리자가 고친 이름·순서와 다른 기수는 그대로 남는다.
 */
export async function seedInitialCohorts(db: Database): Promise<void> {
  await db
    .insert(cohorts)
    .values(initialCohorts.map((cohort) => ({ ...cohort })))
    .onConflictDoNothing({ target: cohorts.id });
}
