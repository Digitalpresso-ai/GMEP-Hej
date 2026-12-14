// 영역별 유스케이스를 둔다. 파일 하나에 유스케이스 하나.
// useCases 목록에 등록한 유스케이스는 역할 표 테스트(test/application/usecases/role-table.test.ts)에 자동으로 포함된다.
import { approveMemberAction, createApproveMember } from './admin/approve-member';
import {
  countPendingApplicationsAction,
  createCountPendingApplications,
} from './admin/count-pending-applications';
import { createGrantAdmin, grantAdminAction } from './admin/grant-admin';
import { createListApplications, listApplicationsAction } from './admin/list-applications';
import { createRejectMember, rejectMemberAction } from './admin/reject-member';
import { createRevokeAdmin, revokeAdminAction } from './admin/revoke-admin';
import { createRevokeApproval, revokeApprovalAction } from './admin/revoke-approval';
import { changePasswordAction, createChangePassword } from './auth/change-password';
import { createRequestPasswordReset, requestPasswordResetAction } from './auth/request-password-reset';
import { createResetPassword, resetPasswordAction } from './auth/reset-password';
import { createSignIn, signInAction } from './auth/sign-in';
import { createSignOut, signOutAction } from './auth/sign-out';
import { createSignUp, signUpAction } from './auth/sign-up';
import { createViewMe, viewMeAction } from './auth/view-me';
import { createListCohorts, listCohortsAction } from './cohorts/list-cohorts';
import { createListMembers, listMembersAction } from './members/list-members';
import { createRequestOwnPhotoUpload, requestOwnPhotoUploadAction } from './members/request-own-photo-upload';
import { createSetOwnPhoto, setOwnPhotoAction } from './members/set-own-photo';
import { createWithdrawMember, withdrawMemberAction } from './members/withdraw-member';
import { createUpdateOwnApplication, updateOwnApplicationAction } from './members/update-own-application';
import { createViewMemberProfile, viewMemberProfileAction } from './members/view-member-profile';
import { createViewOwnApplication, viewOwnApplicationAction } from './members/view-own-application';
import { bylawsDuesUseCases } from './bylaws-dues';
import { adminContentUseCases } from './admin';
import { newsCoupUseCases } from './news-coup';
import { photoUseCases } from './photos';
import type { UseCaseEntry } from './types';

export type * from './types';
export * from './auth/me-output';
export * from './auth/sign-up';
export * from './auth/sign-in';
export * from './auth/sign-out';
export * from './auth/request-password-reset';
export * from './auth/reset-password';
export * from './auth/change-password';
export * from './auth/view-me';
export * from './cohorts/list-cohorts';
export * from './members/member-output';
export * from './members/profile-photo-path';
export * from './members/list-members';
export * from './members/view-member-profile';
export * from './members/view-own-application';
export * from './members/update-own-application';
export * from './members/request-own-photo-upload';
export * from './members/set-own-photo';
export * from './members/withdraw-member';
export * from './admin/list-applications';
export * from './admin/count-pending-applications';
export * from './admin/approve-member';
export * from './admin/reject-member';
export * from './admin/revoke-approval';
export * from './admin/grant-admin';
export * from './admin/revoke-admin';
// 영역별 폴더. 각 폴더의 index.ts가 그 영역의 유스케이스를 다시 내보내고 목록에 등록한다.
export * from './news-coup';
export * from './photos';
export * from './bylaws-dues';
export * from './admin';

const memberUseCases = [
  { name: 'signUp', action: signUpAction, create: createSignUp },
  { name: 'signIn', action: signInAction, create: createSignIn },
  { name: 'signOut', action: signOutAction, create: createSignOut },
  { name: 'requestPasswordReset', action: requestPasswordResetAction, create: createRequestPasswordReset },
  { name: 'resetPassword', action: resetPasswordAction, create: createResetPassword },
  { name: 'changePassword', action: changePasswordAction, create: createChangePassword },
  { name: 'viewMe', action: viewMeAction, create: createViewMe },
  { name: 'listCohorts', action: listCohortsAction, create: createListCohorts },
  { name: 'listMembers', action: listMembersAction, create: createListMembers },
  { name: 'viewMemberProfile', action: viewMemberProfileAction, create: createViewMemberProfile },
  { name: 'viewOwnApplication', action: viewOwnApplicationAction, create: createViewOwnApplication },
  { name: 'updateOwnApplication', action: updateOwnApplicationAction, create: createUpdateOwnApplication },
  { name: 'requestOwnPhotoUpload', action: requestOwnPhotoUploadAction, create: createRequestOwnPhotoUpload },
  { name: 'setOwnPhoto', action: setOwnPhotoAction, create: createSetOwnPhoto },
  { name: 'withdrawMember', action: withdrawMemberAction, create: createWithdrawMember },
  { name: 'listApplications', action: listApplicationsAction, create: createListApplications },
  {
    name: 'countPendingApplications',
    action: countPendingApplicationsAction,
    create: createCountPendingApplications,
  },
  { name: 'approveMember', action: approveMemberAction, create: createApproveMember },
  { name: 'rejectMember', action: rejectMemberAction, create: createRejectMember },
  { name: 'revokeApproval', action: revokeApprovalAction, create: createRevokeApproval },
  { name: 'grantAdmin', action: grantAdminAction, create: createGrantAdmin },
  { name: 'revokeAdmin', action: revokeAdminAction, create: createRevokeAdmin },
] as const satisfies readonly UseCaseEntry[];

/** 전체 유스케이스 목록. 영역 폴더의 목록을 합친다. */
export const useCases: readonly UseCaseEntry[] = [
  ...memberUseCases,
  ...newsCoupUseCases,
  ...photoUseCases,
  ...bylawsDuesUseCases,
  ...adminContentUseCases,
];
