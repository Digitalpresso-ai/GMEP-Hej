import { Conflict } from '../../../src/domain/errors';
import {
  compareCoupAchievements,
  compareCoupInterests,
  compareCoupOpportunities,
  type CoupAchievement,
  type CoupCounts,
  type CoupInterest,
  type CoupOpportunity,
  type CoupPost,
} from '../../../src/domain/news-coup/coup';
import type {
  CoupInterestRepository,
  CoupRepository,
  ListCoupOpportunitiesOptions,
} from '../../../src/domain/news-coup/coup-repository';
import { compareNews, type NewsCounts, type NewsPost } from '../../../src/domain/news-coup/news';
import type { NewsRepository } from '../../../src/domain/news-coup/news-repository';
import { applyLimit, type ListPostsOptions, type PostVisibility } from '../../../src/domain/post';
import { withoutUndefined } from '../without-undefined';

// 저장한 값과 돌려준 값을 복사해, 호출한 쪽이 객체를 고쳐도 저장된 값이 바뀌지 않게 한다(DB 구현과 같은 동작).
// 값이 undefined인 속성은 복사하지 않는다. DB 구현은 NULL로 저장했다가 속성 없이 돌려준다.

function cloneNews(post: NewsPost): NewsPost {
  return {
    ...withoutUndefined(post),
    createdAt: new Date(post.createdAt),
    hiddenAt: post.hiddenAt === null ? null : new Date(post.hiddenAt),
  };
}

function cloneCoup<T extends CoupPost>(post: T): T {
  const copy = {
    ...withoutUndefined(post),
    createdAt: new Date(post.createdAt),
    hiddenAt: post.hiddenAt === null ? null : new Date(post.hiddenAt),
  };
  if (copy.kind === 'achievement') copy.partnerMemberIds = [...copy.partnerMemberIds];
  return copy;
}

const visible = (options: PostVisibility) => (post: { hiddenAt: Date | null }) =>
  options.includeHidden || post.hiddenAt === null;

export class InMemoryNewsRepository implements NewsRepository {
  private readonly rows = new Map<string, NewsPost>();

  constructor(initial: readonly NewsPost[] = []) {
    for (const post of initial) this.rows.set(post.id, cloneNews(post));
  }

  /** 테스트에서 저장된 값을 확인할 때 쓴다. 숨김 포함, compareNews 순서 */
  all(): NewsPost[] {
    return [...this.rows.values()].sort(compareNews).map(cloneNews);
  }

  async list(options: ListPostsOptions): Promise<NewsPost[]> {
    const rows = [...this.rows.values()].filter(visible(options)).sort(compareNews);
    return applyLimit(rows, options.limit).map(cloneNews);
  }

  async findById(id: string, visibility: PostVisibility): Promise<NewsPost | null> {
    const post = this.rows.get(id);
    return post && visible(visibility)(post) ? cloneNews(post) : null;
  }

  async save(post: NewsPost): Promise<void> {
    this.rows.set(post.id, cloneNews(post));
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  async countByKind(): Promise<NewsCounts> {
    const shown = [...this.rows.values()].filter((post) => post.hiddenAt === null);
    return {
      press: shown.filter((post) => post.kind === 'press').length,
      investment: shown.filter((post) => post.kind === 'investment').length,
    };
  }

  /** 회원 삭제: 작성자만 비운다(news_posts.author_id ON DELETE SET NULL). */
  detachMember(memberId: string): void {
    for (const post of this.rows.values()) if (post.authorId === memberId) post.authorId = null;
  }
}

export class InMemoryCoupRepository implements CoupRepository {
  private readonly rows = new Map<string, CoupPost>();
  private readonly deleteListeners: ((coupId: string) => void)[] = [];

  constructor(initial: readonly CoupPost[] = []) {
    for (const post of initial) this.rows.set(post.id, cloneCoup(post));
  }

  /** Co-up 삭제 뒤에 실행할 동작을 등록한다(관심 표시 CASCADE). */
  onDelete(listener: (coupId: string) => void): void {
    this.deleteListeners.push(listener);
  }

  /** 테스트에서 저장된 값을 확인할 때 쓴다. 숨김 포함, id 순서 */
  all(): CoupPost[] {
    return [...this.rows.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map(cloneCoup);
  }

  async listOpportunities(options: ListCoupOpportunitiesOptions): Promise<CoupOpportunity[]> {
    const rows = [...this.rows.values()]
      .filter((post): post is CoupOpportunity => post.kind === 'opportunity')
      .filter(visible(options))
      .filter((post) => options.recruitStatus === undefined || post.recruitStatus === options.recruitStatus)
      .sort(compareCoupOpportunities);
    return applyLimit(rows, options.limit).map(cloneCoup);
  }

  async listAchievements(options: ListPostsOptions): Promise<CoupAchievement[]> {
    const rows = [...this.rows.values()]
      .filter((post): post is CoupAchievement => post.kind === 'achievement')
      .filter(visible(options))
      .sort(compareCoupAchievements);
    return applyLimit(rows, options.limit).map(cloneCoup);
  }

  async findById(id: string, visibility: PostVisibility): Promise<CoupPost | null> {
    const post = this.rows.get(id);
    return post && visible(visibility)(post) ? cloneCoup(post) : null;
  }

  async save(post: CoupPost): Promise<void> {
    this.rows.set(post.id, cloneCoup(post));
  }

  async delete(id: string): Promise<void> {
    if (!this.rows.delete(id)) return;
    for (const listener of this.deleteListeners) listener(id);
  }

  async countByKind(): Promise<CoupCounts> {
    const shown = [...this.rows.values()].filter((post) => post.hiddenAt === null);
    return {
      opportunity: shown.filter((post) => post.kind === 'opportunity').length,
      achievement: shown.filter((post) => post.kind === 'achievement').length,
    };
  }

  /** 회원 삭제: 작성자는 비우고(SET NULL) 파트너 연결은 지운다(coup_partners CASCADE). */
  detachMember(memberId: string): void {
    for (const post of this.rows.values()) {
      if (post.authorId === memberId) post.authorId = null;
      if (post.kind === 'achievement') post.partnerMemberIds = post.partnerMemberIds.filter((id) => id !== memberId);
    }
  }
}

const interestKey = (coupId: string, memberId: string) => `${coupId}\u0000${memberId}`;

export class InMemoryCoupInterestRepository implements CoupInterestRepository {
  private readonly rows = new Map<string, CoupInterest>();

  constructor(initial: readonly CoupInterest[] = []) {
    for (const interest of initial) this.rows.set(interestKey(interest.coupId, interest.memberId), { ...interest });
  }

  /** 테스트에서 저장된 값을 확인할 때 쓴다. */
  all(): CoupInterest[] {
    return [...this.rows.values()].sort(compareCoupInterests).map((row) => ({ ...row, createdAt: new Date(row.createdAt) }));
  }

  async add(interest: CoupInterest): Promise<void> {
    const key = interestKey(interest.coupId, interest.memberId);
    if (this.rows.has(key)) throw new Conflict('이미 관심을 표시했습니다.');
    this.rows.set(key, { ...interest, createdAt: new Date(interest.createdAt) });
  }

  async remove(coupId: string, memberId: string): Promise<void> {
    this.rows.delete(interestKey(coupId, memberId));
  }

  async exists(coupId: string, memberId: string): Promise<boolean> {
    return this.rows.has(interestKey(coupId, memberId));
  }

  async listByCoup(coupId: string): Promise<CoupInterest[]> {
    return this.all().filter((row) => row.coupId === coupId);
  }

  async countByCoups(coupIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const counts = new Map(coupIds.map((id) => [id, 0]));
    for (const row of this.rows.values()) {
      const current = counts.get(row.coupId);
      if (current !== undefined) counts.set(row.coupId, current + 1);
    }
    return counts;
  }

  async listCoupIdsByMember(memberId: string): Promise<string[]> {
    return [...this.rows.values()]
      .filter((row) => row.memberId === memberId)
      .map((row) => row.coupId)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }

  /** Co-up 삭제(coup_interests.coup_id CASCADE) */
  removeCoup(coupId: string): void {
    for (const [key, row] of this.rows) if (row.coupId === coupId) this.rows.delete(key);
  }

  /** 회원 삭제(coup_interests.member_id CASCADE) */
  removeMember(memberId: string): void {
    for (const [key, row] of this.rows) if (row.memberId === memberId) this.rows.delete(key);
  }
}

export interface InMemoryNewsCoupRepositories {
  readonly news: InMemoryNewsRepository;
  readonly coups: InMemoryCoupRepository;
  readonly coupInterests: InMemoryCoupInterestRepository;
}

/** 빈 저장소를 만들고 DB의 삭제 규칙과 같게 회원 삭제·Co-up 삭제에 연결한다. */
export function createInMemoryNewsCoupRepositories(members: {
  onDelete(listener: (memberId: string) => void): void;
}): InMemoryNewsCoupRepositories {
  const news = new InMemoryNewsRepository();
  const coups = new InMemoryCoupRepository();
  const coupInterests = new InMemoryCoupInterestRepository();
  coups.onDelete((coupId) => coupInterests.removeCoup(coupId));
  members.onDelete((memberId) => {
    news.detachMember(memberId);
    coups.detachMember(memberId);
    coupInterests.removeMember(memberId);
  });
  return { news, coups, coupInterests };
}
