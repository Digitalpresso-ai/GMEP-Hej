// 정관·회비·기수 관리 영역의 유스케이스. 파일 하나에 유스케이스 하나를 두고, 이 파일에서 다시 내보내고 아래 목록에 등록한다.
// 목록에 등록한 유스케이스는 전체 목록(../index.ts의 useCases)과 역할 표 테스트에 자동으로 포함된다.
import type { UseCaseEntry } from '../types';
import { addCohortAction, createAddCohort } from './add-cohort';
import { createDeleteCohort, deleteCohortAction } from './delete-cohort';
import { createListAdminCohorts, listAdminCohortsAction } from './list-admin-cohorts';
import { createListBylawsRevisions, listBylawsRevisionsAction } from './list-bylaws-revisions';
import { createListDuesPayments, listDuesPaymentsAction } from './list-dues-payments';
import { createRenameCohort, renameCohortAction } from './rename-cohort';
import { createReorderCohorts, reorderCohortsAction } from './reorder-cohorts';
import { createReviseBylaws, reviseBylawsAction } from './revise-bylaws';
import { createSetDuesPayment, setDuesPaymentAction } from './set-dues-payment';
import { createUpdateDuesSettings, updateDuesSettingsAction } from './update-dues-settings';
import { createViewBylaws, viewBylawsAction } from './view-bylaws';
import { createViewDues, viewDuesAction } from './view-dues';

export * from './bylaws-output';
export * from './dues-output';
export * from './cohort-usage';
export * from './view-bylaws';
export * from './list-bylaws-revisions';
export * from './revise-bylaws';
export * from './view-dues';
export * from './update-dues-settings';
export * from './list-dues-payments';
export * from './set-dues-payment';
export * from './list-admin-cohorts';
export * from './add-cohort';
export * from './rename-cohort';
export * from './reorder-cohorts';
export * from './delete-cohort';

export const bylawsDuesUseCases: readonly UseCaseEntry[] = [
  { name: 'viewBylaws', action: viewBylawsAction, create: createViewBylaws },
  { name: 'listBylawsRevisions', action: listBylawsRevisionsAction, create: createListBylawsRevisions },
  { name: 'reviseBylaws', action: reviseBylawsAction, create: createReviseBylaws },
  { name: 'viewDues', action: viewDuesAction, create: createViewDues },
  { name: 'updateDuesSettings', action: updateDuesSettingsAction, create: createUpdateDuesSettings },
  { name: 'listDuesPayments', action: listDuesPaymentsAction, create: createListDuesPayments },
  { name: 'setDuesPayment', action: setDuesPaymentAction, create: createSetDuesPayment },
  { name: 'listAdminCohorts', action: listAdminCohortsAction, create: createListAdminCohorts },
  { name: 'addCohort', action: addCohortAction, create: createAddCohort },
  { name: 'renameCohort', action: renameCohortAction, create: createRenameCohort },
  { name: 'reorderCohorts', action: reorderCohortsAction, create: createReorderCohorts },
  { name: 'deleteCohort', action: deleteCohortAction, create: createDeleteCohort },
];
