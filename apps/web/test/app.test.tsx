import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app';

describe('App', () => {
  it('제목 GMEP Hej 동문회를 표시한다', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('GMEP Hej 동문회');
  });
});
