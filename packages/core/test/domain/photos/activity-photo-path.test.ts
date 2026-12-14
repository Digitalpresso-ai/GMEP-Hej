import { describe, expect, it } from 'vitest';
import {
  activityPhotoPath,
  isOwnActivityPhotoPair,
  isOwnActivityPhotoPath,
  parseActivityPhotoPath,
} from '../../../src/domain/photos/activity-photo-path';
import { isOwnProfilePhotoPath } from '../../../src/application/usecases/members/profile-photo-path';

const original = 'activity-photos/member-1/file-1/original.jpg';
const thumbnail = 'activity-photos/member-1/file-1/thumbnail.webp';

describe('활동사진 경로', () => {
  it('activity-photos/{회원 ID}/{파일 ID}/{original|thumbnail}.{확장자}', () => {
    expect(activityPhotoPath({ memberId: 'member-1', fileId: 'file-1', variant: 'original', contentType: 'image/jpeg' })).toBe(
      original,
    );
    expect(activityPhotoPath({ memberId: 'member-1', fileId: 'file-1', variant: 'thumbnail', contentType: 'image/webp' })).toBe(
      thumbnail,
    );
  });

  it('경로 조각에 쓸 수 없는 ID는 RangeError', () => {
    expect(() =>
      activityPhotoPath({ memberId: 'member-1', fileId: '..', variant: 'original', contentType: 'image/png' }),
    ).toThrow(RangeError);
  });

  it('프로필 사진 경로와 겹치지 않는다', () => {
    expect(isOwnProfilePhotoPath('member-1', original)).toBe(false);
    expect(parseActivityPhotoPath('members/member-1/profile-file-1.jpg')).toBeNull();
  });

  it('parseActivityPhotoPath는 규칙에 맞는 경로만 조각으로 나눈다', () => {
    expect(parseActivityPhotoPath(original)).toEqual({ memberId: 'member-1', fileId: 'file-1', variant: 'original' });
    for (const path of [
      'activity-photos/member-1/file-1/original.gif',
      'activity-photos/member-1/original.jpg',
      'activity-photos/member-1/file-1/large.jpg',
      'activity-photos/member-1/../file-1/original.jpg',
      'coup-photos/member-1/file-1.jpg',
      `/${original}`,
    ]) {
      expect(parseActivityPhotoPath(path), path).toBeNull();
    }
  });

  it('isOwnActivityPhotoPath는 회원과 variant를 함께 확인한다', () => {
    expect(isOwnActivityPhotoPath('member-1', original, 'original')).toBe(true);
    expect(isOwnActivityPhotoPath('member-1', original, 'thumbnail')).toBe(false);
    expect(isOwnActivityPhotoPath('member-2', original, 'original')).toBe(false);
  });

  it('isOwnActivityPhotoPair는 원본과 작은 사진이 같은 회원·같은 파일 ID인지 확인한다', () => {
    expect(isOwnActivityPhotoPair('member-1', original, thumbnail)).toBe(true);
    expect(isOwnActivityPhotoPair('member-1', original, null)).toBe(true);
    expect(isOwnActivityPhotoPair('member-1', original, 'activity-photos/member-1/file-2/thumbnail.jpg')).toBe(false);
    expect(isOwnActivityPhotoPair('member-1', original, 'activity-photos/member-2/file-1/thumbnail.jpg')).toBe(false);
    expect(isOwnActivityPhotoPair('member-1', thumbnail, original)).toBe(false);
    expect(isOwnActivityPhotoPair('member-2', original, null)).toBe(false);
  });
});
