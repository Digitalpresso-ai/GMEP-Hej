import type { ReactNode } from 'react';
import { Card } from '../components/card';
import { cx } from '../components/cx';

/** 화면 본문에 놓는 폼 상자. 시안 대화상자와 같은 안쪽 여백을 쓴다. */
export function FormPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cx('max-w-[720px] px-[clamp(16px,4vw,28px)] py-[22px]', className)}>{children}</Card>;
}
