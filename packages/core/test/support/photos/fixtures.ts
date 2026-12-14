import type { ActivityPhoto } from '../../../src/domain/photos/activity-photo';
import { fixtureDate } from '../fixtures';

/** 활동사진. 원본·작은 사진 경로와 설명을 채운다. 올린 회원은 member-1 */
export function makeActivityPhoto(n: number, overrides: Partial<ActivityPhoto> = {}): ActivityPhoto {
  return {
    id: `photo-${n}`,
    path: `activity-photos/member-1/file-${n}/original.jpg`,
    thumbnailPath: `activity-photos/member-1/file-${n}/thumbnail.jpg`,
    eventName: '2026 테스트 송년회',
    date: '2026-12-01',
    caption: `사진${n}의 설명`,
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}

/** 작은 사진과 설명이 없는 활동사진 */
export function makeMinimalActivityPhoto(n: number, overrides: Partial<ActivityPhoto> = {}): ActivityPhoto {
  return {
    id: `photo-${n}`,
    path: `activity-photos/member-1/file-${n}/original.jpg`,
    thumbnailPath: null,
    eventName: '2026 테스트 송년회',
    date: '2026-12-01',
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}
