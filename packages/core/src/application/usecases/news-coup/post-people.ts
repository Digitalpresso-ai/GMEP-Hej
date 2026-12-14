import type { Member } from '../../../domain/member';
import type { MemberRepository } from '../../../domain/member-repository';
import type { FileStorage } from '../../ports/file-storage';

// 소식·Co-up 결과에 붙이는 회원 정보. 이름·회사(·직함)만 내보내고 연락처와 저장소 경로는 넣지 않는다.

/** 작성자 표시. 작성자가 탈퇴했으면(authorId가 null이거나 회원 행이 없으면) 결과의 author가 null이다. */
export interface PostAuthorOutput {
  readonly id: string;
  readonly name: string;
  readonly company?: string;
}

/** 사진을 함께 그리는 회원(Co-up 글쓴이, 함께한 동문). */
export interface PostPersonOutput extends PostAuthorOutput {
  readonly photoUrl: string | null;
}

/**
 * ID로 회원을 찾는다. 대부분 승인 회원이므로 승인 목록을 한 번 읽고,
 * 목록에 없는 ID(승인이 취소된 회원 등)만 하나씩 조회한다. 없는 회원은 결과에서 빠진다.
 */
export async function loadMembersById(
  members: MemberRepository,
  ids: readonly (string | null)[],
): Promise<ReadonlyMap<string, Member>> {
  const wanted = new Set(ids.filter((id): id is string => id !== null));
  const found = new Map<string, Member>();
  if (wanted.size === 0) return found;
  for (const member of await members.listApproved()) if (wanted.has(member.id)) found.set(member.id, member);
  for (const id of wanted) {
    if (found.has(id)) continue;
    const member = await members.findById(id);
    if (member !== null) found.set(id, member);
  }
  return found;
}

/** 경로를 한 번에 넘겨 조회 주소를 받는다. 경로가 없으면 저장소를 호출하지 않는다. */
export async function loadViewUrls(
  storage: FileStorage,
  paths: readonly (string | null)[],
): Promise<ReadonlyMap<string, string>> {
  const unique = [...new Set(paths.filter((path): path is string => path !== null))];
  if (unique.length === 0) return new Map();
  return storage.createViewUrls(unique);
}

export function viewUrlOf(urls: ReadonlyMap<string, string>, path: string | null): string | null {
  return path === null ? null : (urls.get(path) ?? null);
}

export function toPostAuthor(member: Member | undefined): PostAuthorOutput | null {
  if (member === undefined) return null;
  return member.company === undefined
    ? { id: member.id, name: member.name }
    : { id: member.id, name: member.name, company: member.company };
}

export function toPostPerson(member: Member, urls: ReadonlyMap<string, string>): PostPersonOutput {
  return { ...toPostAuthor(member)!, photoUrl: viewUrlOf(urls, member.photoPath) };
}

export function authorOf(members: ReadonlyMap<string, Member>, authorId: string | null): Member | undefined {
  return authorId === null ? undefined : members.get(authorId);
}
