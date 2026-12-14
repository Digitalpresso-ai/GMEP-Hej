import { z } from 'zod';
import { idSchema } from './common';

export const cohortSchema = z.object({
  id: idSchema,
  label: z.string(),
  sortOrder: z.number().int(),
});
export type Cohort = z.infer<typeof cohortSchema>;

/** 가입 화면의 기수 선택지 */
export const cohortListResponseSchema = z.array(cohortSchema);
export type CohortListResponse = z.infer<typeof cohortListResponseSchema>;
