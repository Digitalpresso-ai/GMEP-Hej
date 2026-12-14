import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Button, ButtonLink, buttonClass } from '../../src/components/button';

describe('Button', () => {
  it('기본 type은 button이라 폼 안에서 눌러도 제출하지 않는다', async () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>취소</Button>
      </form>,
    );
    await userEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('비활성 상태에서는 클릭 처리기를 호출하지 않는다', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        저장
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('종류별로 시안의 색 토큰 클래스를 붙인다', () => {
    expect(buttonClass({ variant: 'primary' })).toContain('bg-brick');
    expect(buttonClass()).toContain('border-ink');
    expect(buttonClass({ onInk: true })).toContain('border-bg');
    expect(buttonClass({ variant: 'danger' })).toContain('text-brick');
    expect(buttonClass({ size: 'sm' })).toContain('min-h-10');
  });

  it('ButtonLink는 버튼 모양의 링크로 렌더링한다', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/members">동문 찾기</ButtonLink>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: '동문 찾기' }).getAttribute('href')).toBe('/members');
  });
});
