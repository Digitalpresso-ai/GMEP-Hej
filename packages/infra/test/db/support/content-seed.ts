import type { ContentContractSeed } from '@gmep-hej/core/test-support';
import type { Database } from '../../../src/db/database';
import { DrizzleCohortRepository } from '../../../src/db/repositories/cohort-repository';
import { DrizzleMemberRepository } from '../../../src/db/repositories/member-repository';

/**
 * 계약 테스트용: 모든 테이블을 비운 뒤 seed의 기수·회원을 저장하고 회원 저장소를 돌려준다.
 * reset은 PGlite·PostgreSQL 테스트 DB의 reset()을 넘긴다. 초기값으로 넣은 정관 판도 지워진다.
 */
export async function resetWithContentSeed(
  db: Database,
  reset: () => Promise<void>,
  seed: ContentContractSeed,
): Promise<DrizzleMemberRepository> {
  await reset();
  const cohorts = new DrizzleCohortRepository(db);
  const members = new DrizzleMemberRepository(db);
  for (const cohort of seed.cohorts) await cohorts.save(cohort);
  for (const member of seed.members) await members.save(member);
  return members;
}
