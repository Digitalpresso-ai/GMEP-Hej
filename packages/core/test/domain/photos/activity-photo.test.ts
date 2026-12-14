import { describe, expect, it } from 'vitest';
import { compareActivityPhotos, groupPhotosIntoAlbums } from '../../../src/domain/photos/activity-photo';
import { makeActivityPhoto } from '../../support/photos/fixtures';

const t = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));

describe('groupPhotosIntoAlbums', () => {
  it('행사명이 같은 사진을 한 앨범으로 묶고, 앨범 날짜는 가장 늦은 행사 날짜다', () => {
    const albums = groupPhotosIntoAlbums([
      makeActivityPhoto(1, { eventName: '송년회', date: '2026-12-01', createdAt: t(3) }),
      makeActivityPhoto(2, { eventName: '정기모임', date: '2026-09-01', createdAt: t(1) }),
      makeActivityPhoto(3, { eventName: '송년회', date: '2026-12-02', createdAt: t(2) }),
    ]);
    expect(albums.map((a) => [a.eventName, a.date, a.photos.map((p) => p.id)])).toEqual([
      ['송년회', '2026-12-02', ['photo-3', 'photo-1']],
      ['정기모임', '2026-09-01', ['photo-2']],
    ]);
  });

  it('행사명 앞뒤 공백은 같은 앨범으로 본다', () => {
    const albums = groupPhotosIntoAlbums([
      makeActivityPhoto(1, { eventName: ' 송년회 ' }),
      makeActivityPhoto(2, { eventName: '송년회' }),
    ]);
    expect(albums).toHaveLength(1);
    expect(albums[0]?.eventName).toBe('송년회');
  });

  it('앨범 날짜가 같으면 행사명 순, 사진은 먼저 올린 순이고 같으면 id 순', () => {
    const albums = groupPhotosIntoAlbums([
      makeActivityPhoto(1, { id: 'b', eventName: 'B행사', date: '2026-01-01' }),
      makeActivityPhoto(2, { id: 'c', eventName: 'A행사', date: '2026-01-01' }),
      makeActivityPhoto(3, { id: 'a', eventName: 'B행사', date: '2026-01-01' }),
    ]);
    expect(albums.map((a) => [a.eventName, a.photos.map((p) => p.id)])).toEqual([
      ['A행사', ['c']],
      ['B행사', ['a', 'b']],
    ]);
  });

  it('사진이 없으면 빈 목록', () => {
    expect(groupPhotosIntoAlbums([])).toEqual([]);
  });
});

describe('compareActivityPhotos', () => {
  it('늦게 올린 순, 같으면 id 순', () => {
    const photos = [
      makeActivityPhoto(1, { id: 'b', createdAt: t(1) }),
      makeActivityPhoto(2, { id: 'c', createdAt: t(2) }),
      makeActivityPhoto(3, { id: 'a', createdAt: t(1) }),
    ];
    expect([...photos].sort(compareActivityPhotos).map((p) => p.id)).toEqual(['c', 'a', 'b']);
  });
});
