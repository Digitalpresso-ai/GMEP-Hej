import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAIL_SENT_TITLE,
  PASSWORD_MISMATCH,
  RESET_DONE,
  ResetPasswordView,
} from '../../src/views/reset-password/reset-password-view';
import { json, noContent, stubFetch } from '../fetch-mock';
import { ME, renderWithSession } from '../support';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('비밀번호 재설정: 메일 요청', () => {
  it('이메일 형식이 틀리면 요청하지 않고 오류를 보여 준다', async () => {
    const { fn } = stubFetch(() => noContent());
    renderWithSession(<ResetPasswordView />, ME.anon, '/reset-password');
    await userEvent.type(screen.getByLabelText('이메일*'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: '재설정 메일 보내기' }));
    expect(screen.getByText('이메일 형식을 확인해 주세요.')).toBeTruthy();
    expect(fn).not.toHaveBeenCalled();
  });

  it('보내면 주소 존재 여부와 관계없이 같은 안내를 보여 준다', async () => {
    const { calls } = stubFetch(() => noContent());
    renderWithSession(<ResetPasswordView />, ME.anon, '/reset-password');
    await userEvent.type(screen.getByLabelText('이메일*'), 'Nobody@Example.test');
    await userEvent.click(screen.getByRole('button', { name: '재설정 메일 보내기' }));
    expect(await screen.findByRole('heading', { name: MAIL_SENT_TITLE })).toBeTruthy();
    expect(calls()[0]).toMatchObject({ url: '/api/auth/password-reset/mail', method: 'POST', body: { email: 'nobody@example.test' } });
    expect(screen.getByRole('link', { name: '로그인으로' }).getAttribute('href')).toBe('/login');
  });

  it('서버 오류는 폼 아래에 보여 준다', async () => {
    stubFetch(() => json(500, { code: 'internal', message: 'smtp down' }));
    renderWithSession(<ResetPasswordView />, ME.anon, '/reset-password');
    await userEvent.type(screen.getByLabelText('이메일*'), 'hong@example.test');
    await userEvent.click(screen.getByRole('button', { name: '재설정 메일 보내기' }));
    expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  });
});

describe('비밀번호 재설정: 새 비밀번호', () => {
  const path = '/reset-password?token_hash=hash-123';

  it('짧은 비밀번호와 확인 불일치를 알려 준다', async () => {
    const { fn } = stubFetch(() => noContent());
    renderWithSession(<ResetPasswordView />, ME.anon, path);
    await userEvent.type(screen.getByLabelText('새 비밀번호*'), 'short');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }));
    expect(screen.getByText('비밀번호는 8자 이상 72자 이하로 입력해 주세요.')).toBeTruthy();

    await userEvent.clear(screen.getByLabelText('새 비밀번호*'));
    await userEvent.type(screen.getByLabelText('새 비밀번호*'), 'longenough1');
    await userEvent.type(screen.getByLabelText('새 비밀번호 확인*'), 'different1');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }));
    expect(screen.getByText(PASSWORD_MISMATCH)).toBeTruthy();
    expect(fn).not.toHaveBeenCalled();
  });

  it('token_hash를 token으로 보내고 완료 후 로그인 링크를 보여 준다', async () => {
    const { calls } = stubFetch(() => noContent());
    renderWithSession(<ResetPasswordView />, ME.anon, path);
    await userEvent.type(screen.getByLabelText('새 비밀번호*'), 'longenough1');
    await userEvent.type(screen.getByLabelText('새 비밀번호 확인*'), 'longenough1');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }));
    expect(await screen.findByText(RESET_DONE)).toBeTruthy();
    expect(calls()[0]).toMatchObject({ url: '/api/auth/password-reset', body: { token: 'hash-123', newPassword: 'longenough1' } });
    expect(screen.getByRole('link', { name: '로그인하기' }).getAttribute('href')).toBe('/login');
  });

  it('만료된 링크면 안내와 다시 요청 링크를 보여 준다', async () => {
    stubFetch(() => json(401, { code: 'unauthenticated', message: '재설정 링크가 만료되었습니다.' }));
    renderWithSession(<ResetPasswordView />, ME.anon, path);
    await userEvent.type(screen.getByLabelText('새 비밀번호*'), 'longenough1');
    await userEvent.type(screen.getByLabelText('새 비밀번호 확인*'), 'longenough1');
    await userEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }));
    expect((await screen.findByRole('alert')).textContent).toContain('재설정 링크가 만료되었습니다.');
    expect(screen.getByRole('link', { name: '메일 다시 요청' }).getAttribute('href')).toBe('/reset-password');
  });
});
