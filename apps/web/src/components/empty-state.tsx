import type { ReactNode } from 'react';
import { cx } from './cx';

/** 시안 .empty: 목록이 비었거나 불러오는 중일 때의 안내 문구. */
export function EmptyState({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('py-6 text-mute', className)}>{children}</p>;
}
