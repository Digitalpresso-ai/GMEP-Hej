import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'outline' | 'danger';
export type ButtonSize = 'md' | 'sm';

export type ButtonStyle = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** 어두운 바탕(머리 영역, 접근 안내 상자) 위에 놓일 때. 외곽선 버튼의 선과 글자를 바탕색으로 바꾼다. */
  onInk?: boolean;
};

// 시안 .btn: 높이 44px, 좌우 18px, 모서리 8px, 1.5px 테두리, 굵기 600, 비활성 투명도 .45
const base =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] font-semibold no-underline disabled:cursor-default disabled:opacity-45';

const sizeClass: Record<ButtonSize, string> = {
  md: 'min-h-11 px-[18px] text-[16px]',
  // 시안 .arow .btn
  sm: 'min-h-10 px-3.5 text-[15px]',
};

function variantClass(variant: ButtonVariant, onInk: boolean): string {
  if (variant === 'primary') return 'border-brick bg-brick text-brick-ink';
  // 시안 .acts .del
  if (variant === 'danger') return 'border-brick bg-transparent text-brick';
  return onInk ? 'border-bg bg-transparent text-bg' : 'border-ink bg-transparent';
}

export function buttonClass({ variant = 'outline', size = 'md', onInk = false }: ButtonStyle = {}): string {
  return `${base} ${sizeClass[size]} ${variantClass(variant, onInk)}`;
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & ButtonStyle;

export function Button({ variant, size, onInk, className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={cx(buttonClass({ variant, size, onInk }), className)} {...rest} />;
}

export type ButtonLinkProps = LinkProps & ButtonStyle;

/** 버튼 모양의 내부 이동 링크. 시안의 `<a class="btn">`. */
export function ButtonLink({ variant, size, onInk, className, ...rest }: ButtonLinkProps) {
  return <Link className={cx(buttonClass({ variant, size, onInk }), className)} {...rest} />;
}

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode };

/** 시안 .icon-btn: 글자만 있는 작은 버튼(복사, 수정 등). */
export function IconButton({ className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'min-h-11 min-w-11 rounded-lg border-0 bg-transparent text-[14px] font-semibold text-mute hover:bg-soft hover:text-ink',
        className,
      )}
      {...rest}
    />
  );
}
