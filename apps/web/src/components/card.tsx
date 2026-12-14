import type { HTMLAttributes } from 'react';
import { cx } from './cx';

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  /** line: 옅은 테두리(.mcard, .opp, .mine) / ink: 진한 테두리(.plist, .bill, .doc, .coup) */
  border?: 'line' | 'ink';
  /** 마우스를 올리면 테두리를 진하게 바꾼다(.mcard:hover). */
  hoverable?: boolean;
};

/** 시안의 흰 바탕 상자. 안쪽 여백은 화면마다 다르므로 className으로 정한다. */
export function Card({ border = 'line', hoverable = false, className, ...rest }: CardProps) {
  return (
    <div
      className={cx(
        'rounded-xl border-[1.5px] bg-panel',
        border === 'ink' ? 'border-ink' : 'border-line',
        hoverable && 'hover:border-ink',
        className,
      )}
      {...rest}
    />
  );
}
