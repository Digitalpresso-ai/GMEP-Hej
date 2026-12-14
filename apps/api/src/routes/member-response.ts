import type { MemberCard, MemberProfile, MyApplicationResponse } from '@gmep-hej/contracts';
import type { MemberCardOutput, MemberProfileOutput, MyApplicationOutput } from '@gmep-hej/core';
import { isoOrNull, withNulls } from './nullable';

// core 유스케이스 결과(값 없음은 속성 없음, 시각은 Date) → contracts 응답(값 없음은 null, 시각은 ISO 문자열).
// 응답 스키마 parse가 스키마에 없는 필드를 빼므로, 여기서는 필드를 명시적으로 골라 null만 채운다.

const cardOptionalFields = ['company', 'title', 'field', 'city', 'offer'] as const;
const profileOptionalFields = ['phone', 'link', 'bio', 'promo'] as const;

export function toMemberCardResponse(card: MemberCardOutput): MemberCard {
  return {
    id: card.id,
    name: card.name,
    cohortId: card.cohortId,
    cohortLabel: card.cohortLabel,
    ...withNulls(card, cardOptionalFields),
    photoUrl: card.photoUrl,
  };
}

export function toMemberProfileResponse(profile: MemberProfileOutput): MemberProfile {
  return {
    ...toMemberCardResponse(profile),
    email: profile.email,
    ...withNulls(profile, profileOptionalFields),
  };
}

export function toMyApplicationResponse(application: MyApplicationOutput): MyApplicationResponse {
  return {
    ...toMemberProfileResponse(application),
    status: application.status,
    isAdmin: application.isAdmin,
    createdAt: application.createdAt.toISOString(),
    approvedAt: isoOrNull(application.approvedAt),
  };
}
