import { beforeEach, describe, expect, it } from 'vitest';
import { Conflict } from '../../../src/domain/errors';
import type { MemberRepository } from '../../../src/domain/member-repository';
import type { ActivityPhotoRepository } from '../../../src/domain/photos/activity-photo-repository';
import { includingHiddenPosts, visiblePostsOnly } from '../../../src/domain/post';
import { contentContractSeed, type ContentContractFactory } from '../content-contract-seed';
import { makeActivityPhoto, makeMinimalActivityPhoto } from './fixtures';

// 구현마다 같은 테스트를 실행해 동작을 일치시킨다. 인메모리 구현(core)과 Drizzle 구현(infra)에 실행한다.
// create는 비어 있는 저장소를 만들고 seed의 기수·회원을 저장한 뒤 돌려준다.

const at = (day: number, minute = 0) => new Date(Date.UTC(2026, 0, day, 0, minute));

export interface PhotoContractSubject {
  readonly photos: ActivityPhotoRepository;
  readonly members: MemberRepository;
}

export function defineActivityPhotoRepositoryContract(
  name: string,
  create: ContentContractFactory<PhotoContractSubject>,
): void {
  describe(`ActivityPhotoRepository 계약: ${name}`, () => {
    let repo: ActivityPhotoRepository;
    let members: MemberRepository;

    beforeEach(async () => {
      ({ photos: repo, members } = await create(contentContractSeed));
    });

    it('저장한 사진을 id로 찾는다. 모든 필드가 그대로 돌아온다', async () => {
      const photo = makeActivityPhoto(1, { createdAt: at(2, 7), date: '2026-11-30' });
      await repo.save(photo);
      expect(await repo.findById('photo-1', visiblePostsOnly)).toEqual(photo);
    });

    it('작은 사진과 설명이 없으면 thumbnailPath는 null, caption은 속성이 없다', async () => {
      await repo.save(makeMinimalActivityPhoto(1));
      const found = await repo.findById('photo-1', visiblePostsOnly);
      expect(found).toEqual(makeMinimalActivityPhoto(1));
      expect(found && 'caption' in found).toBe(false);
    });

    it('같은 id로 저장하면 덮어쓰고, 지운 설명과 작은 사진은 없어진다', async () => {
      await repo.save(makeActivityPhoto(1));
      await repo.save(makeMinimalActivityPhoto(1, { eventName: '바뀐 행사' }));
      expect(await repo.findById('photo-1', visiblePostsOnly)).toEqual(makeMinimalActivityPhoto(1, { eventName: '바뀐 행사' }));
    });

    it('다른 사진이 쓰는 원본 경로로 저장하면 Conflict이고 기존 사진은 그대로다', async () => {
      await repo.save(makeActivityPhoto(1));
      await expect(repo.save(makeActivityPhoto(2, { path: makeActivityPhoto(1).path }))).rejects.toBeInstanceOf(Conflict);
      expect(await repo.findById('photo-2', includingHiddenPosts)).toBeNull();
      expect(await repo.findById('photo-1', includingHiddenPosts)).toEqual(makeActivityPhoto(1));
    });

    it('돌려받은 객체를 고쳐도 저장된 값은 바뀌지 않는다', async () => {
      await repo.save(makeActivityPhoto(1));
      const found = await repo.findById('photo-1', visiblePostsOnly);
      found!.eventName = '바뀐 행사';
      expect(await repo.findById('photo-1', visiblePostsOnly)).toEqual(makeActivityPhoto(1));
    });

    it('목록은 늦게 올린 순(같으면 id 순)이고 limit만큼 자른다', async () => {
      await repo.save(makeActivityPhoto(1, { id: 'photo-b', createdAt: at(1) }));
      await repo.save(makeActivityPhoto(2, { id: 'photo-c', createdAt: at(3) }));
      await repo.save(makeActivityPhoto(3, { id: 'photo-a', createdAt: at(1) }));
      expect((await repo.list(visiblePostsOnly)).map((p) => p.id)).toEqual(['photo-c', 'photo-a', 'photo-b']);
      expect((await repo.list({ includeHidden: false, limit: 2 })).map((p) => p.id)).toEqual(['photo-c', 'photo-a']);
    });

    it('숨김 사진은 includeHidden이 false면 목록과 찾기에서 빠진다', async () => {
      await repo.save(makeActivityPhoto(1));
      await repo.save(makeActivityPhoto(2, { hiddenAt: at(4) }));
      expect((await repo.list(visiblePostsOnly)).map((p) => p.id)).toEqual(['photo-1']);
      expect(await repo.list(includingHiddenPosts)).toHaveLength(2);
      expect(await repo.findById('photo-2', visiblePostsOnly)).toBeNull();
      expect((await repo.findById('photo-2', includingHiddenPosts))?.hiddenAt).toEqual(at(4));
    });

    it('삭제한 사진은 찾을 수 없고 그 경로를 다시 쓸 수 있다. 없는 사진 삭제도 성공한다', async () => {
      await repo.save(makeActivityPhoto(1));
      await repo.delete('photo-1');
      expect(await repo.findById('photo-1', includingHiddenPosts)).toBeNull();
      await expect(repo.delete('photo-1')).resolves.toBeUndefined();
      await repo.save(makeActivityPhoto(2, { path: makeActivityPhoto(1).path }));
      expect(await repo.list(includingHiddenPosts)).toHaveLength(1);
    });

    it('올린 회원을 삭제하면 사진은 남고 authorId만 null이 된다', async () => {
      await repo.save(makeActivityPhoto(1, { authorId: 'member-1' }));
      await repo.save(makeActivityPhoto(2, { authorId: 'member-2' }));
      await members.delete('member-1');
      expect(await repo.findById('photo-1', visiblePostsOnly)).toEqual(makeActivityPhoto(1, { authorId: null }));
      expect((await repo.findById('photo-2', visiblePostsOnly))?.authorId).toBe('member-2');
    });
  });
}
