import {
  coupAchievementListResponseSchema,
  coupInputSchema,
  coupInterestedListResponseSchema,
  coupInterestResponseSchema,
  coupOpportunityListResponseSchema,
  coupPhotoUploadRequestSchema,
  coupPostSchema,
  homeSummaryResponseSchema,
  MESSAGES,
  newsInputSchema,
  newsItemSchema,
  newsListResponseSchema,
  photoUploadResponseSchema,
  type CoupAchievement,
  type CoupInputParsed,
  type CoupOpportunity,
  type CoupPerson,
  type CoupPost,
  type HomeSummaryResponse,
  type NewsInputParsed,
  type NewsItem,
  type PostAuthor,
} from '@gmep-hej/contracts';
import {
  createCreateCoup,
  createCreateNews,
  createDeleteCoup,
  createDeleteNews,
  createListCoupAchievements,
  createListCoupInterested,
  createListCoupOpportunities,
  createListNews,
  createRequestCoupPhotoUpload,
  createSetCoupInterest,
  createUpdateCoup,
  createUpdateNews,
  createViewHomeSummary,
  type CoupAchievementOutput,
  type CoupContent,
  type CoupOpportunityOutput,
  type CoupPostOutput,
  type HomeNewsOutput,
  type NewsContentFields,
  type NewsItemOutput,
  type PostAuthorOutput,
  type PostPersonOutput,
} from '@gmep-hej/core';
import { toMemberCardResponse } from './member-response';
import { orNull, withNulls } from './nullable';
import { noContent, type ParseSchema, type RouteModule } from './registrar';

// 소식·Co-up·홈 요약 라우트. 권한과 소유 조건은 유스케이스가 판정하고, 여기서는 입력 검증과 응답 변환만 한다.

/** ':newsId', ':coupId' 경로 변수. 빈 값만 거부하고 없는 대상은 유스케이스가 404로 알린다. */
function idParams<const K extends string>(key: K): ParseSchema<Record<K, string>> {
  return {
    safeParse(input) {
      const value = typeof input === 'object' && input !== null ? (input as Record<string, unknown>)[key] : undefined;
      if (typeof value === 'string' && value !== '') return { success: true, data: { [key]: value } as Record<K, string> };
      return { success: false, error: { issues: [{ path: [key], message: MESSAGES.required }] } };
    },
  };
}

const newsIdParams = idParams('newsId');
const coupIdParams = idParams('coupId');

// contracts의 parse 결과(값 없음은 undefined 또는 생략)를 core 입력(값 없음은 속성 없음)으로 옮긴다.
function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

const toNewsContent = (body: NewsInputParsed): NewsContentFields => withoutUndefined(body);
const toCoupContent = (body: CoupInputParsed): CoupContent => withoutUndefined(body) as CoupContent;

const newsOptionalFields = ['amount', 'relatedMembers', 'url', 'summary'] as const;

function toAuthor(author: PostAuthorOutput | null): PostAuthor | null {
  return author === null ? null : { id: author.id, name: author.name, company: orNull(author.company) };
}

function toPerson(person: PostPersonOutput): CoupPerson {
  return { ...toAuthor(person)!, photoUrl: person.photoUrl };
}

function toHomeNewsResponse(item: HomeNewsOutput): HomeSummaryResponse['recentNews'][number] {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    source: item.source,
    date: item.date,
    ...withNulls(item, newsOptionalFields),
  };
}

function toNewsResponse(item: NewsItemOutput): NewsItem {
  return {
    ...toHomeNewsResponse(item),
    author: toAuthor(item.author),
    createdAt: item.createdAt.toISOString(),
    canEdit: item.canEdit,
  };
}

function toOpportunityResponse(item: CoupOpportunityOutput): CoupOpportunity {
  return {
    id: item.id,
    kind: 'opportunity',
    title: item.title,
    category: item.category,
    recruitStatus: item.recruitStatus,
    partnerWanted: item.partnerWanted,
    ...withNulls(item, ['program', 'deadline', 'ourRole', 'budget', 'description', 'url']),
    author: item.author === null ? null : toPerson(item.author),
    createdAt: item.createdAt.toISOString(),
    interestCount: item.interestCount,
    interestedByMe: item.interestedByMe,
    daysUntilDeadline: item.daysUntilDeadline,
    canEdit: item.canEdit,
    isMine: item.isMine,
  };
}

function toAchievementResponse(item: CoupAchievementOutput): CoupAchievement {
  return {
    id: item.id,
    kind: 'achievement',
    title: item.title,
    result: item.result,
    date: item.date,
    ...withNulls(item, ['description', 'url', 'externalPartners']),
    partners: item.partners.map(toPerson),
    photoUrl: item.photoUrl,
    author: item.author === null ? null : toPerson(item.author),
    createdAt: item.createdAt.toISOString(),
    canEdit: item.canEdit,
  };
}

function toCoupResponse(item: CoupPostOutput): CoupPost {
  return item.kind === 'opportunity' ? toOpportunityResponse(item) : toAchievementResponse(item);
}

export const newsCoupRoutes: RouteModule = (r) => {
  // 소식 전체를 한 번에 돌려준다. 종류 필터와 검색은 web이 받은 목록에서 거른다.
  r.route({
    method: 'GET',
    path: '/news',
    action: 'news.list',
    response: newsListResponseSchema,
    handler: async ({ viewer, deps }) => (await createListNews(deps).execute(viewer)).map(toNewsResponse),
  });

  r.route({
    method: 'POST',
    path: '/news',
    action: 'news.create',
    body: newsInputSchema,
    response: newsItemSchema,
    status: 201,
    handler: async ({ viewer, deps, body }) => toNewsResponse(await createCreateNews(deps).execute(viewer, toNewsContent(body))),
  });

  r.route({
    method: 'PUT',
    path: '/news/:newsId',
    action: 'news.update',
    params: newsIdParams,
    body: newsInputSchema,
    response: newsItemSchema,
    handler: async ({ viewer, deps, params, body }) =>
      toNewsResponse(await createUpdateNews(deps).execute(viewer, { ...toNewsContent(body), newsId: params.newsId })),
  });

  r.route({
    method: 'DELETE',
    path: '/news/:newsId',
    action: 'news.delete',
    params: newsIdParams,
    response: noContent,
    handler: async ({ viewer, deps, params }) => {
      await createDeleteNews(deps).execute(viewer, params);
    },
  });

  // 기회와 성과는 화면의 전환 버튼마다 따로 불러온다. 카테고리 필터는 web이 거른다.
  r.route({
    method: 'GET',
    path: '/coups/opportunities',
    action: 'coup.list',
    response: coupOpportunityListResponseSchema,
    handler: async ({ viewer, deps }) => (await createListCoupOpportunities(deps).execute(viewer)).map(toOpportunityResponse),
  });

  r.route({
    method: 'GET',
    path: '/coups/achievements',
    action: 'coup.list',
    response: coupAchievementListResponseSchema,
    handler: async ({ viewer, deps }) => (await createListCoupAchievements(deps).execute(viewer)).map(toAchievementResponse),
  });

  r.route({
    method: 'POST',
    path: '/coups',
    action: 'coup.create',
    body: coupInputSchema,
    response: coupPostSchema,
    status: 201,
    handler: async ({ viewer, deps, body }) => toCoupResponse(await createCreateCoup(deps).execute(viewer, toCoupContent(body))),
  });

  // 성과 사진: 업로드 주소를 받아 브라우저가 저장소에 직접 올린 뒤, 받은 path를 등록·수정 요청의 photoPath로 보낸다.
  r.route({
    method: 'POST',
    path: '/coups/photo/upload-url',
    action: 'coup.create',
    body: coupPhotoUploadRequestSchema,
    response: photoUploadResponseSchema,
    handler: ({ viewer, deps, body }) => createRequestCoupPhotoUpload(deps).execute(viewer, body),
  });

  r.route({
    method: 'PUT',
    path: '/coups/:coupId',
    action: 'coup.update',
    params: coupIdParams,
    body: coupInputSchema,
    response: coupPostSchema,
    handler: async ({ viewer, deps, params, body }) =>
      toCoupResponse(await createUpdateCoup(deps).execute(viewer, { ...toCoupContent(body), coupId: params.coupId })),
  });

  r.route({
    method: 'DELETE',
    path: '/coups/:coupId',
    action: 'coup.delete',
    params: coupIdParams,
    response: noContent,
    handler: async ({ viewer, deps, params }) => {
      await createDeleteCoup(deps).execute(viewer, params);
    },
  });

  // 관심 표시는 상태를 정하는 요청이다. 같은 요청을 다시 보내도 결과가 같다.
  r.route({
    method: 'PUT',
    path: '/coups/:coupId/interest',
    action: 'coup.toggleInterest',
    params: coupIdParams,
    response: coupInterestResponseSchema,
    handler: ({ viewer, deps, params }) =>
      createSetCoupInterest(deps).execute(viewer, { coupId: params.coupId, interested: true }),
  });

  r.route({
    method: 'DELETE',
    path: '/coups/:coupId/interest',
    action: 'coup.toggleInterest',
    params: coupIdParams,
    response: coupInterestResponseSchema,
    handler: ({ viewer, deps, params }) =>
      createSetCoupInterest(deps).execute(viewer, { coupId: params.coupId, interested: false }),
  });

  r.route({
    method: 'GET',
    path: '/coups/:coupId/interests',
    action: 'coup.listInterested',
    params: coupIdParams,
    response: coupInterestedListResponseSchema,
    handler: async ({ viewer, deps, params }) =>
      (await createListCoupInterested(deps).execute(viewer, params)).map((item) => ({
        memberId: item.memberId,
        name: item.name,
        ...withNulls(item, ['company', 'title']),
        interestedAt: item.interestedAt.toISOString(),
      })),
  });

  r.route({
    method: 'GET',
    path: '/home',
    action: 'home.viewSummary',
    response: homeSummaryResponseSchema,
    handler: async ({ viewer, deps }): Promise<HomeSummaryResponse> => {
      const summary = await createViewHomeSummary(deps).execute(viewer);
      return {
        counts: summary.counts,
        recentNews: summary.recentNews.map(toHomeNewsResponse),
        openOpportunities: summary.openOpportunities.map((item) => ({
          id: item.id,
          title: item.title,
          category: item.category,
          recruitStatus: item.recruitStatus,
          partnerWanted: item.partnerWanted,
          ...withNulls(item, ['program', 'budget', 'deadline']),
          daysUntilDeadline: item.daysUntilDeadline,
        })),
        recentMembers: summary.recentMembers.map(toMemberCardResponse),
        recentPhotos: summary.recentPhotos,
      };
    },
  });
};
