import { NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { toBylawsOutput, type BylawsOutput } from './bylaws-output';

export const viewBylawsAction = 'bylaws.view' as const;

export type ViewBylawsDeps = Pick<UseCaseDependencies, 'bylaws'>;

/** 최신 판. 판이 하나도 없으면 NotFound이고, 화면은 "아직 게시된 정관이 없습니다"를 보여 준다. */
export function createViewBylaws(deps: ViewBylawsDeps): UseCase<void, BylawsOutput> {
  return {
    action: viewBylawsAction,
    async execute(viewer) {
      authorize(viewer, viewBylawsAction);
      const latest = await deps.bylaws.findLatest();
      if (latest === null) throw new NotFound('아직 게시된 정관이 없습니다.');
      return toBylawsOutput(latest);
    },
  };
}
