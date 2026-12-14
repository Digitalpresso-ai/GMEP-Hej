import {
  adminCohortListResponseSchema,
  adminCohortSchema,
  bylawsResponseSchema,
  bylawsRevisionListResponseSchema,
  cohortIdParamsSchema,
  cohortLabelRequestSchema,
  duesPaymentListQuerySchema,
  duesPaymentListResponseSchema,
  duesPaymentParamsSchema,
  duesViewResponseSchema,
  reorderCohortsRequestSchema,
  reviseBylawsRequestSchema,
  setDuesPaymentRequestSchema,
  setDuesPaymentResponseSchema,
  updateDuesSettingsRequestSchema,
  updateDuesSettingsResponseSchema,
  type AdminCohort,
  type AdminCohortListResponse,
  type BylawsResponse,
  type BylawsRevisionListResponse,
  type DuesPaymentListResponse,
  type DuesSettings,
  type DuesViewResponse,
  type SetDuesPaymentResponse,
  type UpdateDuesSettingsResponse,
} from '@gmep-hej/contracts';
import {
  createAddCohort,
  createDeleteCohort,
  createListAdminCohorts,
  createListBylawsRevisions,
  createListDuesPayments,
  createRenameCohort,
  createReorderCohorts,
  createReviseBylaws,
  createSetDuesPayment,
  createUpdateDuesSettings,
  createViewBylaws,
  createViewDues,
  type AdminCohortOutput,
  type BylawsOutput,
  type DuesSettingsOutput,
} from '@gmep-hej/core';
import { isoOrNull, orNull, withNulls } from './nullable';
import { noContent, type RouteModule } from './registrar';

// 정관·회비·기수 관리 영역의 라우트. app.ts의 routeModules에 등록돼 있어 여기에 추가한 라우트는 역할 표 테스트에 자동으로 포함된다.
// 기수 관리는 /admin/cohorts 아래에 둔다. GET /cohorts는 가입 화면용 공개 목록이다(cohorts.ts).

function toBylawsResponse(output: BylawsOutput): BylawsResponse {
  return {
    version: output.version,
    text: output.text,
    revisionNote: orNull(output.revisionNote),
    revisedAt: output.revisedAt.toISOString(),
    articleCount: output.articleCount,
    blocks: output.blocks,
  };
}

function toDuesSettings(settings: DuesSettingsOutput): DuesSettings {
  return {
    monthlyAmountWon: settings.monthlyAmountWon,
    ...withNulls(settings, ['dueDescription', 'bankName', 'accountHolder', 'accountNumber', 'depositorNameRule', 'notice']),
    updatedAt: isoOrNull(settings.updatedAt),
  };
}

function toAdminCohort(cohort: AdminCohortOutput): AdminCohort {
  return {
    id: cohort.id,
    label: cohort.label,
    sortOrder: cohort.sortOrder,
    memberCount: cohort.memberCount,
    approvedCount: cohort.approvedCount,
  };
}

export const bylawsDuesRoutes: RouteModule = (r) => {
  r.route({
    method: 'GET',
    path: '/bylaws',
    action: 'bylaws.view',
    response: bylawsResponseSchema,
    handler: async ({ viewer, deps }): Promise<BylawsResponse> =>
      toBylawsResponse(await createViewBylaws(deps).execute(viewer)),
  });

  r.route({
    method: 'GET',
    path: '/bylaws/revisions',
    action: 'bylaws.listRevisions',
    response: bylawsRevisionListResponseSchema,
    handler: async ({ viewer, deps }): Promise<BylawsRevisionListResponse> =>
      (await createListBylawsRevisions(deps).execute(viewer)).map((revision) => ({
        version: revision.version,
        revisionNote: orNull(revision.revisionNote),
        revisedAt: revision.revisedAt.toISOString(),
      })),
  });

  r.route({
    method: 'POST',
    path: '/bylaws/revisions',
    action: 'bylaws.revise',
    body: reviseBylawsRequestSchema,
    response: bylawsResponseSchema,
    status: 201,
    handler: async ({ viewer, deps, body }): Promise<BylawsResponse> =>
      toBylawsResponse(await createReviseBylaws(deps).execute(viewer, body)),
  });

  r.route({
    method: 'GET',
    path: '/dues',
    action: 'dues.view',
    response: duesViewResponseSchema,
    handler: async ({ viewer, deps }): Promise<DuesViewResponse> => {
      const result = await createViewDues(deps).execute(viewer);
      return {
        month: result.month,
        settings: toDuesSettings(result.settings),
        hasAccount: result.hasAccount,
        mine: { paid: result.mine.paid, paidAt: isoOrNull(result.mine.paidAt) },
        rate: result.rate,
      };
    },
  });

  r.route({
    method: 'PUT',
    path: '/admin/dues/settings',
    action: 'admin.updateDuesSettings',
    body: updateDuesSettingsRequestSchema,
    response: updateDuesSettingsResponseSchema,
    handler: async ({ viewer, deps, body }): Promise<UpdateDuesSettingsResponse> => {
      const result = await createUpdateDuesSettings(deps).execute(viewer, body);
      return { settings: toDuesSettings(result.settings), hasAccount: result.hasAccount };
    },
  });

  r.route({
    method: 'GET',
    path: '/admin/dues/payments',
    action: 'admin.listDuesPayments',
    query: duesPaymentListQuerySchema,
    response: duesPaymentListResponseSchema,
    handler: async ({ viewer, deps, query }): Promise<DuesPaymentListResponse> => {
      const result = await createListDuesPayments(deps).execute(
        viewer,
        query.month === undefined ? {} : { month: query.month },
      );
      return {
        month: result.month,
        rate: result.rate,
        members: result.members.map((row) => ({
          memberId: row.memberId,
          name: row.name,
          company: orNull(row.company),
          cohortLabel: row.cohortLabel,
          paid: row.paid,
          paidAt: isoOrNull(row.paidAt),
        })),
      };
    },
  });

  r.route({
    method: 'PUT',
    path: '/admin/dues/payments/:month/:memberId',
    action: 'admin.markDuesPaid',
    params: duesPaymentParamsSchema,
    body: setDuesPaymentRequestSchema,
    response: setDuesPaymentResponseSchema,
    handler: async ({ viewer, deps, params, body }): Promise<SetDuesPaymentResponse> => {
      const result = await createSetDuesPayment(deps).execute(viewer, { ...params, paid: body.paid });
      return { ...result, paidAt: isoOrNull(result.paidAt) };
    },
  });

  r.route({
    method: 'GET',
    path: '/admin/cohorts',
    action: 'admin.listCohorts',
    response: adminCohortListResponseSchema,
    handler: async ({ viewer, deps }): Promise<AdminCohortListResponse> =>
      (await createListAdminCohorts(deps).execute(viewer)).map(toAdminCohort),
  });

  r.route({
    method: 'POST',
    path: '/admin/cohorts',
    action: 'admin.updateCohorts',
    body: cohortLabelRequestSchema,
    response: adminCohortSchema,
    status: 201,
    handler: async ({ viewer, deps, body }): Promise<AdminCohort> =>
      toAdminCohort(await createAddCohort(deps).execute(viewer, body)),
  });

  // '/admin/cohorts/:cohortId'의 PATCH·DELETE와 메서드가 달라 'order'를 기수 ID로 읽지 않는다.
  r.route({
    method: 'PUT',
    path: '/admin/cohorts/order',
    action: 'admin.updateCohorts',
    body: reorderCohortsRequestSchema,
    response: adminCohortListResponseSchema,
    handler: async ({ viewer, deps, body }): Promise<AdminCohortListResponse> =>
      (await createReorderCohorts(deps).execute(viewer, body)).map(toAdminCohort),
  });

  r.route({
    method: 'PATCH',
    path: '/admin/cohorts/:cohortId',
    action: 'admin.updateCohorts',
    params: cohortIdParamsSchema,
    body: cohortLabelRequestSchema,
    response: adminCohortSchema,
    handler: async ({ viewer, deps, params, body }): Promise<AdminCohort> =>
      toAdminCohort(await createRenameCohort(deps).execute(viewer, { cohortId: params.cohortId, label: body.label })),
  });

  r.route({
    method: 'DELETE',
    path: '/admin/cohorts/:cohortId',
    action: 'admin.updateCohorts',
    params: cohortIdParamsSchema,
    response: noContent,
    handler: async ({ viewer, deps, params }): Promise<void> => {
      await createDeleteCohort(deps).execute(viewer, params);
    },
  });
};
