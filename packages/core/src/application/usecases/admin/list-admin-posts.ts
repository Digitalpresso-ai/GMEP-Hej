import { coupKindLabels } from '../../../domain/news-coup/coup';
import { newsKindLabels } from '../../../domain/news-coup/news';
import { authorize } from '../../../domain/policy';
import { compareIds, includingHiddenPosts } from '../../../domain/post';
import { loadMembersById } from '../news-coup/post-people';
import type { UseCase, UseCaseDependencies } from '../types';
import type { AdminPostKind } from './admin-post';

// 정책 표에 게시물 목록 행동이 따로 없어, 목록을 쓰는 첫 동작인 숨김의 행동으로 권한을 검사한다(관리자만).
export const listAdminPostsAction = 'admin.hidePost' as const;

export type ListAdminPostsDeps = Pick<UseCaseDependencies, 'news' | 'coups' | 'photos' | 'members'>;

/** 관리 화면 게시물 목록의 한 줄. 본문·연락처·저장소 경로는 넣지 않는다. */
export interface AdminPostItemOutput {
  readonly kind: AdminPostKind;
  readonly id: string;
  /** 언론보도·투자유치·함께할 기회·함께 해낸 성과·활동사진 */
  readonly typeLabel: string;
  /** 소식·Co-up은 제목, 활동사진은 행사명 */
  readonly title: string;
  /** 작성자가 탈퇴했으면 null. 화면은 "탈퇴한 동문"으로 표시한다. */
  readonly authorName: string | null;
  readonly createdAt: Date;
  readonly hiddenAt: Date | null;
}

export type ListAdminPostsOutput = AdminPostItemOutput[];

export const activityPhotoTypeLabel = '활동사진';

/** 숨김 게시물을 포함한 소식·Co-up·활동사진. 늦게 등록한 순, 같으면 종류 순서(소식·Co-up·활동사진), 같으면 id 오름차순. */
export function createListAdminPosts(deps: ListAdminPostsDeps): UseCase<void, ListAdminPostsOutput> {
  return {
    action: listAdminPostsAction,
    async execute(viewer) {
      authorize(viewer, listAdminPostsAction);
      const [news, opportunities, achievements, photos] = await Promise.all([
        deps.news.list(includingHiddenPosts),
        deps.coups.listOpportunities(includingHiddenPosts),
        deps.coups.listAchievements(includingHiddenPosts),
        deps.photos.list(includingHiddenPosts),
      ]);
      const items: (Omit<AdminPostItemOutput, 'authorName'> & { authorId: string | null })[] = [];
      const base = (post: { id: string; authorId: string | null; createdAt: Date; hiddenAt: Date | null }) => ({
        id: post.id,
        authorId: post.authorId,
        createdAt: post.createdAt,
        hiddenAt: post.hiddenAt,
      });
      for (const post of news) items.push({ kind: 'news', typeLabel: newsKindLabels[post.kind], title: post.title, ...base(post) });
      for (const post of [...opportunities, ...achievements]) {
        items.push({ kind: 'coup', typeLabel: coupKindLabels[post.kind], title: post.title, ...base(post) });
      }
      for (const photo of photos) {
        items.push({ kind: 'photo', typeLabel: activityPhotoTypeLabel, title: photo.eventName, ...base(photo) });
      }

      const authors = await loadMembersById(
        deps.members,
        items.map((item) => item.authorId),
      );
      const kindOrder = (kind: AdminPostKind) => ['news', 'coup', 'photo'].indexOf(kind);
      return items
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() || kindOrder(a.kind) - kindOrder(b.kind) || compareIds(a.id, b.id),
        )
        .map(({ authorId, ...item }) => ({
          ...item,
          authorName: authorId === null ? null : (authors.get(authorId)?.name ?? null),
        }));
    },
  };
}
