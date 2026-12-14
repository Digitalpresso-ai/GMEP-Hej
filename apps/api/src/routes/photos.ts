import {
  activityPhotoSchema,
  createPhotoRequestSchema,
  MESSAGES,
  photoAlbumListResponseSchema,
  photoUploadUrlRequestSchema,
  photoUploadUrlResponseSchema,
  updatePhotoRequestSchema,
  type ActivityPhotoResponse,
  type PhotoAlbumListResponse,
  type PhotoUploadUrlResponse,
} from '@gmep-hej/contracts';
import {
  createCreatePhoto,
  createDeletePhoto,
  createListPhotoAlbums,
  createRequestPhotoUpload,
  createUpdatePhoto,
  type ActivityPhotoOutput,
} from '@gmep-hej/core';
import { orNull } from './nullable';
import { noContent, type ParseSchema, type RouteModule } from './registrar';

// 활동사진 영역의 라우트. app.ts의 routeModules에 등록돼 있어 여기에 추가한 라우트는 역할 표 테스트에 자동으로 포함된다.
// 올리기 순서(사진 한 장마다): POST /photos/upload-url → 받은 두 주소로 브라우저가 파일을 올림 → POST /photos

interface PhotoIdParams {
  readonly photoId: string;
}

/** ':photoId' 경로 변수. 빈 값만 거부하고, 없는 사진은 유스케이스가 404로 알린다. */
const photoIdParamsSchema: ParseSchema<PhotoIdParams> = {
  safeParse(input) {
    const value = typeof input === 'object' && input !== null ? (input as Record<string, unknown>).photoId : undefined;
    if (typeof value === 'string' && value !== '') return { success: true, data: { photoId: value } };
    return { success: false, error: { issues: [{ path: ['photoId'], message: MESSAGES.required }] } };
  },
};

function toPhotoResponse(photo: ActivityPhotoOutput): ActivityPhotoResponse {
  return {
    id: photo.id,
    eventName: photo.eventName,
    date: photo.date,
    caption: orNull(photo.caption),
    createdAt: photo.createdAt.toISOString(),
    url: photo.url,
    thumbnailUrl: photo.thumbnailUrl,
    canManage: photo.canManage,
  };
}

export const photoRoutes: RouteModule = (r) => {
  r.route({
    method: 'GET',
    path: '/photos',
    action: 'photo.list',
    response: photoAlbumListResponseSchema,
    handler: async ({ viewer, deps }): Promise<PhotoAlbumListResponse> =>
      (await createListPhotoAlbums(deps).execute(viewer)).map((album) => ({
        eventName: album.eventName,
        date: album.date,
        photos: album.photos.map(toPhotoResponse),
      })),
  });

  r.route({
    method: 'POST',
    path: '/photos/upload-url',
    action: 'photo.create',
    body: photoUploadUrlRequestSchema,
    response: photoUploadUrlResponseSchema,
    handler: ({ viewer, deps, body }): Promise<PhotoUploadUrlResponse> =>
      createRequestPhotoUpload(deps).execute(viewer, body),
  });

  r.route({
    method: 'POST',
    path: '/photos',
    action: 'photo.create',
    body: createPhotoRequestSchema,
    response: activityPhotoSchema,
    status: 201,
    handler: async ({ viewer, deps, body }): Promise<ActivityPhotoResponse> =>
      toPhotoResponse(await createCreatePhoto(deps).execute(viewer, body)),
  });

  r.route({
    method: 'PATCH',
    path: '/photos/:photoId',
    action: 'photo.update',
    params: photoIdParamsSchema,
    body: updatePhotoRequestSchema,
    response: activityPhotoSchema,
    handler: async ({ viewer, deps, params, body }): Promise<ActivityPhotoResponse> =>
      toPhotoResponse(await createUpdatePhoto(deps).execute(viewer, { ...body, photoId: params.photoId })),
  });

  r.route({
    method: 'DELETE',
    path: '/photos/:photoId',
    action: 'photo.delete',
    params: photoIdParamsSchema,
    response: noContent,
    handler: ({ viewer, deps, params }) => createDeletePhoto(deps).execute(viewer, params),
  });
};
