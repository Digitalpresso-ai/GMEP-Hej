import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { authorizeOwnedPost } from './authorize-owned-post';
import { loadMembersById } from './post-people';
import { coupNotFoundMessage } from './update-coup';

export const listCoupInterestedAction = 'coup.listInterested' as const;

export type ListCoupInterestedDeps = Pick<UseCaseDependencies, 'coups' | 'coupInterests' | 'members'>;

export interface ListCoupInterestedInput {
  readonly coupId: string;
}

/** 관심자 한 명. 연락처는 넣지 않는다. 글쓴이는 프로필 상세에서 연락처를 본다. */
export interface CoupInterestedMemberOutput {
  readonly memberId: string;
  readonly name: string;
  readonly company?: string;
  readonly title?: string;
  readonly interestedAt: Date;
}

export type ListCoupInterestedOutput = CoupInterestedMemberOutput[];

/** '함께하고 싶어요'를 누른 동문 명단. 먼저 표시한 순. 작성자 본인과 관리자만 본다. */
export function createListCoupInterested(
  deps: ListCoupInterestedDeps,
): UseCase<ListCoupInterestedInput, ListCoupInterestedOutput> {
  return {
    action: listCoupInterestedAction,
    async execute(viewer, input) {
      const post = await authorizeOwnedPost(
        viewer,
        listCoupInterestedAction,
        input.coupId,
        (id) => deps.coups.findById(id, visiblePostsOnly),
        coupNotFoundMessage,
      );
      const interests = await deps.coupInterests.listByCoup(post.id);
      const members = await loadMembersById(deps.members, interests.map((interest) => interest.memberId));
      return interests.flatMap((interest) => {
        const member = members.get(interest.memberId);
        if (member === undefined) return [];
        const output: CoupInterestedMemberOutput = {
          memberId: member.id,
          name: member.name,
          ...(member.company === undefined ? {} : { company: member.company }),
          ...(member.title === undefined ? {} : { title: member.title }),
          interestedAt: interest.createdAt,
        };
        return [output];
      });
    },
  };
}
