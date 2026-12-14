// 영역별 유스케이스를 둔다. 파일 하나에 유스케이스 하나.
// useCases 목록에 등록한 유스케이스는 역할 표 테스트(test/application/usecases/role-table.test.ts)에 자동으로 포함된다.
import type { Action } from '../../domain/policy';
import { createSignUp, signUpAction } from './auth/sign-up';
import { createListCohorts, listCohortsAction } from './cohorts/list-cohorts';
import type { UseCase, UseCaseDependencies } from './types';

export type * from './types';
export * from './auth/sign-up';
export * from './cohorts/list-cohorts';

export interface UseCaseEntry {
  readonly name: string;
  readonly action: Action;
  readonly create: (deps: UseCaseDependencies) => UseCase<never, unknown>;
}

export const useCases = [
  { name: 'signUp', action: signUpAction, create: createSignUp },
  { name: 'listCohorts', action: listCohortsAction, create: createListCohorts },
] as const satisfies readonly UseCaseEntry[];
