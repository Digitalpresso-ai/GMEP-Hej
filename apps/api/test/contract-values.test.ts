import {
  COUP_CATEGORIES,
  COUP_KINDS,
  COUP_RECRUIT_STATUSES,
  NEWS_KINDS,
  PHOTO_CONTENT_TYPES,
} from '@gmep-hej/contracts';
import { coupCategories, coupKinds, coupRecruitStatuses, newsKinds, postImageContentTypes } from '@gmep-hej/core';
import { describe, expect, it } from 'vitest';

// contracts는 core를 import하지 않으므로 같은 값 목록을 따로 적는다. 두 목록이 어긋나지 않는지 여기서 확인한다.
describe('contracts와 core의 값 목록', () => {
  it('소식 종류, Co-up 구분·카테고리·모집 상태가 같은 순서로 같다', () => {
    expect([...NEWS_KINDS]).toEqual(newsKinds);
    expect([...COUP_KINDS]).toEqual(coupKinds);
    expect([...COUP_CATEGORIES]).toEqual(coupCategories);
    expect([...COUP_RECRUIT_STATUSES]).toEqual(coupRecruitStatuses);
  });

  it('사진 형식이 같다', () => {
    expect([...PHOTO_CONTENT_TYPES].sort()).toEqual(Object.keys(postImageContentTypes).sort());
  });
});
