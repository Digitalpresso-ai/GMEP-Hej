import { MESSAGES } from '@gmep-hej/contracts';
import type { ParseSchema } from './registrar';

// 경로 변수 스키마. api는 zod를 직접 의존하지 않으므로 ParseSchema 모양으로 만든다.

export interface MemberIdParams {
  readonly memberId: string;
}

/** ':memberId' 경로 변수. 빈 값만 거부하고 형식은 유스케이스가 대상을 찾지 못하면 404로 알린다. */
export const memberIdParamsSchema: ParseSchema<MemberIdParams> = {
  safeParse(input) {
    const value = typeof input === 'object' && input !== null ? (input as Record<string, unknown>).memberId : undefined;
    if (typeof value === 'string' && value !== '') return { success: true, data: { memberId: value } };
    return { success: false, error: { issues: [{ path: ['memberId'], message: MESSAGES.required }] } };
  },
};
