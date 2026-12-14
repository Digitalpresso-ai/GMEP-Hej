import { z } from 'zod';

// 정관·회비·기수 관리 영역의 요청·응답 스키마.

/** 회비 월. 'YYYY-MM' */
export const yearMonthSchema = z
  .string()
  .regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/, { error: '월 형식(YYYY-MM)을 확인해 주세요.' });
export type YearMonth = z.infer<typeof yearMonthSchema>;
