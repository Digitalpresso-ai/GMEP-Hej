import type { ListPostsOptions, PostVisibility } from '../post';
import type { CoupAchievement, CoupCounts, CoupInterest, CoupOpportunity, CoupPost, CoupRecruitStatus } from './coup';

export interface ListCoupOpportunitiesOptions extends ListPostsOptions {
  /** 지정하면 이 모집 상태만. 홈의 "모집 중 Co-up"에 쓴다. */
  readonly recruitStatus?: CoupRecruitStatus;
}

/** 구현이 지킬 동작은 test/support의 defineCoupRepositoryContract가 기준이다. */
export interface CoupRepository {
  /** compareCoupOpportunities 순서 */
  listOpportunities(options: ListCoupOpportunitiesOptions): Promise<CoupOpportunity[]>;
  /** compareCoupAchievements 순서 */
  listAchievements(options: ListPostsOptions): Promise<CoupAchievement[]>;
  /** includeHidden이 false면 숨김 게시물은 null이다. */
  findById(id: string, visibility: PostVisibility): Promise<CoupPost | null>;
  /**
   * 같은 id가 있으면 덮어쓴다. 성과의 partnerMemberIds는 저장한 목록으로 바꾼다.
   * authorId와 partnerMemberIds는 있는 회원이어야 한다.
   */
  save(post: CoupPost): Promise<void>;
  /** 대상이 없어도 성공한다. 그 Co-up의 관심 표시와 파트너 연결도 함께 삭제된다. */
  delete(id: string): Promise<void>;
  /** 홈 화면의 Co-up 수. 숨김 게시물은 세지 않는다. */
  countByKind(): Promise<CoupCounts>;
}

/** 구현이 지킬 동작은 test/support의 defineCoupInterestRepositoryContract가 기준이다. */
export interface CoupInterestRepository {
  /** 이미 표시한 회원이면 Conflict. Co-up과 회원은 있어야 한다. */
  add(interest: CoupInterest): Promise<void>;
  /** 표시하지 않았어도 성공한다. */
  remove(coupId: string, memberId: string): Promise<void>;
  exists(coupId: string, memberId: string): Promise<boolean>;
  /** 관심자 명단. compareCoupInterests 순서 */
  listByCoup(coupId: string): Promise<CoupInterest[]>;
  /** Co-up별 관심 수. 관심이 없는 Co-up도 0으로 넣는다. */
  countByCoups(coupIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /** 회원이 관심을 표시한 Co-up ID. 목록에서 "내가 표시함"을 그릴 때 쓴다. id 오름차순 */
  listCoupIdsByMember(memberId: string): Promise<string[]>;
}
