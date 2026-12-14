import {
  adminFlagChangeResponseSchema,
  adminPostListResponseSchema,
  adminPostParamsSchema,
  adminPostVisibilityResponseSchema,
  applicationListResponseSchema,
  approveMemberResponseSchema,
  memberStatusChangeResponseSchema,
  pendingCountResponseSchema,
  type AdminFlagChangeResponse,
  type AdminPostListResponse,
  type AdminPostVisibilityResponse,
  type ApplicationListResponse,
  type ApproveMemberResponse,
  type MemberStatusChangeResponse,
  type PendingCountResponse,
} from '@gmep-hej/contracts';
import {
  createApproveMember,
  createCountPendingApplications,
  createDeletePost,
  createExportMembersCsv,
  createGrantAdmin,
  createHidePost,
  createListAdminPosts,
  createListApplications,
  createRejectMember,
  createRevokeAdmin,
  createRevokeApproval,
  createUnhidePost,
  type AdminPostVisibilityOutput,
} from '@gmep-hej/core';
import { isoOrNull, withNulls } from './nullable';
import { memberIdParamsSchema } from './params';
import { noContent, textBody, type RouteModule } from './registrar';

// 승인·반려·승인 취소·관리자 지정·해제는 대상 ID를 경로 변수로 받고 요청 본문이 없다.
// 게시물 숨김·해제·삭제는 게시물 종류와 ID를 경로 변수로 받는다.

function toVisibilityResponse(result: AdminPostVisibilityOutput): AdminPostVisibilityResponse {
  return { kind: result.kind, postId: result.postId, hiddenAt: isoOrNull(result.hiddenAt) };
}

/** 엑셀에서 열 파일 이름. 날짜는 서비스 시각대의 내려받은 날이다. */
export function membersCsvFileName(exportedOn: string): string {
  return `gmep-hej-members-${exportedOn}.csv`;
}

export const adminRoutes: RouteModule = (r) => {
  r.route({
    method: 'GET',
    path: '/admin/applications',
    action: 'admin.listApplications',
    response: applicationListResponseSchema,
    handler: async ({ viewer, deps }): Promise<ApplicationListResponse> =>
      (await createListApplications(deps).execute(viewer)).map((item) => ({
        id: item.id,
        name: item.name,
        cohortId: item.cohortId,
        cohortLabel: item.cohortLabel,
        ...withNulls(item, ['company', 'title']),
        email: item.email,
        status: item.status,
        isAdmin: item.isAdmin,
        createdAt: item.createdAt.toISOString(),
        approvedAt: isoOrNull(item.approvedAt),
      })),
  });

  r.route({
    method: 'GET',
    path: '/admin/applications/pending-count',
    action: 'admin.listApplications',
    response: pendingCountResponseSchema,
    handler: ({ viewer, deps }): Promise<PendingCountResponse> => createCountPendingApplications(deps).execute(viewer),
  });

  r.route({
    method: 'POST',
    path: '/admin/members/:memberId/approve',
    action: 'admin.approveMember',
    params: memberIdParamsSchema,
    response: approveMemberResponseSchema,
    handler: async ({ viewer, deps, params }): Promise<ApproveMemberResponse> => {
      const result = await createApproveMember(deps).execute(viewer, params);
      return { ...result, approvedAt: result.approvedAt.toISOString() };
    },
  });

  r.route({
    method: 'POST',
    path: '/admin/members/:memberId/reject',
    action: 'admin.rejectMember',
    params: memberIdParamsSchema,
    response: memberStatusChangeResponseSchema,
    handler: ({ viewer, deps, params }): Promise<MemberStatusChangeResponse> =>
      createRejectMember(deps).execute(viewer, params),
  });

  r.route({
    method: 'POST',
    path: '/admin/members/:memberId/revoke-approval',
    action: 'admin.revokeApproval',
    params: memberIdParamsSchema,
    response: memberStatusChangeResponseSchema,
    handler: ({ viewer, deps, params }): Promise<MemberStatusChangeResponse> =>
      createRevokeApproval(deps).execute(viewer, params),
  });

  r.route({
    method: 'POST',
    path: '/admin/members/:memberId/grant-admin',
    action: 'admin.grantAdmin',
    params: memberIdParamsSchema,
    response: adminFlagChangeResponseSchema,
    handler: ({ viewer, deps, params }): Promise<AdminFlagChangeResponse> =>
      createGrantAdmin(deps).execute(viewer, params),
  });

  r.route({
    method: 'POST',
    path: '/admin/members/:memberId/revoke-admin',
    action: 'admin.revokeAdmin',
    params: memberIdParamsSchema,
    response: adminFlagChangeResponseSchema,
    handler: ({ viewer, deps, params }): Promise<AdminFlagChangeResponse> =>
      createRevokeAdmin(deps).execute(viewer, params),
  });

  r.route({
    method: 'GET',
    path: '/admin/posts',
    action: 'admin.hidePost',
    response: adminPostListResponseSchema,
    handler: async ({ viewer, deps }): Promise<AdminPostListResponse> =>
      (await createListAdminPosts(deps).execute(viewer)).map((item) => ({
        kind: item.kind,
        id: item.id,
        typeLabel: item.typeLabel,
        title: item.title,
        authorName: item.authorName,
        createdAt: item.createdAt.toISOString(),
        hiddenAt: isoOrNull(item.hiddenAt),
      })),
  });

  r.route({
    method: 'POST',
    path: '/admin/posts/:kind/:postId/hide',
    action: 'admin.hidePost',
    params: adminPostParamsSchema,
    response: adminPostVisibilityResponseSchema,
    handler: async ({ viewer, deps, params }): Promise<AdminPostVisibilityResponse> =>
      toVisibilityResponse(await createHidePost(deps).execute(viewer, params)),
  });

  r.route({
    method: 'POST',
    path: '/admin/posts/:kind/:postId/unhide',
    action: 'admin.unhidePost',
    params: adminPostParamsSchema,
    response: adminPostVisibilityResponseSchema,
    handler: async ({ viewer, deps, params }): Promise<AdminPostVisibilityResponse> =>
      toVisibilityResponse(await createUnhidePost(deps).execute(viewer, params)),
  });

  r.route({
    method: 'DELETE',
    path: '/admin/posts/:kind/:postId',
    action: 'admin.deletePost',
    params: adminPostParamsSchema,
    response: noContent,
    handler: ({ viewer, deps, params }) => createDeletePost(deps).execute(viewer, params),
  });

  // 연락처가 들어 있는 파일이라 본문을 로그에 남기지 않고 캐시하지 않는다.
  r.route({
    method: 'GET',
    path: '/admin/members.csv',
    action: 'admin.exportMembersCsv',
    response: textBody('text/csv; charset=utf-8'),
    handler: async ({ viewer, deps, hono }): Promise<string> => {
      const { csv, exportedOn } = await createExportMembersCsv(deps).execute(viewer);
      hono.header('Content-Disposition', `attachment; filename="${membersCsvFileName(exportedOn)}"`);
      hono.header('Cache-Control', 'no-store');
      return csv;
    },
  });
};
