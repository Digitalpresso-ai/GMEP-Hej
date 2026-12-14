import type { ReactNode } from 'react';
import { cx } from './cx';

export type TagProps = {
  children: ReactNode;
  /** strong: 진한 바탕(시안 .tag.c, 기수 표시에 사용) */
  tone?: 'default' | 'strong';
  className?: string;
};

/** 시안 .tag: 기수·분야·지역 같은 작은 표시. 시안처럼 위 8px, 오른쪽 4px 간격을 포함한다. */
export function Tag({ children, tone = 'default', className }: TagProps) {
  return (
    <span
      className={cx(
        'mt-2 mr-1 inline-block rounded border px-2 py-0.5 text-[12px] font-bold',
        tone === 'strong' ? 'border-ink bg-ink text-bg' : 'border-line bg-soft',
        className,
      )}
    >
      {children}
    </span>
  );
}

export type CountBadgeProps = { count: number; label?: string };

/** 시안 .badge: 관리 메뉴 옆 승인 대기 수. 0이면 표시하지 않는다. */
export function CountBadge({ count, label }: CountBadgeProps) {
  if (count <= 0) return null;
  return (
    <span
      className="ml-1.5 rounded-full bg-brick-ink px-[7px] py-px text-[12px] font-extrabold text-brick"
      aria-label={label}
    >
      {count}
    </span>
  );
}
