import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { PressedGroup, ToggleButton } from '../../src/components/pressed-group';

const options = [
  { value: 'seek', label: '함께할 기회' },
  { value: 'done', label: '함께 해낸 성과' },
] as const;

function Harness() {
  const [mode, setMode] = useState<'seek' | 'done'>('seek');
  return <PressedGroup label="Co-up 보기" variant="segmented" options={options} value={mode} onChange={setMode} />;
}

describe('PressedGroup', () => {
  it('고른 버튼만 aria-pressed="true"이고 누르면 바뀐다', async () => {
    render(<Harness />);
    const seek = screen.getByRole('button', { name: '함께할 기회' });
    const done = screen.getByRole('button', { name: '함께 해낸 성과' });
    expect(seek.getAttribute('aria-pressed')).toBe('true');
    expect(done.getAttribute('aria-pressed')).toBe('false');

    await userEvent.click(done);
    expect(seek.getAttribute('aria-pressed')).toBe('false');
    expect(done.getAttribute('aria-pressed')).toBe('true');
  });

  it('이름이 있는 group 역할을 갖고 키보드로 조작할 수 있다', async () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Co-up 보기' })).toBeTruthy();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: '함께 해낸 성과' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('ToggleButton', () => {
  it('누를 때마다 눌림 상태가 바뀐다', async () => {
    function T() {
      const [on, setOn] = useState(false);
      return (
        <ToggleButton pressed={on} onPressedChange={setOn}>
          함께하고 싶어요
        </ToggleButton>
      );
    }
    render(<T />);
    const button = screen.getByRole('button', { name: '함께하고 싶어요' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});
