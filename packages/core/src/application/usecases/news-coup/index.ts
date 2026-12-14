// 소식·Co-up 영역의 유스케이스. 파일 하나에 유스케이스 하나를 두고, 이 파일에서 다시 내보내고 아래 목록에 등록한다.
// 목록에 등록한 유스케이스는 전체 목록(../index.ts의 useCases)과 역할 표 테스트에 자동으로 포함된다.
import type { UseCaseEntry } from '../types';
import { createCreateNews, createNewsAction } from './create-news';
import { createDeleteNews, deleteNewsAction } from './delete-news';
import { createListNews, listNewsAction } from './list-news';
import { createUpdateNews, updateNewsAction } from './update-news';

export * from './post-people';
export * from './news-output';
export * from './list-news';
export * from './create-news';
export * from './update-news';
export * from './delete-news';

export const newsCoupUseCases: readonly UseCaseEntry[] = [
  { name: 'listNews', action: listNewsAction, create: createListNews },
  { name: 'createNews', action: createNewsAction, create: createCreateNews },
  { name: 'updateNews', action: updateNewsAction, create: createUpdateNews },
  { name: 'deleteNews', action: deleteNewsAction, create: createDeleteNews },
];
