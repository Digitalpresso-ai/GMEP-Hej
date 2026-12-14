// 관리자의 게시물 관리와 회원 목록 내보내기. 회원 승인·관리자 지정 유스케이스는 ../index.ts에서 직접 등록한다.
// 아래 목록은 전체 목록(../index.ts의 useCases)과 역할 표 테스트에 자동으로 포함된다.
import type { UseCaseEntry } from '../types';
import { createDeletePost, deletePostAction } from './delete-post';
import { createExportMembersCsv, exportMembersCsvAction } from './export-members-csv';
import { createHidePost, hidePostAction } from './hide-post';
import { createListAdminPosts, listAdminPostsAction } from './list-admin-posts';
import { createUnhidePost, unhidePostAction } from './unhide-post';

export * from './admin-post';
export * from './list-admin-posts';
export * from './hide-post';
export * from './unhide-post';
export * from './delete-post';
export * from './members-csv';
export * from './export-members-csv';

export const adminContentUseCases: readonly UseCaseEntry[] = [
  { name: 'listAdminPosts', action: listAdminPostsAction, create: createListAdminPosts },
  { name: 'hidePost', action: hidePostAction, create: createHidePost },
  { name: 'unhidePost', action: unhidePostAction, create: createUnhidePost },
  { name: 'deletePost', action: deletePostAction, create: createDeletePost },
  { name: 'exportMembersCsv', action: exportMembersCsvAction, create: createExportMembersCsv },
];
