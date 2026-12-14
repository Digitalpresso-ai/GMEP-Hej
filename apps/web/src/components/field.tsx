import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';

/** 시안 .form: 2열 입력 격자. 520px 이하에서 1열이 된다. */
export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('grid grid-cols-1 gap-3 min-[521px]:grid-cols-2', className)}>{children}</div>;
}

// 시안 .form input/textarea/select: 높이 44px, 1.5px 옅은 테두리, 모서리 8px, 바탕 --bg, 굵기 400
const controlClass =
  'min-h-11 rounded-lg border-[1.5px] border-line bg-bg px-3 py-2 text-[16px] font-normal aria-invalid:border-brick';

type FieldShellProps = {
  label: ReactNode;
  required?: boolean;
  /** 2열 격자에서 한 줄 전체를 쓴다(시안 label.w). */
  wide?: boolean;
  /** 입력 칸 아래 오류 문구. 있으면 aria-invalid와 aria-describedby로 입력 칸에 연결한다. */
  error?: string;
  /** 입력 칸 아래 도움말 */
  hint?: ReactNode;
  className?: string;
};

type Described = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string };

function FieldShell({
  label,
  required,
  wide,
  error,
  hint,
  className,
  children,
}: FieldShellProps & { children: (described: Described) => ReactNode }) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  const described: Described = {
    id,
    ...(error ? { 'aria-invalid': true } : {}),
    ...(describedBy ? { 'aria-describedby': describedBy } : {}),
  };
  return (
    // 오류·도움말 문구가 입력 칸의 이름에 섞이지 않도록 label로 감싸지 않고 htmlFor로 연결한다.
    <div className={cx('flex flex-col gap-1 text-[14px] font-semibold', wide && 'col-span-full', className)}>
      <label htmlFor={id}>
        {label}
        {required ? '*' : null}
      </label>
      {children(described)}
      {hint ? (
        <span id={hintId} className="text-[13px] font-normal text-mute">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={errorId} className="text-[14px] font-normal text-brick">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export type TextFieldProps = FieldShellProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'id'>;

/** 라벨 + input + 오류 문구. 시안의 `<label>이름*<input></label>`. */
export function TextField({ label, required, wide, error, hint, className, ...input }: TextFieldProps) {
  return (
    <FieldShell label={label} required={required} wide={wide} error={error} hint={hint} className={className}>
      {(described) => <input className={controlClass} required={required} {...described} {...input} />}
    </FieldShell>
  );
}

export type SelectFieldProps = FieldShellProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'id'>;

export function SelectField({ label, required, wide, error, hint, className, children, ...select }: SelectFieldProps) {
  return (
    <FieldShell label={label} required={required} wide={wide} error={error} hint={hint} className={className}>
      {(described) => (
        <select className={controlClass} required={required} {...described} {...select}>
          {children}
        </select>
      )}
    </FieldShell>
  );
}

export type TextAreaFieldProps = FieldShellProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'id'>;

export function TextAreaField({ label, required, wide, error, hint, className, ...textarea }: TextAreaFieldProps) {
  return (
    <FieldShell label={label} required={required} wide={wide} error={error} hint={hint} className={className}>
      {(described) => (
        <textarea className={cx(controlClass, 'min-h-24')} required={required} {...described} {...textarea} />
      )}
    </FieldShell>
  );
}

/** 시안 .err: 폼 전체 오류 문구(저장 실패 등). 문구가 없으면 표시하지 않는다. */
export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-2.5 text-[14px] text-brick">
      {children}
    </p>
  );
}

/** 시안 .note: 폼 아래 작은 안내 문구. */
export function FormNote({ children }: { children: ReactNode }) {
  return <p className="mt-2.5 text-[13px] text-mute">{children}</p>;
}

/** 시안 .acts: 폼 아래 버튼 줄. 오른쪽 정렬이고, danger 버튼(탈퇴·삭제)은 className="mr-auto"로 왼쪽에 둔다. */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="mt-[18px] flex flex-wrap justify-end gap-2">{children}</div>;
}

const barControlClass = 'min-h-11 rounded-lg border-[1.5px] border-line bg-panel px-3';

/** 시안 .bar: 검색 칸·정렬 선택 줄. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mb-[18px] flex flex-wrap gap-2', className)}>{children}</div>;
}

/** 시안 .bar input. 라벨이 화면에 없으므로 aria-label을 반드시 준다. */
export function ToolbarInput({
  className,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { 'aria-label': string }) {
  return <input className={cx(barControlClass, 'flex-[1_1_260px]', className)} {...input} />;
}

export function ToolbarSelect({
  className,
  ...select
}: SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label': string }) {
  return <select className={cx(barControlClass, className)} {...select} />;
}
