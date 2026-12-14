import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const listBylawsRevisionsAction = 'bylaws.listRevisions' as const;

export type ListBylawsRevisionsDeps = Pick<UseCaseDependencies, 'bylaws'>;

/** 개정 이력의 한 줄. 본문과 개정한 관리자는 넣지 않는다. */
export interface BylawsRevisionSummaryOutput {
  readonly version: number;
  readonly revisionNote?: string;
  readonly revisedAt: Date;
}

/** 최신 판이 먼저 */
export function createListBylawsRevisions(
  deps: ListBylawsRevisionsDeps,
): UseCase<void, BylawsRevisionSummaryOutput[]> {
  return {
    action: listBylawsRevisionsAction,
    async execute(viewer) {
      authorize(viewer, listBylawsRevisionsAction);
      const revisions = await deps.bylaws.listRevisions();
      return revisions.map((revision) => ({
        version: revision.version,
        revisedAt: revision.revisedAt,
        ...(revision.revisionNote !== undefined && { revisionNote: revision.revisionNote }),
      }));
    },
  };
}
