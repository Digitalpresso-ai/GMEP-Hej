import { Validation, type ValidationIssue } from '../../../domain/errors';
import { isCalendarDate } from '../../../domain/calendar-date';
import type { Member } from '../../../domain/member';
import type { NewsContentFields, NewsPost } from '../../../domain/news-coup/news';
import { can } from '../../../domain/policy';
import { isHttpsUrl, postOwnership } from '../../../domain/post';
import type { Viewer } from '../../../domain/viewer';
import { authorOf, toPostAuthor, type PostAuthorOutput } from './post-people';

/** 소식 한 건. 필드 이름은 contracts의 응답 스키마와 같고, 값이 없는 선택 항목은 속성이 없다. */
export interface NewsItemOutput extends NewsContentFields {
  readonly id: string;
  /** 작성자가 탈퇴했으면 null. 화면은 "탈퇴한 동문"으로 표시한다. */
  readonly author: PostAuthorOutput | null;
  readonly createdAt: Date;
  /** 이 viewer가 수정·삭제할 수 있는지(작성자 본인 또는 관리자). 화면의 버튼 표시용이며 판정은 유스케이스가 다시 한다. */
  readonly canEdit: boolean;
}

export function toNewsItemOutput(post: NewsPost, members: ReadonlyMap<string, Member>, viewer: Viewer): NewsItemOutput {
  const output: NewsItemOutput & Record<string, unknown> = {
    id: post.id,
    kind: post.kind,
    title: post.title,
    source: post.source,
    date: post.date,
    author: toPostAuthor(authorOf(members, post.authorId)),
    createdAt: post.createdAt,
    canEdit: can(viewer, 'news.update', postOwnership(post)),
  };
  for (const key of ['amount', 'relatedMembers', 'url', 'summary'] as const) {
    if (post[key] !== undefined) output[key] = post[key];
  }
  return output;
}

/** contracts 검증을 거치지 않고 호출되는 경우를 위해 날짜 형식과 https 주소를 다시 확인한다. */
export function assertNewsContent(content: NewsContentFields): void {
  const issues: ValidationIssue[] = [];
  if (!isCalendarDate(content.date)) issues.push({ path: 'date', message: '날짜를 다시 선택해 주세요.' });
  if (content.url !== undefined && !isHttpsUrl(content.url)) {
    issues.push({ path: 'url', message: 'https:// 로 시작하는 주소만 입력할 수 있습니다.' });
  }
  if (issues.length > 0) throw new Validation(undefined, issues);
}
