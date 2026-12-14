import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../src/components/button';
import { ConfirmDialog, Dialog } from '../../src/components/dialog';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>열기</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="회원가입">
        <p>본문</p>
        <Button onClick={() => setOpen(false)}>취소</Button>
      </Dialog>
    </>
  );
}

function dialogEl(): HTMLDialogElement {
  const el = document.querySelector('dialog');
  if (!el) throw new Error('dialog 없음');
  return el;
}

describe('Dialog', () => {
  it('open이 true가 되면 열리고 제목을 이름으로 갖는다', async () => {
    render(<Harness />);
    expect(dialogEl().open).toBe(false);
    expect(screen.queryByText('본문')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: '열기' }));
    expect(dialogEl().open).toBe(true);
    expect(screen.getByRole('dialog', { name: '회원가입' })).toBeTruthy();
  });

  it('안쪽 버튼으로 닫힌다', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: '열기' }));
    await userEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(dialogEl().open).toBe(false);
    expect(screen.queryByText('본문')).toBeNull();
  });

  it('배경을 누르거나 브라우저가 닫으면(Esc) onClose를 호출한다', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: '열기' }));
    await userEvent.click(dialogEl());
    expect(dialogEl().open).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: '열기' }));
    dialogEl().close();
    expect(await screen.findByRole('button', { name: '열기' })).toBeTruthy();
    expect(screen.queryByText('본문')).toBeNull();
  });

  it('본문을 누르면 닫히지 않는다', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: '열기' }));
    await userEvent.click(screen.getByText('본문'));
    expect(dialogEl().open).toBe(true);
  });
});

describe('ConfirmDialog', () => {
  it('확인과 취소를 각각 알린다', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog open title="삭제할까요?" message="되돌릴 수 없습니다." onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
