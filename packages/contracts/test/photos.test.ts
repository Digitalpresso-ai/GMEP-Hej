import { describe, expect, it } from 'vitest';
import {
  activityPhotoContentTypeSchema,
  activityPhotoSchema,
  createPhotoRequestSchema,
  photoAlbumListResponseSchema,
  photoUploadUrlRequestSchema,
  photoUploadUrlResponseSchema,
  updatePhotoRequestSchema,
  PHOTO_MESSAGES,
} from '../src/photos';

const photo = {
  id: 'photo-1',
  eventName: '2026 테스트 송년회',
  date: '2026-12-01',
  caption: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  url: 'https://storage.example.test/view/a',
  thumbnailUrl: 'https://storage.example.test/view/b',
  canManage: false,
};

const fieldMessages = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));

describe('activityPhotoContentTypeSchema', () => {
  it('jpeg·png·webp만 통과시킨다', () => {
    expect(activityPhotoContentTypeSchema.parse('image/webp')).toBe('image/webp');
    expect(activityPhotoContentTypeSchema.safeParse('image/gif').success).toBe(false);
  });
});

describe('업로드 주소 요청·응답', () => {
  it('원본과 작은 사진 형식을 모두 받는다', () => {
    expect(photoUploadUrlRequestSchema.parse({ contentType: 'image/png', thumbnailContentType: 'image/jpeg' })).toEqual({
      contentType: 'image/png',
      thumbnailContentType: 'image/jpeg',
    });
    expect(fieldMessages(photoUploadUrlRequestSchema.safeParse({ contentType: 'image/gif' }))).toEqual({
      contentType: PHOTO_MESSAGES.contentType,
      thumbnailContentType: PHOTO_MESSAGES.contentType,
    });
  });

  it('응답에는 등록 요청에 다시 보낼 path가 있다', () => {
    const upload = { path: 'activity-photos/m/f/original.jpg', url: 'https://storage.example.test/upload/x' };
    expect(photoUploadUrlResponseSchema.parse({ original: upload, thumbnail: upload, extra: 1 })).toEqual({
      original: upload,
      thumbnail: upload,
    });
  });
});

describe('사진 등록·수정 요청', () => {
  const base = { path: 'activity-photos/m/f/original.jpg', thumbnailPath: null, eventName: ' 송년회 ', date: '2026-12-01' };

  it('행사명 공백을 지우고 빈 설명은 값 없음으로 바꾼다', () => {
    expect(createPhotoRequestSchema.parse({ ...base, caption: '  ' })).toEqual({
      path: base.path,
      thumbnailPath: null,
      eventName: '송년회',
      date: '2026-12-01',
      caption: undefined,
    });
  });

  it('행사명·날짜·경로가 없거나 길면 한국어 문구로 알린다', () => {
    expect(fieldMessages(createPhotoRequestSchema.safeParse({ eventName: ' ', date: '12/01', thumbnailPath: '' }))).toEqual({
      path: PHOTO_MESSAGES.path,
      thumbnailPath: PHOTO_MESSAGES.path,
      eventName: PHOTO_MESSAGES.eventName,
      date: PHOTO_MESSAGES.date,
    });
    expect(fieldMessages(updatePhotoRequestSchema.safeParse({ eventName: '가'.repeat(61), date: '2026-12-01', caption: '나'.repeat(121) }))).toEqual({
      eventName: '60자 이하로 입력해 주세요.',
      caption: '120자 이하로 입력해 주세요.',
    });
  });
});

describe('앨범 목록 응답', () => {
  it('저장소 경로 필드는 응답에서 빠진다', () => {
    const [album] = photoAlbumListResponseSchema.parse([
      { eventName: '송년회', date: '2026-12-01', photos: [{ ...photo, path: 'activity-photos/m/f/original.jpg', thumbnailPath: 'x' }] },
    ]);
    expect(album!.photos[0]).toEqual(photo);
    expect(album!.photos[0]).not.toHaveProperty('path');
  });

  it('조회 주소가 없는 사진은 null로 받는다', () => {
    expect(activityPhotoSchema.parse({ ...photo, url: null, thumbnailUrl: null })).toMatchObject({ url: null });
  });
});
