import { isNull, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { PostVisibility } from '@gmep-hej/core';

/** includeHidden이 false면 숨김 시각이 없는 행만 */
export function visibleOnly(hiddenAt: PgColumn, visibility: PostVisibility): SQL | undefined {
  return visibility.includeHidden ? undefined : isNull(hiddenAt);
}
