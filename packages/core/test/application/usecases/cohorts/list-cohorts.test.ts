import { describe, expect, it } from 'vitest';
import { createListCohorts } from '../../../../src/application/usecases/cohorts/list-cohorts';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeCohort } from '../../../support/fixtures';

describe('기수 목록 조회', () => {
  it('비로그인에게도 sortOrder 순서로 돌려준다', async () => {
    const deps = createInMemoryDependencies({
      cohorts: [makeCohort(2), makeCohort(1, { label: 'Hej 1기 (2026)' })],
    });
    const result = await createListCohorts(deps).execute(anonymousViewer);
    expect(result).toEqual([
      { id: 'cohort-1', label: 'Hej 1기 (2026)', sortOrder: 1 },
      { id: 'cohort-2', label: '테스트 2기', sortOrder: 2 },
    ]);
  });

  it('기수가 없으면 빈 목록', async () => {
    const deps = createInMemoryDependencies({ cohorts: [] });
    expect(await createListCohorts(deps).execute(anonymousViewer)).toEqual([]);
  });
});
