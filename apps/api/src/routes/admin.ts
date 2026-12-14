import {
  adminFlagChangeResponseSchema,
  applicationListResponseSchema,
  approveMemberResponseSchema,
  memberStatusChangeResponseSchema,
  pendingCountResponseSchema,
  type AdminFlagChangeResponse,
  type ApplicationListResponse,
  type ApproveMemberResponse,
  type MemberStatusChangeResponse,
  type PendingCountResponse,
} from '@gmep-hej/contracts';
import {
  createApproveMember,
  createCountPendingApplications,
  createGrantAdmin,
  createListApplications,
  createRejectMember,
  createRevokeAdmin,
  createRevokeApproval,
} from '@gmep-hej/core';
import { isoOrNull, withNulls } from './nullable';
import { memberIdParamsSchema } from './params';
import type { RouteModule } from './registrar';

// 승인·반려·승인 취소·관리자 지정·해제는 대상 ID를 경로 변수로 받고 요청 본문이 없다.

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
};
