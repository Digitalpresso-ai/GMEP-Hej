import { isCalendarDate, toCalendarDate } from '../../../domain/calendar-date';
import { Validation, type ValidationIssue } from '../../../domain/errors';
import type { Member } from '../../../domain/member';
import type { MemberRepository } from '../../../domain/member-repository';
import {
  coupAchievementOptionalFieldNames,
  coupOpportunityOptionalFieldNames,
  daysUntilDeadline,
  type CoupAchievement,
  type CoupOpportunity,
  type CoupPost,
} from '../../../domain/news-coup/coup';
import type { CoupContent } from '../../../domain/news-coup/coup-content';
import { can } from '../../../domain/policy';
import { isHttpsUrl, postOwnership } from '../../../domain/post';
import type { Viewer } from '../../../domain/viewer';
import type { UseCaseDependencies } from '../types';
import { authorOf, loadMembersById, loadViewUrls, toPostPerson, viewUrlOf, type PostPersonOutput } from './post-people';

// Co-up 결과. 필드 이름은 contracts의 응답 스키마와 같고, 값이 없는 선택 항목은 속성이 없다.
// 성과 사진은 저장소 경로(photoPath)를 빼고 조회 주소(photoUrl)만 넣는다.

type OpportunityFields = Omit<CoupOpportunity, 'authorId' | 'hiddenAt'>;
type AchievementFields = Omit<CoupAchievement, 'authorId' | 'hiddenAt' | 'photoPath' | 'partnerMemberIds'>;

export interface CoupOpportunityOutput extends OpportunityFields {
  /** 작성자가 탈퇴했으면 null */
  readonly author: PostPersonOutput | null;
  readonly interestCount: number;
  readonly interestedByMe: boolean;
  /** 마감일까지 남은 일수(0은 오늘 마감, 음수는 지남). 마감일이 없으면 null */
  readonly daysUntilDeadline: number | null;
  /** 작성자 본인 또는 관리자. 수정·삭제·관심자 명단 버튼 표시용이며 판정은 유스케이스가 다시 한다. */
  readonly canEdit: boolean;
  /** 본인 글. 시안처럼 본인 글에는 관심 표시 버튼을 두지 않는다. */
  readonly isMine: boolean;
}

export interface CoupAchievementOutput extends AchievementFields {
  readonly author: PostPersonOutput | null;
  /** 함께한 동문. 저장한 순서, 탈퇴한 동문은 빠진다. */
  readonly partners: PostPersonOutput[];
  readonly photoUrl: string | null;
  readonly canEdit: boolean;
}

export type CoupPostOutput = CoupOpportunityOutput | CoupAchievementOutput;

function copyOptional<T extends object, K extends keyof T>(target: Record<string, unknown>, source: T, keys: readonly K[]): void {
  for (const key of keys) if (source[key] !== undefined) target[key as string] = source[key];
}

export interface OpportunityContext {
  readonly viewer: Viewer;
  readonly members: ReadonlyMap<string, Member>;
  readonly urls: ReadonlyMap<string, string>;
  readonly interestCounts: ReadonlyMap<string, number>;
  readonly myInterests: ReadonlySet<string>;
  readonly now: Date;
}

export function toOpportunityOutput(post: CoupOpportunity, context: OpportunityContext): CoupOpportunityOutput {
  const author = authorOf(context.members, post.authorId);
  const output: CoupOpportunityOutput & Record<string, unknown> = {
    id: post.id,
    kind: 'opportunity',
    title: post.title,
    category: post.category,
    recruitStatus: post.recruitStatus,
    partnerWanted: post.partnerWanted,
    createdAt: post.createdAt,
    author: author === undefined ? null : toPostPerson(author, context.urls),
    interestCount: context.interestCounts.get(post.id) ?? 0,
    interestedByMe: context.myInterests.has(post.id),
    daysUntilDeadline:
      post.deadline === undefined ? null : daysUntilDeadline(post.deadline, toCalendarDate(context.now)),
    canEdit: can(context.viewer, 'coup.update', postOwnership(post)),
    isMine: post.authorId !== null && post.authorId === context.viewer.memberId,
  };
  copyOptional(output, post, coupOpportunityOptionalFieldNames);
  return output;
}

export interface AchievementContext {
  readonly viewer: Viewer;
  readonly members: ReadonlyMap<string, Member>;
  readonly urls: ReadonlyMap<string, string>;
}

export function toAchievementOutput(post: CoupAchievement, context: AchievementContext): CoupAchievementOutput {
  const author = authorOf(context.members, post.authorId);
  const output: CoupAchievementOutput & Record<string, unknown> = {
    id: post.id,
    kind: 'achievement',
    title: post.title,
    result: post.result,
    date: post.date,
    createdAt: post.createdAt,
    author: author === undefined ? null : toPostPerson(author, context.urls),
    partners: post.partnerMemberIds.flatMap((id) => {
      const member = context.members.get(id);
      return member === undefined ? [] : [toPostPerson(member, context.urls)];
    }),
    photoUrl: viewUrlOf(context.urls, post.photoPath),
    canEdit: can(context.viewer, 'coup.update', postOwnership(post)),
  };
  copyOptional(output, post, coupAchievementOptionalFieldNames);
  return output;
}

/** 성과 결과를 그리는 데 필요한 사진 경로: 글쓴이·함께한 동문의 프로필 사진과 성과 사진 */
export function achievementPhotoPaths(posts: readonly CoupAchievement[], members: ReadonlyMap<string, Member>): (string | null)[] {
  return posts.flatMap((post) => [
    post.photoPath,
    ...[post.authorId, ...post.partnerMemberIds].map((id) => (id === null ? null : (members.get(id)?.photoPath ?? null))),
  ]);
}

const httpsMessage = 'https:// 로 시작하는 주소만 입력할 수 있습니다.';

/** contracts 검증을 거치지 않고 호출되는 경우를 위해 날짜 형식과 https 주소를 다시 확인한다. */
export function assertCoupContentFormat(
  content:
    | Pick<CoupContent & { kind: 'opportunity' }, 'kind' | 'url' | 'deadline'>
    | Pick<CoupContent & { kind: 'achievement' }, 'kind' | 'url' | 'date'>,
): void {
  const issues: ValidationIssue[] = [];
  if (content.url !== undefined && !isHttpsUrl(content.url)) issues.push({ path: 'url', message: httpsMessage });
  if (content.kind === 'opportunity') {
    if (content.deadline !== undefined && !isCalendarDate(content.deadline)) {
      issues.push({ path: 'deadline', message: '날짜를 다시 선택해 주세요.' });
    }
  } else if (!isCalendarDate(content.date)) {
    issues.push({ path: 'date', message: '날짜를 다시 선택해 주세요.' });
  }
  if (issues.length > 0) throw new Validation(undefined, issues);
}

/**
 * 함께한 동문 목록을 확인한다. 중복은 처음 순서대로 하나만 남기고, 승인된 동문만 받는다.
 * 확인한 목록을 돌려준다.
 */
export async function checkPartnerMembers(members: MemberRepository, ids: readonly string[]): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) {
    throw new Validation(undefined, [{ path: 'partnerMemberIds', message: '함께한 동문을 한 명 이상 골라 주세요.' }]);
  }
  const approved = new Set((await members.listApproved()).map((member) => member.id));
  if (unique.some((id) => !approved.has(id))) {
    throw new Validation(undefined, [{ path: 'partnerMemberIds', message: '함께한 동문을 다시 선택해 주세요.' }]);
  }
  return unique;
}

export type CoupOutputDeps = Pick<UseCaseDependencies, 'members' | 'coupInterests' | 'storage' | 'clock'>;

/** 기회 목록을 결과로 바꾼다. 관심 수·내 관심·회원·사진 주소를 각각 한 번씩 조회한다. */
export async function loadOpportunityOutputs(
  deps: CoupOutputDeps,
  viewer: Viewer,
  posts: readonly CoupOpportunity[],
): Promise<CoupOpportunityOutput[]> {
  if (posts.length === 0) return [];
  const interestCounts = await deps.coupInterests.countByCoups(posts.map((post) => post.id));
  const myInterests = new Set(viewer.memberId === null ? [] : await deps.coupInterests.listCoupIdsByMember(viewer.memberId));
  const members = await loadMembersById(deps.members, posts.map((post) => post.authorId));
  const urls = await loadViewUrls(deps.storage, [...members.values()].map((member) => member.photoPath));
  const context = { viewer, members, urls, interestCounts, myInterests, now: deps.clock.now() };
  return posts.map((post) => toOpportunityOutput(post, context));
}

/** 성과 목록을 결과로 바꾼다. 회원과 사진 주소를 각각 한 번씩 조회한다. */
export async function loadAchievementOutputs(
  deps: Pick<CoupOutputDeps, 'members' | 'storage'>,
  viewer: Viewer,
  posts: readonly CoupAchievement[],
): Promise<CoupAchievementOutput[]> {
  if (posts.length === 0) return [];
  const members = await loadMembersById(
    deps.members,
    posts.flatMap((post) => [post.authorId, ...post.partnerMemberIds]),
  );
  const urls = await loadViewUrls(deps.storage, achievementPhotoPaths(posts, members));
  return posts.map((post) => toAchievementOutput(post, { viewer, members, urls }));
}

export async function loadCoupPostOutput(deps: CoupOutputDeps, viewer: Viewer, post: CoupPost): Promise<CoupPostOutput> {
  return post.kind === 'opportunity'
    ? (await loadOpportunityOutputs(deps, viewer, [post]))[0]!
    : (await loadAchievementOutputs(deps, viewer, [post]))[0]!;
}
