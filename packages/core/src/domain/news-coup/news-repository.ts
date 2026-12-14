import type { ListPostsOptions, PostVisibility } from '../post';
import type { NewsCounts, NewsPost } from './news';

/** 구현이 지킬 동작은 test/support의 defineNewsRepositoryContract가 기준이다. */
export interface NewsRepository {
  /** compareNews 순서. includeHidden이 false면 숨김 게시물을 뺀다. */
  list(options: ListPostsOptions): Promise<NewsPost[]>;
  /** includeHidden이 false면 숨김 게시물은 null이다. */
  findById(id: string, visibility: PostVisibility): Promise<NewsPost | null>;
  /** 같은 id가 있으면 덮어쓴다. authorId는 있는 회원이어야 한다. */
  save(post: NewsPost): Promise<void>;
  /** 대상이 없어도 성공한다. */
  delete(id: string): Promise<void>;
  /** 홈 화면의 언론보도 수·투자유치 수. 숨김 게시물은 세지 않는다. */
  countByKind(): Promise<NewsCounts>;
}
