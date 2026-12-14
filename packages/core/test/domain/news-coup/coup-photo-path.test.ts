import { describe, expect, it } from 'vitest';
import { coupPhotoPath, isOwnCoupPhotoPath, parseCoupPhotoPath } from '../../../src/domain/news-coup/coup-photo-path';

describe('Co-up 성과 사진 경로', () => {
  it('coup-photos/{회원 ID}/{파일 ID}.{확장자}', () => {
    expect(coupPhotoPath('member-1', 'file-1', 'image/jpeg')).toBe('coup-photos/member-1/file-1.jpg');
    expect(coupPhotoPath('member-1', 'file-1', 'image/webp')).toBe('coup-photos/member-1/file-1.webp');
  });

  it('경로 조각에 쓸 수 없는 ID는 RangeError', () => {
    expect(() => coupPhotoPath('../member-1', 'file-1', 'image/png')).toThrow(RangeError);
    expect(() => coupPhotoPath('member-1', 'a/b', 'image/png')).toThrow(RangeError);
  });

  it('이 회원의 규칙 경로만 통과시킨다', () => {
    expect(parseCoupPhotoPath('coup-photos/member-1/file-1.png')).toEqual({ memberId: 'member-1', fileId: 'file-1' });
    expect(isOwnCoupPhotoPath('member-1', 'coup-photos/member-1/file-1.png')).toBe(true);
    for (const path of [
      'coup-photos/member-2/file-1.png',
      'members/member-1/profile-file-1.png',
      'activity-photos/member-1/file-1/original.jpg',
      'coup-photos/member-1/../member-2/file-1.png',
      'coup-photos/member-1/file-1.gif',
      'coup-photos/member-1/file-1.png?x=1',
    ]) {
      expect(isOwnCoupPhotoPath('member-1', path), path).toBe(false);
    }
  });
});
