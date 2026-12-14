import { toCalendarDate } from '../../../domain/calendar-date';
import type { Member } from '../../../domain/member';
import { daysUntilDeadline, type CoupOpportunity } from '../../../domain/news-coup/coup';
import type { NewsContentFields, NewsPost } from '../../../domain/news-coup/news';
import { pickNewsContent } from '../../../domain/news-coup/news';
import type { ActivityPhoto } from '../../../domain/photos/activity-photo';
import { authorize } from '../../../domain/policy';
import { compareIds } from '../../../domain/post';
import { loadCohortLabels, toMemberCardOutput, type MemberCardOutput } from '../members/member-output';
import type { UseCase, UseCaseDependencies } from '../types';
import { loadViewUrls, viewUrlOf } from './post-people';

export const viewHomeSummaryAction = 'home.viewSummary' as const;

export type ViewHomeSummaryDeps = Pick<
  UseCaseDependencies,
  'members' | 'cohorts' | 'news' | 'coups' | 'photos' | 'storage' | 'clock'
>;

/** 시안 홈의 개수: 최근 소식 6건, 모집 중 Co-up 3건, 최근 사진 6장, 히어로 얼굴 20명(새 동문 목록은 앞 4명) */
export const homeLimits = { news: 6, opportunities: 3, photos: 6, members: 20 } as const;

export interface HomeNewsOutput extends NewsContentFields {
  readonly id: string;
}

export interface HomeOpportunityOutput
  extends Pick<CoupOpportunity, 'id' | 'title' | 'category' | 'recruitStatus' | 'partnerWanted' | 'program' | 'budget' | 'deadline'> {
  readonly daysUntilDeadline: number | null;
}

export interface HomePhotoOutput {
  readonly id: string;
  readonly eventName: string;
  /** 작은 사진이 있으면 작은 사진, 없으면 원본의 조회 주소 */
  readonly photoUrl: string | null;
}

export interface ViewHomeSummaryOutput {
  readonly counts: {
    readonly members: number;
    readonly press: number;
    readonly investment: number;
    /** 기회와 성과를 합친 수(시안의 "Co-up 모집·성과") */
    readonly coup: number;
  };
  readonly recentNews: HomeNewsOutput[];
  readonly openOpportunities: HomeOpportunityOutput[];
  /** 최근에 승인된 순. 명부 카드 필드만 있고 연락처가 없다. */
  readonly recentMembers: MemberCardOutput[];
  readonly recentPhotos: HomePhotoOutput[];
}

function compareRecentlyApproved(a: Member, b: Member): number {
  const at = (b.approvedAt ?? b.createdAt).getTime() - (a.approvedAt ?? a.createdAt).getTime();
  return at !== 0 ? at : compareIds(a.id, b.id);
}

function toHomeNews(post: NewsPost): HomeNewsOutput {
  return { id: post.id, ...pickNewsContent(post) };
}

function toHomeOpportunity(post: CoupOpportunity, today: string): HomeOpportunityOutput {
  const output: HomeOpportunityOutput & Record<string, unknown> = {
    id: post.id,
    title: post.title,
    category: post.category,
    recruitStatus: post.recruitStatus,
    partnerWanted: post.partnerWanted,
    daysUntilDeadline: post.deadline === undefined ? null : daysUntilDeadline(post.deadline, today),
  };
  for (const key of ['program', 'budget', 'deadline'] as const) {
    if (post[key] !== undefined) output[key] = post[key];
  }
  return output;
}

function photoPathOf(photo: ActivityPhoto): string {
  return photo.thumbnailPath ?? photo.path;
}

/** 승인 동문용 홈 요약. 숨김 게시물은 숫자와 목록에서 뺀다. 사진 조회 주소는 한 번에 발급받는다. */
export function createViewHomeSummary(deps: ViewHomeSummaryDeps): UseCase<void, ViewHomeSummaryOutput> {
  return {
    action: viewHomeSummaryAction,
    async execute(viewer) {
      authorize(viewer, viewHomeSummaryAction);
      const approved = await deps.members.listApproved();
      const newsCounts = await deps.news.countByKind();
      const coupCounts = await deps.coups.countByKind();
      const news = await deps.news.list({ includeHidden: false, limit: homeLimits.news });
      const opportunities = await deps.coups.listOpportunities({
        includeHidden: false,
        recruitStatus: 'open',
        limit: homeLimits.opportunities,
      });
      const photos = await deps.photos.list({ includeHidden: false, limit: homeLimits.photos });
      const recent = [...approved].sort(compareRecentlyApproved).slice(0, homeLimits.members);
      const labels = await loadCohortLabels(deps.cohorts);
      const urls = await loadViewUrls(deps.storage, [...recent.map((m) => m.photoPath), ...photos.map(photoPathOf)]);
      const today = toCalendarDate(deps.clock.now());

      return {
        counts: {
          members: approved.length,
          press: newsCounts.press,
          investment: newsCounts.investment,
          coup: coupCounts.opportunity + coupCounts.achievement,
        },
        recentNews: news.map(toHomeNews),
        openOpportunities: opportunities.map((post) => toHomeOpportunity(post, today)),
        recentMembers: recent.map((member) => toMemberCardOutput(member, labels, urls)),
        recentPhotos: photos.map((photo) => ({
          id: photo.id,
          eventName: photo.eventName,
          photoUrl: viewUrlOf(urls, photoPathOf(photo)),
        })),
      };
    },
  };
}
