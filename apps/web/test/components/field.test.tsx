import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormError, SelectField, TextAreaField, TextField } from '../../src/components/field';

describe('입력 묶음', () => {
  it('라벨이 입력 칸과 연결되고 필수 표시를 붙인다', () => {
    render(<TextField label="이름" name="name" required />);
    const input = screen.getByLabelText('이름*');
    expect(input.tagName).toBe('INPUT');
    expect(input.hasAttribute('required')).toBe(true);
  });

  it('오류 문구를 aria-describedby로 연결하고 aria-invalid를 켠다', () => {
    render(<TextField label="이메일" name="email" error="이메일 형식이 아닙니다." />);
    const input = screen.getByLabelText('이메일');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe('이메일 형식이 아닙니다.');
  });

  it('오류가 없으면 aria-invalid와 aria-describedby가 없다', () => {
    render(<TextField label="회사" name="company" />);
    const input = screen.getByLabelText('회사');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('도움말과 오류를 함께 연결한다', () => {
    render(<TextAreaField label="한 줄 소개" name="bio" hint="300자 이내" error="너무 깁니다." />);
    const ids = (screen.getByLabelText('한 줄 소개').getAttribute('aria-describedby') ?? '').split(' ');
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual(['300자 이내', '너무 깁니다.']);
  });

  it('SelectField는 선택지를 표시한다', () => {
    render(
      <SelectField label="기수" name="cohort" required>
        <option value="c1">Hej 1기 (2026)</option>
      </SelectField>,
    );
    expect(screen.getByLabelText('기수*').tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: 'Hej 1기 (2026)' })).toBeTruthy();
  });

  it('FormError는 문구가 있을 때만 alert로 표시한다', () => {
    const { rerender } = render(<FormError />);
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(<FormError>저장하지 못했습니다. 잠시 후 다시 시도해 주세요.</FormError>);
    expect(screen.getByRole('alert').textContent).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  });
});
