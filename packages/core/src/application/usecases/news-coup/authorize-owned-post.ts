import { NotFound } from '../../../domain/errors';
import { allowedRoles, authorize, type Action } from '../../../domain/policy';
import type { AuthoredPost } from '../../../domain/post';
import { postOwnership } from '../../../domain/post';
import type { Viewer } from '../../../domain/viewer';

/**
 * 소유 조건 행동(수정·삭제·관심자 명단)의 권한 검사. 순서:
 * 1. 역할이 정책 표에 없으면 대상을 조회하지 않고 거부한다.
 * 2. 대상 ID가 문자열이 아니면 대상 없이 검사한다. 정책 표 규칙대로 관리자만 통과하고 NotFound가 된다.
 *    라우트는 경로 변수로 ID를 넘기므로 정상 요청에서는 생기지 않는다.
 * 3. 대상을 조회하고 없으면 NotFound, 있으면 작성자 본인 또는 관리자인지 검사한다.
 */
export async function authorizeOwnedPost<T extends AuthoredPost>(
  viewer: Viewer,
  action: Action,
  id: unknown,
  find: (id: string) => Promise<T | null>,
  notFoundMessage: string,
): Promise<T> {
  if (!allowedRoles(action).includes(viewer.role)) authorize(viewer, action);
  if (typeof id !== 'string' || id === '') {
    authorize(viewer, action);
    throw new NotFound(notFoundMessage);
  }
  const post = await find(id);
  if (post === null) throw new NotFound(notFoundMessage);
  authorize(viewer, action, postOwnership(post));
  return post;
}
