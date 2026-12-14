import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './button';
import { cx } from './cx';
import { FormActions } from './field';

export type DialogProps = {
  open: boolean;
  /** Esc, 배경 클릭, 닫기 버튼 등 어떤 방법으로 닫혀도 호출한다. 부모가 open을 false로 바꾼다. */
  onClose: () => void;
  /** 제목(h3). 대화상자의 이름으로 연결한다. */
  title?: ReactNode;
  children: ReactNode;
  className?: string;
};

/**
 * 시안의 네이티브 `<dialog>`. showModal()로 열어 포커스 가두기와 Esc 닫기는 브라우저가 처리한다.
 * 시안처럼 배경(대화상자 바깥)을 누르면 닫힌다.
 */
export function Dialog({ open, onClose, title, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={title ? titleId : undefined}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      // Tailwind preflight가 margin을 0으로 만들어 가운데 정렬이 풀리므로 m-auto를 다시 준다.
      className={cx(
        'm-auto max-h-[calc(100vh-24px)] w-[min(560px,calc(100vw-24px))] rounded-[14px] border-[1.5px] border-ink bg-panel p-0 text-ink backdrop:bg-backdrop',
        className,
      )}
    >
      {open ? (
        <div className="px-[clamp(16px,4vw,28px)] py-[22px]">
          {title ? (
            <h3 id={titleId} className="mb-3.5 text-[22px] font-bold">
              {title}
            </h3>
          ) : null}
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

export type ConfirmDialogProps = {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  /** 확인 버튼 문구. 시안 기본값은 '삭제' */
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** 시안 #dConfirm: '삭제할까요?' 확인 대화상자. */
export function ConfirmDialog({ open, title, message, confirmLabel = '삭제', onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      {message ? <p className="text-mute">{message}</p> : null}
      <FormActions>
        <Button onClick={onCancel}>취소</Button>
        <Button variant="primary" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </FormActions>
    </Dialog>
  );
}
