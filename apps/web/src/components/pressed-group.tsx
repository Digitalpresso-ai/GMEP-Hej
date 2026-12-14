import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

export type PressedOption<T extends string> = { value: T; label: string };

export type PressedGroupProps<T extends string> = {
  /** 묶음의 이름. 화면 낭독기가 읽는다(role="group"의 aria-label). */
  label: string;
  options: readonly PressedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * chips: 둥근 필터 칩(시안 .chips — 기수·종류·행사 필터)
   * segmented: 붙은 전환 버튼(시안 .seg — Co-up 보기 전환)
   */
  variant?: 'chips' | 'segmented';
  className?: string;
};

const groupClass = {
  chips: 'mb-[18px] flex gap-1.5 overflow-x-auto pb-1',
  segmented: 'mb-4 inline-flex overflow-hidden rounded-[10px] border-[1.5px] border-ink',
};

const itemClass = {
  chips:
    'min-h-9 flex-none rounded-full border-[1.5px] border-line bg-panel px-3.5 text-[14px] font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg',
  segmented: 'min-h-11 border-0 bg-transparent px-[18px] font-bold aria-pressed:bg-ink aria-pressed:text-bg',
};

/** 하나만 고르는 aria-pressed 버튼 묶음. 고른 버튼만 aria-pressed="true"다. */
export function PressedGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = 'chips',
  className,
}: PressedGroupProps<T>) {
  return (
    <div role="group" aria-label={label} className={cx(groupClass[variant], className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          className={itemClass[variant]}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export type ToggleButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
};

/** 시안 .int: 켜고 끄는 버튼('함께하고 싶어요'). 눌린 상태는 벽돌색 바탕. */
export function ToggleButton({ pressed, onPressedChange, className, ...rest }: ToggleButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cx(
        'min-h-11 rounded-lg border-[1.5px] border-brick bg-transparent px-3.5 font-bold text-brick disabled:cursor-default disabled:opacity-45 aria-pressed:bg-brick aria-pressed:text-brick-ink',
        className,
      )}
      onClick={() => onPressedChange(!pressed)}
      {...rest}
    />
  );
}
