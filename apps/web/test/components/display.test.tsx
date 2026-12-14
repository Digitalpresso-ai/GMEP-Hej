import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Avatar, initialOf } from '../../src/components/avatar';
import { Card } from '../../src/components/card';
import { EmptyState } from '../../src/components/empty-state';
import { LockPanel, PageHeader, SectionHeader } from '../../src/components/layout';
import { CountBadge, Tag } from '../../src/components/tag';

describe('Avatar', () => {
  it('사진이 없으면 이름 첫 글자를 표시한다', () => {
    render(<Avatar name=" 홍길동" />);
    expect(screen.getByText('홍')).toBeTruthy();
  });

  it('https 사진 주소만 이미지로 표시한다', () => {
    const { container, rerender } = render(<Avatar name="홍길동" photoUrl="https://example.com/a.jpg" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.jpg');
    rerender(<Avatar name="홍길동" photoUrl="javascript:alert(1)" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('홍')).toBeTruthy();
  });

  it('이름이 비면 물음표를 쓴다', () => {
    expect(initialOf(undefined)).toBe('?');
    expect(initialOf('  ')).toBe('?');
  });
});

describe('Card·Tag·CountBadge', () => {
  it('Card는 테두리 종류에 따라 토큰 클래스를 바꾼다', () => {
    const { container } = render(<Card border="ink">내용</Card>);
    expect(container.firstElementChild?.className).toContain('border-ink');
  });

  it('Tag strong은 진한 바탕을 쓴다', () => {
    render(<Tag tone="strong">Hej 1기 (2026)</Tag>);
    expect(screen.getByText('Hej 1기 (2026)').className).toContain('bg-ink');
  });

  it('CountBadge는 0이면 표시하지 않는다', () => {
    const { container, rerender } = render(<CountBadge count={0} />);
    expect(container.textContent).toBe('');
    rerender(<CountBadge count={3} label="승인 대기 3명" />);
    expect(screen.getByLabelText('승인 대기 3명').textContent).toBe('3');
  });
});

describe('화면 머리·안내', () => {
  it('PageHeader는 제목을 h2로, 설명과 동작 버튼을 함께 표시한다', () => {
    render(<PageHeader title="동문 소식" description="소식을 기록합니다." actions={<button>소식 추가</button>} />);
    expect(screen.getByRole('heading', { level: 2, name: '동문 소식' })).toBeTruthy();
    expect(screen.getByText('소식을 기록합니다.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '소식 추가' })).toBeTruthy();
  });

  it('SectionHeader는 전체 보기 링크를 둔다', () => {
    render(
      <MemoryRouter>
        <SectionHeader title="최근 동문 소식" link={{ to: '/news', label: '전체 보기' }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: '전체 보기' }).getAttribute('href')).toBe('/news');
  });

  it('LockPanel과 EmptyState는 문구를 표시한다', () => {
    render(
      <>
        <LockPanel title="잠긴 화면" description="설명" />
        <EmptyState>아직 승인된 동문이 없습니다.</EmptyState>
      </>,
    );
    expect(screen.getByRole('heading', { level: 3, name: '잠긴 화면' })).toBeTruthy();
    expect(screen.getByText('아직 승인된 동문이 없습니다.')).toBeTruthy();
  });
});
