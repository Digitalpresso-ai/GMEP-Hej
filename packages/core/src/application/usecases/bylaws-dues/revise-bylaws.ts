import { nextBylawsRevision } from '../../../domain/bylaws-dues/bylaws';
import { Conflict, Validation } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { toBylawsOutput, type BylawsOutput } from './bylaws-output';

export const reviseBylawsAction = 'bylaws.revise' as const;

export type ReviseBylawsDeps = Pick<UseCaseDependencies, 'bylaws' | 'clock'>;

export interface ReviseBylawsCommand {
  readonly text: string;
  readonly revisionNote?: string;
  /** 개정 화면을 열 때 본 최신 판 번호. 판이 없었으면 0 */
  readonly baseVersion: number;
}

export const bylawsConflictMessage = '다른 관리자가 먼저 정관을 개정했습니다. 새로 불러온 뒤 다시 개정해 주세요.';

/**
 * 최신 판 다음 번호로 새 판을 추가한다. 이전 판은 남는다.
 * baseVersion이 최신 판과 다르면 그사이 다른 관리자가 개정한 것이므로 덮어쓰지 않고 Conflict를 낸다.
 * 두 요청이 같은 순간에 들어와 같은 번호를 만들면 저장소가 한쪽을 Conflict로 거부한다.
 */
export function createReviseBylaws(deps: ReviseBylawsDeps): UseCase<ReviseBylawsCommand, BylawsOutput> {
  return {
    action: reviseBylawsAction,
    async execute(viewer, input) {
      authorize(viewer, reviseBylawsAction);
      if (input.text.trim() === '') {
        throw new Validation('입력 값을 확인해 주세요.', [{ path: 'text', message: '정관 전문을 입력해 주세요.' }]);
      }
      const latest = await deps.bylaws.findLatest();
      if ((latest?.version ?? 0) !== input.baseVersion) throw new Conflict(bylawsConflictMessage);
      const revision = nextBylawsRevision(latest, {
        text: input.text,
        revisedAt: deps.clock.now(),
        revisedBy: viewerMemberId(viewer),
        ...(input.revisionNote !== undefined && { revisionNote: input.revisionNote }),
      });
      await deps.bylaws.add(revision);
      return toBylawsOutput(revision);
    },
  };
}
