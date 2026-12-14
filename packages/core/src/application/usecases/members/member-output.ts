import type { CohortRepository } from '../../../domain/cohort-repository';
import type { Member } from '../../../domain/member';
import { toMemberCard, toMemberProfile, type MemberCard, type MemberProfileView } from '../../../domain/member-views';
import { can } from '../../../domain/policy';
import type { Viewer } from '../../../domain/viewer';
import type { FileStorage } from '../../ports/file-storage';

// 회원 보기 함수의 결과에서 저장소 경로(photoPath)를 빼고 기수 이름과 서명된 사진 주소를 붙인다.
// 필드 이름은 contracts의 응답 스키마와 같다. 값이 없는 선택 항목은 속성이 없고 API가 null로 바꾼다.

export interface MemberCardOutput extends Omit<MemberCard, 'photoPath'> {
  readonly cohortLabel: string;
  readonly photoUrl: string | null;
}

export interface MemberProfileOutput extends Omit<MemberProfileView, 'photoPath'> {
  readonly cohortLabel: string;
  readonly photoUrl: string | null;
}

export interface MyApplicationOutput extends MemberProfileOutput {
  readonly status: Member['status'];
  readonly isAdmin: boolean;
  readonly createdAt: Date;
  readonly approvedAt: Date | null;
}

/** 기수가 삭제되어 이름을 찾을 수 없으면 빈 문자열 */
export function cohortLabelOf(labels: ReadonlyMap<string, string>, cohortId: string): string {
  return labels.get(cohortId) ?? '';
}

export async function loadCohortLabels(cohorts: CohortRepository): Promise<ReadonlyMap<string, string>> {
  return new Map((await cohorts.list()).map((cohort) => [cohort.id, cohort.label]));
}

/** 사진이 있는 회원의 경로를 한 번에 넘겨 조회 주소를 받는다. 경로가 없으면 저장소를 호출하지 않는다. */
export async function loadPhotoUrls(
  storage: FileStorage,
  members: readonly Pick<Member, 'photoPath'>[],
): Promise<ReadonlyMap<string, string>> {
  const paths = [...new Set(members.map((m) => m.photoPath).filter((path): path is string => path !== null))];
  if (paths.length === 0) return new Map();
  return storage.createViewUrls(paths);
}

export function photoUrlOf(urls: ReadonlyMap<string, string>, photoPath: string | null): string | null {
  return photoPath === null ? null : (urls.get(photoPath) ?? null);
}

/** 사진 조회 주소는 승인 동문과 관리자에게만 발급한다(프로필 조회 권한과 같은 범위). */
export function canViewPhotos(viewer: Viewer): boolean {
  return can(viewer, 'member.viewProfile');
}

function withoutPhotoPath<T extends { photoPath: string | null }>(view: T): Omit<T, 'photoPath'> {
  const rest: Partial<T> = { ...view };
  delete rest.photoPath;
  return rest as Omit<T, 'photoPath'>;
}

export function toMemberCardOutput(
  member: Member,
  labels: ReadonlyMap<string, string>,
  urls: ReadonlyMap<string, string>,
): MemberCardOutput {
  return {
    ...withoutPhotoPath(toMemberCard(member)),
    cohortLabel: cohortLabelOf(labels, member.cohortId),
    photoUrl: photoUrlOf(urls, member.photoPath),
  };
}

export function toMemberProfileOutput(
  member: Member,
  labels: ReadonlyMap<string, string>,
  urls: ReadonlyMap<string, string>,
): MemberProfileOutput {
  return {
    ...withoutPhotoPath(toMemberProfile(member)),
    cohortLabel: cohortLabelOf(labels, member.cohortId),
    photoUrl: photoUrlOf(urls, member.photoPath),
  };
}

export function toMyApplicationOutput(
  member: Member,
  labels: ReadonlyMap<string, string>,
  urls: ReadonlyMap<string, string>,
): MyApplicationOutput {
  return {
    ...toMemberProfileOutput(member, labels, urls),
    status: member.status,
    isAdmin: member.isAdmin,
    createdAt: member.createdAt,
    approvedAt: member.approvedAt,
  };
}
