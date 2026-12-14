import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_DURATION, ToastProvider, useToast } from '../../src/components/toast';

function Trigger({ text }: { text: string }) {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast(text)}>
      알림
    </button>
  );
}

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('문구를 status 영역에 보여 주고 일정 시간 뒤 숨긴다', () => {
    render(
      <ToastProvider>
        <Trigger text="저장했습니다" />
      </ToastProvider>,
    );
    const status = screen.getByRole('status');
    expect(status.className).toContain('opacity-0');

    act(() => screen.getByRole('button', { name: '알림' }).click());
    expect(status.textContent).toBe('저장했습니다');
    expect(status.className).toContain('opacity-100');

    act(() => vi.advanceTimersByTime(TOAST_DURATION));
    expect(status.className).toContain('opacity-0');
  });

  it('다시 띄우면 표시 시간을 처음부터 센다', () => {
    render(
      <ToastProvider>
        <Trigger text="복사했습니다" />
      </ToastProvider>,
    );
    const button = screen.getByRole('button', { name: '알림' });
    act(() => button.click());
    act(() => vi.advanceTimersByTime(TOAST_DURATION - 100));
    act(() => button.click());
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole('status').className).toContain('opacity-100');
  });

  it('ToastProvider 밖에서 쓰면 오류를 낸다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Trigger text="x" />)).toThrow();
  });
});
