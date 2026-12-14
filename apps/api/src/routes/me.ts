import {
  meResponseSchema,
  myApplicationResponseSchema,
  photoUploadRequestSchema,
  photoUploadResponseSchema,
  setPhotoRequestSchema,
  setPhotoResponseSchema,
  updateMyApplicationRequestSchema,
  withdrawRequestSchema,
  type MeResponse,
  type MyApplicationResponse,
  type PhotoUploadResponse,
  type SetPhotoResponse,
} from '@gmep-hej/contracts';
import {
  createRequestOwnPhotoUpload,
  createSetOwnPhoto,
  createUpdateOwnApplication,
  createViewMe,
  createViewOwnApplication,
  createWithdrawMember,
} from '@gmep-hej/core';
import { toMyApplicationResponse } from './member-response';
import { noContent, type RouteModule } from './registrar';

export const meRoutes: RouteModule = (r) => {
  r.route({
    method: 'GET',
    path: '/me',
    action: 'auth.viewMe',
    response: meResponseSchema,
    handler: ({ viewer, deps }): Promise<MeResponse> => createViewMe(deps).execute(viewer),
  });

  r.route({
    method: 'GET',
    path: '/me/application',
    action: 'member.viewOwnApplication',
    response: myApplicationResponseSchema,
    handler: async ({ viewer, deps }): Promise<MyApplicationResponse> =>
      toMyApplicationResponse(await createViewOwnApplication(deps).execute(viewer)),
  });

  r.route({
    method: 'PUT',
    path: '/me/application',
    action: 'member.updateOwnApplication',
    body: updateMyApplicationRequestSchema,
    response: myApplicationResponseSchema,
    handler: async ({ viewer, deps, body }): Promise<MyApplicationResponse> =>
      toMyApplicationResponse(await createUpdateOwnApplication(deps).execute(viewer, body)),
  });

  r.route({
    method: 'POST',
    path: '/me/photo/upload-url',
    action: 'member.uploadOwnPhoto',
    body: photoUploadRequestSchema,
    response: photoUploadResponseSchema,
    handler: ({ viewer, deps, body }): Promise<PhotoUploadResponse> =>
      createRequestOwnPhotoUpload(deps).execute(viewer, body),
  });

  r.route({
    method: 'PUT',
    path: '/me/photo',
    action: 'member.uploadOwnPhoto',
    body: setPhotoRequestSchema,
    response: setPhotoResponseSchema,
    handler: ({ viewer, deps, body }): Promise<SetPhotoResponse> => createSetOwnPhoto(deps).execute(viewer, body),
  });

  r.route({
    method: 'POST',
    path: '/me/withdraw',
    action: 'member.withdraw',
    body: withdrawRequestSchema,
    response: noContent,
    handler: async ({ viewer, deps, body, session }) => {
      await createWithdrawMember(deps).execute(viewer, body);
      // 인증 계정을 지우면 세션도 무효가 된다. 이 기기에 남은 쿠키를 지운다.
      session.clear();
    },
  });
};
