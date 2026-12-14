// 소식·Co-up 영역의 유스케이스. 파일 하나에 유스케이스 하나를 두고, 이 파일에서 다시 내보내고 아래 목록에 등록한다.
// 목록에 등록한 유스케이스는 전체 목록(../index.ts의 useCases)과 역할 표 테스트에 자동으로 포함된다.
import type { UseCaseEntry } from '../types';
import { createCreateCoup, createCoupAction } from './create-coup';
import { createCreateNews, createNewsAction } from './create-news';
import { createDeleteCoup, deleteCoupAction } from './delete-coup';
import { createDeleteNews, deleteNewsAction } from './delete-news';
import { createListCoupAchievements, listCoupAchievementsAction } from './list-coup-achievements';
import { createListCoupInterested, listCoupInterestedAction } from './list-coup-interested';
import { createListCoupOpportunities, listCoupOpportunitiesAction } from './list-coup-opportunities';
import { createListNews, listNewsAction } from './list-news';
import { createRequestCoupPhotoUpload, requestCoupPhotoUploadAction } from './request-coup-photo-upload';
import { createSetCoupInterest, setCoupInterestAction } from './set-coup-interest';
import { createUpdateCoup, updateCoupAction } from './update-coup';
import { createUpdateNews, updateNewsAction } from './update-news';
import { createViewHomeSummary, viewHomeSummaryAction } from './view-home-summary';

export * from './post-people';
export * from './news-output';
export * from './coup-output';
export * from './list-news';
export * from './create-news';
export * from './update-news';
export * from './delete-news';
export * from './list-coup-opportunities';
export * from './list-coup-achievements';
export * from './create-coup';
export * from './update-coup';
export * from './delete-coup';
export * from './set-coup-interest';
export * from './list-coup-interested';
export * from './request-coup-photo-upload';
export * from './view-home-summary';

export const newsCoupUseCases: readonly UseCaseEntry[] = [
  { name: 'listNews', action: listNewsAction, create: createListNews },
  { name: 'createNews', action: createNewsAction, create: createCreateNews },
  { name: 'updateNews', action: updateNewsAction, create: createUpdateNews },
  { name: 'deleteNews', action: deleteNewsAction, create: createDeleteNews },
  { name: 'listCoupOpportunities', action: listCoupOpportunitiesAction, create: createListCoupOpportunities },
  { name: 'listCoupAchievements', action: listCoupAchievementsAction, create: createListCoupAchievements },
  { name: 'createCoup', action: createCoupAction, create: createCreateCoup },
  { name: 'updateCoup', action: updateCoupAction, create: createUpdateCoup },
  { name: 'deleteCoup', action: deleteCoupAction, create: createDeleteCoup },
  { name: 'setCoupInterest', action: setCoupInterestAction, create: createSetCoupInterest },
  { name: 'listCoupInterested', action: listCoupInterestedAction, create: createListCoupInterested },
  { name: 'requestCoupPhotoUpload', action: requestCoupPhotoUploadAction, create: createRequestCoupPhotoUpload },
  { name: 'viewHomeSummary', action: viewHomeSummaryAction, create: createViewHomeSummary },
];
